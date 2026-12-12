import React, { useState, useEffect, useRef } from 'react';
import { GitHubAccount, GitHubRepoItem, GitHubContentItem } from '../types';
import { getActiveAccount } from '../utils/githubAccounts';
import { api } from '../utils/apiClient';
import {
  prepareGitHubUploadFiles,
  uploadFilesToGitHubRepository,
  type PreparedGitHubFile,
  type GitHubUploadCheckpoint,
  type GitHubTransferProgress,
} from '../utils/githubFileTransfer';
import { 
  FolderGit2, 
  Search, 
  ExternalLink, 
  Trash2, 
  FileText, 
  Folder, 
  ArrowLeft, 
  Edit3, 
  Save, 
  Plus, 
  Loader2, 
  AlertCircle, 
  CheckCircle2, 
  Star, 
  GitFork, 
  Clock, 
  ChevronRight, 
  Eye, 
  Code, 
  RefreshCw, 
  Lock, 
  Globe,
  FileCode,
  FilePlus,
  AlertTriangle,
  Download,
  UploadCloud,
  Archive,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';


const formatRepoUploadBytes = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;

interface RepositoryUploadSession {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  path: string;
  files: PreparedGitHubFile[];
  checkpoint: GitHubUploadCheckpoint | null;
}

interface RepositoryManagerProps {
  onNavigateToProfile?: () => void;
}

export default function RepositoryManager({ onNavigateToProfile }: RepositoryManagerProps) {
  const [activeAccount, setActiveAccount] = useState<GitHubAccount | null>(null);
  const [repos, setRepos] = useState<GitHubRepoItem[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [repoError, setRepoError] = useState<string | null>(null);
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'public' | 'private'>('all');
  const [selectedRepoIds, setSelectedRepoIds] = useState<number[]>([]);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [bulkDeleteConfirmation, setBulkDeleteConfirmation] = useState('');
  const [bulkDeleteBusy, setBulkDeleteBusy] = useState(false);
  const [bulkDeleteError, setBulkDeleteError] = useState<string | null>(null);

  // Selected Repository View State
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepoItem | null>(null);
  const [currentPath, setCurrentPath] = useState('');
  const [contents, setContents] = useState<GitHubContentItem[]>([]);
  const [loadingContents, setLoadingContents] = useState(false);
  const [selectedContentPaths, setSelectedContentPaths] = useState<string[]>([]);
  const [showBulkDeleteContentModal, setShowBulkDeleteContentModal] = useState(false);
  const [bulkDeleteContentConfirmation, setBulkDeleteContentConfirmation] = useState('');
  const [bulkDeleteContentBusy, setBulkDeleteContentBusy] = useState(false);
  const [bulkDeleteContentError, setBulkDeleteContentError] = useState<string | null>(null);

  // Upload files, folders, or ZIP archives into the currently opened repository.
  const [showRepoUploadModal, setShowRepoUploadModal] = useState(false);
  const [repoUploadBusy, setRepoUploadBusy] = useState(false);
  const [repoUploadProgress, setRepoUploadProgress] = useState(0);
  const [repoUploadProgressDetail, setRepoUploadProgressDetail] = useState<GitHubTransferProgress | null>(null);
  const [repoUploadError, setRepoUploadError] = useState<string | null>(null);
  const repoUploadSessionRef = useRef<RepositoryUploadSession | null>(null);
  const repoUploadAbortRef = useRef<AbortController | null>(null);
  const repoUploadFileInputRef = useRef<HTMLInputElement>(null);
  const repoUploadFolderInputRef = useRef<HTMLInputElement>(null);
  const repoUploadZipInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (repoUploadSessionRef.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, []);


  // File Viewer / Editor State
  const [activeFile, setActiveFile] = useState<GitHubContentItem | null>(null);
  const [fileContent, setFileContent] = useState<string>('');
  const [editedContent, setEditedContent] = useState<string>('');
  const [isEditing, setIsEditing] = useState(false);
  const [commitMessage, setCommitMessage] = useState('');
  const [savingFile, setSavingFile] = useState(false);
  const [fileMsg, setFileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Create New File State
  const [showNewFileModal, setShowNewFileModal] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [newFileContent, setNewFileContent] = useState('');
  const [newFileCommitMsg, setNewFileCommitMsg] = useState('Create new file');
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [createFileError, setCreateFileError] = useState<string | null>(null);

  // Delete Repo State
  const [showDeleteRepoModal, setShowDeleteRepoModal] = useState(false);
  const [deleteConfirmationInput, setDeleteConfirmationInput] = useState('');
  const [isDeletingRepo, setIsDeletingRepo] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Rename Repo State
  const [showRenameRepoModal, setShowRenameRepoModal] = useState(false);
  const [repoToRename, setRepoToRename] = useState<GitHubRepoItem | null>(null);
  const [newRepoNameInput, setNewRepoNameInput] = useState('');
  const [newRepoDescInput, setNewRepoDescInput] = useState('');
  const [isRenamingRepo, setIsRenamingRepo] = useState(false);
  const [renameRepoError, setRenameRepoError] = useState<string | null>(null);

  // Delete File State
  const [showDeleteFileModal, setShowDeleteFileModal] = useState(false);
  const [isDeletingFile, setIsDeletingFile] = useState(false);

  // Rename File State
  const [showRenameFileModal, setShowRenameFileModal] = useState(false);
  const [fileToRename, setFileToRename] = useState<GitHubContentItem | null>(null);
  const [newFileNameInput, setNewFileNameInput] = useState('');
  const [renameFileCommitMsg, setRenameFileCommitMsg] = useState('');
  const [isRenamingFile, setIsRenamingFile] = useState(false);
  const [renameFileError, setRenameFileError] = useState<string | null>(null);

  // Download State
  const [downloadingZipRepoId, setDownloadingZipRepoId] = useState<number | null>(null);
  const [downloadingFileSha, setDownloadingFileSha] = useState<string | null>(null);

  const [globalNotice, setGlobalNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    repoUploadFolderInputRef.current?.setAttribute('webkitdirectory', 'true');
    repoUploadFolderInputRef.current?.setAttribute('directory', '');
  }, [selectedRepo]);

  useEffect(() => {
    const acc = getActiveAccount();
    setActiveAccount(acc);
    if (acc) {
      fetchRepositories(acc);
    }
  }, []);

  const fetchRepositories = async (account: GitHubAccount) => {
    setLoadingRepos(true);
    setRepoError(null);
    try {
      const data = await api.getRepos(account.token, 'all');
      setRepos(data as unknown as GitHubRepoItem[]);
    } catch (err: any) {
      console.error(err);
      setRepoError(err.message || 'Gagal memuat daftar repository.');
    } finally {
      setLoadingRepos(false);
    }
  };

  const openRepo = async (repo: GitHubRepoItem) => {
    setSelectedContentPaths([]);
    setSelectedRepo(repo);
    setCurrentPath('');
    setActiveFile(null);
    setFileMsg(null);
    setGlobalNotice(null);
    await fetchContents(repo.name, '');
  };

  const fetchContents = async (repoName: string, path: string, ownerOverride?: string) => {
    if (!activeAccount) return;
    setLoadingContents(true);
    setFileMsg(null);
    try {
      const repoOwner = ownerOverride || repos.find((repo) => repo.name === repoName)?.owner?.login || (selectedRepo?.name === repoName ? selectedRepo.owner?.login : undefined) || activeAccount.login;
      const res = await api.getContents(activeAccount.token, repoOwner, repoName, path);

      if (res.type === 'dir' && Array.isArray(res.contents)) {
        // Sort: directories first, then files alphabetically
        const sorted = (res.contents as unknown as GitHubContentItem[]).sort((a, b) => {
          if (a.type === 'dir' && b.type !== 'dir') return -1;
          if (a.type !== 'dir' && b.type === 'dir') return 1;
          return a.name.localeCompare(b.name);
        });
        setContents(sorted);
      } else {
        setContents([]);
      }
      setCurrentPath(path);
    } catch (err: any) {
      console.error(err);
      if (err.message && (err.message.includes('404') || err.message.includes('Not Found') || err.message.includes('tidak ditemukan'))) {
        if (!path) {
          // The entire repository doesn't exist on GitHub (404)
          setGlobalNotice({
            type: 'error',
            text: `Repository "${repoName}" tidak ditemukan di GitHub (404 - kemungkinan sudah dihapus). Memperbarui daftar repository...`
          });
          // Optimistically remove from list
          setRepos(prev => prev.filter(r => r.name !== repoName));
          // Clean history
          try {
            const existing = localStorage.getItem('github_up_history');
            if (existing) {
              const parsed = JSON.parse(existing);
              const updated = parsed.filter((item: any) => item.repoName !== repoName);
              localStorage.setItem('github_up_history', JSON.stringify(updated));
            }
          } catch (e) {
            console.error(e);
          }
          setSelectedRepo(null);
          setActiveFile(null);
          // Re-fetch to ensure list is synchronized
          if (activeAccount) fetchRepositories(activeAccount);
          return;
        } else {
          // Folder path not found, fallback to root
          setFileMsg({ type: 'error', text: 'Folder tidak ditemukan di GitHub (404). Kembali ke folder utama.' });
          fetchContents(repoName, '');
          return;
        }
      }
      setFileMsg({ type: 'error', text: 'Gagal membaca isi folder: ' + (err.message || 'Error') });
    } finally {
      setLoadingContents(false);
    }
  };

  const handleDirectoryClick = (dirItem: GitHubContentItem) => {
    if (!selectedRepo) return;
    setSelectedContentPaths([]);
    fetchContents(selectedRepo.name, dirItem.path);
  };

  const toggleContentSelection = (path: string) => {
    if (selectedContentPaths.includes(path)) {
      setSelectedContentPaths(current => current.filter(item => item !== path));
      return;
    }
    if (selectedContentPaths.length >= 250) {
      setFileMsg({ type: 'error', text: 'Maksimal 250 file/folder dapat dipilih sekaligus.' });
      return;
    }
    setSelectedContentPaths(current => [...current, path]);
  };

  const toggleAllCurrentContents = () => {
    const visiblePaths = contents.map(item => item.path);
    const allSelected = visiblePaths.length > 0 && visiblePaths.every(path => selectedContentPaths.includes(path));
    if (allSelected) {
      setSelectedContentPaths(current => current.filter(path => !visiblePaths.includes(path)));
      return;
    }
    const next = [...new Set([...selectedContentPaths, ...visiblePaths])];
    if (next.length > 250) {
      setFileMsg({ type: 'error', text: 'Maksimal 250 file/folder dapat dipilih sekaligus. Pilihan dibatasi ke 250 pertama.' });
    }
    setSelectedContentPaths(next.slice(0, 250));
  };

  const openBulkDeleteContent = (items: GitHubContentItem[]) => {
    setSelectedContentPaths(items.map(item => item.path));
    setBulkDeleteContentConfirmation('');
    setBulkDeleteContentError(null);
    setShowBulkDeleteContentModal(true);
  };

  const handleBulkDeleteContents = async () => {
    if (!activeAccount || !selectedRepo || selectedContentPaths.length === 0) return;
    if (bulkDeleteContentConfirmation !== `HAPUS ${selectedContentPaths.length}`) return;

    const selectedItems = contents.filter(item => selectedContentPaths.includes(item.path));
    if (selectedItems.length !== selectedContentPaths.length) {
      setBulkDeleteContentError('Ada item yang tidak lagi tampil di folder ini. Segarkan daftar file lalu pilih ulang.');
      return;
    }

    setBulkDeleteContentBusy(true);
    setBulkDeleteContentError(null);
    try {
      const result = await api.deletePaths(activeAccount.token, {
        owner: selectedRepo.owner?.login || activeAccount.login,
        repo: selectedRepo.name,
        branch: selectedRepo.default_branch || 'main',
        paths: selectedItems.map(item => ({ path: item.path, type: item.type === 'dir' ? 'dir' : 'file' })),
        message: `Delete ${selectedItems.length} item(s) via Repora`,
      });

      setShowBulkDeleteContentModal(false);
      setBulkDeleteContentConfirmation('');
      setSelectedContentPaths([]);
      setActiveFile(null);
      await fetchContents(selectedRepo.name, currentPath);
      setFileMsg({
        type: 'success',
        text: `${result.deleted} file/folder berhasil dihapus dari ${selectedRepo.name}. Folder yang dipilih ikut dihapus beserta seluruh isinya.`,
      });
    } catch (err: any) {
      console.error(err);
      setBulkDeleteContentError(err.message || 'Gagal menghapus file/folder terpilih.');
    } finally {
      setBulkDeleteContentBusy(false);
    }
  };

  const executeRepoUploadSession = async (session: RepositoryUploadSession) => {
    const controller = new AbortController();
    repoUploadAbortRef.current = controller;
    setRepoUploadBusy(true);
    setRepoUploadError(null);
    try {
      const result = await uploadFilesToGitHubRepository(
        session.token,
        session.owner,
        session.repo,
        session.branch,
        session.files,
        (percent, details) => {
          setRepoUploadProgress(percent);
          if (details) setRepoUploadProgressDetail(details);
        },
        {
          checkpoint: session.checkpoint,
          onCheckpoint: checkpoint => {
            session.checkpoint = checkpoint;
            repoUploadSessionRef.current = session;
          },
          signal: controller.signal,
        },
      );

      setSelectedContentPaths([]);
      setActiveFile(null);
      await fetchContents(session.repo, session.path);
      repoUploadSessionRef.current = null;
      setShowRepoUploadModal(false);
      setFileMsg({
        type: 'success',
        text: `${result.uploaded} file berhasil diunggah ke ${session.path || 'root repository'}. Jika path yang sama sudah ada, file lama otomatis diganti.`,
      });
    } catch (err: any) {
      console.error('Repository upload failed:', err);
      setRepoUploadError(err.message || 'Gagal mengunggah file ke repository.');
    } finally {
      if (repoUploadAbortRef.current === controller) repoUploadAbortRef.current = null;
      setRepoUploadBusy(false);
    }
  };

  const handleStopRepoUpload = () => {
    repoUploadAbortRef.current?.abort();
  };

  const handleRepoUploadSelection = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.currentTarget.files || []) as File[];
    event.currentTarget.value = '';
    if (!selectedFiles.length || !activeAccount || !selectedRepo) return;

    setRepoUploadBusy(true);
    setRepoUploadProgress(0);
    setRepoUploadProgressDetail(null);
    setRepoUploadError(null);
    try {
      const preparedFiles = await prepareGitHubUploadFiles(selectedFiles, currentPath);
      const session: RepositoryUploadSession = {
        token: activeAccount.token,
        owner: selectedRepo.owner?.login || activeAccount.login,
        repo: selectedRepo.name,
        branch: selectedRepo.default_branch || 'main',
        path: currentPath,
        files: preparedFiles,
        checkpoint: null,
      };
      repoUploadSessionRef.current = session;
      await executeRepoUploadSession(session);
    } catch (err: any) {
      console.error('Repository upload preparation failed:', err);
      setRepoUploadError(err.message || 'Gagal menyiapkan file untuk upload.');
      setRepoUploadBusy(false);
    }
  };

  const handleResumeRepoUpload = async () => {
    const session = repoUploadSessionRef.current;
    if (!session) return;
    await executeRepoUploadSession(session);
  };

  const handleBreadcrumbClick = (pathSegment: string, index: number, total: number) => {
    if (!selectedRepo) return;
    if (index === -1) {
      // Root
      setSelectedContentPaths([]);
      fetchContents(selectedRepo.name, '');
      setActiveFile(null);
      return;
    }
    const parts = currentPath.split('/');
    const targetPath = parts.slice(0, index + 1).join('/');
    setSelectedContentPaths([]);
    fetchContents(selectedRepo.name, targetPath);
    setActiveFile(null);
  };

  const openFile = async (fileItem: GitHubContentItem) => {
    if (!activeAccount || !selectedRepo) return;
    setLoadingContents(true);
    setFileMsg(null);
    setIsEditing(false);
    try {
      const res = await api.getContents(activeAccount.token, selectedRepo.owner?.login || activeAccount.login, selectedRepo.name, fileItem.path);

      if (res.type === 'file' && res.file) {
        const decoded = res.textContent || '';
        setActiveFile(res.file);
        setFileContent(decoded);
        setEditedContent(decoded);
        setCommitMessage(`Update ${res.file.name}`);
      }
    } catch (err: any) {
      console.error(err);
      if (err.message && (err.message.includes('404') || err.message.includes('tidak ditemukan'))) {
        setFileMsg({ type: 'error', text: `File "${fileItem.name}" tidak ditemukan di GitHub (404 - kemungkinan sudah dihapus). Menyinkronkan daftar file...` });
        setActiveFile(null);
        fetchContents(selectedRepo.name, currentPath);
        return;
      }
      setFileMsg({ type: 'error', text: 'Gagal membuka file: ' + (err.message || 'Error') });
    } finally {
      setLoadingContents(false);
    }
  };

  const handleSaveFileChanges = async () => {
    if (!activeAccount || !selectedRepo || !activeFile) return;
    setSavingFile(true);
    setFileMsg(null);
    try {
      const response = await api.editFile(activeAccount.token, {
        owner: selectedRepo.owner?.login || activeAccount.login,
        repo: selectedRepo.name,
        path: activeFile.path,
        message: commitMessage || `Update ${activeFile.name}`,
        content: editedContent,
        sha: activeFile.sha,
        branch: selectedRepo.default_branch || 'main',
      });

      // Update active file SHA and content
      if (response.content) {
        setActiveFile({
          ...activeFile,
          sha: response.content.sha || activeFile.sha,
        });
      }
      setFileContent(editedContent);
      setIsEditing(false);
      setFileMsg({ type: 'success', text: `Perubahan pada ${activeFile.name} berhasil disimpan dan dicommit ke GitHub!` });
      
      // Auto re-fetch directory contents so updated sizes and metadata are fresh
      await fetchContents(selectedRepo.name, currentPath);
    } catch (err: any) {
      console.error(err);
      if (err.message && err.message.includes('404')) {
        setFileMsg({ type: 'error', text: 'File atau repository tidak ditemukan di GitHub (404). Menyinkronkan...' });
        setActiveFile(null);
        await fetchContents(selectedRepo.name, currentPath);
      } else {
        setFileMsg({ type: 'error', text: 'Gagal menyimpan file: ' + (err.message || 'Error') });
      }
    } finally {
      setSavingFile(false);
    }
  };

  const handleDeleteFile = async () => {
    if (!activeAccount || !selectedRepo || !activeFile) return;
    const deletedFileName = activeFile.name;
    const deletedFilePath = activeFile.path;

    setIsDeletingFile(true);
    setFileMsg(null);
    try {
      await api.deleteFile(activeAccount.token, {
        owner: selectedRepo.owner?.login || activeAccount.login,
        repo: selectedRepo.name,
        path: deletedFilePath,
        message: `Delete ${deletedFileName}`,
        sha: activeFile.sha,
        branch: selectedRepo.default_branch || 'main',
      });

      // Optimistically remove from directory contents view immediately
      setContents(prev => prev.filter(c => c.path !== deletedFilePath));
      setActiveFile(null);
      setShowDeleteFileModal(false);
      setFileMsg({ type: 'success', text: `File "${deletedFileName}" berhasil dihapus dari GitHub!` });

      // Re-fetch directory contents from GitHub to ensure fresh state
      await fetchContents(selectedRepo.name, currentPath);
    } catch (err: any) {
      console.error(err);
      if (err.message && err.message.includes('404')) {
        // Already deleted on GitHub
        setContents(prev => prev.filter(c => c.path !== deletedFilePath));
        setActiveFile(null);
        setShowDeleteFileModal(false);
        setFileMsg({ type: 'success', text: `File "${deletedFileName}" sudah tidak ada di GitHub. Daftar file telah disinkronkan.` });
        await fetchContents(selectedRepo.name, currentPath);
      } else {
        setFileMsg({ type: 'error', text: 'Gagal menghapus file: ' + (err.message || 'Error') });
      }
    } finally {
      setIsDeletingFile(false);
    }
  };

  const handleDownloadRepoZip = async (repo: GitHubRepoItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!activeAccount) return;
    setDownloadingZipRepoId(repo.id);
    try {
      const branch = repo.default_branch || 'main';
      const downloadUrl = api.getDownloadZipUrl(activeAccount.token, repo.owner?.login || activeAccount.login, repo.name, branch);
      
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `${repo.name}-${branch}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      
      setGlobalNotice({
        type: 'success',
        text: `Memulai pengunduhan ZIP untuk repository "${repo.name}" (${branch}) via domain /api/download/zip.`
      });
    } catch (err: any) {
      console.error('Download repo zip error', err);
      setRepoError(`Gagal mendownload ZIP repository: ${err.message || 'Error'}`);
    } finally {
      setDownloadingZipRepoId(null);
    }
  };

  const handleDownloadCurrentFile = () => {
    if (!activeFile || !activeAccount || !selectedRepo) return;
    try {
      const downloadUrl = api.getDownloadFileUrl(activeAccount.token, selectedRepo.owner?.login || activeAccount.login, selectedRepo.name, activeFile.path);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = activeFile.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setFileMsg({
        type: 'success',
        text: `File "${activeFile.name}" berhasil diunduh.`
      });
    } catch (err: any) {
      console.error(err);
      setFileMsg({
        type: 'error',
        text: `Gagal mendownload file: ${err.message || 'Error'}`
      });
    }
  };

  const handleDownloadFileItem = async (item: GitHubContentItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!activeAccount || !selectedRepo) return;
    setDownloadingFileSha(item.sha || item.path);
    try {
      const downloadUrl = api.getDownloadFileUrl(activeAccount.token, selectedRepo.owner?.login || activeAccount.login, selectedRepo.name, item.path);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = item.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setFileMsg({
        type: 'success',
        text: `File "${item.name}" berhasil diunduh via /api/download/file.`
      });
    } catch (err: any) {
      console.error('Failed to download file item', err);
      setFileMsg({
        type: 'error',
        text: `Gagal mengunduh file "${item.name}": ${err.message || 'Error'}`
      });
    } finally {
      setDownloadingFileSha(null);
    }
  };

  const handleCreateNewFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount || !selectedRepo || !newFileName.trim()) return;

    setIsCreatingFile(true);
    setFileMsg(null);
    setCreateFileError(null);

    const createdName = newFileName.trim();

    try {
      const filePath = currentPath ? `${currentPath}/${createdName}` : createdName;

      await api.editFile(activeAccount.token, {
        owner: selectedRepo.owner?.login || activeAccount.login,
        repo: selectedRepo.name,
        path: filePath,
        message: newFileCommitMsg || `Create ${createdName}`,
        content: newFileContent,
        branch: selectedRepo.default_branch || 'main',
      });

      setShowNewFileModal(false);
      setNewFileName('');
      setNewFileContent('');
      setCreateFileError(null);
      setFileMsg({ type: 'success', text: `File "${createdName}" berhasil dibuat dan dicommit ke GitHub!` });
      
      // Immediately re-fetch directory contents so the new file appears
      await fetchContents(selectedRepo.name, currentPath);
    } catch (err: any) {
      console.error(err);
      setCreateFileError('Gagal membuat file: ' + (err.message || 'Error'));
    } finally {
      setIsCreatingFile(false);
    }
  };

  const handleDeleteRepository = async () => {
    if (!activeAccount || !selectedRepo) return;
    const targetRepoName = selectedRepo.name;
    const targetRepoId = selectedRepo.id;

    if (deleteConfirmationInput !== targetRepoName) {
      setDeleteError(`Nama repository tidak cocok. Ketik "${targetRepoName}" untuk konfirmasi.`);
      return;
    }

    setIsDeletingRepo(true);
    setDeleteError(null);
    try {
      await api.deleteRepo(activeAccount.token, {
        owner: selectedRepo.owner?.login || activeAccount.login,
        repo: targetRepoName,
      });

      // 1. Optimistically remove from state immediately so it vanishes without lag
      setRepos(prev => prev.filter(r => r.id !== targetRepoId));

      // 2. Also remove from local upload history if present
      try {
        const existing = localStorage.getItem('github_up_history');
        if (existing) {
          const parsed = JSON.parse(existing);
          const updated = parsed.filter((item: any) => item.repoName !== targetRepoName);
          localStorage.setItem('github_up_history', JSON.stringify(updated));
        }
      } catch (e) {
        console.error(e);
      }

      setShowDeleteRepoModal(false);
      setSelectedRepo(null);
      setActiveFile(null);
      setDeleteConfirmationInput('');
      setGlobalNotice({
        type: 'success',
        text: `Repository "${targetRepoName}" berhasil dihapus dari GitHub dan daftar repository telah disinkronkan.`
      });

      // 3. Re-fetch repositories from GitHub with a slight delay to ensure GitHub API state propagation
      setTimeout(() => {
        if (activeAccount) {
          fetchRepositories(activeAccount);
        }
      }, 750);
    } catch (err: any) {
      console.error(err);
      if (err.message && err.message.includes('404')) {
        // If it was already 404 (already deleted on GitHub), clean it up locally
        setRepos(prev => prev.filter(r => r.id !== targetRepoId));
        setShowDeleteRepoModal(false);
        setSelectedRepo(null);
        setActiveFile(null);
        setGlobalNotice({
          type: 'success',
          text: `Repository "${targetRepoName}" sudah tidak ada di GitHub (404). Daftar repository telah diperbarui.`
        });
        if (activeAccount) fetchRepositories(activeAccount);
      } else if (err.message && err.message.includes('403')) {
        setDeleteError(
          'Gagal menghapus repository. Pastikan Token GitHub Anda memiliki izin/scope "delete_repo". Periksa pengaturan token di GitHub.'
        );
      } else {
        setDeleteError('Gagal menghapus repository: ' + (err.message || 'Error'));
      }
    } finally {
      setIsDeletingRepo(false);
    }
  };

  const handleOpenRenameRepo = (repo: GitHubRepoItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setRepoToRename(repo);
    setNewRepoNameInput(repo.name);
    setNewRepoDescInput(repo.description || '');
    setRenameRepoError(null);
    setShowRenameRepoModal(true);
  };

  const handleRenameRepository = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount || !repoToRename || !newRepoNameInput.trim()) return;
    const oldName = repoToRename.name;
    const newName = newRepoNameInput.trim();

    setIsRenamingRepo(true);
    setRenameRepoError(null);

    try {
      const res = await api.renameRepo(activeAccount.token, {
        owner: repoToRename.owner?.login || activeAccount.login,
        repo: oldName,
        newName: newName,
        description: newRepoDescInput.trim(),
      });

      const updated = res.repo;

      // Update repos list
      setRepos(prev => prev.map(r => r.id === repoToRename.id ? { 
        ...r, 
        name: updated.name, 
        html_url: updated.html_url, 
        description: updated.description 
      } : r));

      // Update selectedRepo if currently opened
      if (selectedRepo && selectedRepo.id === repoToRename.id) {
        setSelectedRepo(prev => prev ? { 
          ...prev, 
          name: updated.name, 
          html_url: updated.html_url, 
          description: updated.description 
        } : null);
      }

      // Update local storage history if present
      try {
        const existing = localStorage.getItem('github_up_history');
        if (existing) {
          const parsed = JSON.parse(existing);
          const updatedHistory = parsed.map((item: any) => {
            if (item.repoName === oldName) {
              return { ...item, repoName: updated.name, htmlUrl: updated.html_url };
            }
            return item;
          });
          localStorage.setItem('github_up_history', JSON.stringify(updatedHistory));
        }
      } catch (err) {
        console.error(err);
      }

      setShowRenameRepoModal(false);
      setGlobalNotice({
        type: 'success',
        text: `Nama repository berhasil diubah dari "${oldName}" menjadi "${updated.name}".`
      });

      // Refresh repository list
      fetchRepositories(activeAccount);
    } catch (err: any) {
      console.error(err);
      setRenameRepoError(err.message || 'Gagal mengubah nama repository.');
    } finally {
      setIsRenamingRepo(false);
    }
  };

  const handleOpenRenameFile = (fileItem: GitHubContentItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setFileToRename(fileItem);
    setNewFileNameInput(fileItem.name);
    setRenameFileCommitMsg(`Rename ${fileItem.name}`);
    setRenameFileError(null);
    setShowRenameFileModal(true);
  };

  const handleRenameFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccount || !selectedRepo || !fileToRename || !newFileNameInput.trim()) return;

    const oldPath = fileToRename.path;
    const oldName = fileToRename.name;
    const newName = newFileNameInput.trim();

    // Compute new path in same directory
    const dirPrefix = currentPath ? `${currentPath}/` : '';
    const newPath = `${dirPrefix}${newName}`;

    if (oldPath === newPath) {
      setRenameFileError('Nama file baru tidak boleh sama dengan nama file lama.');
      return;
    }

    setIsRenamingFile(true);
    setRenameFileError(null);

    try {
      const res = await api.renameFile(activeAccount.token, {
        owner: selectedRepo.owner?.login || activeAccount.login,
        repo: selectedRepo.name,
        oldPath: oldPath,
        newPath: newPath,
        branch: selectedRepo.default_branch || 'main',
        message: renameFileCommitMsg.trim() || `Rename ${oldName} to ${newName}`,
      });

      setShowRenameFileModal(false);
      setFileMsg({
        type: 'success',
        text: `File "${oldName}" berhasil diubah namanya menjadi "${newName}"!`
      });

      // If the renamed file is the currently active file, update activeFile state
      if (activeFile && activeFile.path === oldPath) {
        setActiveFile(prev => prev ? {
          ...prev,
          name: newName,
          path: newPath,
          sha: res.content?.sha || prev.sha,
        } : null);
      }

      // Re-fetch directory contents
      await fetchContents(selectedRepo.name, currentPath);
    } catch (err: any) {
      console.error(err);
      setRenameFileError(err.message || 'Gagal mengubah nama file.');
    } finally {
      setIsRenamingFile(false);
    }
  };

  // Search and visibility filters for both public and private repositories.
  const filteredRepos = repos.filter((repo) => {
    const matchesVisibility = visibilityFilter === 'all' || (visibilityFilter === 'private' ? repo.private : !repo.private);
    const query = searchQuery.toLowerCase();
    return matchesVisibility && (repo.name.toLowerCase().includes(query) || (repo.description || '').toLowerCase().includes(query));
  });
  const selectedRepos = repos.filter((repo) => selectedRepoIds.includes(repo.id));
  const toggleRepoSelection = (repoId: number) => {
    if (selectedRepoIds.includes(repoId)) { setSelectedRepoIds((current) => current.filter((id) => id !== repoId)); return; }
    if (selectedRepoIds.length >= 25) { setGlobalNotice({ type: 'error', text: 'Maksimal 25 repository dapat diproses sekaligus.' }); return; }
    setSelectedRepoIds((current) => [...current, repoId]);
  };
  const toggleVisibleRepoSelection = () => {
    const visibleIds = filteredRepos.map((repo) => repo.id);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedRepoIds.includes(id));
    if (allVisibleSelected) { setSelectedRepoIds((current) => current.filter((id) => !visibleIds.includes(id))); return; }
    const nextSelection = [...new Set([...selectedRepoIds, ...visibleIds])];
    if (nextSelection.length > 25) setGlobalNotice({ type: 'error', text: 'Maksimal 25 repository dapat dipilih sekaligus. Pilihan dibatasi ke 25 pertama.' });
    setSelectedRepoIds(nextSelection.slice(0, 25));
  };

  const handleBulkDeleteRepositories = async () => {
    if (!activeAccount || selectedRepos.length === 0 || bulkDeleteConfirmation !== `HAPUS ${selectedRepos.length}`) return;
    setBulkDeleteBusy(true);
    setBulkDeleteError(null);
    try {
      const repositories = selectedRepos.map((repo) => ({ owner: repo.owner?.login || activeAccount.login, repo: repo.name }));
      const result = await api.deleteRepos(activeAccount.token, { repositories });
      const deletedKeys = new Set(result.results.filter((item) => item.success).map((item) => `${item.owner}/${item.repo}`));
      const deletedIds = selectedRepos.filter((repo) => deletedKeys.has(`${repo.owner?.login || activeAccount.login}/${repo.name}`)).map((repo) => repo.id);
      const failedRepos = selectedRepos.filter((repo) => !deletedKeys.has(`${repo.owner?.login || activeAccount.login}/${repo.name}`));
      setRepos((current) => current.filter((repo) => !deletedIds.includes(repo.id)));
      setSelectedRepoIds(failedRepos.map((repo) => repo.id));
      try {
        const existing = localStorage.getItem('github_up_history');
        if (existing) {
          const deletedNames = new Set(result.results.filter((item) => item.success).map((item) => item.repo));
          localStorage.setItem('github_up_history', JSON.stringify(JSON.parse(existing).filter((item: any) => !deletedNames.has(item.repoName))));
        }
      } catch (storageError) { console.error(storageError); }
      setBulkDeleteConfirmation('');
      setGlobalNotice({ type: result.failed ? 'error' : 'success', text: `${result.deleted} repository berhasil dihapus${result.failed ? `, ${result.failed} gagal` : ''}.` });
      if (result.failed) {
        setBulkDeleteError(result.results.filter((item) => !item.success).map((item) => `${item.owner}/${item.repo}: ${item.error}`).join(' • '));
      } else {
        setShowBulkDeleteModal(false);
        setBulkDeleteError(null);
      }
      if (activeAccount) await fetchRepositories(activeAccount);
    } catch (err: any) {
      setBulkDeleteError(err.message || 'Gagal menghapus repository terpilih.');
    } finally {
      setBulkDeleteBusy(false);
    }
  };

  // If no account is logged in
  if (!activeAccount) {
    return (
      <div className="max-w-2xl mx-auto text-center py-16 bg-white rounded-3xl border border-slate-200 shadow-sm p-8 space-y-5">
        <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-800">
          <Lock className="w-8 h-8" />
        </div>
        <h3 className="text-2xl font-bold text-slate-900">Hubungkan Akun Terlebih Dahulu</h3>
        <p className="text-slate-500 font-light text-sm max-w-md mx-auto">
          Untuk mengelola repository public maupun private (melihat file, membaca file, mengedit isi file, dan menghapus repository), silakan tambahkan Personal Access Token di tab Profil.
        </p>
        {onNavigateToProfile && (
          <button
            onClick={onNavigateToProfile}
            className="inline-flex items-center px-6 py-3 rounded-full bg-slate-900 text-white font-medium text-sm hover:bg-slate-800 transition-all shadow-md"
          >
            Buka Pengaturan Profil & Token
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* If No Repo is Selected: Show public and private repositories */}
      {!selectedRepo ? (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-6">
            <div>
              <h2 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-3">
                <FolderGit2 className="w-8 h-8 text-slate-900" />
                Kelola Repository
              </h2>
              <p className="text-slate-500 mt-1 font-light">
                Akun aktif: <strong className="text-slate-800 font-semibold">@{activeAccount.login}</strong> · {repos.length} repository
              </p>
            </div>

            <button
              onClick={() => activeAccount && fetchRepositories(activeAccount)}
              disabled={loadingRepos}
              className="inline-flex items-center justify-center px-4 py-2 rounded-full border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold self-start sm:self-auto transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingRepos ? 'animate-spin' : ''}`} />
              Segarkan
            </button>
          </div>

          {/* Search bar */}
          <div className="relative">
            <Search className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama atau deskripsi repository..."
              className="w-full pl-12 pr-4 py-3.5 bg-white border border-slate-200 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-slate-900 focus:border-slate-900 outline-none shadow-xs"
            />
          </div>

          <div className="repo-filter-row">
            <div className="repo-filter-tabs" role="group" aria-label="Filter visibility repository">
              {(['all', 'public', 'private'] as const).map((filter) => (
                <button key={filter} type="button" onClick={() => setVisibilityFilter(filter)} className={visibilityFilter === filter ? 'active' : ''}>
                  {filter === 'all' ? 'Semua' : filter === 'public' ? 'Public' : 'Private'}
                  <span>{filter === 'all' ? repos.length : repos.filter((repo) => filter === 'private' ? repo.private : !repo.private).length}</span>
                </button>
              ))}
            </div>
            <button type="button" className="repo-select-visible" onClick={toggleVisibleRepoSelection} disabled={!filteredRepos.length}>
              {filteredRepos.length > 0 && filteredRepos.every((repo) => selectedRepoIds.includes(repo.id)) ? 'Batalkan pilihan' : 'Pilih semua hasil'}
            </button>
          </div>

          {selectedRepoIds.length > 0 && (
            <div className="repo-bulk-toolbar">
              <div><strong>{selectedRepoIds.length} dipilih</strong><span>Hapus dari GitHub sekaligus · maksimal 25 per proses.</span></div>
              <div className="repo-bulk-actions">
                <button type="button" onClick={() => setSelectedRepoIds([])} className="repo-bulk-cancel">Batal pilih</button>
                <button type="button" onClick={() => { setBulkDeleteError(null); setBulkDeleteConfirmation(''); setShowBulkDeleteModal(true); }} className="repo-bulk-delete"><Trash2 size={15} /> Hapus pilihan</button>
              </div>
            </div>
          )}

          {globalNotice && (
            <div className={`p-4 rounded-2xl border flex items-start gap-3 text-sm ${
              globalNotice.type === 'success' 
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}>
              {globalNotice.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 text-amber-600 mt-0.5" />
              )}
              <div className="flex-1">
                <p className="font-semibold">{globalNotice.type === 'success' ? 'Berhasil' : 'Informasi Sinkronisasi'}</p>
                <p className="mt-0.5">{globalNotice.text}</p>
              </div>
              <button onClick={() => setGlobalNotice(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {repoError && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-3 text-sm text-red-700">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Terjadi Kesalahan</p>
                <p className="mt-0.5">{repoError}</p>
              </div>
            </div>
          )}

          {/* List of Repos */}
          {loadingRepos ? (
            <div className="py-20 text-center space-y-3 bg-white rounded-3xl border border-slate-200/70">
              <Loader2 className="w-8 h-8 animate-spin text-slate-900 mx-auto" />
              <p className="text-sm font-medium text-slate-600">Memuat repository...</p>
            </div>
          ) : filteredRepos.length === 0 ? (
            <div className="py-20 text-center bg-white rounded-3xl border border-slate-200/70 p-8 space-y-3">
              <FolderGit2 className="w-12 h-12 text-slate-300 mx-auto" />
              <h4 className="text-lg font-bold text-slate-900">
                {searchQuery ? 'Tidak ada repository yang cocok' : 'Belum Ada Repository'}
              </h4>
              <p className="text-sm text-slate-500 font-light max-w-sm mx-auto">
                {searchQuery
                  ? 'Coba gunakan kata kunci pencarian yang lain.'
                  : 'Tidak ada repository pada filter ini. Coba pilih Semua atau hubungkan akun lain.'}
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {filteredRepos.map((repo) => (
                <div
                  key={repo.id}
                  className={`repo-card bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 hover:border-slate-300 hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 group ${selectedRepoIds.includes(repo.id) ? 'selected' : ''}`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <input aria-label={`Pilih ${repo.name}`} type="checkbox" checked={selectedRepoIds.includes(repo.id)} onChange={() => toggleRepoSelection(repo.id)} className="repo-select-checkbox mt-1" />
                    <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <button
                        onClick={() => openRepo(repo)}
                        className="text-lg font-bold text-slate-900 group-hover:text-slate-700 transition-colors text-left truncate"
                      >
                        {repo.name}
                      </button>
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${repo.private ? 'bg-amber-50 text-amber-800 border border-amber-200/70' : 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'}`}>
                        {repo.private ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />} {repo.private ? 'Private' : 'Public'}
                      </span>
                    </div>

                    {repo.description && (
                      <p className="text-sm text-slate-600 font-light line-clamp-2">
                        {repo.description}
                      </p>
                    )}

                    <div className="flex items-center gap-4 text-xs text-slate-400 font-light flex-wrap">
                      {repo.language && (
                        <span className="flex items-center gap-1 font-medium text-slate-700">
                          <span className="w-2 h-2 rounded-full bg-slate-800" />
                          {repo.language}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Star className="w-3.5 h-3.5" />
                        {repo.stargazers_count || 0}
                      </span>
                      <span className="flex items-center gap-1">
                        <GitFork className="w-3.5 h-3.5" />
                        {repo.forks_count || 0}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        Diperbarui {repo.updated_at ? new Date(repo.updated_at).toLocaleDateString('id-ID') : '-'}
                      </span>
                    </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      onClick={(e) => handleOpenRenameRepo(repo, e)}
                      className="p-2.5 rounded-full border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
                      title="Ubah Nama Repository"
                      aria-label="Ubah Nama Repository"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDownloadRepoZip(repo, e)}
                      disabled={downloadingZipRepoId === repo.id}
                      className="p-2.5 rounded-full border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
                      title="Download ZIP Repository"
                      aria-label="Download ZIP Repository"
                    >
                      {downloadingZipRepoId === repo.id ? (
                        <Loader2 className="w-4 h-4 animate-spin text-slate-800" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </button>
                    <a
                      href={repo.html_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-full border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition-colors"
                      title="Buka di GitHub"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    <button
                      onClick={() => openRepo(repo)}
                      className="px-5 py-2.5 rounded-full bg-slate-900 text-white hover:bg-slate-800 transition-colors text-xs font-semibold flex items-center gap-1.5 shadow-xs"
                    >
                      Kelola File <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Selected Repo Detailed View: File Explorer & Code Editor */
        <div className="space-y-6">
          {/* Top Bar for Selected Repo */}
          <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  setSelectedRepo(null);
                  setSelectedContentPaths([]);
                  setActiveFile(null);
                  setFileMsg(null);
                }}
                className="p-2.5 rounded-full hover:bg-slate-100 text-slate-600 transition-colors"
                title="Kembali ke Daftar Repository"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-bold text-slate-900">{selectedRepo.name}</h3>
                  <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                    {selectedRepo.default_branch || 'main'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 font-light mt-0.5">
                  @{activeAccount.login}/{selectedRepo.name}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
              <button
                onClick={() => fetchContents(selectedRepo.name, currentPath)}
                disabled={loadingContents}
                className="p-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors disabled:opacity-50"
                title="Segarkan File & Folder"
              >
                <RefreshCw className={`w-4 h-4 ${loadingContents ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => handleOpenRenameRepo(selectedRepo)}
                className="px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
                title="Ubah Nama & Deskripsi Repository"
              >
                <Edit3 className="w-3.5 h-3.5 text-slate-600" /> Ubah Nama Repo
              </button>
              <button
                type="button"
                onClick={(e) => handleDownloadRepoZip(selectedRepo, e)}
                disabled={downloadingZipRepoId === selectedRepo.id}
                className="px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs disabled:opacity-50"
                title="Download Repository sebagai ZIP"
              >
                {downloadingZipRepoId === selectedRepo.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-slate-600" />
                )}
                Download ZIP
              </button>
              <button
                type="button"
                onClick={() => { setRepoUploadError(null); setRepoUploadProgress(0); setShowRepoUploadModal(true); }}
                disabled={repoUploadBusy}
                className="px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                title="Upload file, folder, atau ZIP ke repository ini"
              >
                <UploadCloud className="w-3.5 h-3.5" /> Upload File/Folder/ZIP
              </button>
              <button
                onClick={() => setShowNewFileModal(true)}
                className="px-3.5 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <FilePlus className="w-4 h-4" /> Tambah File
              </button>
              <a
                href={selectedRepo.html_url}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors"
                title="Buka di GitHub"
              >
                <ExternalLink className="w-4 h-4" />
              </a>
              <button
                onClick={() => {
                  setShowDeleteRepoModal(true);
                  setDeleteConfirmationInput('');
                  setDeleteError(null);
                }}
                className="px-3.5 py-2 rounded-full border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" /> Hapus Repo
              </button>
            </div>
          </div>

          <input
            ref={repoUploadFileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleRepoUploadSelection}
            disabled={repoUploadBusy}
          />
          <input
            ref={repoUploadFolderInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleRepoUploadSelection}
            disabled={repoUploadBusy}
          />
          <input
            ref={repoUploadZipInputRef}
            type="file"
            multiple
            accept=".zip,application/zip,application/x-zip-compressed"
            className="hidden"
            onChange={handleRepoUploadSelection}
            disabled={repoUploadBusy}
          />

          {/* Feedback messages */}
          {fileMsg && (
            <div
              className={`p-4 rounded-2xl border flex items-start gap-3 text-sm ${
                fileMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {fileMsg.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
              )}
              <p className="flex-1">{fileMsg.text}</p>
              <button onClick={() => setFileMsg(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Breadcrumbs */}
          <div className="flex items-center gap-1 text-sm bg-white px-4 py-3 rounded-2xl border border-slate-200/80 overflow-x-auto text-slate-600">
            <button
              onClick={() => handleBreadcrumbClick('', -1, 0)}
              className="font-bold text-slate-900 hover:underline shrink-0"
            >
              {selectedRepo.name}
            </button>
            {currentPath.split('/').filter(Boolean).map((part, idx, arr) => (
              <React.Fragment key={idx}>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                <button
                  onClick={() => handleBreadcrumbClick(part, idx, arr.length)}
                  className={`hover:underline shrink-0 ${
                    idx === arr.length - 1 && !activeFile ? 'font-semibold text-slate-900' : 'text-slate-500'
                  }`}
                >
                  {part}
                </button>
              </React.Fragment>
            ))}
            {activeFile && (
              <>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="font-semibold text-slate-900 shrink-0 flex items-center gap-1">
                  <FileCode className="w-4 h-4 text-slate-700" />
                  {activeFile.name}
                </span>
              </>
            )}
          </div>

          {/* File Viewer / Editor OR Directory Contents */}
          {activeFile ? (
            /* File Viewer / Editor Component */
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden space-y-0">
              {/* File Action Bar */}
              <div className="bg-slate-50/80 px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <FileCode className="w-5 h-5 text-slate-700" />
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{activeFile.name}</h4>
                    <p className="text-xs text-slate-400 font-light">
                      {(activeFile.size / 1024).toFixed(2)} KB
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!isEditing ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleOpenRenameFile(activeFile)}
                        className="px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
                        title="Ubah Nama File ini"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-slate-600" /> Ubah Nama
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadCurrentFile}
                        className="px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
                        title="Download File ini ke perangkat Anda"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-600" /> Download File
                      </button>
                      <button
                        onClick={() => setIsEditing(true)}
                        className="px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-800 transition-colors shadow-xs"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit Isi
                      </button>
                      <button
                        onClick={() => setShowDeleteFileModal(true)}
                        disabled={isDeletingFile}
                        className="p-2 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Hapus File ini"
                      >
                        {isDeletingFile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      </button>
                    </>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setIsEditing(false);
                          setEditedContent(fileContent);
                        }}
                        disabled={savingFile}
                        className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-100 transition-colors"
                      >
                        Batal
                      </button>
                      <button
                        onClick={handleSaveFileChanges}
                        disabled={savingFile}
                        className="px-5 py-2 rounded-full bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-800 transition-colors shadow-xs disabled:opacity-50"
                      >
                        {savingFile ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Menyimpan...
                          </>
                        ) : (
                          <>
                            <Save className="w-3.5 h-3.5" /> Simpan Perubahan
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Commit Message Box if Editing */}
              {isEditing && (
                <div className="p-4 bg-slate-100/60 border-b border-slate-200">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Pesan Commit
                  </label>
                  <input
                    type="text"
                    value={commitMessage}
                    onChange={(e) => setCommitMessage(e.target.value)}
                    placeholder="Tuliskan deskripsi perubahan yang Anda lakukan..."
                    className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:ring-2 focus:ring-slate-900 focus:border-slate-900 outline-none"
                  />
                </div>
              )}

              {/* Content Box */}
              <div className="p-4">
                {isEditing ? (
                  <textarea
                    value={editedContent}
                    onChange={(e) => setEditedContent(e.target.value)}
                    rows={18}
                    className="w-full font-mono text-sm p-4 bg-slate-900 text-slate-100 rounded-2xl outline-none focus:ring-2 focus:ring-slate-500 leading-relaxed resize-y border border-slate-800"
                    placeholder="Tulis kode atau teks..."
                    spellCheck={false}
                  />
                ) : (
                  <pre className="p-5 font-mono text-sm bg-slate-900 text-slate-100 rounded-2xl overflow-x-auto leading-relaxed max-h-[600px] border border-slate-800 selection:bg-slate-700">
                    <code>{fileContent || '(File kosong)'}</code>
                  </pre>
                )}
              </div>
            </div>
          ) : (
            /* Directory Explorer List */
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    aria-label="Pilih semua file dan folder di tampilan ini"
                    checked={contents.length > 0 && contents.every(item => selectedContentPaths.includes(item.path))}
                    onChange={toggleAllCurrentContents}
                    disabled={contents.length === 0 || loadingContents || bulkDeleteContentBusy}
                    className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                  />
                  <span>Nama</span>
                </div>
                <span>Ukuran</span>
              </div>

              {selectedContentPaths.length > 0 && (
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-slate-600 font-medium">
                    {selectedContentPaths.length} file/folder dipilih
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedContentPaths([])}
                      className="px-3 py-2 rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 text-xs font-semibold"
                    >
                      Batal Pilihan
                    </button>
                    <button
                      type="button"
                      onClick={() => { setBulkDeleteContentConfirmation(''); setBulkDeleteContentError(null); setShowBulkDeleteContentModal(true); }}
                      className="px-3.5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Hapus Pilihan
                    </button>
                  </div>
                </div>
              )}

              {loadingContents ? (
                <div className="py-16 text-center space-y-3">
                  <Loader2 className="w-8 h-8 animate-spin text-slate-900 mx-auto" />
                  <p className="text-sm text-slate-500">Membaca file repository...</p>
                </div>
              ) : contents.length === 0 ? (
                <div className="py-16 text-center text-slate-400 space-y-3">
                  <Folder className="w-10 h-10 mx-auto text-slate-200" />
                  <p className="text-sm">Folder ini kosong atau belum memiliki file.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {contents.map((item) => (
                    <div
                      key={item.sha || item.path}
                      onClick={() => {
                        if (item.type === 'dir') {
                          handleDirectoryClick(item);
                        } else {
                          openFile(item);
                        }
                      }}
                      className="px-6 py-3.5 flex items-center justify-between hover:bg-slate-50/80 cursor-pointer transition-colors group"
                    >
                      <div className="flex items-center gap-3 truncate">
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${item.name}`}
                          checked={selectedContentPaths.includes(item.path)}
                          onClick={(event) => event.stopPropagation()}
                          onChange={() => toggleContentSelection(item.path)}
                          className="w-4 h-4 shrink-0 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                        />
                        {item.type === 'dir' ? (
                          <Folder className="w-5 h-5 text-amber-500 shrink-0 group-hover:scale-110 transition-transform" />
                        ) : (
                          <FileText className="w-5 h-5 text-slate-400 shrink-0 group-hover:text-slate-700 transition-colors" />
                        )}
                        <span className={`text-sm truncate ${item.type === 'dir' ? 'font-semibold text-slate-900' : 'text-slate-700 font-light'}`}>
                          {item.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs text-slate-400 font-mono mr-1">
                          {item.type === 'dir' ? 'Folder' : `${(item.size / 1024).toFixed(1)} KB`}
                        </span>
                        {item.type === 'file' && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => handleOpenRenameFile(item, e)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 transition-colors opacity-70 group-hover:opacity-100"
                              title={`Ubah Nama "${item.name}"`}
                              aria-label={`Ubah Nama "${item.name}"`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDownloadFileItem(item, e)}
                              disabled={downloadingFileSha === (item.sha || item.path)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 transition-colors opacity-70 group-hover:opacity-100 disabled:opacity-50"
                              title={`Download "${item.name}"`}
                              aria-label={`Download "${item.name}"`}
                            >
                              {downloadingFileSha === (item.sha || item.path) ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-700" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={(event) => { event.stopPropagation(); openBulkDeleteContent([item]); }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors opacity-70 group-hover:opacity-100"
                          title={`Hapus ${item.type === 'dir' ? 'folder' : 'file'} "${item.name}"`}
                          aria-label={`Hapus ${item.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal Upload File / Folder / ZIP into the selected repository */}
      <AnimatePresence>
        {showRepoUploadModal && selectedRepo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5"
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <UploadCloud className="w-5 h-5" /> Upload ke Repository
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {selectedRepo.name} · {currentPath || 'Root repository'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRepoUploadModal(false)}
                  disabled={repoUploadBusy}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-700 disabled:opacity-40"
                  aria-label="Tutup upload"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-1">
                <p className="text-sm font-semibold text-slate-800">Upload langsung ke branch {selectedRepo.default_branch || 'main'}</p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Jika file dengan path dan nama yang sama sudah ada, Repora akan menggantinya. File lain tetap dipertahankan. Struktur folder dari pilihan folder atau ZIP juga akan dijaga.
                </p>
              </div>

              {repoUploadError && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="break-words">{repoUploadError}</p>
                </div>
              )}

              {!repoUploadBusy ? (
                repoUploadSessionRef.current ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3">
                    <div className="text-sm font-semibold text-amber-900">Sesi upload dapat dilanjutkan</div>
                    <p className="text-xs leading-relaxed text-amber-800">
                      Tujuan: <strong>{repoUploadSessionRef.current.repo}</strong> · {repoUploadSessionRef.current.path || 'Root'}<br />
                      {repoUploadSessionRef.current.checkpoint?.nextFileIndex || 0} file sudah memiliki Blob SHA di GitHub. Lanjutkan untuk mengirim sisanya tanpa mengulang file yang sudah selesai.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <button type="button" onClick={handleResumeRepoUpload} className="flex-1 px-4 py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800">
                        Lanjutkan Upload
                      </button>
                      <button type="button" onClick={() => { repoUploadSessionRef.current = null; setRepoUploadError(null); }} className="px-4 py-3 rounded-xl border border-amber-300 text-amber-900 text-sm font-semibold hover:bg-amber-100">
                        Buang Sesi
                      </button>
                    </div>
                    <p className="text-[11px] text-amber-800">Buang sesi tidak menghapus file atau commit yang sudah ada di GitHub.</p>
                  </div>
                ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => repoUploadFileInputRef.current?.click()}
                    className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 p-5 hover:border-slate-500 hover:bg-slate-50 transition-colors"
                  >
                    <FileText className="w-6 h-6 text-slate-700" />
                    <span className="text-sm font-semibold text-slate-800">Pilih File</span>
                    <span className="text-[11px] text-slate-400">Satu atau banyak</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => repoUploadFolderInputRef.current?.click()}
                    className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 p-5 hover:border-slate-500 hover:bg-slate-50 transition-colors"
                  >
                    <Folder className="w-6 h-6 text-amber-500" />
                    <span className="text-sm font-semibold text-slate-800">Pilih Folder</span>
                    <span className="text-[11px] text-slate-400">Dengan subfolder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => repoUploadZipInputRef.current?.click()}
                    className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 p-5 hover:border-slate-500 hover:bg-slate-50 transition-colors"
                  >
                    <Archive className="w-6 h-6 text-slate-700" />
                    <span className="text-sm font-semibold text-slate-800">Pilih ZIP</span>
                    <span className="text-[11px] text-slate-400">Diekstrak otomatis</span>
                  </button>
                </div>
                )
              ) : (
                <div className="rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-2 font-semibold text-slate-800">
                      <Loader2 className="w-4 h-4 animate-spin" /> Mengunggah ke GitHub...
                    </div>
                    <span className="font-mono text-xs text-slate-500">{repoUploadProgress}%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <motion.div
                      className="h-full rounded-full bg-slate-900"
                      animate={{ width: `${repoUploadProgress}%` }}
                      transition={{ ease: 'linear' }}
                    />
                  </div>
                  {repoUploadProgressDetail && (
                    <div className="space-y-1 text-xs text-slate-500">
                      <p>{repoUploadProgressDetail.message}</p>
                      <p className="font-mono">{repoUploadProgressDetail.completedFiles}/{repoUploadProgressDetail.totalFiles} file · {formatRepoUploadBytes(repoUploadProgressDetail.uploadedBytes)} / {formatRepoUploadBytes(repoUploadProgressDetail.totalBytes)}</p>
                      {repoUploadProgressDetail.currentFile && <p className="break-all">File aktif: {repoUploadProgressDetail.currentFile}</p>}
                      {repoUploadProgressDetail.retryAttempt && <p className="text-amber-700">Percobaan ulang {repoUploadProgressDetail.retryAttempt}/4</p>}
                    </div>
                  )}
                  <p className="text-xs text-slate-500">Jaga halaman tetap terbuka sampai proses selesai. Jika koneksi gagal, sesi dapat dilanjutkan.</p>
                  <button type="button" onClick={handleStopRepoUpload} className="text-xs font-semibold text-slate-500 hover:text-red-600">Jeda upload</button>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-[11px] text-slate-400">Batas Repora: 25 MB/file · 100 MB total · 250 file · ZIP 75 MB.</p>
                <button
                  type="button"
                  onClick={() => setShowRepoUploadModal(false)}
                  disabled={repoUploadBusy}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-semibold disabled:opacity-40"
                >
                  Batal
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Confirmation for deleting selected files and folders */}
      <AnimatePresence>
        {showBulkDeleteContentModal && selectedRepo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-red-200 space-y-5"
            >
              <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="text-center space-y-2">
                <h3 className="text-xl font-bold text-slate-900">Hapus {selectedContentPaths.length} file/folder?</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Penghapusan akan dicommit ke branch <strong>{selectedRepo.default_branch || 'main'}</strong>. Folder yang dipilih akan dihapus beserta seluruh file dan subfolder di dalamnya. Tindakan ini tidak dapat dibatalkan dari Repora.
                </p>
              </div>

              <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                {contents.filter(item => selectedContentPaths.includes(item.path)).map(item => (
                  <div key={item.path} className="px-3.5 py-2.5 flex items-center gap-2 text-xs">
                    {item.type === 'dir' ? <Folder className="w-4 h-4 text-amber-500 shrink-0" /> : <FileText className="w-4 h-4 text-slate-400 shrink-0" />}
                    <span className="font-mono text-slate-700 truncate flex-1">{item.path}</span>
                    <span className="text-[10px] uppercase text-slate-400">{item.type === 'dir' ? 'Folder' : 'File'}</span>
                  </div>
                ))}
              </div>

              {bulkDeleteContentError && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>{bulkDeleteContentError}</p>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Ketik <code className="px-1.5 py-0.5 rounded bg-slate-100 text-red-600">HAPUS {selectedContentPaths.length}</code> untuk konfirmasi:
                </label>
                <input
                  type="text"
                  value={bulkDeleteContentConfirmation}
                  onChange={event => setBulkDeleteContentConfirmation(event.target.value)}
                  placeholder={`HAPUS ${selectedContentPaths.length}`}
                  disabled={bulkDeleteContentBusy}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:ring-2 focus:ring-red-600 outline-none text-sm font-mono"
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleBulkDeleteContents}
                  disabled={bulkDeleteContentBusy || bulkDeleteContentConfirmation !== `HAPUS ${selectedContentPaths.length}`}
                  className="flex-1 px-4 py-3 rounded-xl bg-red-600 text-white font-semibold text-sm hover:bg-red-700 disabled:opacity-40 flex items-center justify-center gap-2"
                >
                  {bulkDeleteContentBusy ? <><Loader2 className="w-4 h-4 animate-spin" /> Menghapus...</> : <><Trash2 className="w-4 h-4" /> Hapus Permanen</>}
                </button>
                <button
                  type="button"
                  onClick={() => setShowBulkDeleteContentModal(false)}
                  disabled={bulkDeleteContentBusy}
                  className="px-5 py-3 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-semibold disabled:opacity-40"
                >
                  Batal
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Create New File */}
      <AnimatePresence>
        {showNewFileModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <FilePlus className="w-5 h-5 text-slate-900" /> Buat File Baru
                </h3>
                <button
                  onClick={() => setShowNewFileModal(false)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateNewFile} className="space-y-4">
                {createFileError && (
                  <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <p>{createFileError}</p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama File (misal: README.md, index.js, style.css)
                  </label>
                  <input
                    type="text"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="nama-file.ext"
                    required
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 outline-none text-sm"
                  />
                  {currentPath && (
                    <p className="text-xs text-slate-400 mt-1">
                      Akan dibuat di folder: <code className="text-slate-600">{currentPath}/</code>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Konten File
                  </label>
                  <textarea
                    value={newFileContent}
                    onChange={(e) => setNewFileContent(e.target.value)}
                    rows={6}
                    placeholder="Tulis isi file baru di sini..."
                    className="w-full px-4 py-3 font-mono text-xs bg-slate-900 text-slate-100 rounded-xl outline-none focus:ring-2 focus:ring-slate-500 leading-relaxed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Pesan Commit
                  </label>
                  <input
                    type="text"
                    value={newFileCommitMsg}
                    onChange={(e) => setNewFileCommitMsg(e.target.value)}
                    placeholder="Create new file"
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 outline-none text-sm"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={isCreatingFile || !newFileName.trim()}
                    className="flex-1 px-5 py-3 rounded-xl bg-slate-900 text-white font-semibold text-sm hover:bg-slate-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                  >
                    {isCreatingFile ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Membuat File...
                      </>
                    ) : (
                      'Simpan & Commit File'
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewFileModal(false);
                      setCreateFileError(null);
                    }}
                    disabled={isCreatingFile}
                    className="px-5 py-3 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium text-sm transition-colors"
                  >
                    Batal
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal for batch repository deletion */}
      <AnimatePresence>
        {showBulkDeleteModal && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm">
            <motion.div initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }} className="bulk-delete-modal w-full max-w-lg rounded-3xl border p-6 sm:p-7 space-y-5 shadow-2xl">
              <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-600"><Trash2 className="w-6 h-6" /></div>
              <div>
                <h3 className="text-xl font-bold text-slate-900">Hapus {selectedRepos.length} repository sekaligus?</h3>
                <p className="text-sm text-slate-500 mt-1">Tindakan ini permanen. Repository berikut akan dihapus dari GitHub, bukan hanya dari daftar Repora.</p>
              </div>
              <div className="bulk-delete-list">{selectedRepos.map((repo) => <div key={repo.id}><span>{repo.owner?.login || activeAccount?.login}/{repo.name}</span><small>{repo.private ? 'Private' : 'Public'}</small></div>)}</div>
              {bulkDeleteError && <p className="text-sm text-red-600 bg-red-50 rounded-xl p-3">{bulkDeleteError}</p>}
              <label className="block text-xs font-semibold text-slate-600">Ketik <code>HAPUS {selectedRepos.length}</code> untuk mengonfirmasi
                <input value={bulkDeleteConfirmation} onChange={(event) => setBulkDeleteConfirmation(event.target.value)} placeholder={`HAPUS ${selectedRepos.length}`} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-red-500" />
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setShowBulkDeleteModal(false); setBulkDeleteConfirmation(''); }} disabled={bulkDeleteBusy} className="px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-200 text-slate-700">Batal</button>
                <button type="button" onClick={handleBulkDeleteRepositories} disabled={bulkDeleteBusy || bulkDeleteConfirmation !== `HAPUS ${selectedRepos.length}`} className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-red-600 text-white disabled:opacity-40 flex items-center gap-2">{bulkDeleteBusy ? <><Loader2 size={15} className="animate-spin" /> Menghapus...</> : <><Trash2 size={15} /> Hapus {selectedRepos.length} repository</>}</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Delete File */}
      <AnimatePresence>
        {showDeleteFileModal && activeFile && selectedRepo && (
          <div 
            id="delete-file-modal-overlay"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          >
            <motion.div
              id="delete-file-modal"
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-200/80 space-y-5"
            >
              <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center text-red-600">
                <Trash2 className="w-6 h-6" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Hapus File dari Repository?
                </h3>
                <p className="text-slate-500 text-xs mt-1.5 leading-relaxed font-light">
                  File ini akan dihapus secara permanen dari repository <strong className="text-slate-800 font-semibold">{selectedRepo.name}</strong> dan langsung dicommit ke branch utama.
                </p>
              </div>

              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <FileCode className="w-6 h-6 text-slate-700 shrink-0" />
                <div className="overflow-hidden">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {activeFile.name}
                  </p>
                  <p className="text-[11px] text-slate-400 font-mono truncate">
                    {activeFile.path}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  id="cancel-delete-file-btn"
                  onClick={() => setShowDeleteFileModal(false)}
                  disabled={isDeletingFile}
                  className="px-5 py-2.5 rounded-full text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  id="confirm-delete-file-btn"
                  onClick={handleDeleteFile}
                  disabled={isDeletingFile}
                  className="px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-sm flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isDeletingFile ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Menghapus...
                    </>
                  ) : (
                    'Ya, Hapus File'
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Rename Repository */}
      <AnimatePresence>
        {showRenameRepoModal && repoToRename && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-slate-700" /> Ubah Nama Repository
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRenameRepoModal(false)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleRenameRepository} className="space-y-4">
                {renameRepoError && (
                  <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <p>{renameRepoError}</p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Repository Saat Ini
                  </label>
                  <div className="px-4 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 font-mono text-sm">
                    {repoToRename.name}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Repository Baru
                  </label>
                  <input
                    type="text"
                    value={newRepoNameInput}
                    onChange={(e) => setNewRepoNameInput(e.target.value)}
                    placeholder="nama-repo-baru"
                    required
                    disabled={isRenamingRepo}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 outline-none text-sm font-mono"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Hanya gunakan huruf, angka, tanda minus (-), titik (.), atau garis bawah (_).
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Deskripsi Repository (Opsional)
                  </label>
                  <input
                    type="text"
                    value={newRepoDescInput}
                    onChange={(e) => setNewRepoDescInput(e.target.value)}
                    placeholder="Deskripsi singkat..."
                    disabled={isRenamingRepo}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 outline-none text-sm"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={isRenamingRepo || !newRepoNameInput.trim() || newRepoNameInput.trim() === repoToRename.name}
                    className="flex-1 px-5 py-3 rounded-xl bg-slate-900 text-white font-semibold text-sm hover:bg-slate-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                  >
                    {isRenamingRepo ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Mengubah Nama...
                      </>
                    ) : (
                      'Simpan Nama Baru'
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRenameRepoModal(false)}
                    disabled={isRenamingRepo}
                    className="px-5 py-3 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium text-sm transition-colors"
                  >
                    Batal
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Rename File */}
      <AnimatePresence>
        {showRenameFileModal && fileToRename && selectedRepo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-slate-700" /> Ubah Nama File
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRenameFileModal(false)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleRenameFile} className="space-y-4">
                {renameFileError && (
                  <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <p>{renameFileError}</p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama File Saat Ini
                  </label>
                  <div className="px-4 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 font-mono text-sm">
                    {fileToRename.name}
                  </div>
                  {currentPath && (
                    <p className="text-xs text-slate-400 mt-1">
                      Lokasi folder: <code className="text-slate-600">{currentPath}/</code>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama File Baru
                  </label>
                  <input
                    type="text"
                    value={newFileNameInput}
                    onChange={(e) => setNewFileNameInput(e.target.value)}
                    placeholder="nama-file-baru.ext"
                    required
                    disabled={isRenamingFile}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 outline-none text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Pesan Commit (Opsional)
                  </label>
                  <input
                    type="text"
                    value={renameFileCommitMsg}
                    onChange={(e) => setRenameFileCommitMsg(e.target.value)}
                    placeholder={`Rename ${fileToRename.name}`}
                    disabled={isRenamingFile}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:ring-2 focus:ring-slate-900 outline-none text-sm"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={isRenamingFile || !newFileNameInput.trim() || newFileNameInput.trim() === fileToRename.name}
                    className="flex-1 px-5 py-3 rounded-xl bg-slate-900 text-white font-semibold text-sm hover:bg-slate-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                  >
                    {isRenamingFile ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Mengubah Nama...
                      </>
                    ) : (
                      'Simpan & Rename File'
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRenameFileModal(false)}
                    disabled={isRenamingFile}
                    className="px-5 py-3 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium text-sm transition-colors"
                  >
                    Batal
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Delete Repository */}
      <AnimatePresence>
        {showDeleteRepoModal && selectedRepo && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-red-200 space-y-6"
            >
              <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>

              <div className="text-center space-y-2">
                <h3 className="text-xl font-bold text-slate-900">Hapus Repository Ini?</h3>
                <p className="text-xs text-slate-500 font-light leading-relaxed">
                  Tindakan ini tidak dapat dibatalkan. Repository <strong className="text-slate-800">{selectedRepo.name}</strong> dan semua file di dalamnya akan dihapus secara permanen dari akun GitHub Anda.
                </p>
              </div>

              {deleteError && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <p>{deleteError}</p>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Ketik <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-red-600 font-bold">{selectedRepo.name}</span> untuk konfirmasi:
                </label>
                <input
                  type="text"
                  value={deleteConfirmationInput}
                  onChange={(e) => setDeleteConfirmationInput(e.target.value)}
                  placeholder={selectedRepo.name}
                  disabled={isDeletingRepo}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:ring-2 focus:ring-red-600 outline-none text-sm font-mono"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleDeleteRepository}
                  disabled={isDeletingRepo || deleteConfirmationInput !== selectedRepo.name}
                  className="flex-1 px-5 py-3 rounded-xl bg-red-600 text-white font-semibold text-sm hover:bg-red-700 disabled:bg-red-200 disabled:text-red-400 transition-colors flex items-center justify-center gap-2"
                >
                  {isDeletingRepo ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Menghapus...
                    </>
                  ) : (
                    'Ya, Hapus Permanen'
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteRepoModal(false)}
                  disabled={isDeletingRepo}
                  className="px-5 py-3 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium text-sm transition-colors"
                >
                  Batal
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
