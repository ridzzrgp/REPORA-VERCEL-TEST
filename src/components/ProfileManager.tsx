import React, { useState, useEffect } from 'react';
import { GitHubAccount } from '../types';
import { 
  getStoredAccounts, 
  getActiveAccount, 
  setActiveAccountId, 
  removeAccount, 
  verifyAndAddAccount 
} from '../utils/githubAccounts';
import { 
  Users, 
  Plus, 
  CheckCircle2, 
  Trash2, 
  ExternalLink, 
  KeyRound, 
  ShieldCheck, 
  Loader2, 
  AlertCircle, 
  UserCheck, 
  FolderGit2, 
  Info, 
  Lock,
  PlayCircle,
  Eye,
  EyeOff,
  Copy,
  Check
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ProfileManagerProps {
  onAccountChange?: () => void;
  onNavigateToUpload?: () => void;
}

export default function ProfileManager({ onAccountChange, onNavigateToUpload }: ProfileManagerProps) {
  const [accounts, setAccounts] = useState<GitHubAccount[]>([]);
  const [activeAccount, setActiveAccountState] = useState<GitHubAccount | null>(null);
  const [newToken, setNewToken] = useState('');
  const [showNewToken, setShowNewToken] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [accountToDelete, setAccountToDelete] = useState<GitHubAccount | null>(null);
  const [visibleTokens, setVisibleTokens] = useState<Record<string, boolean>>({});
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null);

  const loadData = () => {
    const list = getStoredAccounts();
    const active = getActiveAccount();
    setAccounts(list);
    setActiveAccountState(active);
    if (list.length === 0) {
      setShowAddForm(true);
    }
  };

  useEffect(() => {
    loadData();
    const handleSync = () => loadData();
    window.addEventListener('github_accounts_changed', handleSync);
    return () => window.removeEventListener('github_accounts_changed', handleSync);
  }, []);

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newToken.trim()) {
      setError('Harap masukkan Personal Access Token (PAT) Anda.');
      return;
    }

    setIsAdding(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const added = await verifyAndAddAccount(newToken.trim());
      setSuccessMsg(`Akun @${added.login} berhasil ditambahkan dan disetel sebagai akun aktif!`);
      setNewToken('');
      setShowAddForm(false);
      loadData();
      if (onAccountChange) onAccountChange();
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Gagal memverifikasi token. Pastikan token valid dan memiliki izin yang sesuai.');
    } finally {
      setIsAdding(false);
    }
  };

  const handleSwitchAccount = (id: string) => {
    setActiveAccountId(id);
    loadData();
    if (onAccountChange) onAccountChange();
  };

  const handleDeleteAccount = (acc: GitHubAccount) => {
    setAccountToDelete(acc);
  };

  const confirmDeleteAccount = () => {
    if (!accountToDelete) return;
    removeAccount(accountToDelete.id);
    setAccountToDelete(null);
    loadData();
    if (onAccountChange) onAccountChange();
  };

  const toggleTokenVisibility = (id: string) => {
    setVisibleTokens(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const handleCopyToken = (id: string, token: string) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(token);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = token;
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setCopiedTokenId(id);
      setTimeout(() => {
        setCopiedTokenId(null);
      }, 2000);
    } catch (err) {
      console.error('Failed to copy token:', err);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-3">
            <Users className="w-8 h-8 text-slate-900" />
            Kelola Profil Akun
          </h2>
          <p className="text-slate-500 mt-1 font-light">
            Hubungkan dan kelola beberapa akun GitHub menggunakan Personal Access Token (PAT).
          </p>
        </div>

        <button
          onClick={() => {
            setShowAddForm(!showAddForm);
            setError(null);
            setSuccessMsg(null);
          }}
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-full text-sm font-medium bg-slate-900 text-white hover:bg-slate-800 transition-all active:scale-95 shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 mr-2" />
          {showAddForm ? 'Tutup Form' : 'Tambah Akun'}
        </button>
      </div>

      {/* Messages */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-3 text-sm text-red-700">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <div>
            <p className="font-semibold">Gagal Menghubungkan</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-3 text-sm text-emerald-800">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
          <p>{successMsg}</p>
        </div>
      )}

      {/* Add Account Modal / Card */}
      <AnimatePresence>
        {showAddForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200/80 shadow-sm space-y-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-800">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Tambah Akun GitHub Baru</h3>
                  <p className="text-xs text-slate-500">Token disimpan secara aman hanya di browser perangkat Anda (localStorage).</p>
                </div>
              </div>

              <form onSubmit={handleAddAccount} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    Personal Access Token (PAT)
                  </label>
                  <div className="relative">
                    <input
                      type={showNewToken ? "text" : "password"}
                      value={newToken}
                      onChange={(e) => setNewToken(e.target.value)}
                      placeholder="ghp_xxxxxxxxxxxxxxxxxxxx atau github_pat_xxxx"
                      disabled={isAdding}
                      className="w-full pl-4 pr-12 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:border-slate-900 outline-none transition-all font-mono text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewToken(!showNewToken)}
                      disabled={isAdding}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors focus:outline-none"
                      title={showNewToken ? "Sembunyikan Token" : "Lihat Token"}
                      aria-label={showNewToken ? "Sembunyikan Token" : "Lihat Token"}
                    >
                      {showNewToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/60 text-xs text-slate-600 space-y-2">
                  <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" /> Izin Token yang Disarankan:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-slate-600">
                    <li><strong className="text-slate-800">repo</strong> (Full control - membuat repo, commit file, baca & edit file)</li>
                    <li><strong className="text-slate-800">delete_repo</strong> (Wajib dicentang jika ingin menghapus repository)</li>
                    <li><strong className="text-slate-800">read:user</strong> (Membaca info profil akun)</li>
                  </ul>
                  <div className="pt-1 flex items-center justify-between">
                    <a
                      href="https://github.com/settings/tokens/new?scopes=repo,delete_repo,read:user&description=Repora%20App"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-xs font-semibold text-slate-700 hover:text-slate-950 underline gap-1"
                    >
                      Buat Token Baru di GitHub (Otomatis Checklist Izin) <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href="https://youtu.be/qV4Y_Kkj-Ls?si=IJFHOhJMd53hyCXY"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center text-xs font-semibold text-red-600 hover:text-red-700 gap-1"
                    >
                      <PlayCircle className="w-3.5 h-3.5" /> Video Tutorial
                    </a>
                  </div>
                </div>

                {/* Tutorial Video Player */}
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <PlayCircle className="w-4 h-4 text-red-600" /> Tutorial Video Pembuatan PAT:
                  </p>
                  <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-inner">
                    <iframe
                      className="absolute inset-0 w-full h-full"
                      src="https://www.youtube.com/embed/qV4Y_Kkj-Ls"
                      title="Tutorial Cara Membuat Personal Access Token (PAT) GitHub"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={isAdding || !newToken.trim()}
                    className="flex-1 inline-flex items-center justify-center px-6 py-3 rounded-xl bg-slate-900 text-white font-medium hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 transition-all shadow-sm"
                  >
                    {isAdding ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Memverifikasi Akun...
                      </>
                    ) : (
                      'Simpan & Hubungkan Akun'
                    )}
                  </button>
                  {accounts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      disabled={isAdding}
                      className="px-5 py-3 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors text-sm font-medium"
                    >
                      Batal
                    </button>
                  )}
                </div>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Account List */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
          Akun Tersambung ({accounts.length})
        </h3>

        {accounts.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
            <Lock className="w-12 h-12 text-slate-300 mx-auto" />
            <h4 className="text-lg font-bold text-slate-900">Belum Ada Akun Terhubung</h4>
            <p className="text-sm text-slate-500 max-w-md mx-auto font-light">
              Silakan tambahkan Personal Access Token akun GitHub Anda untuk mulai mengunggah dan mengelola repository secara instan.
            </p>
            <button
              onClick={() => setShowAddForm(true)}
              className="inline-flex items-center px-6 py-3 rounded-full bg-slate-900 text-white font-medium text-sm hover:bg-slate-800 transition-all"
            >
              <Plus className="w-4 h-4 mr-2" />
              Masukkan Token GitHub
            </button>
          </div>
        ) : (
          <div className="grid gap-4">
            {accounts.map((acc) => {
              const isActive = activeAccount?.id === acc.id;
              return (
                <div
                  key={acc.id}
                  className={`bg-white p-5 sm:p-6 rounded-3xl border transition-all flex flex-col justify-between gap-4 ${
                    isActive
                      ? 'border-slate-900 ring-2 ring-slate-900/10 shadow-md'
                      : 'border-slate-200/80 hover:border-slate-300 hover:shadow-sm'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="relative">
                        <img
                          src={acc.avatar_url}
                          alt={acc.login}
                          className="w-14 h-14 rounded-2xl border border-slate-100 object-cover"
                        />
                        {isActive && (
                          <div
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-emerald-500 rounded-full border-2 border-white flex items-center justify-center"
                            title="Akun Aktif"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-base font-bold text-slate-900">
                            {acc.name || acc.login}
                          </h4>
                          {isActive && (
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-900 text-white">
                              Aktif
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-500 font-light">@{acc.login}</p>
                        
                        <div className="flex items-center gap-4 mt-1.5 text-xs text-slate-500">
                          <span className="flex items-center gap-1">
                            <FolderGit2 className="w-3.5 h-3.5 text-slate-400" />
                            {acc.public_repos ?? 0} Repo Publik
                          </span>
                          <a
                            href={acc.html_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 hover:text-slate-900 underline"
                          >
                            GitHub <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2.5 self-end sm:self-center">
                      {!isActive ? (
                        <button
                          onClick={() => handleSwitchAccount(acc.id)}
                          className="px-4 py-2 rounded-full border border-slate-200 text-slate-700 hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-colors text-xs font-semibold flex items-center gap-1.5"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Pilih Akun Ini
                        </button>
                      ) : (
                        onNavigateToUpload && (
                          <button
                            onClick={onNavigateToUpload}
                            className="px-4 py-2 rounded-full bg-slate-100 text-slate-800 hover:bg-slate-200 transition-colors text-xs font-semibold"
                          >
                            Gunakan Untuk Upload
                          </button>
                        )
                      )}

                      <button
                        onClick={() => handleDeleteAccount(acc)}
                        className="p-2.5 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Hapus Akun"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Token Viewer Section */}
                  <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/90 rounded-2xl p-3.5 border border-slate-200/60">
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-700 shrink-0 shadow-2xs mt-0.5 sm:mt-0">
                        <KeyRound className="w-4 h-4 text-slate-600" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            Personal Access Token
                          </span>
                          {acc.token.startsWith('ghp_') && (
                            <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 font-mono">
                              Classic (ghp_)
                            </span>
                          )}
                          {acc.token.startsWith('github_pat_') && (
                            <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 font-mono">
                              Fine-grained
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-xs text-slate-800 break-all select-all font-medium">
                          {visibleTokens[acc.id] ? (
                            <span className="text-slate-900 bg-white px-2 py-1 rounded-lg border border-slate-200 inline-block">
                              {acc.token}
                            </span>
                          ) : (
                            <span className="text-slate-500 tracking-wider">
                              {acc.token.length > 8 
                                ? `${acc.token.slice(0, 4)}••••••••••••••••••••••••••••••••${acc.token.slice(-4)}`
                                : '••••••••••••••••'
                              }
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => toggleTokenVisibility(acc.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 hover:border-slate-300 text-slate-700 text-xs font-semibold transition-all shadow-2xs active:scale-95"
                        title={visibleTokens[acc.id] ? "Sembunyikan Token" : "Lihat Token Lengkap"}
                      >
                        {visibleTokens[acc.id] ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                            <span>Sembunyikan</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5 text-slate-500" />
                            <span>Lihat Token</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopyToken(acc.id, acc.token)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all shadow-2xs active:scale-95 ${
                          copiedTokenId === acc.id
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-200 hover:bg-slate-100 hover:border-slate-300 text-slate-700'
                        }`}
                        title="Salin Token ke Clipboard"
                      >
                        {copiedTokenId === acc.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Tersalin!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-slate-500" />
                            <span>Salin</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Security & Info Note */}
      <div className="bg-slate-100/70 p-6 rounded-3xl border border-slate-200/50 flex items-start gap-3.5 text-xs text-slate-500">
        <Info className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-slate-700">Penyimpanan Aman & Terisolasi</p>
          <p className="leading-relaxed">
            Semua Personal Access Token disimpan secara lokal di browser Anda (LocalStorage) dan dikirim langsung ke API resmi GitHub melalui enkripsi HTTPS. Token tidak pernah dikirim atau disimpan di server perantara.
          </p>
        </div>
      </div>

      {/* Custom Modal Confirmation for Account Deletion */}
      <AnimatePresence>
        {accountToDelete && (
          <div 
            id="delete-account-modal-overlay"
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              id="delete-account-modal"
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-slate-200/80 space-y-5"
            >
              <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-600">
                <Trash2 className="w-6 h-6" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Hapus Akun dari Repora?
                </h3>
                <p className="text-slate-500 text-xs mt-1.5 leading-relaxed font-light">
                  Personal Access Token untuk akun <strong className="text-slate-800 font-semibold">@{accountToDelete.login}</strong> akan dihapus dari penyimpanan peramban lokal perangkat ini. Akun asli di GitHub Anda tidak akan terpengaruh.
                </p>
              </div>

              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <img
                  src={accountToDelete.avatar_url}
                  alt={accountToDelete.login}
                  className="w-9 h-9 rounded-full object-cover border border-slate-200"
                />
                <div className="overflow-hidden">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {accountToDelete.name || accountToDelete.login}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    @{accountToDelete.login}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  id="cancel-delete-account-btn"
                  onClick={() => setAccountToDelete(null)}
                  className="px-5 py-2.5 rounded-full text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  id="confirm-delete-account-btn"
                  onClick={confirmDeleteAccount}
                  className="px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-sm"
                >
                  Ya, Hapus Akun
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
