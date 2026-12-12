/**
 * Centralized API Client that proxies all GitHub operations through our own domain `/api/*` endpoints.
 * Includes Anti-CORS same-origin protection and token authentication headers.
 */

export interface ApiUser {
  id: string;
  login: string;
  name: string | null;
  avatar_url: string;
  bio: string | null;
  public_repos: number;
  html_url: string;
}

export interface ApiRepoItem {
  id: number;
  name: string;
  full_name: string;
  owner?: { login: string; avatar_url?: string };
  description: string | null;
  html_url: string;
  private: boolean;
  fork: boolean;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  language: string | null;
  updated_at: string;
  default_branch: string;
  visibility?: string;
}

export interface ApiContentItem {
  name: string;
  path: string;
  sha: string;
  size: number;
  url: string;
  html_url: string;
  type: 'file' | 'dir';
  download_url?: string | null;
}

/**
 * Safe helper to handle and parse JSON responses from /api/* endpoints
 * Prevents "Unexpected token '<'" parsing exceptions if the server returns HTML/error pages.
 */
async function safeFetchJson<T = any>(res: Response, defaultErrMsg: string): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  let data: any = null;

  if (contentType.includes('application/json')) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  } else {
    // If not JSON (e.g. text/html error page)
    const text = await res.text();
    try {
      data = JSON.parse(text);
    } catch {
      // If it is HTML, don't dump HTML tags into the UI message
      if (!res.ok) {
        if (text.includes('<html') || text.includes('<!DOCTYPE')) {
          throw new Error(`${defaultErrMsg} (Server status ${res.status})`);
        }
        throw new Error(text.trim() || `${defaultErrMsg} (Server status ${res.status})`);
      }
    }
  }

  if (!res.ok) {
    throw new Error(data?.error || defaultErrMsg);
  }

  return data as T;
}

export const api = {
  // 1. Verify GitHub Personal Access Token
  async verifyToken(token: string): Promise<ApiUser> {
    const res = await fetch('/api/auth/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token.trim()}`,
      },
      body: JSON.stringify({ token: token.trim() }),
    });

    const data = await safeFetchJson<{ user: ApiUser }>(res, 'Gagal memverifikasi token.');
    return data.user;
  },

  // 2. Fetch User Repositories (public and/or private)
  async getRepos(token: string, visibility: string = 'all'): Promise<ApiRepoItem[]> {
    const res = await fetch(`/api/repos?visibility=${encodeURIComponent(visibility)}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    const data = await safeFetchJson<{ repos: ApiRepoItem[] }>(res, 'Gagal mengambil daftar repository.');
    return data.repos || [];
  },

  // 3. Fetch Directory or File Contents
  async getContents(token: string, owner: string, repo: string, path: string = ''): Promise<{
    type: 'dir' | 'file';
    contents?: ApiContentItem[];
    file?: ApiContentItem;
    textContent?: string;
  }> {
    const url = `/api/contents?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}&path=${encodeURIComponent(path)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    return await safeFetchJson(res, 'Gagal memuat isi file/folder.');
  },

  // 4. Create and initialize a repository (POST /api/upload).
  // Large file contents are sent from the browser directly to GitHub, not through Netlify.
  async uploadRepository(
    token: string,
    payload: {
      repoName: string;
      description?: string;
      isPrivate?: boolean;
    }
  ): Promise<{ id: number; name: string; owner: string; html_url: string; default_branch: string }> {
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await safeFetchJson<{ repo: { id: number; name: string; owner: string; html_url: string; default_branch: string } }>(
      res,
      'Gagal membuat repository.'
    );
    return data.repo;
  },

  // 5. Create or Edit File (POST /api/edit)
  async editFile(
    token: string,
    payload: {
      owner: string;
      repo: string;
      path: string;
      content: string;
      message?: string;
      sha?: string;
      branch?: string;
    }
  ): Promise<{ success: boolean; commit: any; content?: any }> {
    const res = await fetch('/api/edit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    return await safeFetchJson(res, 'Gagal menyimpan file.');
  },

  // 6. Rename Repository (POST /api/rename/repo)
  async renameRepo(
    token: string,
    payload: {
      owner: string;
      repo: string;
      newName: string;
      description?: string;
    }
  ): Promise<{ success: boolean; repo: any }> {
    const res = await fetch('/api/rename/repo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    return await safeFetchJson(res, 'Gagal mengubah nama repository.');
  },

  // 7. Rename File (POST /api/rename/file)
  async renameFile(
    token: string,
    payload: {
      owner: string;
      repo: string;
      oldPath: string;
      newPath: string;
      branch?: string;
      message?: string;
    }
  ): Promise<{ success: boolean; newPath: string; content?: any; commit?: any }> {
    const res = await fetch('/api/rename/file', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    return await safeFetchJson(res, 'Gagal mengubah nama file.');
  },

  // Delete one or many files/folders in one Git commit (folders are removed recursively).
  async deletePaths(
    token: string,
    payload: {
      owner: string;
      repo: string;
      branch?: string;
      paths: Array<{ path: string; type: 'file' | 'dir' }>;
      message?: string;
    }
  ): Promise<{ success: boolean; deleted: number; commit?: any }> {
    const res = await fetch('/api/delete/paths', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    return await safeFetchJson(res, 'Gagal menghapus file atau folder.');
  },

  // 8. Delete File (POST /api/delete/file)
  async deleteFile(
    token: string,
    payload: {
      owner: string;
      repo: string;
      path: string;
      sha: string;
      message?: string;
      branch?: string;
    }
  ): Promise<{ success: boolean }> {
    const res = await fetch('/api/delete/file', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    return await safeFetchJson(res, 'Gagal menghapus file.');
  },

  // 7. Delete Repository (POST /api/delete/repo)
  async deleteRepo(
    token: string,
    payload: {
      owner: string;
      repo: string;
    }
  ): Promise<{ success: boolean; message: string }> {
    const res = await fetch('/api/delete/repo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    return await safeFetchJson(res, 'Gagal menghapus repository.');
  },

  // Batch delete up to 25 repositories in one Repora action. Results include partial failures.
  async deleteRepos(
    token: string,
    payload: { repositories: Array<{ owner: string; repo: string }> }
  ): Promise<{ success: boolean; deleted: number; failed: number; results: Array<{ owner: string; repo: string; success: boolean; error?: string }> }> {
    const res = await fetch('/api/delete/repos', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    return await safeFetchJson(res, 'Gagal menghapus beberapa repository.');
  },

  // 8. Download Zip URL
  getDownloadZipUrl(token: string, owner: string, repo: string, branch: string = 'main'): string {
    return `/api/download/zip?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}&branch=${encodeURIComponent(branch)}&token=${encodeURIComponent(token)}`;
  },

  // 9. Download Single File URL
  getDownloadFileUrl(token: string, owner: string, repo: string, path: string): string {
    return `/api/download/file?owner=${encodeURIComponent(owner)}&repo=${encodeURIComponent(repo)}&path=${encodeURIComponent(path)}&token=${encodeURIComponent(token)}`;
  },
};
