import express from 'express';
import { Octokit } from '@octokit/rest';

const app = express();

// Match the original QuickRepos parser configuration. Netlify's own platform
// payload ceiling still applies when this app runs as a Netlify Function.
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));

// Middleware for /api/* to ensure consistent JSON responses and security
app.use('/api', (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// Helper to extract GitHub token from Request Authorization header or custom header
function getAuthToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }
  const customHeader = req.headers['x-github-token'];
  if (typeof customHeader === 'string' && customHeader.trim()) {
    return customHeader.trim();
  }
  if (typeof req.query.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return null;
}

// 1. POST /api/auth/verify -> Verify Token & Get Authenticated User
app.post('/api/auth/verify', async (req, res) => {
  const token = req.body.token || getAuthToken(req);
  if (!token) {
    return res.status(400).json({ error: 'Token GitHub diperlukan.' });
  }

  try {
    const octokit = new Octokit({ auth: token });
    const { data } = await octokit.rest.users.getAuthenticated();

    return res.json({
      success: true,
      user: {
        id: data.node_id || `acc_${data.id}_${Date.now()}`,
        login: data.login,
        name: data.name || null,
        avatar_url: data.avatar_url,
        bio: data.bio || null,
        public_repos: data.public_repos,
        html_url: data.html_url,
      }
    });
  } catch (err: any) {
    console.error('Verify token error:', err.message);
    const statusCode = err.status || 401;
    return res.status(statusCode).json({
      error: err.message || 'Token GitHub tidak valid atau tidak memiliki izin.'
    });
  }
});

// 2. GET /api/repos -> List Repositories
app.get('/api/repos', async (req, res) => {
  const token = getAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Token GitHub diperlukan.' });
  }

  try {
    const octokit = new Octokit({ auth: token });
    const visibility = (req.query.visibility as 'all' | 'public' | 'private') || 'public';
    const sort = (req.query.sort as 'created' | 'updated' | 'pushed' | 'full_name') || 'updated';
    const per_page = Math.min(parseInt(req.query.per_page as string, 10) || 100, 100);

    const data = await octokit.paginate(octokit.rest.repos.listForAuthenticatedUser, {
      visibility,
      sort,
      per_page,
    });

    return res.json({
      success: true,
      repos: data
    });
  } catch (err: any) {
    console.error('Fetch repos error:', err.message);
    return res.status(err.status || 500).json({
      error: err.message || 'Gagal memuat daftar repository.'
    });
  }
});

// 3. GET /api/contents -> Get Repository Contents or Single File Content
app.get('/api/contents', async (req, res) => {
  const token = getAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Token GitHub diperlukan.' });
  }

  const owner = req.query.owner as string;
  const repo = req.query.repo as string;
  const pathParam = (req.query.path as string) || '';

  if (!owner || !repo) {
    return res.status(400).json({ error: 'Parameter owner dan repo diperlukan.' });
  }

  try {
    const octokit = new Octokit({ auth: token });
    const { data } = await octokit.rest.repos.getContent({
      owner,
      repo,
      path: pathParam,
    });

    if (Array.isArray(data)) {
      // Directory listing
      return res.json({
        type: 'dir',
        contents: data
      });
    } else if (data.type === 'file') {
      // Single file
      let textContent = '';
      if (data.content && data.encoding === 'base64') {
        textContent = Buffer.from(data.content.replace(/\s/g, ''), 'base64').toString('utf-8');
      }
      return res.json({
        type: 'file',
        file: data,
        textContent,
      });
    }

    return res.json({ data });
  } catch (err: any) {
    console.error('Fetch contents error:', err.message);
    return res.status(err.status || 500).json({
      error: err.message || 'Gagal mengambil konten repository.'
    });
  }
});

// 4. POST /api/upload -> Create and initialize a repository for browser-to-GitHub upload.
// File contents are intentionally NOT proxied through Netlify Functions, avoiding
// the platform's buffered request-size ceiling. The browser uploads Git blobs directly
// to GitHub using the user's already-connected Personal Access Token.
app.post('/api/upload', async (req, res) => {
  const token = getAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Token GitHub diperlukan.' });
  }

  const { repoName, description, isPrivate } = req.body || {};
  if (!repoName || typeof repoName !== 'string' || !repoName.trim()) {
    return res.status(400).json({ error: 'Nama repository harus diisi.' });
  }
  if (repoName.trim().length > 100) {
    return res.status(400).json({ error: 'Nama repository terlalu panjang (maksimal 100 karakter).' });
  }
  if (description !== undefined && typeof description !== 'string') {
    return res.status(400).json({ error: 'Deskripsi repository tidak valid.' });
  }

  try {
    const octokit = new Octokit({ auth: token });
    const { data: repo } = await octokit.rest.repos.createForAuthenticatedUser({
      name: repoName.trim(),
      description: (description || '').trim().slice(0, 350),
      private: !!isPrivate,
      auto_init: true,
    });

    return res.json({
      success: true,
      repo: {
        id: repo.id,
        name: repo.name,
        owner: repo.owner.login,
        html_url: repo.html_url,
        description: repo.description,
        default_branch: repo.default_branch || 'main',
      },
    });
  } catch (err: any) {
    console.error('Create repository error:', err.message);
    if (err.status === 422) {
      return res.status(422).json({ error: `Repository "${repoName.trim()}" sudah ada atau nama tidak valid.` });
    }
    return res.status(err.status || 500).json({
      error: err.message || 'Gagal membuat repository.',
    });
  }
});

// 5. POST /api/edit -> Create or Update a File in Repository
app.post('/api/edit', async (req, res) => {
  const token = getAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Token GitHub diperlukan.' });
  }

  const { owner, repo, path: filePath, content, message, sha, branch } = req.body;

  if (!owner || !repo || !filePath || content === undefined) {
    return res.status(400).json({ error: 'Parameter owner, repo, path, dan content diperlukan.' });
  }

  try {
    const octokit = new Octokit({ auth: token });
    // Encode text content to base64
    const contentBase64 = Buffer.from(content, 'utf-8').toString('base64');

    const commitMessage = message || (sha ? `Update ${filePath} via Repora` : `Create ${filePath} via Repora`);

    const { data } = await octokit.rest.repos.createOrUpdateFileContents({
      owner,
      repo,
      path: filePath,
      message: commitMessage,
      content: contentBase64,
      sha: sha || undefined,
      branch: branch || undefined,
    });

    return res.json({
      success: true,
      commit: data.commit,
      content: data.content,
    });
  } catch (err: any) {
    console.error('Edit file error:', err.message);
    return res.status(err.status || 500).json({
      error: err.message || 'Gagal menyimpan perubahan file.'
    });
  }
});

// 6. POST /api/rename/repo -> Rename Repository
app.post('/api/rename/repo', async (req, res) => {
  const token = getAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Token GitHub diperlukan.' });
  }

  const { owner, repo, newName, description } = req.body;
  if (!owner || !repo || !newName || typeof newName !== 'string' || !newName.trim()) {
    return res.status(400).json({ error: 'Parameter owner, repo, dan nama repository baru diperlukan.' });
  }

  const trimmedNewName = newName.trim();

  try {
    const octokit = new Octokit({ auth: token });
    const { data } = await octokit.rest.repos.update({
      owner,
      repo,
      name: trimmedNewName,
      description: description !== undefined ? description : undefined,
    });

    return res.json({
      success: true,
      repo: {
        id: data.id,
        name: data.name,
        full_name: data.full_name,
        html_url: data.html_url,
        description: data.description,
        default_branch: data.default_branch,
        private: data.private,
      }
    });
  } catch (err: any) {
    console.error('Rename repo error:', err.message);
    if (err.status === 422) {
      return res.status(422).json({
        error: `Nama repository "${trimmedNewName}" sudah ada di akun @${owner} atau nama tidak valid.`
      });
    }
    return res.status(err.status || 500).json({
      error: err.message || 'Gagal mengubah nama repository.'
    });
  }
});

// 7. POST /api/rename/file -> Rename a File in Repository
app.post('/api/rename/file', async (req, res) => {
  const token = getAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Token GitHub diperlukan.' });
  }

  const { owner, repo, oldPath, newPath, branch, message } = req.body;
  if (!owner || !repo || !oldPath || !newPath || typeof newPath !== 'string' || !newPath.trim()) {
    return res.status(400).json({ error: 'Parameter owner, repo, oldPath, dan newPath diperlukan.' });
  }

  const trimmedNewPath = newPath.trim();
  if (oldPath === trimmedNewPath) {
    return res.status(400).json({ error: 'Nama file baru tidak boleh sama persis dengan nama file lama.' });
  }

  try {
    const octokit = new Octokit({ auth: token });
    const targetBranch = branch || 'main';

    // 1. Get old file content and SHA
    const { data: oldFileData } = await octokit.rest.repos.getContent({
      owner,
      repo,
      path: oldPath,
      ref: targetBranch,
    });

    if (Array.isArray(oldFileData) || oldFileData.type !== 'file') {
      return res.status(400).json({ error: 'Jalur yang ditentukan bukan file valid.' });
    }

    let base64Content = '';
    if (oldFileData.content && oldFileData.encoding === 'base64') {
      base64Content = oldFileData.content.replace(/\s/g, '');
    } else if (oldFileData.download_url) {
      const resp = await fetch(oldFileData.download_url);
      const arrayBuffer = await resp.arrayBuffer();
      base64Content = Buffer.from(arrayBuffer).toString('base64');
    } else {
      base64Content = '';
    }

    const commitMsg = message || `Rename ${oldPath} to ${trimmedNewPath} via Repora`;

    // 2. Create the file at new path
    const createRes = await octokit.rest.repos.createOrUpdateFileContents({
      owner,
      repo,
      path: trimmedNewPath,
      message: commitMsg,
      content: base64Content,
      branch: targetBranch,
    });

    // 3. Delete the old file
    await octokit.rest.repos.deleteFile({
      owner,
      repo,
      path: oldPath,
      message: `Delete ${oldPath} (renamed to ${trimmedNewPath})`,
      sha: oldFileData.sha,
      branch: targetBranch,
    });

    return res.json({
      success: true,
      newPath: trimmedNewPath,
      content: createRes.data.content,
      commit: createRes.data.commit,
    });
  } catch (err: any) {
    console.error('Rename file error:', err.message);
    return res.status(err.status || 500).json({
      error: err.message || 'Gagal mengubah nama file.'
    });
  }
});

// 8. POST /api/delete/file -> Delete a File from Repository
app.post('/api/delete/file', async (req, res) => {
  const token = getAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Token GitHub diperlukan.' });
  }

  const { owner, repo, path: filePath, sha, message, branch } = req.body;

  if (!owner || !repo || !filePath || !sha) {
    return res.status(400).json({ error: 'Parameter owner, repo, path, dan sha diperlukan.' });
  }

  try {
    const octokit = new Octokit({ auth: token });
    const { data } = await octokit.rest.repos.deleteFile({
      owner,
      repo,
      path: filePath,
      message: message || `Delete ${filePath} via Repora`,
      sha,
      branch: branch || undefined,
    });

    return res.json({
      success: true,
      commit: data.commit,
    });
  } catch (err: any) {
    console.error('Delete file error:', err.message);
    return res.status(err.status || 500).json({
      error: err.message || 'Gagal menghapus file dari repository.'
    });
  }
});

// 9. POST /api/delete/paths -> Delete files and folders in one atomic Git commit.
// A tree entry with sha=null removes the selected path; deleting a tree removes its
// complete subtree, so folders are handled recursively without one commit per file.
app.post('/api/delete/paths', async (req, res) => {
  const token = getAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Token GitHub diperlukan.' });
  }

  const { owner, repo, branch, paths, message } = req.body || {};
  if (!owner || !repo || !Array.isArray(paths) || paths.length === 0) {
    return res.status(400).json({ error: 'Parameter owner, repo, dan minimal satu path diperlukan.' });
  }
  if (paths.length > 250) {
    return res.status(400).json({ error: 'Maksimal 250 file/folder dapat dipilih dalam satu proses.' });
  }

  const normalizedPaths: Array<{ path: string; type: 'file' | 'dir' }> = [];
  const seen = new Set<string>();
  for (const item of paths) {
    if (!item || typeof item.path !== 'string' || !item.path.trim() || !['file', 'dir'].includes(item.type)) {
      return res.status(400).json({ error: 'Daftar path tidak valid.' });
    }
    const filePath = item.path.trim().replace(/\\/g, '/');
    const segments = filePath.split('/');
    if (filePath.startsWith('/') || filePath.includes('\0') || segments.some((part: string) => !part || part === '.' || part === '..')) {
      return res.status(400).json({ error: `Path tidak aman: ${item.path}` });
    }
    if (seen.has(filePath)) continue;
    seen.add(filePath);
    normalizedPaths.push({ path: filePath, type: item.type });
  }

  // Do not allow deleting a parent and one of its children in the same request.
  for (const item of normalizedPaths) {
    if (normalizedPaths.some(other => other.path !== item.path && item.path.startsWith(`${other.path}/`))) {
      return res.status(400).json({ error: 'Pilihan berisi folder dan isi di dalamnya sekaligus. Pilih foldernya saja atau pilih file di dalamnya.' });
    }
  }

  try {
    const octokit = new Octokit({ auth: token });
    const targetBranch = typeof branch === 'string' && branch.trim() ? branch.trim() : 'main';
    const branchSegments = targetBranch.split('/');
    if (targetBranch.startsWith('/') || targetBranch.includes('\0') || branchSegments.some((part: string) => !part || part === '.' || part === '..')) {
      return res.status(400).json({ error: 'Nama branch tidak valid.' });
    }
    const refName = `heads/${targetBranch}`;
    const { data: ref } = await octokit.rest.git.getRef({ owner, repo, ref: refName });
    const parentSha = ref.object.sha;
    const { data: parentCommit } = await octokit.rest.git.getCommit({ owner, repo, commit_sha: parentSha });

    // Verify every selected path still exists and determine its Git tree type.
    const treeEntries: Array<{
      path: string;
      mode: '100644' | '100755' | '120000' | '160000' | '040000';
      type: 'blob' | 'commit' | 'tree';
      sha: null;
    }> = [];

    for (const selected of normalizedPaths) {
      const { data } = await octokit.rest.repos.getContent({
        owner,
        repo,
        path: selected.path,
        ref: targetBranch,
      });

      if (selected.type === 'dir') {
        if (!Array.isArray(data)) {
          return res.status(409).json({ error: `Folder "${selected.path}" sudah berubah atau tidak ditemukan. Segarkan daftar file lalu coba lagi.` });
        }
        treeEntries.push({ path: selected.path, mode: '040000', type: 'tree', sha: null });
      } else {
        if (Array.isArray(data) || !['file', 'symlink', 'submodule'].includes(data.type)) {
          return res.status(409).json({ error: `File "${selected.path}" sudah berubah atau tidak ditemukan. Segarkan daftar file lalu coba lagi.` });
        }
        const mode: '100644' | '120000' | '160000' = data.type === 'symlink' ? '120000' : data.type === 'submodule' ? '160000' : '100644';
        const type = data.type === 'submodule' ? 'commit' : 'blob';
        treeEntries.push({ path: selected.path, mode, type, sha: null });
      }
    }

    const { data: nextTree } = await octokit.rest.git.createTree({
      owner,
      repo,
      base_tree: parentCommit.tree.sha,
      tree: treeEntries as any,
    });
    const commitMessage = typeof message === 'string' && message.trim()
      ? message.trim().slice(0, 200)
      : `Delete ${normalizedPaths.length} item(s) via Repora`;
    const { data: commit } = await octokit.rest.git.createCommit({
      owner,
      repo,
      message: commitMessage,
      tree: nextTree.sha,
      parents: [parentSha],
    });

    await octokit.rest.git.updateRef({
      owner,
      repo,
      ref: refName,
      sha: commit.sha,
      force: false,
    });

    return res.json({ success: true, deleted: normalizedPaths.length, commit });
  } catch (err: any) {
    console.error('Delete paths error:', err.message);
    if (err.status === 404) {
      return res.status(404).json({ error: 'File, folder, atau repository tidak ditemukan. Segarkan daftar lalu coba lagi.' });
    }
    if (err.status === 409 || err.status === 422) {
      return res.status(err.status).json({ error: 'Perubahan repository ditolak GitHub. Branch mungkin berubah, dilindungi, atau memiliki aturan commit. Segarkan repository lalu coba lagi.' });
    }
    return res.status(err.status || 500).json({
      error: err.message || 'Gagal menghapus file atau folder dari repository.',
    });
  }
});

// 9. POST /api/delete/repo -> Delete Repository
app.post('/api/delete/repo', async (req, res) => {
  const token = getAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Token GitHub diperlukan.' });
  }

  const { owner, repo } = req.body;
  if (!owner || !repo) {
    return res.status(400).json({ error: 'Parameter owner dan repo diperlukan.' });
  }

  try {
    const octokit = new Octokit({ auth: token });
    await octokit.rest.repos.delete({
      owner,
      repo,
    });

    return res.json({
      success: true,
      message: `Repository ${owner}/${repo} berhasil dihapus.`
    });
  } catch (err: any) {
    console.error('Delete repo error:', err.message);
    return res.status(err.status || 500).json({
      error: err.message || 'Gagal menghapus repository. Pastikan token memiliki izin delete_repo.'
    });
  }
});

// 10. POST /api/delete/repos -> Batch delete repositories
// This still uses the authenticated user's GitHub permissions; partial failures are reported per repository.
app.post('/api/delete/repos', async (req, res) => {
  const token = getAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Token GitHub diperlukan.' });
  }

  const { repositories } = req.body as { repositories?: Array<{ owner: string; repo: string }> };
  if (!Array.isArray(repositories) || repositories.length === 0) {
    return res.status(400).json({ error: 'Daftar repository diperlukan.' });
  }
  if (repositories.length > 25 || repositories.some((item) => !item || typeof item.owner !== 'string' || typeof item.repo !== 'string' || !/^[a-zA-Z0-9_.-]+$/.test(item.owner) || !/^[a-zA-Z0-9_.-]+$/.test(item.repo))) {
    return res.status(400).json({ error: 'Maksimal 25 repository per proses dan nama owner/repository harus valid.' });
  }

  const octokit = new Octokit({ auth: token });
  const uniqueRepos = [...new Map(repositories.map((item) => [`${item.owner}/${item.repo}`, item])).values()];
  const results: Array<{ owner: string; repo: string; success: boolean; error?: string }> = [];
  // Delete in small parallel groups to avoid sending a burst of 25 requests to GitHub at once.
  for (let index = 0; index < uniqueRepos.length; index += 5) {
    const batch = uniqueRepos.slice(index, index + 5);
    const batchResults = await Promise.all(batch.map(async (item) => {
      try {
        await octokit.rest.repos.delete({ owner: item.owner, repo: item.repo });
        return { ...item, success: true };
      } catch (err: any) {
        return { ...item, success: false, error: err.message || 'Gagal menghapus repository.' };
      }
    }));
    results.push(...batchResults);
  }

  const deleted = results.filter((item) => item.success).length;
  return res.status(deleted === results.length ? 200 : 207).json({
    success: deleted === results.length,
    deleted,
    failed: results.length - deleted,
    results,
  });
});

// 10. GET /api/download/zip -> Download Repository ZIP Archive Stream
app.get('/api/download/zip', async (req, res) => {
  const token = getAuthToken(req);
  const owner = req.query.owner as string;
  const repo = req.query.repo as string;
  const branch = (req.query.branch as string) || 'main';

  if (!owner || !repo) {
    return res.status(400).json({ error: 'Parameter owner dan repo diperlukan.' });
  }

  try {
    const headers: Record<string, string> = {
      'User-Agent': 'Repora-Client',
      'Accept': 'application/vnd.github+json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const zipUrl = `https://api.github.com/repos/${owner}/${repo}/zipball/${branch}`;
    const response = await fetch(zipUrl, { headers, redirect: 'follow' });

    if (!response.ok) {
      return res.status(response.status).json({
        error: `Gagal mengunduh ZIP: GitHub status ${response.status}`
      });
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${repo}-${branch}.zip"`);

    const arrayBuffer = await response.arrayBuffer();
    res.send(Buffer.from(arrayBuffer));
  } catch (err: any) {
    console.error('Download zip error:', err);
    return res.status(500).json({ error: 'Gagal mengunduh berkas ZIP repository.' });
  }
});

// 11. GET /api/download/file -> Download Single File from Repository
app.get('/api/download/file', async (req, res) => {
  const token = getAuthToken(req);
  const owner = req.query.owner as string;
  const repo = req.query.repo as string;
  const filePath = req.query.path as string;

  if (!owner || !repo || !filePath) {
    return res.status(400).json({ error: 'Parameter owner, repo, dan path diperlukan.' });
  }

  try {
    const octokit = new Octokit({ auth: token || undefined });
    const { data } = await octokit.rest.repos.getContent({
      owner,
      repo,
      path: filePath,
    });

    if (!Array.isArray(data) && data.type === 'file') {
      const fileName = data.name;
      if (data.content && data.encoding === 'base64') {
        const fileBuffer = Buffer.from(data.content.replace(/\s/g, ''), 'base64');
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        return res.send(fileBuffer);
      } else if (data.download_url) {
        const downloadRes = await fetch(data.download_url);
        const arrayBuf = await downloadRes.arrayBuffer();
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        return res.send(Buffer.from(arrayBuf));
      }
    }

    return res.status(404).json({ error: 'File tidak ditemukan atau format tidak valid.' });
  } catch (err: any) {
    console.error('Download file error:', err);
    return res.status(500).json({ error: 'Gagal mengunduh file.' });
  }
});

// 404 handler for unmatched /api/* requests so they never fall through to Vite HTML
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// Error handling middleware for API
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Express API error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Terjadi kesalahan internal server.'
  });
});

export default app;
