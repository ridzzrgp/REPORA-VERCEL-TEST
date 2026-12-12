import React, { useState } from 'react';
import { 
  KeyRound, 
  ShieldCheck, 
  Loader2, 
  AlertCircle, 
  CheckCircle2, 
  ExternalLink, 
  Lock, 
  PlayCircle,
  HelpCircle,
  UploadCloud,
  ChevronRight,
  Eye,
  EyeOff,
  Sun,
  Moon
} from 'lucide-react';
import { verifyAndAddAccount } from '../utils/githubAccounts';
import { motion } from 'motion/react';

interface LoginScreenProps {
  onLoginSuccess: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export default function LoginScreen({ onLoginSuccess, theme, onToggleTheme }: LoginScreenProps) {
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showVideo, setShowVideo] = useState(true);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) {
      setError('Harap masukkan Personal Access Token (PAT) GitHub Anda.');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const added = await verifyAndAddAccount(token.trim());
      setSuccess(`Selamat datang, @${added.login}! Menyiapkan dashboard Anda...`);
      setTimeout(() => {
        onLoginSuccess();
      }, 700);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Gagal memverifikasi token. Pastikan token valid dan memiliki izin yang sesuai.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col justify-between text-slate-900 selection:bg-slate-200">
      {/* Header Bar */}
      <header className="bg-white/80 backdrop-blur-xl border-b border-slate-200/80 sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img 
              src="/repora-icon.webp" 
              alt="Repora Logo" 
              className="w-8 h-8 rounded-xl object-cover shadow-xs" 
            />
            <span className="font-bold text-slate-900 tracking-tight text-base">Repora</span>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={onToggleTheme} className="repora-icon-button" title={theme === 'dark' ? 'Gunakan mode terang' : 'Gunakan mode gelap'} aria-label="Ganti tema">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-600">
              <Lock className="w-3 h-3 text-slate-500" />
              Autentikasi Diperlukan
            </span>
          </div>
        </div>
      </header>

      {/* Main Login Body */}
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 w-full space-y-8 flex-1">
        <div className="text-center space-y-2.5">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.25 }}
            className="flex justify-center mb-4"
          >
            <img 
              src="/repora-icon.webp" 
              alt="Repora Logo" 
              className="w-20 h-20 rounded-3xl object-cover shadow-xl shadow-slate-900/10 border border-slate-200/80" 
            />
          </motion.div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Masuk dengan Personal Access Token
          </h1>
          <p className="text-slate-500 max-w-md mx-auto text-sm font-light">
            Hubungkan akun GitHub Anda untuk mengakses fitur upload file & folder, kelola repository public maupun private, dan edit file langsung.
          </p>
        </div>

        {/* Login Form Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200/90 shadow-xl shadow-slate-200/40 space-y-6"
        >
          {error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-3 text-xs sm:text-sm text-red-700">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
              <div>
                <p className="font-bold">Gagal Masuk</p>
                <p className="mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {success && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-3 text-xs sm:text-sm text-emerald-800">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
              <p className="font-semibold">{success}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                  GitHub Personal Access Token (PAT)
                </label>
                <a
                  href="https://github.com/settings/tokens/new?scopes=repo,delete_repo,read:user&description=Repora%20App"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-slate-700 hover:text-slate-950 flex items-center gap-1"
                >
                  Buat Token Baru <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="relative">
                <input
                  id="pat-input"
                  type={showToken ? "text" : "password"}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="ghp_xxxxxxxxxxxxxxxxxxxx atau github_pat_xxxx"
                  disabled={loading}
                  className="w-full pl-4 pr-12 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-900 focus:border-slate-900 outline-none transition-all text-sm font-mono"
                />
                <button
                  type="button"
                  id="toggle-token-visibility-btn"
                  onClick={() => setShowToken(!showToken)}
                  disabled={loading}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-200/60 transition-colors focus:outline-none"
                  title={showToken ? "Sembunyikan Token" : "Lihat Token"}
                  aria-label={showToken ? "Sembunyikan Token" : "Lihat Token"}
                >
                  {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/70 text-xs text-slate-600 space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-800">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Izin Token yang Diperlukan:</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-mono pt-1">
                <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-semibold flex items-center gap-1">
                  ✓ repo
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-semibold flex items-center gap-1">
                  ✓ delete_repo
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-semibold flex items-center gap-1">
                  ✓ read:user
                </span>
              </div>
            </div>

            <button
              id="submit-login-btn"
              type="submit"
              disabled={loading || !token.trim()}
              className="w-full py-3.5 px-6 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold text-sm transition-all shadow-md active:scale-[0.99] flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Memverifikasi Token GitHub...
                </>
              ) : (
                <>
                  <span>Masuk ke Repora</span>
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </motion.div>

        {/* Video Tutorial Section */}
        <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                <PlayCircle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Tutorial Cara Membuat PAT GitHub</h2>
                <p className="text-xs text-slate-500">Tonton panduan video langkah demi langkah berikut</p>
              </div>
            </div>

            <a
              href="https://youtu.be/qV4Y_Kkj-Ls?si=IJFHOhJMd53hyCXY"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-red-600 hover:text-red-700 inline-flex items-center gap-1"
            >
              Buka di YouTube <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {/* YouTube Video Iframe Embed */}
          <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-inner">
            <iframe
              className="absolute inset-0 w-full h-full"
              src="https://www.youtube.com/embed/qV4Y_Kkj-Ls"
              title="Tutorial Cara Membuat Personal Access Token (PAT) GitHub"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>

          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200/60 text-xs text-slate-600 flex items-start gap-2.5">
            <HelpCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="text-slate-800">Tips Cepat:</strong> Masuk ke akun GitHub Anda, buka <strong className="text-slate-800">Settings &gt; Developer Settings &gt; Personal Access Tokens (Classic)</strong>, buat token baru dengan masa aktif sesuai keinginan Anda, centang izin <strong>repo</strong>, <strong>delete_repo</strong>, & <strong>read:user</strong>, lalu salin token ke kolom di atas.
            </p>
          </div>
        </div>

        {/* Security Guarantee */}
        <div className="text-center py-2 text-xs text-slate-400 flex items-center justify-center gap-2">
          <ShieldCheck className="w-4 h-4 text-slate-400" />
          <span>Token disimpan di LocalStorage browser Anda dan dikirim ke endpoint Repora saat operasi diminta, lalu digunakan untuk mengakses GitHub. Jangan gunakan perangkat bersama saat akun masih terhubung.</span>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-6 border-t border-slate-200/80 bg-white/50 text-center text-xs text-slate-400">
        Repora &copy; 2026 &bull; GitHub Repository Workspace · by Adinata
      </footer>
    </div>
  );
}
