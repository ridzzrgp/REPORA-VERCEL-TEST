import React, { useState, useRef, ChangeEvent, useEffect } from 'react';
import { GitHubAccount } from '../types';
import { 
  getActiveAccount, 
  getStoredAccounts, 
  setActiveAccountId 
} from '../utils/githubAccounts';
import { api } from '../utils/apiClient';
import {
  prepareGitHubUploadFiles,
  uploadFilesToGitHubRepository,
  type PreparedGitHubFile,
  type GitHubUploadCheckpoint,
  type GitHubTransferProgress,
} from '../utils/githubFileTransfer';
import { 
  UploadCloud, 
  Folder, 
  File as FileIcon, 
  CheckCircle, 
  Loader2, 
  AlertCircle, 
  Github, 
  X, 
  User, 
  ExternalLink, 
  ChevronDown, 
  Lock,
  Plus,
  Download,
  Archive
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type UploadStatus = 'idle' | 'authenticating' | 'creating_repo' | 'preparing_files' | 'uploading_files' | 'committing' | 'upload_error' | 'success';

interface FileWrapper {
  file: File;
  id: string;
}

interface UploadSession {
  files: PreparedGitHubFile[];
  token: string;
  owner: string;
  repository: string;
  branch: string;
  url: string;
  checkpoint: GitHubUploadCheckpoint | null;
}

interface UploaderProps {
  onSuccess?: (repo: { name: string; url: string }) => void;
  onNavigateToProfile?: () => void;
}

const formatUploadBytes = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;

const isZipFile = (file: File) =>
  file.name.toLowerCase().endsWith('.zip') ||
  file.type === 'application/zip' ||
  file.type === 'application/x-zip-compressed';

export default function Uploader({ onSuccess, onNavigateToProfile }: UploaderProps) {
  const [activeAccount, setActiveAccount] = useState<GitHubAccount | null>(null);
  const [allAccounts, setAllAccounts] = useState<GitHubAccount[]>([]);
  const [showAccountDropdown, setShowAccountDropdown] = useState(false);

  const [repoName, setRepoName] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  
  const [files, setFiles] = useState<FileWrapper[]>([]);
  const [status, setStatus] = useState<UploadStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [progressDetail, setProgressDetail] = useState<GitHubTransferProgress | null>(null);
  const uploadSessionRef = useRef<UploadSession | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [error, setError] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [repoBranch, setRepoBranch] = useState('main');
  const [repoOwner, setRepoOwner] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  const loadAccounts = () => {
    const active = getActiveAccount();
    const list = getStoredAccounts();
    setActiveAccount(active);
    setAllAccounts(list);
  };

  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute('webkitdirectory', 'true');
      folderInputRef.current.setAttribute('directory', 'true');
    }

    loadAccounts();
    const handleSync = () => loadAccounts();
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (uploadSessionRef.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('github_accounts_changed', handleSync);
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => {
      window.removeEventListener('github_accounts_changed', handleSync);
      window.removeEventListener('beforeunload', warnBeforeUnload);
    };
  }, []);

  const handleSelectAccount = (id: string) => {
    setActiveAccountId(id);
    setShowAccountDropdown(false);
    loadAccounts();
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const incoming = Array.from(e.target.files);
      const newFiles = incoming.map(file => ({ file, id: `${Date.now()}-${Math.random().toString(36).slice(2)}` }));
      setError('');
      setFiles(prev => [...prev, ...newFiles]);
    }
    e.target.value = '';
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  // Shared preflight used by both the new-repository and existing-repository upload flows.
  const prepareUploadEntries = async (): Promise<PreparedGitHubFile[]> =>
    prepareGitHubUploadFiles(files.map(selected => selected.file));

  const executeUploadSession = async (session: UploadSession) => {
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setError('');
    setStatus('uploading_files');
    try {
      await uploadFilesToGitHubRepository(
        session.token,
        session.owner,
        session.repository,
        session.branch,
        session.files,
        (percent, details) => {
          setProgress(percent);
          if (details) {
            setProgressDetail(details);
            if (details.stage === 'building_tree' || details.stage === 'committing' || details.stage === 'publishing') {
              setStatus('committing');
            } else if (details.stage === 'uploading' || details.stage === 'initializing') {
              setStatus('uploading_files');
            }
          }
        },
        {
          checkpoint: session.checkpoint,
          onCheckpoint: checkpoint => {
            session.checkpoint = checkpoint;
            uploadSessionRef.current = session;
          },
          signal: controller.signal,
          waitForBranch: true,
        },
      );

      uploadSessionRef.current = null;
      setProgress(100);
      setStatus('success');
      if (onSuccess) onSuccess({ name: session.repository, url: session.url });
    } catch (err: any) {
      console.error('Repora upload failed:', err);
      setError(err?.message || 'Terjadi kesalahan saat mengunggah ke GitHub.');
      setStatus('upload_error');
    } finally {
      if (uploadAbortRef.current === controller) uploadAbortRef.current = null;
    }
  };

  const handleResumeUpload = async () => {
    const session = uploadSessionRef.current;
    if (!session) return;
    await executeUploadSession(session);
  };

  const handleStopUpload = () => {
    uploadAbortRef.current?.abort();
  };

  const handleUpload = async () => {
    if (!activeAccount) {
      setError('Harap hubungkan akun GitHub terlebih dahulu di tab Profil.');
      return;
    }
    if (!repoName.trim()) {
      setError('Harap tentukan Nama Repository.');
      return;
    }
    if (files.length === 0) {
      setError('Harap pilih minimal satu file atau folder yang ingin diunggah.');
      return;
    }

    setStatus('preparing_files');
    setError('');
    setProgress(0);
    setProgressDetail(null);
    uploadSessionRef.current = null;

    try {
      // Validate every selected file before creating the GitHub repository.
      const preparedFiles = await prepareUploadEntries();
      setStatus('creating_repo');
      setProgress(5);
      const createdRepo = await api.uploadRepository(activeAccount.token, {
        repoName: repoName.trim(),
        description: description.trim(),
        isPrivate,
      });

      setRepoUrl(createdRepo.html_url);
      setRepoOwner(createdRepo.owner);
      const session: UploadSession = {
        files: preparedFiles,
        token: activeAccount.token,
        owner: createdRepo.owner || activeAccount.login,
        repository: createdRepo.name,
        branch: createdRepo.default_branch || 'main',
        url: createdRepo.html_url,
        checkpoint: null,
      };
      setRepoBranch(session.branch);
      uploadSessionRef.current = session;
      await executeUploadSession(session);
    } catch (err: any) {
      console.error('Repora upload setup failed:', err);
      setError(err?.message || 'Terjadi kesalahan saat menyiapkan upload.');
      setStatus('idle');
      setProgress(0);
    }
  };

  const reset = () => {
    setStatus('idle');
    setFiles([]);
    setRepoName('');
    setDescription('');
    setProgress(0);
    setProgressDetail(null);
    setError('');
    uploadSessionRef.current = null;
    uploadAbortRef.current?.abort();
    setRepoUrl('');
    setRepoBranch('main');
    setRepoOwner('');
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div className="mb-6">
        <h2 className="text-3xl font-bold tracking-tight text-slate-900">
          Upload ke Repora
        </h2>
        <p className="mt-1 text-slate-500 font-light">
          Unggah file dan folder langsung ke akun GitHub Anda tanpa perlu memasukkan token lagi.
        </p>
      </div>

      <AnimatePresence mode="wait">
        {status === 'success' ? (
          <motion.div
            key="success"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl border border-slate-200/60 p-10 text-center shadow-sm"
          >
            <div className="mx-auto flex items-center justify-center h-16 w-16 rounded-full bg-slate-900 mb-6">
              <CheckCircle className="h-8 w-8 text-white" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Upload Berhasil!</h2>
            <p className="text-slate-500 mb-8 font-light max-w-md mx-auto">
              Repository <strong className="text-slate-800">{repoName}</strong> berhasil dibuat dan file telah terunggah ke branch utama.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center px-6 py-3.5 font-medium rounded-full text-white bg-slate-900 hover:bg-slate-800 transition-colors shadow-md text-sm"
              >
                <Github className="w-4 h-4 mr-2" />
                Buka di GitHub
              </a>
              <a
                href={activeAccount ? api.getDownloadZipUrl(activeAccount.token, repoOwner || activeAccount.login, repoName, repoBranch) : `${repoUrl}/archive/refs/heads/${encodeURIComponent(repoBranch)}.zip`}
                download={`${repoName}.zip`}
                className="inline-flex items-center justify-center px-6 py-3.5 border border-slate-200 font-medium rounded-full text-slate-700 bg-white hover:bg-slate-50 transition-colors text-sm shadow-2xs"
              >
                <Download className="w-4 h-4 mr-2 text-slate-600" />
                Download ZIP
              </a>
              <button
                onClick={reset}
                className="inline-flex items-center justify-center px-6 py-3.5 border border-slate-200 font-medium rounded-full text-slate-700 bg-white hover:bg-slate-50 transition-colors text-sm"
              >
                Upload Lain
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="form"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-8"
          >
            {error && (
              <div className="bg-red-50 text-red-600 p-4 rounded-2xl flex items-start gap-3 text-sm border border-red-100">
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <p>{error}</p>
              </div>
            )}

            {/* Target GitHub Account Card (No manual token input required) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold">1</span>
                  <h3 className="text-base font-bold text-slate-900">Akun GitHub Tujuan</h3>
                </div>
                {onNavigateToProfile && (
                  <button
                    type="button"
                    onClick={onNavigateToProfile}
                    className="text-xs font-semibold text-slate-700 hover:text-slate-950 underline"
                  >
                    Kelola Token / Akun
                  </button>
                )}
              </div>

              {activeAccount ? (
                <div className="relative">
                  <div className="flex items-center justify-between p-4 bg-white border border-slate-200/90 rounded-2xl shadow-xs">
                    <div className="flex items-center gap-3.5">
                      <img
                        src={activeAccount.avatar_url}
                        alt={activeAccount.login}
                        className="w-11 h-11 rounded-xl border border-slate-100 object-cover"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-slate-900 text-sm">
                            {activeAccount.name || activeAccount.login}
                          </h4>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Aktif
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 font-light">@{activeAccount.login}</p>
                      </div>
                    </div>

                    {allAccounts.length > 1 && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowAccountDropdown(!showAccountDropdown)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 transition-colors"
                        >
                          Ganti Akun <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        </button>

                        {showAccountDropdown && (
                          <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-xl z-20 py-2 divide-y divide-slate-100">
                            {allAccounts.map(acc => (
                              <button
                                key={acc.id}
                                type="button"
                                onClick={() => handleSelectAccount(acc.id)}
                                className={`w-full px-4 py-2.5 flex items-center gap-3 text-left hover:bg-slate-50 transition-colors ${
                                  acc.id === activeAccount.id ? 'bg-slate-50' : ''
                                }`}
                              >
                                <img src={acc.avatar_url} alt={acc.login} className="w-7 h-7 rounded-lg" />
                                <div className="truncate">
                                  <p className="text-xs font-bold text-slate-900 truncate">{acc.login}</p>
                                  <p className="text-[10px] text-slate-400 truncate">{acc.name || 'GitHub User'}</p>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-6 bg-white border border-dashed border-slate-300 rounded-2xl text-center space-y-3">
                  <Lock className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">Belum ada Akun GitHub yang Terhubung</p>
                  <p className="text-xs text-slate-500 font-light max-w-sm mx-auto">
                    Masukkan token GitHub Anda sekali di tab Profil untuk dapat langsung mengupload repositori kapan pun.
                  </p>
                  {onNavigateToProfile && (
                    <button
                      type="button"
                      onClick={onNavigateToProfile}
                      className="inline-flex items-center px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1.5" /> Tambah Akun di Profil
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Step 2: Repo Details */}
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-200 pb-2">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold">2</span>
                <h3 className="text-base font-bold text-slate-900">Detail Repository</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Repository <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={repoName}
                    onChange={(e) => setRepoName(e.target.value.replace(/\s+/g, '-'))}
                    placeholder="nama-repository"
                    disabled={status !== 'idle' || !activeAccount}
                    className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900 focus:border-slate-900 transition-all outline-none disabled:opacity-60 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Visibilitas
                  </label>
                  <div className="flex bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      disabled={status !== 'idle' || !activeAccount}
                      onClick={() => setIsPrivate(false)}
                      className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                        !isPrivate ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      Public
                    </button>
                    <button
                      type="button"
                      disabled={status !== 'idle' || !activeAccount}
                      onClick={() => setIsPrivate(true)}
                      className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                        isPrivate ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      Private
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Deskripsi Repository (Opsional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Keterangan singkat tentang project..."
                  disabled={status !== 'idle' || !activeAccount}
                  className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-slate-900 focus:border-slate-900 transition-all outline-none disabled:opacity-60 text-sm"
                />
              </div>
            </div>

            {/* Step 3: Files / Folders */}
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-200 pb-2">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold">3</span>
                <h3 className="text-base font-bold text-slate-900">Pilih File atau Folder</h3>
              </div>
              
              <input type="file" multiple ref={fileInputRef} onChange={handleFileChange} className="hidden" disabled={status !== 'idle'} />
              <input type="file" multiple ref={folderInputRef} onChange={handleFileChange} className="hidden" disabled={status !== 'idle'} />
              <input type="file" multiple accept=".zip,application/zip,application/x-zip-compressed" ref={zipInputRef} onChange={handleFileChange} className="hidden" disabled={status !== 'idle'} />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  disabled={status !== 'idle' || !activeAccount}
                  className="flex flex-col items-center justify-center py-5 bg-white border border-slate-200 rounded-2xl hover:border-slate-900 hover:shadow-sm transition-all group disabled:opacity-50"
                >
                  <Folder className="w-5 h-5 text-slate-400 group-hover:text-slate-900 mb-1.5" />
                  <span className="text-sm font-semibold text-slate-700 group-hover:text-slate-900">Pilih Folder</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={status !== 'idle' || !activeAccount}
                  className="flex flex-col items-center justify-center py-5 bg-white border border-slate-200 rounded-2xl hover:border-slate-900 hover:shadow-sm transition-all group disabled:opacity-50"
                >
                  <FileIcon className="w-5 h-5 text-slate-400 group-hover:text-slate-900 mb-1.5" />
                  <span className="text-sm font-semibold text-slate-700 group-hover:text-slate-900">Pilih File</span>
                </button>
                <button
                  type="button"
                  onClick={() => zipInputRef.current?.click()}
                  disabled={status !== 'idle' || !activeAccount}
                  className="flex flex-col items-center justify-center py-5 bg-white border border-slate-200 rounded-2xl hover:border-slate-900 hover:shadow-sm transition-all group disabled:opacity-50"
                >
                  <Archive className="w-5 h-5 text-slate-400 group-hover:text-slate-900 mb-1.5" />
                  <span className="text-sm font-semibold text-slate-700 group-hover:text-slate-900">Pilih ZIP</span>
                </button>
              </div>
              <p className="text-xs text-slate-400 -mt-2">
                File dikirim langsung dari browser ke GitHub melalui HTTPS, bukan melewati batas payload Netlify. Batas aman Repora: 25 MB per file, 100 MB total setelah ZIP diekstrak, maksimal 250 file, dan arsip ZIP maksimal 75 MB. Upload diproses satu per satu agar stabil; token akun yang sudah terhubung digunakan untuk mengotorisasi permintaan GitHub.
              </p>

              {files.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">{files.length} file dipilih</span>
                    {status === 'idle' && (
                      <button onClick={() => setFiles([])} className="text-xs text-slate-400 hover:text-red-600 font-semibold transition-colors">
                        Bersihkan Semua
                      </button>
                    )}
                  </div>
                  <ul className="space-y-1 max-h-48 overflow-y-auto pr-2">
                    {files.map(({ file, id }) => (
                      <li key={id} className="flex items-center justify-between py-2 text-xs border-b border-slate-100 last:border-0">
                        <div className="flex items-center truncate mr-4">
                          <FileIcon className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
                          <span className="truncate text-slate-700 font-mono">{file.webkitRelativePath || file.name}</span>
                          {isZipFile(file) && !file.webkitRelativePath && (
                            <span className="ml-2 shrink-0 px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[9px] font-bold uppercase tracking-wide">
                              akan di-extract
                            </span>
                          )}
                        </div>
                        {status === 'idle' && (
                          <button onClick={() => removeFile(id)} className="text-slate-300 hover:text-red-500 transition-colors">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Upload Action / Progress Bar */}
            <div className="pt-2">
              {status === 'idle' ? (
                <button
                  onClick={handleUpload}
                  disabled={!activeAccount || !repoName.trim() || files.length === 0}
                  className="w-full flex items-center justify-center px-6 py-4 rounded-full text-white bg-slate-900 hover:bg-slate-800 transition-all disabled:bg-slate-200 disabled:text-slate-400 shadow-md font-semibold text-base active:scale-98"
                >
                  <UploadCloud className="w-5 h-5 mr-2" />
                  Upload via Repora
                </button>
              ) : status === 'upload_error' ? (
                <div className="space-y-3 bg-white p-5 rounded-3xl border border-amber-200 shadow-sm">
                  <div className="flex items-center gap-2 text-sm font-semibold text-amber-800">
                    <AlertCircle className="w-4 h-4" /> Upload dijeda — repository tetap aman
                  </div>
                  <p className="text-xs leading-relaxed text-slate-500">
                    File yang sudah berhasil dikirim tidak akan diunggah ulang. Lanjutkan untuk memproses file yang belum selesai. Sesi ini hanya tersimpan selama halaman tetap terbuka.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={handleResumeUpload}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
                    >
                      <UploadCloud className="w-4 h-4" /> Lanjutkan Upload
                    </button>
                    <button
                      type="button"
                      onClick={reset}
                      className="px-5 py-3 rounded-full border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50"
                    >
                      Buang Sesi
                    </button>
                  </div>
                  <p className="text-[11px] text-amber-700">Buang Sesi tidak menghapus repository yang sudah dibuat di GitHub.</p>
                </div>
              ) : (
                <div className="space-y-4 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between text-sm font-medium text-slate-700 gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Loader2 className="w-4 h-4 animate-spin text-slate-900 shrink-0" />
                      <span className="text-xs sm:text-sm font-semibold">
                        {status === 'authenticating' && 'Memeriksa Kredensial...'}
                        {status === 'creating_repo' && `Membuat Repository "${repoName}"...`}
                        {status === 'preparing_files' && 'Memeriksa file dan menyiapkan ZIP...'}
                        {status === 'uploading_files' && 'Mengirim file ke GitHub...'}
                        {status === 'committing' && 'Menyusun Git Tree dan Commit...'}
                      </span>
                    </div>
                    <span className="font-mono text-xs shrink-0">{progress}%</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                    <motion.div
                      className="bg-slate-900 h-2.5 rounded-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ ease: 'linear' }}
                    />
                  </div>
                  {progressDetail && (
                    <div className="space-y-1">
                      <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-600">
                        <span>{progressDetail.message}</span>
                        <span className="font-mono">{progressDetail.completedFiles}/{progressDetail.totalFiles} file</span>
                      </div>
                      <p className="text-[11px] text-slate-400 font-mono">{formatUploadBytes(progressDetail.uploadedBytes)} / {formatUploadBytes(progressDetail.totalBytes)}</p>
                      {progressDetail.currentFile && (
                        <p className="text-[11px] text-slate-400 break-all">File aktif: {progressDetail.currentFile}</p>
                      )}
                      {progressDetail.retryAttempt && (
                        <p className="text-[11px] text-amber-700">Percobaan ulang {progressDetail.retryAttempt}/4</p>
                      )}
                    </div>
                  )}
                  {status === 'uploading_files' && (
                    <button type="button" onClick={handleStopUpload} className="text-xs font-semibold text-slate-500 hover:text-red-600">
                      Jeda upload
                    </button>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
