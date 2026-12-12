import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex items-center justify-center gap-2 whitespace-nowrap border border-emerald-500/70 bg-emerald-950/75 font-bold text-emerald-200 transition-colors hover:bg-emerald-900/80 cursor-pointer ${
          compact ? 'px-3 py-2 text-xs' : 'px-5 py-3 text-sm'
        } ${fullWidth ? 'w-full' : ''}`}
      >
        <Download className="h-4 w-4 shrink-0 text-emerald-400" />
        <span>Cài App Di Động</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center justify-center gap-2 whitespace-nowrap border border-sky-500/70 bg-sky-950/75 font-bold text-sky-200 transition-colors hover:bg-sky-900/80 cursor-pointer ${
            compact ? 'px-3 py-2 text-xs' : 'px-5 py-3 text-sm'
          } ${fullWidth ? 'w-full' : ''}`}
        >
          <Smartphone className="h-4 w-4 shrink-0 text-sky-400" />
          <span>Cài lên iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm border border-slate-700 bg-[#0F1419] p-5 text-left text-slate-100 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="font-display text-xl font-extrabold tracking-wide text-white uppercase">
                  Cài Red Falcon lên iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-3 text-sm text-slate-300">
                <p className="flex items-start gap-2.5">
                  <span className="font-mono font-bold text-amber-400">1.</span>
                  <span>
                    Nhấn nút <strong className="inline-flex items-center gap-1 text-white"><Share className="h-3.5 w-3.5 text-sky-400" /> Chia sẻ</strong> ở thanh công cụ trình duyệt Safari.
                  </span>
                </p>
                <p className="flex items-start gap-2.5">
                  <span className="font-mono font-bold text-amber-400">2.</span>
                  <span>
                    Cuộn xuống và chọn <strong className="text-white">Thêm vào Màn hình chính (Add to Home Screen)</strong>.
                  </span>
                </p>
                <p className="flex items-start gap-2.5">
                  <span className="font-mono font-bold text-amber-400">3.</span>
                  <span>
                    Nhấn <strong className="text-emerald-400">Thêm</strong> để chơi toàn màn hình và hỗ trợ ngoại tuyến như ứng dụng gốc.
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full border border-slate-700 bg-slate-800 py-2.5 text-xs font-bold text-white uppercase hover:bg-slate-700 cursor-pointer"
              >
                Đã Hiểu
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
