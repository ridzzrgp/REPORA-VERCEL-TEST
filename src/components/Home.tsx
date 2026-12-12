import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Github, FolderGit2, Users, UploadCloud, ShieldCheck, LockKeyhole, Globe2, History } from 'lucide-react';
import { GitHubAccount } from '../types';
import { getActiveAccount, getStoredAccounts } from '../utils/githubAccounts';

interface HomeProps { onNavigate: (tab: string) => void; }

export default function Home({ onNavigate }: HomeProps) {
  const [activeAccount, setActiveAccount] = useState<GitHubAccount | null>(null);
  const [accountsCount, setAccountsCount] = useState(0);
  const loadAccount = () => { setActiveAccount(getActiveAccount()); setAccountsCount(getStoredAccounts().length); };
  useEffect(() => { loadAccount(); window.addEventListener('github_accounts_changed', loadAccount); return () => window.removeEventListener('github_accounts_changed', loadAccount); }, []);

  return (
    <div className="home-page space-y-7">
      <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="home-hero">
        <div className="home-hero-copy">
          <span className="home-kicker"><span /> YOUR GITHUB WORKSPACE</span>
          <h1>Build, manage, and<br /><em>ship repositories.</em></h1>
          <p>Upload project, edit source code, dan kelola repository GitHub public maupun private dari satu workspace.</p>
          <div className="home-hero-actions">
            <button onClick={() => onNavigate('upload')} className="home-primary-action"><UploadCloud size={17} /> Upload project <ArrowUpRight size={16} /></button>
            <button onClick={() => onNavigate('repos')} className="home-secondary-action">Explore repositories <ArrowUpRight size={16} /></button>
          </div>
          <div className="home-account-line">
            {activeAccount ? <><img src={activeAccount.avatar_url} alt="" /><span>Connected as <strong>@{activeAccount.login}</strong></span><i /></> : <><Github size={16} /><span>GitHub account belum terhubung.</span><button onClick={() => onNavigate('profile')}>Hubungkan</button></>}
          </div>
        </div>
        <div className="home-hero-art" aria-hidden="true">
          <div className="home-art-orbit orbit-one" /><div className="home-art-orbit orbit-two" />
          <div className="home-art-card"><img src="/repora-icon.webp" alt="" /><div><strong>repora</strong><span>repository workspace</span></div></div>
          <div className="home-art-chip chip-public"><Globe2 size={14} /> Public</div>
          <div className="home-art-chip chip-private"><LockKeyhole size={14} /> Private</div>
          <div className="home-art-code"><span>main</span><span>src/</span><span>index.ts</span><span>README.md</span></div>
        </div>
      </motion.section>

      <section className="home-section-heading"><div><span>WORKSPACE TOOLS</span><h2>Everything in one place.</h2></div><button onClick={() => onNavigate('info')}>Panduan Repora <ArrowUpRight size={15} /></button></section>
      <section className="home-feature-grid">
        <button className="home-feature-card" onClick={() => onNavigate('upload')}><span className="feature-icon"><UploadCloud size={19} /></span><strong>Upload projects</strong><p>Kirim file atau satu folder project ke repository baru.</p><ArrowUpRight size={16} /></button>
        <button className="home-feature-card" onClick={() => onNavigate('repos')}><span className="feature-icon"><FolderGit2 size={19} /></span><strong>Repository manager</strong><p>Jelajahi, edit, rename, download, dan hapus repository.</p><ArrowUpRight size={16} /></button>
        <button className="home-feature-card" onClick={() => onNavigate('profile')}><span className="feature-icon"><Users size={19} /></span><strong>Multiple accounts</strong><p>Hubungkan beberapa akun GitHub dan pindah akun.</p><ArrowUpRight size={16} /></button>
      </section>
      <section className="home-bottom-strip"><div><ShieldCheck size={18} /><span><strong>Account-based access</strong><small>Operasi mengikuti izin token GitHub yang terhubung.</small></span></div><div><History size={18} /><span><strong>Activity history</strong><small>Riwayat upload tersimpan di perangkat ini.</small></span></div><div><span className="home-developer-mark">A</span><span><strong>Developed by Adinata</strong><small>Repora · GitHub Repository Workspace</small></span></div></section>
    </div>
  );
}
