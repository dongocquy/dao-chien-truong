import React from 'react';
import { Play, RotateCcw, Shield, SlidersHorizontal, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { ASSETS, getDifficultyTier, MAX_DIFFICULTY, MAX_LEVEL } from '../game/data';
import { SavedGameState } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  savedGame: SavedGameState | null;
  difficulty: number;
  muted: boolean;
  onToggleMute: () => void;
  onOpenDifficulty: () => void;
  onContinue: () => void;
  onNewGame: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedGame,
  difficulty,
  muted,
  onToggleMute,
  onOpenDifficulty,
  onContinue,
  onNewGame,
}) => {
  const diffTier = getDifficultyTier(difficulty);
  return (
    <div className="relative flex h-full w-full flex-col overflow-y-auto bg-[#0F1419] text-slate-100 safe-top safe-bottom">
      {/* Full-bleed Pixel Art Key Art Background */}
      <img
        src={ASSETS.titleKeyArt}
        alt="Ảnh bìa chiến trường Red Falcon 16-bit"
        referrerPolicy="no-referrer"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-45"
      />
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-b md:bg-gradient-to-r from-[#0F1419] via-[#0F1419]/85 to-[#0F1419]/60" />

      {/* Top Controls Bar */}
      <div className="relative z-20 flex flex-wrap items-center justify-end gap-2 px-4 pt-3 sm:px-6 sm:pt-5">
        <button
          type="button"
          onClick={onOpenDifficulty}
          className="flex items-center gap-1.5 whitespace-nowrap border border-slate-700 bg-[#0F1419]/85 px-3 py-2 text-xs font-bold text-slate-200 hover:border-amber-400 cursor-pointer"
          style={{ borderColor: difficulty > 0 ? `${diffTier.color}88` : undefined }}
          title={`Quản Trị Độ Khó (Admin): ${difficulty}/${MAX_DIFFICULTY} · ${diffTier.label}`}
        >
          <SlidersHorizontal className="h-4 w-4" style={{ color: diffTier.color }} />
          <span className="font-mono tabular-nums" style={{ color: diffTier.color }}>
            Admin ĐK: {difficulty}/{MAX_DIFFICULTY}
          </span>
        </button>
        <PWAInstallButton compact />
        <button
          type="button"
          onClick={onToggleMute}
          className="flex items-center gap-1.5 whitespace-nowrap border border-slate-700 bg-[#0F1419]/85 px-3 py-2 text-xs font-bold text-slate-200 hover:border-slate-500 cursor-pointer"
        >
          {muted ? (
            <VolumeX className="h-4 w-4 text-slate-400" />
          ) : (
            <Volume2 className="h-4 w-4 text-amber-400" />
          )}
          <span>{muted ? 'Tắt âm' : 'Âm thanh'}</span>
        </button>
      </div>

      {/* Main Content */}
      <div className="relative z-10 mx-auto my-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-4 sm:px-6 short-landscape:flex-row short-landscape:items-center short-landscape:justify-between short-landscape:gap-5 short-landscape:py-2 md:flex-row md:items-center md:justify-between md:gap-8">
        <div className="max-w-xl space-y-3 sm:space-y-4 short-landscape:space-y-2.5">
          <div className="font-mono text-[11px] sm:text-xs font-bold tracking-[0.2em] text-red-400 uppercase">
            2.5D PIXEL ART 16-BIT · THẾ GIỚI MỞ ĐỊA CẦU
          </div>

          <h1 className="font-display text-4xl font-black leading-[0.95] tracking-tight text-white uppercase short-landscape:text-4xl sm:text-6xl">
            RED FALCON
            <span className="block text-amber-400">CHIẾN TRƯỜNG ĐỊA CẦU</span>
          </h1>

          <p className="text-xs leading-relaxed text-slate-300 sm:text-base short-landscape:text-xs">
            Khám phá thế giới rộng lớn mô phỏng các địa danh Trái Đất từ Sông Hồng, Amazon, Sahara, Himalaya đến 4 Rìa Cực Địa Cầu Lv.100. Tự động bắn quái, tự động mặc quần áo phòng thủ mạnh hơn và Drone tự gom đồ khi hết quái!
          </p>

          {/* Primary Actions */}
          <div className="flex flex-col gap-2.5 pt-1 short-landscape:flex-row short-landscape:flex-wrap short-landscape:items-center sm:flex-row sm:flex-wrap sm:items-center">
            {savedGame ? (
              <>
                <button
                  type="button"
                  onClick={onContinue}
                  className="flex items-center justify-center gap-2.5 whitespace-nowrap border border-red-500 bg-red-600 px-6 py-3.5 font-display text-lg font-extrabold tracking-wide text-white uppercase shadow-lg hover:bg-red-500 cursor-pointer"
                >
                  <Play className="h-5 w-5 fill-current" />
                  Tiếp Tục (Lv.{savedGame.level})
                </button>
                <button
                  type="button"
                  onClick={onNewGame}
                  className="flex items-center justify-center gap-2 whitespace-nowrap border border-slate-600 bg-slate-900/90 px-5 py-3 text-sm font-bold text-slate-200 hover:border-slate-400 hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Chơi Mới
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onNewGame}
                className="flex items-center justify-center gap-2.5 whitespace-nowrap border border-red-500 bg-red-600 px-7 py-3.5 font-display text-lg font-extrabold tracking-wide text-white uppercase shadow-lg hover:bg-red-500 cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                Xuất Kích Ngay
              </button>
            )}
            <PWAInstallButton />
          </div>

          {savedGame && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-slate-400 tabular-nums">
              <span className="text-amber-300">
                Lv.{savedGame.level}/{MAX_LEVEL}
              </span>
              <span>·</span>
              <span>Drone Lv.{savedGame.droneLevel}</span>
              <span>·</span>
              <span>K9 Lv.{savedGame.dogLevel}</span>
              <span>·</span>
              <span>{savedGame.scrap.toLocaleString()} Scrap</span>
              <span>·</span>
              <span>Rìa Lv.100: {savedGame.defeatedRimBosses?.length ?? 0}/4</span>
            </div>
          )}
        </div>

        {/* Right Info Card: Core Controls & Auto-Farm Loop */}
        <div className="w-full short-landscape:max-w-[300px] md:max-w-sm border border-slate-700/90 bg-[#0F1419]/92 p-4 sm:p-5 short-landscape:p-3.5 shadow-2xl backdrop-blur-sm">
          <div className="mb-3 flex items-center gap-2 font-display text-base sm:text-lg font-extrabold tracking-wide text-amber-300 uppercase">
            <Sparkles className="h-4 w-4" />
            Điều Khiển Mobile &amp; PC
          </div>

          <div className="space-y-2 text-xs text-slate-300">
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Di chuyển</span>
              <span className="text-right font-mono text-slate-400">Joystick · Chạm đất · WASD</span>
            </div>
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Tự động nổ súng</span>
              <span className="text-right font-mono text-emerald-400">Tự nhắm quái gần nhất</span>
            </div>
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Drone &amp; Chó Robot</span>
              <span className="text-right font-mono text-sky-300">Tự bắn · Drone tự nhặt đồ</span>
            </div>
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Quần áo phòng thủ</span>
              <span className="text-right font-mono text-amber-300">Tự rớt · Tự mặc đồ xịn hơn</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="font-semibold text-white">Xưởng Lv.100 / Bản đồ</span>
              <span className="text-right font-mono text-slate-400">Nút trên HUD · Phím C / M</span>
            </div>
          </div>

          <div className="mt-3.5 flex items-start gap-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Chơi mượt ngoại tuyến như app di động gốc. Nâng Lv.100 cho Nhân vật, Súng, Quần Áo, Drone và Chó Robot để chinh phục 4 Rìa Địa Cầu!
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
