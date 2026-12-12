import React, { useState, useEffect } from 'react';
import { Home, UploadCloud, FolderGit2, Users, History as HistoryIcon, Info as InfoIcon, ChevronDown, KeyRound, Sun, Moon } from 'lucide-react';
import Uploader from './components/Uploader';
import HomeTab from './components/Home';
import RepositoryManager from './components/RepositoryManager';
import ProfileManager from './components/ProfileManager';
import HistoryTab from './components/History';
import InfoTab from './components/Info';
import LoginScreen from './components/LoginScreen';
import { GitHubAccount, UploadHistoryItem } from './types';
import { getActiveAccount, getStoredAccounts, setActiveAccountId } from './utils/githubAccounts';
import { motion, AnimatePresence } from 'motion/react';

type Theme = 'light' | 'dark';

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [activeAccount, setActiveAccount] = useState<GitHubAccount | null>(null);
  const [allAccounts, setAllAccounts] = useState<GitHubAccount[]>([]);
  const [showAccountDropdown, setShowAccountDropdown] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('repora-theme') as Theme) || 'light');

  const refreshAccountData = () => { setActiveAccount(getActiveAccount()); setAllAccounts(getStoredAccounts()); };
  useEffect(() => {
    refreshAccountData();
    const handleSync = () => refreshAccountData();
    window.addEventListener('github_accounts_changed', handleSync);
    const handleBeforeInstallPrompt = (e: Event) => { e.preventDefault(); setDeferredPrompt(e); };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => { window.removeEventListener('github_accounts_changed', handleSync); window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt); };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('repora-theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#111315' : '#f5f5f4');
  }, [theme]);

  const toggleTheme = () => setTheme((current) => current === 'dark' ? 'light' : 'dark');
  const handleUploadSuccess = (repo: { name: string; url: string }) => {
    const newItem: UploadHistoryItem = { id: Math.random().toString(36).substring(7), repoName: repo.name, repoUrl: repo.url, date: new Date().toISOString(), accountLogin: activeAccount?.login };
    const existing = localStorage.getItem('github_up_history');
    const history = existing ? JSON.parse(existing) : [];
    localStorage.setItem('github_up_history', JSON.stringify([newItem, ...history]));
  };
  const handleSwitchAccount = (id: string) => { setActiveAccountId(id); setShowAccountDropdown(false); refreshAccountData(); };
  const navItems = [
    { id: 'home', label: 'Ringkasan', icon: Home },
    { id: 'upload', label: 'Upload', icon: UploadCloud },
    { id: 'repos', label: 'Repository', icon: FolderGit2 },
    { id: 'profile', label: 'Akun GitHub', icon: Users, badge: allAccounts.length || undefined },
    { id: 'history', label: 'Aktivitas', icon: HistoryIcon },
    { id: 'info', label: 'Panduan', icon: InfoIcon },
  ];

  if (!activeAccount || allAccounts.length === 0) {
    return <LoginScreen onLoginSuccess={refreshAccountData} theme={theme} onToggleTheme={toggleTheme} />;
  }

  const activeNav = navItems.find((item) => item.id === activeTab);
  return (
    <div className="repora-shell">
      <aside className="repora-sidebar">
        <button className="repora-brand" onClick={() => setActiveTab('home')} aria-label="Repora home">
          <span className="repora-brand-icon"><img src="/repora-icon.webp" alt="" /></span>
          <span><strong>repora</strong><small>GITHUB WORKSPACE</small></span>
        </button>
        <div className="repora-sidebar-label">WORKSPACE</div>
        <nav className="repora-side-nav">
          {navItems.map(({ id, label, icon: Icon, badge }) => (
            <button key={id} onClick={() => setActiveTab(id)} className={`repora-nav-item ${activeTab === id ? 'active' : ''}`}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>{badge ? <em>{badge}</em> : null}
            </button>
          ))}
        </nav>
        <div className="repora-sidebar-bottom">
          <div className="repora-connected-card">
            <span className="repora-online-dot" />
            <div><strong>GitHub terhubung</strong><small>@{activeAccount.login}</small></div>
          </div>
          <div className="repora-sidebar-credit">Repora <span>·</span> by Adinata</div>
        </div>
      </aside>

      <div className="repora-main-column">
        <header className="repora-topbar">
          <div className="repora-mobile-brand"><span className="repora-brand-icon"><img src="/repora-icon.webp" alt="" /></span><strong>repora</strong></div>
          <div className="repora-page-heading"><span>WORKSPACE</span><strong>{activeNav?.label || 'Workspace'}</strong></div>
          <div className="repora-top-actions">
            <button className="repora-icon-button" onClick={toggleTheme} title={theme === 'dark' ? 'Gunakan mode terang' : 'Gunakan mode gelap'} aria-label="Ganti tema">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
            <div className="repora-account-wrap">
              <button className="repora-account-button" onClick={() => setShowAccountDropdown(!showAccountDropdown)}>
                <img src={activeAccount.avatar_url} alt={activeAccount.login} /><span>@{activeAccount.login}</span><ChevronDown size={15} />
              </button>
              {showAccountDropdown && <div className="repora-account-menu">
                <div className="repora-menu-caption">AKUN TERSAMBUNG</div>
                {allAccounts.map((acc) => <button key={acc.id} onClick={() => handleSwitchAccount(acc.id)} className={acc.id === activeAccount.id ? 'selected' : ''}><img src={acc.avatar_url} alt="" /><span>@{acc.login}</span>{acc.id === activeAccount.id ? <i /> : null}</button>)}
                <div className="repora-menu-divider" />
                <button onClick={() => { setShowAccountDropdown(false); setActiveTab('profile'); }}><KeyRound size={15} /><span>Kelola akun & token</span></button>
              </div>}
            </div>
          </div>
        </header>

        <main className="repora-content">
          <AnimatePresence mode="wait">
            <motion.div key={activeTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}>
              {activeTab === 'home' && <HomeTab onNavigate={setActiveTab} />}
              {activeTab === 'upload' && <Uploader onSuccess={handleUploadSuccess} onNavigateToProfile={() => setActiveTab('profile')} />}
              {activeTab === 'repos' && <RepositoryManager onNavigateToProfile={() => setActiveTab('profile')} />}
              {activeTab === 'profile' && <ProfileManager onAccountChange={refreshAccountData} onNavigateToUpload={() => setActiveTab('upload')} />}
              {activeTab === 'history' && <HistoryTab />}
              {activeTab === 'info' && <InfoTab deferredPrompt={deferredPrompt} />}
            </motion.div>
          </AnimatePresence>
        </main>
        <footer className="repora-footer"><span>© {new Date().getFullYear()} Repora</span><span>Developer <strong>Adinata</strong></span><span>GitHub, made simpler.</span></footer>
      </div>

      <nav className="repora-mobile-nav">
        {navItems.filter((item) => ['home', 'upload', 'repos', 'history', 'info'].includes(item.id)).map(({ id, label, icon: Icon }) => <button key={id} onClick={() => setActiveTab(id)} className={activeTab === id ? 'active' : ''}><Icon size={19} /><span>{id === 'home' ? 'Home' : id === 'repos' ? 'Repo' : id === 'history' ? 'Aktivitas' : id === 'info' ? 'Panduan' : label}</span></button>)}
      </nav>
    </div>
  );
}
