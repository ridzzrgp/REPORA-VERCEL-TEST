import { useState, useEffect } from 'react';
import { UploadHistoryItem } from '../types';
import { ExternalLink, Clock, Trash2, Github, AlertTriangle, Download } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function History() {
  const [history, setHistory] = useState<UploadHistoryItem[]>([]);
  const [showClearModal, setShowClearModal] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('github_up_history');
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (e) {
        console.error('Failed to parse history', e);
      }
    }
  }, []);

  const confirmClearHistory = () => {
    localStorage.removeItem('github_up_history');
    setHistory([]);
    setShowClearModal(false);
  };

  const deleteSingleHistory = (id: string, name: string) => {
    const updated = history.filter(item => item.id !== id);
    localStorage.setItem('github_up_history', JSON.stringify(updated));
    setHistory(updated);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4 border-b border-slate-200 pb-6">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900">Riwayat Upload</h2>
          <p className="text-slate-500 mt-1 font-light">Daftar repository yang pernah Anda buat dari sesi peramban ini.</p>
        </div>
        {history.length > 0 && (
          <button 
            id="clear-all-history-btn"
            onClick={() => setShowClearModal(true)} 
            className="text-slate-400 hover:text-slate-900 px-4 py-2 rounded-full flex items-center gap-2 text-xs font-semibold transition-colors hover:bg-slate-100 self-start sm:self-auto"
          >
            <Trash2 className="w-3.5 h-3.5" /> Bersihkan Riwayat
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-3xl border border-slate-200/60 shadow-xs p-8">
          <Clock className="w-12 h-12 text-slate-200 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-slate-900 mb-2">Belum Ada Riwayat</h3>
          <p className="text-slate-500 max-w-sm mx-auto font-light text-sm">
            Anda belum mengunggah repository apa pun. Semua repository yang berhasil diunggah akan tercatat secara otomatis di sini.
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {history.map((item) => (
            <div key={item.id} className="bg-white p-5 rounded-3xl border border-slate-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all hover:shadow-md hover:border-slate-300">
              <div className="flex items-center gap-4">
                <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 shrink-0">
                  <Github className="w-6 h-6 text-slate-700" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-slate-900">{item.repoName}</h3>
                    {item.accountLogin && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                        @{item.accountLogin}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-light text-slate-400 flex items-center gap-1.5 mt-0.5">
                    <Clock className="w-3 h-3" /> 
                    {new Date(item.date).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short'
                    })}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                <a
                  href={`${item.repoUrl}/archive/refs/heads/main.zip`}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={`${item.repoName}.zip`}
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-full transition-colors"
                  title="Download ZIP Repository"
                  aria-label="Download ZIP Repository"
                >
                  <Download className="w-4 h-4" />
                </a>
                <a
                  href={item.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center px-4 py-2 bg-slate-50 text-slate-700 hover:bg-slate-900 hover:text-white text-xs font-semibold rounded-full transition-colors shrink-0 border border-slate-200 hover:border-slate-900"
                >
                  Buka di GitHub <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                </a>
                <button
                  onClick={() => deleteSingleHistory(item.id, item.repoName)}
                  className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
                  title="Hapus dari riwayat"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Clear History Modal */}
      <AnimatePresence>
        {showClearModal && (
          <div 
            id="clear-history-modal-overlay"
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              id="clear-history-modal"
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
                  Bersihkan Semua Riwayat?
                </h3>
                <p className="text-slate-500 text-xs mt-1.5 leading-relaxed font-light">
                  Semua catatan upload repository lokal ({history.length} item) pada peramban ini akan dihapus. Repository asli di akun GitHub Anda tetap aman dan tidak akan terhapus.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  id="cancel-clear-history-btn"
                  onClick={() => setShowClearModal(false)}
                  className="px-5 py-2.5 rounded-full text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="button"
                  id="confirm-clear-history-btn"
                  onClick={confirmClearHistory}
                  className="px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-sm"
                >
                  Ya, Bersihkan
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
