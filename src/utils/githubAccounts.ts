import { GitHubAccount } from '../types';
import { api } from './apiClient';

const STORAGE_ACCOUNTS_KEY = 'github_accounts';
const STORAGE_ACTIVE_ID_KEY = 'github_active_account_id';

export function getStoredAccounts(): GitHubAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_ACCOUNTS_KEY);
    let accounts: GitHubAccount[] = raw ? JSON.parse(raw) : [];

    // Check legacy single token migration if accounts list is empty
    if (accounts.length === 0) {
      const legacyToken = localStorage.getItem('github_token');
      if (legacyToken) {
        // We will let the app sync this when possible
      }
    }
    return accounts;
  } catch (err) {
    console.error('Error loading github accounts from localStorage:', err);
    return [];
  }
}

export function saveStoredAccounts(accounts: GitHubAccount[]): void {
  try {
    localStorage.setItem(STORAGE_ACCOUNTS_KEY, JSON.stringify(accounts));
    window.dispatchEvent(new Event('github_accounts_changed'));
  } catch (err) {
    console.error('Error saving github accounts:', err);
  }
}

export function getActiveAccountId(): string | null {
  return localStorage.getItem(STORAGE_ACTIVE_ID_KEY);
}

export function setActiveAccountId(id: string | null): void {
  if (id) {
    localStorage.setItem(STORAGE_ACTIVE_ID_KEY, id);
  } else {
    localStorage.removeItem(STORAGE_ACTIVE_ID_KEY);
  }
  window.dispatchEvent(new Event('github_accounts_changed'));
}

export function getActiveAccount(): GitHubAccount | null {
  const accounts = getStoredAccounts();
  if (accounts.length === 0) return null;

  const activeId = getActiveAccountId();
  if (activeId) {
    const found = accounts.find((a) => a.id === activeId);
    if (found) return found;
  }

  // Fallback to first account
  return accounts[0] || null;
}

export async function verifyAndAddAccount(token: string): Promise<GitHubAccount> {
  const trimmed = token.trim();
  if (!trimmed) {
    throw new Error('Token GitHub tidak boleh kosong.');
  }

  const user = await api.verifyToken(trimmed);

  const newAccount: GitHubAccount = {
    id: user.id || `acc_${Date.now()}`,
    token: trimmed,
    login: user.login,
    name: user.name || null,
    avatar_url: user.avatar_url,
    bio: user.bio || null,
    public_repos: user.public_repos,
    html_url: user.html_url,
    addedAt: new Date().toISOString(),
  };

  const existingAccounts = getStoredAccounts();
  // Filter out any existing account with the same login to update it
  const updatedList = existingAccounts.filter((a) => a.login.toLowerCase() !== user.login.toLowerCase());
  updatedList.unshift(newAccount);

  saveStoredAccounts(updatedList);
  setActiveAccountId(newAccount.id);

  return newAccount;
}

export function removeAccount(id: string): void {
  const accounts = getStoredAccounts().filter((a) => a.id !== id);
  saveStoredAccounts(accounts);

  const activeId = getActiveAccountId();
  if (activeId === id) {
    if (accounts.length > 0) {
      setActiveAccountId(accounts[0].id);
    } else {
      setActiveAccountId(null);
    }
  }
}
