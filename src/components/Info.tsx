import { useState } from 'react';
import { Download, Info as InfoIcon, Code2, Server, PlayCircle, ExternalLink } from 'lucide-react';

interface InfoProps {
  deferredPrompt: any;
}

export default function Info({ deferredPrompt }: InfoProps) {
  const [imgError, setImgError] = useState(false);

  const handleInstall = async () => {
    if (!deferredPrompt) {
      alert('Instalasi PWA (Aplikasi) tidak tersedia saat ini. Fitur ini mungkin tidak berfungsi di dalam iframe atau browser Anda tidak mendukungnya (coba gunakan Chrome atau Safari di tab baru).');
      return;
    }
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      console.log('User accepted the install prompt');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-12 pb-12">
      <div className="text-center space-y-3 border-b border-slate-200 pb-10">
        <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight">Repora</h1>
        <p className="text-slate-400 font-light tracking-wide text-sm">GITHUB REPOSITORY WORKSPACE · DEVELOPED BY ADINATA</p>
      </div>

      <div className="space-y-12">
        {/* App Image / PWA Icon Placeholder */}
        {!imgError ? (
          <img 
            src="/repora-icon.webp" 
            alt="Repora Logo" 
            className="w-full max-w-sm mx-auto aspect-square object-contain rounded-[2rem] shadow-sm border border-slate-200"
            onError={() => setImgError(true)} 
          />
        ) : (
          <div className="w-full aspect-video bg-white border border-slate-200 rounded-[2rem] flex flex-col items-center justify-center text-slate-400 relative overflow-hidden shadow-sm">
            <InfoIcon className="w-10 h-10 mb-3 text-slate-200" />
            <span className="font-medium text-slate-400 text-sm tracking-wide text-center px-4">
              GAMBAR APLIKASI
              <span className="block mt-2 text-xs font-light text-slate-300 normal-case tracking-normal">
                (Gambar tersimpan di <b>/public/repora-icon.webp</b>)
              </span>
            </span>
          </div>
        )}

        <div className="prose prose-slate prose-lg max-w-none space-y-8">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-3 mb-4">
              <InfoIcon className="w-6 h-6 text-slate-900" /> Tentang Aplikasi
            </h2>
            <p className="text-slate-600 font-light leading-relaxed text-base">
              Repora adalah workspace GitHub untuk mengunggah project, menjelajahi repository public maupun private, membaca dan mengedit file, membuat atau menghapus file, mengganti nama repository, mengunduh ZIP, serta menghapus beberapa repository sekaligus. Dikembangkan oleh Adinata untuk alur kerja GitHub tanpa perlu terminal.
            </p>
          </div>

          <div className="bg-white p-8 rounded-[2rem] border border-slate-200 shadow-sm">
            <h3 className="text-xl font-bold text-slate-900 flex items-center gap-3 mb-5">
              <Code2 className="w-5 h-5 text-slate-900" /> Metode & Teknologi
            </h3>
            <p className="text-slate-600 font-light leading-relaxed mb-6 text-base">
              Repora menggunakan <strong>GitHub REST API</strong> melalui <strong>Octokit</strong>. Token Personal Access Token disimpan di browser perangkat Anda dan dikirim saat operasi GitHub dilakukan. Jangan membagikan perangkat atau browser yang sedang terhubung ke akun Anda.
            </p>
            <ul className="space-y-4 text-slate-700 text-base">
              <li className="flex items-start gap-4">
                <div className="bg-slate-50 p-2 rounded-full border border-slate-100 shrink-0">
                  <Server className="w-4 h-4 text-slate-900" />
                </div>
                <span className="font-light leading-relaxed">
                  <strong className="font-semibold text-slate-900">Git Data API (Blobs & Trees):</strong> Berinteraksi langsung dengan database Git internal GitHub. File dikonversi menjadi <em>base64</em>, diunggah sebagai "Blobs", dipetakan dalam "Tree", dan disatukan menjadi sebuah "Commit".
                </span>
              </li>
            </ul>
          </div>
          <div className="bg-white p-8 rounded-[2rem] border border-slate-200 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-xl font-bold text-slate-900 flex items-center gap-3">
                <PlayCircle className="w-5 h-5 text-red-600" /> Tutorial Pembuatan Personal Access Token (PAT)
              </h3>
              <a
                href="https://youtu.be/qV4Y_Kkj-Ls?si=IJFHOhJMd53hyCXY"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-red-600 hover:text-red-700 inline-flex items-center gap-1"
              >
                Buka di YouTube <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-slate-600 font-light leading-relaxed text-sm">
              Panduan video langkah demi langkah untuk membuat Personal Access Token (Classic) di GitHub dengan izin <code>repo</code>, <code>delete_repo</code>, dan <code>read:user</code>.
            </p>
            <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-inner">
              <iframe
                className="absolute inset-0 w-full h-full"
                src="https://www.youtube.com/embed/qV4Y_Kkj-Ls"
                title="Tutorial Cara Membuat Personal Access Token (PAT) GitHub"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
          </div>
        </div>

        <div className="pt-10 border-t border-slate-200 flex flex-col items-center text-center space-y-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">Install sebagai Aplikasi</h3>
            <p className="text-slate-500 font-light max-w-md mx-auto text-sm">
              Pasang aplikasi ini langsung ke perangkat Anda untuk akses instan tanpa membuka peramban.
            </p>
          </div>
          <button
            onClick={handleInstall}
            className="inline-flex items-center justify-center px-8 py-4 text-sm font-medium rounded-full text-white bg-slate-900 hover:bg-slate-800 transition-all shadow-lg shadow-slate-900/10 active:scale-95"
          >
            <Download className="w-4 h-4 mr-3" />
            Install PWA
          </button>
        </div>
      </div>
    </div>
  );
}
