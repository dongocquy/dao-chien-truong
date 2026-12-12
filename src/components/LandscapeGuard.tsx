import React, { useEffect, useState } from 'react';
import { Maximize2, RotateCw } from 'lucide-react';

export async function tryLockLandscape(requestFullscreen = false): Promise<void> {
  try {
    if (requestFullscreen && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen().catch(() => {});
    }
    const orient = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape' | 'landscape-primary') => Promise<void>;
    };
    if (orient && typeof orient.lock === 'function') {
      await orient.lock('landscape').catch(() => {});
    }
  } catch {
    // Gracefully ignore on browsers like iOS Safari that do not allow JS orientation lock
  }
}

interface LandscapeGuardProps {
  onBlockingChange?: (blocked: boolean) => void;
}

export const LandscapeGuard: React.FC<LandscapeGuardProps> = ({ onBlockingChange }) => {
  const [isMobilePortrait, setIsMobilePortrait] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const evaluate = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const isCoarsePointer =
        window.matchMedia('(pointer: coarse)').matches ||
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0;
      const portrait = h > w && w < 820 && isCoarsePointer;
      setIsMobilePortrait(portrait);
      if (!portrait) {
        setDismissed(false);
      }
    };

    evaluate();
    window.addEventListener('resize', evaluate);
    window.addEventListener('orientationchange', evaluate);
    return () => {
      window.removeEventListener('resize', evaluate);
      window.removeEventListener('orientationchange', evaluate);
    };
  }, []);

  const blocking = isMobilePortrait && !dismissed;

  useEffect(() => {
    onBlockingChange?.(blocking);
  }, [blocking, onBlockingChange]);

  if (!blocking) return null;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#0F1419]/96 p-6 text-center text-slate-100 backdrop-blur-md">
      <div className="flex h-20 w-20 items-center justify-center border-2 border-amber-500/70 bg-amber-950/30 text-amber-400">
        <RotateCw className="h-10 w-10" />
      </div>

      <h2 className="mt-5 font-display text-3xl font-extrabold tracking-wide text-white uppercase">
        Xoay Ngang Điện Thoại
      </h2>

      <p className="mt-2 max-w-xs text-sm leading-relaxed text-slate-300">
        Red Falcon được tối ưu cho màn hình ngang để anh có tầm nhìn chiến trường rộng nhất và điều khiển Joystick thoải mái bằng hai ngón cái.
      </p>

      <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5">
        <button
          type="button"
          onClick={() => {
            void tryLockLandscape(true);
          }}
          className="flex items-center justify-center gap-2 whitespace-nowrap border border-red-500 bg-red-600 px-5 py-3 font-display text-base font-extrabold tracking-wide text-white uppercase hover:bg-red-500 cursor-pointer"
        >
          <Maximize2 className="h-4 w-4" />
          Xoay Ngang &amp; Toàn Màn Hình
        </button>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-400 hover:text-slate-200 cursor-pointer"
        >
          Tạm bỏ qua
        </button>
      </div>
    </div>
  );
};
