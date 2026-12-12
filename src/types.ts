export interface GitHubAccount {
  id: string;
  token: string;
  login: string;
  name: string | null;
  avatar_url: string;
  bio?: string | null;
  public_repos?: number;
  html_url: string;
  addedAt: string;
}

export interface UploadHistoryItem {
  id: string;
  repoName: string;
  repoUrl: string;
  date: string;
  accountLogin?: string;
}

export interface GitHubRepoItem {
  id: number;
  name: string;
  full_name: string;
  owner?: { login: string; avatar_url?: string };
  private: boolean;
  html_url: string;
  description: string | null;
  fork: boolean;
  created_at: string | null;
  updated_at: string | null;
  pushed_at: string | null;
  stargazers_count?: number;
  forks_count?: number;
  open_issues_count?: number;
  default_branch?: string;
  size?: number;
  language?: string | null;
}

export interface GitHubContentItem {
  name: string;
  path: string;
  sha: string;
  size: number;
  url: string;
  html_url: string | null;
  git_url: string | null;
  download_url: string | null;
  type: 'file' | 'dir' | 'symlink' | 'submodule';
  content?: string;
  encoding?: string;
}

