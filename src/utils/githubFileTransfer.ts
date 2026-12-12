import JSZip from 'jszip';

export interface PreparedGitHubFile {
  path: string;
  size: number;
  loadBytes: () => Promise<Uint8Array>;
}

export interface GitHubUploadResult {
  uploaded: number;
}

export interface GitHubTransferProgress {
  stage: 'initializing' | 'uploading' | 'building_tree' | 'committing' | 'publishing' | 'done';
  completedFiles: number;
  totalFiles: number;
  currentFile?: string;
  uploadedBytes: number;
  totalBytes: number;
  retryAttempt?: number;
  message: string;
}

export interface GitHubUploadCheckpoint {
  version: 1;
  owner: string;
  repo: string;
  branch: string;
  phase: 'initializing' | 'blobs' | 'tree' | 'commit' | 'ref' | 'done';
  initialCommitSha: string | null;
  baseTreeSha: string | null;
  blobItems: Array<{ path: string; mode: '100644'; type: 'blob'; sha: string }>;
  nextFileIndex: number;
  uploadedBytes: number;
  treeSha: string | null;
  treeChunkIndex: number;
  commitSha: string | null;
  lastBlobRequestAt: number;
}

export interface GitHubUploadOptions {
  checkpoint?: GitHubUploadCheckpoint | null;
  onCheckpoint?: (checkpoint: GitHubUploadCheckpoint) => void;
  signal?: AbortSignal;
  waitForBranch?: boolean;
}

const MAX_SINGLE_FILE_BYTES = 25 * 1024 * 1024;
const MAX_TOTAL_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_ZIP_ARCHIVE_BYTES = 75 * 1024 * 1024;
const MAX_UPLOAD_FILES = 250;
const MAX_ZIP_EXPANSION_RATIO = 200;
const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_API_VERSION = '2022-11-28';
const REQUEST_TIMEOUT_MS = 65_000;
const MAX_REQUEST_RETRIES = 4;
const MIN_BLOB_INTERVAL_MS = 1_100;
const TREE_CHUNK_SIZE = 100;

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal?.aborted) {
    reject(new Error('Upload dihentikan. Progres file yang sudah berhasil tetap tersimpan di sesi ini.'));
    return;
  }
  const timer = setTimeout(() => {
    signal?.removeEventListener('abort', onAbort);
    resolve();
  }, ms);
  const onAbort = () => {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    reject(new Error('Upload dihentikan. Progres file yang sudah berhasil tetap tersimpan di sesi ini.'));
  };
  signal?.addEventListener('abort', onAbort, { once: true });
});

const normalizeGitPath = (input: string): string => {
  const slashed = input.replace(/\\/g, '/');
  if (!slashed || slashed.startsWith('/') || /^[a-zA-Z]:/.test(slashed) || slashed.includes('\0')) {
    throw new Error(`Jalur file tidak aman: ${input}`);
  }
  const segments = slashed.split('/').filter(segment => Boolean(segment) && segment !== '.');
  if (!segments.length || segments.some(segment => segment === '..')) {
    throw new Error(`Jalur file tidak valid: ${input}`);
  }
  return segments.join('/');
};

const isZipFile = (file: File) =>
  file.name.toLowerCase().endsWith('.zip') ||
  file.type === 'application/zip' ||
  file.type === 'application/x-zip-compressed';

const bytesToBase64 = (bytes: Uint8Array): string => {
  // Chunk conversion to avoid argument/stack limits on mobile browsers.
  const chunkSize = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  return btoa(binary);
};

const parseRetryAfter = (value: string | null): number | null => {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1_000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
};

class GitHubRequestError extends Error {
  status?: number;
  requestId?: string;
  retryAfterMs?: number;
  code?: string;
  constructor(message: string, details: { status?: number; requestId?: string; retryAfterMs?: number; code?: string } = {}) {
    super(message);
    this.name = 'GitHubRequestError';
    Object.assign(this, details);
  }
}

const isRetryableStatus = (status: number) =>
  [408, 425, 429, 500, 502, 503, 504].includes(status);

async function githubRequest<T>(
  token: string,
  endpoint: string,
  method: 'GET' | 'POST' | 'PATCH',
  body?: unknown,
  signal?: AbortSignal,
  onRetry?: (attempt: number, message: string) => void,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_REQUEST_RETRIES; attempt++) {
    if (signal?.aborted) {
      throw new GitHubRequestError('Upload dihentikan. Progres yang sudah selesai dapat dilanjutkan.', { code: 'ABORTED' });
    }

    const controller = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);
    const relayAbort = () => controller.abort();
    signal?.addEventListener('abort', relayAbort, { once: true });

    try {
      const response = await fetch(`${GITHUB_API_BASE}${endpoint}`, {
        method,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': GITHUB_API_VERSION,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      });

      const raw = await response.text();
      let data: any = {};
      try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw }; }

      if (!response.ok) {
        const requestId = response.headers.get('x-github-request-id') || undefined;
        const retryAfterMs = parseRetryAfter(response.headers.get('retry-after'));
        const resetSeconds = Number(response.headers.get('x-ratelimit-reset'));
        const resetWaitMs = Number.isFinite(resetSeconds) && resetSeconds > 0
          ? Math.max(0, resetSeconds * 1_000 - Date.now())
          : null;
        const rateLimited = response.status === 429 || (response.status === 403 && (
          response.headers.get('x-ratelimit-remaining') === '0' ||
          /secondary rate limit|abuse detection|rate limit exceeded/i.test(data.message || '')
        ));

        let message = data.message || `GitHub API gagal (HTTP ${response.status}).`;
        if (rateLimited) {
          const wait = retryAfterMs ?? resetWaitMs;
          message = `${message} GitHub sedang membatasi request${wait !== null ? `; perkiraan pulih ${Math.ceil(wait / 1_000)} detik lagi` : ''}.`;
        } else if (response.status === 401) {
          message = `Token GitHub ditolak atau sudah tidak valid. Hubungkan ulang akun GitHub. Detail: ${message}`;
        } else if (response.status === 403) {
          message = `GitHub menolak izin token untuk operasi ini. Periksa akses repository dan izin Contents: Read and write pada fine-grained token. Detail: ${message}`;
        } else if (response.status === 404) {
          message = `Repository, branch, atau resource GitHub tidak ditemukan atau tidak dapat diakses. Detail: ${message}`;
        }

        const error = new GitHubRequestError(message, {
          status: response.status,
          requestId,
          retryAfterMs: rateLimited ? (retryAfterMs ?? resetWaitMs ?? 60_000) : retryAfterMs ?? undefined,
          code: rateLimited ? 'RATE_LIMIT' : `HTTP_${response.status}`,
        });

        // GitHub secondary limits can use 403; retry only when a short, explicit wait is available.
        const canRetryRateLimit = rateLimited && attempt < MAX_REQUEST_RETRIES &&
          (error.retryAfterMs ?? 60_000) <= 45_000;
        if ((isRetryableStatus(response.status) || canRetryRateLimit) && attempt < MAX_REQUEST_RETRIES) {
          const delay = rateLimited
            ? Math.max(error.retryAfterMs ?? 1_000, 1_000)
            : Math.max(retryAfterMs ?? 0, Math.min(8_000, 900 * (2 ** attempt)));
          onRetry?.(attempt + 1, `HTTP ${response.status}; mencoba lagi dalam ${Math.ceil(delay / 1_000)} detik.`);
          await sleep(delay, signal);
          continue;
        }

        if (rateLimited && (error.retryAfterMs ?? 0) > 45_000) {
          error.message += ' Repora tidak akan menunggu terlalu lama otomatis. Coba lanjutkan kembali setelah batas pulih.';
        }
        if (requestId) error.message += ` (Request ID: ${requestId})`;
        throw error;
      }

      return data as T;
    } catch (error: any) {
      if (signal?.aborted) {
        throw new GitHubRequestError('Upload dihentikan. Progres file yang sudah berhasil tetap tersimpan di sesi ini.', { code: 'ABORTED' });
      }
      if (error instanceof GitHubRequestError) throw error;

      const isTimeout = timedOut;
      const isNetworkError = error instanceof TypeError || isTimeout || error?.name === 'AbortError';
      lastError = error;
      if (isNetworkError && attempt < MAX_REQUEST_RETRIES) {
        const delay = Math.min(8_000, 1_000 * (2 ** attempt));
        const reason = isTimeout ? 'Request melewati batas waktu 65 detik' : 'Koneksi ke GitHub terputus';
        onRetry?.(attempt + 1, `${reason}; mencoba lagi dalam ${Math.ceil(delay / 1_000)} detik.`);
        await sleep(delay, signal);
        continue;
      }

      if (isNetworkError) {
        const reason = isTimeout ? 'GitHub tidak merespons dalam 65 detik.' : 'Tidak dapat terhubung ke GitHub API (fetch failed).';
        throw new GitHubRequestError(`${reason} Periksa koneksi internet, DNS, atau pemblokir request lalu pilih Lanjutkan Upload.`, {
          code: isTimeout ? 'TIMEOUT' : 'NETWORK_ERROR',
        });
      }
      throw error;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', relayAbort);
    }
  }

  throw lastError instanceof Error ? lastError : new GitHubRequestError('Request GitHub gagal setelah beberapa percobaan.');
}

function reportProgress(
  callback: ((percent: number, details?: GitHubTransferProgress) => void) | undefined,
  percent: number,
  details: GitHubTransferProgress,
) {
  callback?.(Math.max(0, Math.min(100, Math.round(percent))), details);
}

function calculateUploadPercent(uploadedBytes: number, totalBytes: number, completed: number, total: number) {
  const ratio = totalBytes > 0 ? uploadedBytes / totalBytes : completed / Math.max(total, 1);
  return 10 + Math.round(Math.max(0, Math.min(1, ratio)) * 75);
}

export async function prepareGitHubUploadFiles(
  files: File[],
  targetDirectory = '',
): Promise<PreparedGitHubFile[]> {
  const prepared: PreparedGitHubFile[] = [];
  const basePath = targetDirectory ? normalizeGitPath(targetDirectory) : '';

  for (const file of files) {
    if (isZipFile(file) && !file.webkitRelativePath) {
      if (file.size > MAX_ZIP_ARCHIVE_BYTES) {
        throw new Error(`Arsip ZIP "${file.name}" terlalu besar. Batas ZIP terkompresi Repora adalah 75 MB.`);
      }

      const zip = await JSZip.loadAsync(file);
      const zipEntries = (Object.entries(zip.files) as Array<[string, any]>).filter(([, entry]) => !entry.dir);
      if (zipEntries.length > MAX_UPLOAD_FILES) {
        throw new Error(`ZIP berisi lebih dari ${MAX_UPLOAD_FILES} file. Pecah arsip menjadi beberapa bagian sebelum upload.`);
      }

      let mapped = zipEntries.map(([rawPath, entry]) => {
        const originalPath = (entry as any).unsafeOriginalName || rawPath;
        const normalized = normalizeGitPath(originalPath);
        const path = basePath ? `${basePath}/${normalized}` : normalized;
        const permissions = entry.unixPermissions;
        const unixMode = typeof permissions === 'number'
          ? permissions
          : (typeof permissions === 'string' ? parseInt(permissions, 8) : 0);
        if ((unixMode & 0xF000) === 0xA000) {
          throw new Error(`File symlink "${path}" di dalam ZIP tidak didukung demi keamanan.`);
        }
        const internal = entry._data || {};
        const uncompressedSize = Number(internal.uncompressedSize);
        const compressedSize = Number(internal.compressedSize);
        if (!Number.isFinite(uncompressedSize) || uncompressedSize < 0) {
          throw new Error(`Tidak dapat memeriksa ukuran file "${path}" di dalam ZIP. Arsip tidak diproses demi keamanan.`);
        }
        if (compressedSize > 0 && uncompressedSize / compressedSize > MAX_ZIP_EXPANSION_RATIO) {
          throw new Error(`Isi ZIP "${path}" memiliki rasio kompresi terlalu tinggi dan ditolak demi keamanan.`);
        }
        return {
          path,
          size: uncompressedSize,
          loadBytes: () => entry.async('uint8array'),
        } as PreparedGitHubFile;
      });

      // Strip one common wrapper directory without flattening paths that include root files.
      if (mapped.length > 0) {
        const firstSegments = mapped.map(entry => entry.path.slice(basePath ? basePath.length + 1 : 0).split('/'));
        const commonRoot = firstSegments[0]?.[0];
        const hasCommonDirectory = !!commonRoot && firstSegments.every(parts => parts[0] === commonRoot && parts.length > 1);
        if (hasCommonDirectory) {
          const prefix = `${basePath ? `${basePath}/` : ''}${commonRoot}/`;
          mapped = mapped.map(entry => ({ ...entry, path: entry.path.slice(prefix.length) }));
          if (basePath) mapped = mapped.map(entry => ({ ...entry, path: `${basePath}/${entry.path}` }));
        }
      }
      prepared.push(...mapped);
    } else {
      let relativePath = file.webkitRelativePath || file.name;
      if (file.webkitRelativePath) {
        const parts = file.webkitRelativePath.split('/');
        if (parts.length > 1) {
          parts.shift();
          relativePath = parts.join('/');
        }
      }
      const normalized = normalizeGitPath(relativePath);
      prepared.push({
        path: basePath ? `${basePath}/${normalized}` : normalized,
        size: file.size,
        loadBytes: async () => new Uint8Array(await file.arrayBuffer()),
      });
    }
  }

  if (prepared.length === 0) {
    throw new Error('Tidak ada file yang dapat diunggah. Folder kosong tidak dapat disimpan di GitHub.');
  }
  if (prepared.length > MAX_UPLOAD_FILES) {
    throw new Error(`Jumlah file melebihi batas Repora (${MAX_UPLOAD_FILES} file per upload). Bagi folder atau ZIP menjadi beberapa bagian.`);
  }

  let totalBytes = 0;
  const paths = new Set<string>();
  for (const entry of prepared) {
    if (entry.size > MAX_SINGLE_FILE_BYTES) {
      throw new Error(`File "${entry.path}" berukuran ${(entry.size / (1024 * 1024)).toFixed(2)} MB. Batas per file Repora adalah 25 MB.`);
    }
    totalBytes += entry.size;
    if (totalBytes > MAX_TOTAL_UPLOAD_BYTES) {
      throw new Error('Total file setelah ekstraksi melebihi batas Repora 100 MB. Pilih sebagian file atau pecah upload.');
    }
    const key = entry.path.toLocaleLowerCase();
    if (paths.has(key)) throw new Error(`Ada nama/path file duplikat: "${entry.path}". Hapus salah satunya sebelum upload.`);
    const segments = key.split('/');
    for (let index = 1; index < segments.length; index++) {
      const parent = segments.slice(0, index).join('/');
      if (paths.has(parent)) throw new Error(`Struktur path bertabrakan pada "${parent}". Periksa file dan folder yang dipilih.`);
    }
    if (prepared.some(other => other !== entry && other.path.toLocaleLowerCase().startsWith(`${key}/`))) {
      throw new Error(`Struktur path bertabrakan pada "${entry.path}". Periksa file dan folder yang dipilih.`);
    }
    paths.add(key);
  }

  return prepared;
}

export async function uploadFilesToGitHubRepository(
  token: string,
  owner: string,
  repo: string,
  branch: string,
  files: PreparedGitHubFile[],
  onProgress?: (percent: number, details?: GitHubTransferProgress) => void,
  options: GitHubUploadOptions = {},
): Promise<GitHubUploadResult> {
  if (files.length === 0) throw new Error('Pilih minimal satu file untuk diunggah.');
  const targetBranch = branch || 'main';
  const branchParts = targetBranch.split('/');
  if (targetBranch.startsWith('/') || targetBranch.includes('\0') || branchParts.some(part => !part || part === '.' || part === '..')) {
    throw new Error('Nama branch tujuan tidak valid.');
  }
  const refSegments = branchParts.map(segment => encodeURIComponent(segment)).join('/');
  const refName = `heads/${refSegments}`;
  const repositoryPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const signal = options.signal;
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);

  let checkpoint = options.checkpoint || null;
  if (checkpoint && (checkpoint.owner !== owner || checkpoint.repo !== repo || checkpoint.branch !== targetBranch)) {
    throw new Error('Checkpoint upload tidak cocok dengan repository atau branch tujuan. Mulai upload baru.');
  }

  if (!checkpoint) {
    reportProgress(onProgress, 6, {
      stage: 'initializing', completedFiles: 0, totalFiles: files.length,
      uploadedBytes: 0, totalBytes, message: 'Memeriksa branch GitHub...',
    });

    let initialRef: { object: { sha: string } } | null = null;
    let lastRefError: unknown = null;
    const branchAttempts = options.waitForBranch ? 7 : 1;
    for (let attempt = 0; attempt < branchAttempts; attempt++) {
      try {
        initialRef = await githubRequest<{ object: { sha: string } }>(
          token, `${repositoryPath}/git/ref/${refName}`, 'GET', undefined, signal,
        );
        break;
      } catch (error) {
        lastRefError = error;
        const status = (error as GitHubRequestError).status;
        if (status !== 404 && status !== 409) throw error;
        if (attempt < branchAttempts - 1) await sleep(600 + attempt * 500, signal);
      }
    }
    if (options.waitForBranch && !initialRef && lastRefError) {
      throw new Error(`Branch ${targetBranch} belum siap di GitHub. Coba lanjutkan upload beberapa saat lagi.`);
    }

    let initialCommitSha: string | null = null;
    let baseTreeSha: string | null = null;
    if (initialRef?.object?.sha) {
      initialCommitSha = initialRef.object.sha;
      const initialCommit = await githubRequest<{ tree: { sha: string } }>(
        token, `${repositoryPath}/git/commits/${initialCommitSha}`, 'GET', undefined, signal,
      );
      baseTreeSha = initialCommit.tree.sha;
    }

    checkpoint = {
      version: 1,
      owner,
      repo,
      branch: targetBranch,
      phase: 'blobs',
      initialCommitSha,
      baseTreeSha,
      blobItems: [],
      nextFileIndex: 0,
      uploadedBytes: 0,
      treeSha: null,
      treeChunkIndex: 0,
      commitSha: null,
      lastBlobRequestAt: 0,
    };
    options.onCheckpoint?.(checkpoint);
  }

  const activeCheckpoint = checkpoint;
  if (activeCheckpoint.phase === 'done') {
    reportProgress(onProgress, 100, {
      stage: 'done', completedFiles: files.length, totalFiles: files.length,
      uploadedBytes: totalBytes, totalBytes, message: 'Upload sudah selesai.',
    });
    return { uploaded: files.length };
  }

  // Upload each Git blob sequentially. Completed blob SHAs are kept in the in-memory
  // checkpoint, so Resume starts at the first unfinished file without duplicating work.
  if (activeCheckpoint.phase === 'blobs') {
    for (let index = activeCheckpoint.nextFileIndex; index < files.length; index++) {
      if (signal?.aborted) throw new Error('Upload dihentikan. Tekan Lanjutkan Upload untuk meneruskan sesi ini.');
      const file = files[index];
      reportProgress(onProgress, calculateUploadPercent(activeCheckpoint.uploadedBytes, totalBytes, index, files.length), {
        stage: 'uploading', completedFiles: index, totalFiles: files.length,
        currentFile: file.path, uploadedBytes: activeCheckpoint.uploadedBytes,
        totalBytes, message: `Membaca ${file.path}...`,
      });

      const bytes = await file.loadBytes();
      if (bytes.byteLength !== file.size) {
        throw new Error(`Ukuran file "${file.path}" berubah saat dibaca. Pilih ulang file tersebut sebelum upload.`);
      }
      if (bytes.byteLength > MAX_SINGLE_FILE_BYTES || activeCheckpoint.uploadedBytes + bytes.byteLength > MAX_TOTAL_UPLOAD_BYTES) {
        throw new Error(`Batas ukuran upload Repora terlampaui saat memproses "${file.path}".`);
      }

      const waitMs = MIN_BLOB_INTERVAL_MS - (Date.now() - activeCheckpoint.lastBlobRequestAt);
      if (activeCheckpoint.lastBlobRequestAt && waitMs > 0) await sleep(waitMs, signal);
      activeCheckpoint.lastBlobRequestAt = Date.now();

      const blob = await githubRequest<{ sha: string }>(
        token,
        `${repositoryPath}/git/blobs`,
        'POST',
        { content: bytesToBase64(bytes), encoding: 'base64' },
        signal,
        (attempt, message) => reportProgress(onProgress,
          calculateUploadPercent(activeCheckpoint.uploadedBytes, totalBytes, index, files.length),
          {
            stage: 'uploading', completedFiles: index, totalFiles: files.length,
            currentFile: file.path, uploadedBytes: activeCheckpoint.uploadedBytes,
            totalBytes, retryAttempt: attempt, message,
          }),
      );

      activeCheckpoint.blobItems.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
      activeCheckpoint.nextFileIndex = index + 1;
      activeCheckpoint.uploadedBytes += bytes.byteLength;
      options.onCheckpoint?.(activeCheckpoint);
      reportProgress(onProgress, calculateUploadPercent(activeCheckpoint.uploadedBytes, totalBytes, index + 1, files.length), {
        stage: 'uploading', completedFiles: index + 1, totalFiles: files.length,
        currentFile: index + 1 < files.length ? files[index + 1].path : undefined,
        uploadedBytes: activeCheckpoint.uploadedBytes, totalBytes,
        message: `${file.path} berhasil dikirim.`,
      });
    }
    activeCheckpoint.phase = 'tree';
    options.onCheckpoint?.(activeCheckpoint);
  }

  // Build the tree in small chunks to keep request bodies predictable on mobile networks.
  if (activeCheckpoint.phase === 'tree') {
    const chunks = Math.ceil(activeCheckpoint.blobItems.length / TREE_CHUNK_SIZE);
    let currentTreeSha = activeCheckpoint.treeSha || activeCheckpoint.baseTreeSha;
    for (let chunkIndex = activeCheckpoint.treeChunkIndex; chunkIndex < chunks; chunkIndex++) {
      reportProgress(onProgress, 87 + Math.round((chunkIndex / Math.max(chunks, 1)) * 5), {
        stage: 'building_tree', completedFiles: files.length, totalFiles: files.length,
        uploadedBytes: totalBytes, totalBytes, message: `Menyusun struktur Git (${chunkIndex + 1}/${chunks})...`,
      });
      const payload: { base_tree?: string; tree: typeof activeCheckpoint.blobItems } = {
        tree: activeCheckpoint.blobItems.slice(chunkIndex * TREE_CHUNK_SIZE, (chunkIndex + 1) * TREE_CHUNK_SIZE),
      };
      if (currentTreeSha) payload.base_tree = currentTreeSha;
      const tree = await githubRequest<{ sha: string }>(
        token, `${repositoryPath}/git/trees`, 'POST', payload, signal,
      );
      currentTreeSha = tree.sha;
      activeCheckpoint.treeSha = tree.sha;
      activeCheckpoint.treeChunkIndex = chunkIndex + 1;
      options.onCheckpoint?.(activeCheckpoint);
    }
    if (!currentTreeSha) throw new Error('GitHub tidak mengembalikan SHA Git Tree.');
    activeCheckpoint.treeSha = currentTreeSha;
    activeCheckpoint.phase = 'commit';
    options.onCheckpoint?.(activeCheckpoint);
  }

  if (activeCheckpoint.phase === 'commit') {
    reportProgress(onProgress, 94, {
      stage: 'committing', completedFiles: files.length, totalFiles: files.length,
      uploadedBytes: totalBytes, totalBytes, message: 'Membuat commit Git...',
    });
    const commit = await githubRequest<{ sha: string }>(
      token,
      `${repositoryPath}/git/commits`,
      'POST',
      {
        message: `Upload ${files.length} file(s) via Repora`,
        tree: activeCheckpoint.treeSha,
        parents: activeCheckpoint.initialCommitSha ? [activeCheckpoint.initialCommitSha] : [],
      },
      signal,
    );
    activeCheckpoint.commitSha = commit.sha;
    activeCheckpoint.phase = 'ref';
    options.onCheckpoint?.(activeCheckpoint);
  }

  if (activeCheckpoint.phase === 'ref') {
    reportProgress(onProgress, 98, {
      stage: 'publishing', completedFiles: files.length, totalFiles: files.length,
      uploadedBytes: totalBytes, totalBytes, message: 'Memperbarui branch GitHub...',
    });

    // If the last response was lost after GitHub accepted the update, detect that before
    // attempting to publish the same commit again.
    let currentRef: { object: { sha: string } } | null = null;
    try {
      currentRef = await githubRequest<{ object: { sha: string } }>(
        token, `${repositoryPath}/git/ref/${refName}`, 'GET', undefined, signal,
      );
    } catch (error) {
      if ((error as GitHubRequestError).status !== 404) throw error;
    }

    if (currentRef?.object?.sha !== activeCheckpoint.commitSha) {
      try {
        if (activeCheckpoint.initialCommitSha) {
          await githubRequest<{ ref: string }>(
            token,
            `${repositoryPath}/git/refs/${refName}`,
            'PATCH',
            { sha: activeCheckpoint.commitSha, force: false },
            signal,
          );
        } else {
          await githubRequest<{ ref: string }>(
            token,
            `${repositoryPath}/git/refs`,
            'POST',
            { ref: `refs/${refName}`, sha: activeCheckpoint.commitSha },
            signal,
          );
        }
      } catch (error) {
        const status = (error as GitHubRequestError).status;
        if (status === 409 || status === 422) {
          throw new Error('Branch repository berubah saat upload berlangsung. Repora tidak menimpa perubahan tersebut. Refresh repository lalu ulangi upload.');
        }
        throw error;
      }
    }

    activeCheckpoint.phase = 'done';
    options.onCheckpoint?.(activeCheckpoint);
  }

  reportProgress(onProgress, 100, {
    stage: 'done', completedFiles: files.length, totalFiles: files.length,
    uploadedBytes: totalBytes, totalBytes, message: `${files.length} file berhasil dipublikasikan.`,
  });
  return { uploaded: files.length };
}
