import React from 'react';
import { AlertTriangle, Megaphone, Play, RotateCcw, Shield, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { SystemConfig } from '../../shared/systemConfig';
import { ASSETS, getDifficultyTier } from '../game/data';
import { SavedGameState } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  savedGame: SavedGameState | null;
  systemConfig: SystemConfig;
  muted: boolean;
  onToggleMute: () => void;
  onContinue: () => void;
  onNewGame: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedGame,
  systemConfig,
  muted,
  onToggleMute,
  onContinue,
  onNewGame,
}) => {
  const difficulty = systemConfig.difficulty.level;
  const maxDifficulty = systemConfig.difficulty.maxDifficulty;
  const maxLevel = systemConfig.world.maxLevel;
  const diffTier = getDifficultyTier(difficulty);
  const maintenance = systemConfig.general.maintenanceMode;
  const announcement = systemConfig.general.announcementText.trim();
  const announcementTone = systemConfig.general.announcementTone;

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
      <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-4 pt-3 sm:px-6 sm:pt-5">
        <div className="font-mono text-xs text-slate-300 tabular-nums">
          <span>Độ khó máy chủ: </span>
          <span className="font-bold" style={{ color: diffTier.color }}>
            {difficulty}/{maxDifficulty}
          </span>
          <span className="mx-1.5 text-slate-600">·</span>
          <span style={{ color: diffTier.color }}>{diffTier.label}</span>
        </div>

        <div className="flex items-center gap-2">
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
      </div>

      {/* Live Server Announcement Banner */}
      {announcement && (
        <div className="relative z-20 mx-auto mt-2 w-full max-w-5xl px-4 sm:px-6">
          <div
            className={`flex items-center gap-2 border px-3.5 py-2 text-xs font-medium ${
              announcementTone === 'warning'
                ? 'border-red-500/60 bg-red-950/75 text-red-100'
                : announcementTone === 'event'
                ? 'border-amber-500/60 bg-amber-950/75 text-amber-100'
                : 'border-sky-500/60 bg-sky-950/75 text-sky-100'
            }`}
          >
            <Megaphone className="h-3.5 w-3.5 shrink-0" />
            <span>{announcement}</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="relative z-10 mx-auto my-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-4 sm:px-6 short-landscape:flex-row short-landscape:items-center short-landscape:justify-between short-landscape:gap-5 short-landscape:py-2 md:flex-row md:items-center md:justify-between md:gap-8">
        <div className="max-w-xl space-y-3 sm:space-y-4 short-landscape:space-y-2.5">
          <div className="font-mono text-[11px] sm:text-xs font-bold tracking-[0.2em] text-red-400 uppercase">
            3D GÓC NHÌN THỨ 3 · THẾ GIỚI MỞ &amp; BÍ CẢNH HANG ĐỘNG
          </div>

          <h1 className="font-display text-4xl font-black leading-[0.95] tracking-tight text-white uppercase short-landscape:text-4xl sm:text-6xl">
            {systemConfig.general.gameTitle}
            <span className="block text-amber-400">{systemConfig.general.gameSubtitle}</span>
          </h1>

          <p className="text-xs leading-relaxed text-slate-300 sm:text-base short-landscape:text-xs">
            Bắn súng 3D góc nhìn thứ 3 trên Địa Cầu rộng lớn và đột kích các Bí Cảnh Hang Động để săn Boss, mở rương trang bị hiếm. Hỗ trợ cả ngắm bắn thủ công lẫn Auto-Fire, Drone tự nhặt đồ và tự mặc giáp xịn hơn!
          </p>

          {/* Maintenance Notice OR Primary Actions */}
          {maintenance ? (
            <div className="flex items-start gap-2.5 border border-red-500/70 bg-red-950/70 p-4 text-sm text-red-100">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
              <div>
                <div className="font-display text-base font-bold uppercase text-red-300">
                  Máy chủ đang bảo trì
                </div>
                <p className="mt-1 text-xs leading-relaxed text-red-100/90">
                  {systemConfig.general.maintenanceMessage}
                </p>
              </div>
            </div>
          ) : (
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
          )}

          {savedGame && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-slate-400 tabular-nums">
              <span className="text-amber-300">
                Lv.{savedGame.level}/{maxLevel}
              </span>
              <span>·</span>
              <span>Drone Lv.{savedGame.droneLevel}</span>
              <span>·</span>
              <span>K9 Lv.{savedGame.dogLevel}</span>
              <span>·</span>
              <span>{savedGame.scrap.toLocaleString()} Scrap</span>
              <span>·</span>
              <span>Rìa Lv.{maxLevel}: {savedGame.defeatedRimBosses?.length ?? 0}/4</span>
            </div>
          )}
        </div>

        {/* Right Info Card: Core 3D TPS Controls & Bí Cảnh Loop */}
        <div className="w-full short-landscape:max-w-[300px] md:max-w-sm border border-slate-700/90 bg-[#0F1419]/92 p-4 sm:p-5 short-landscape:p-3.5 shadow-2xl">
          <div className="mb-3 flex items-center gap-2 font-display text-base sm:text-lg font-extrabold tracking-wide text-amber-300 uppercase">
            <Sparkles className="h-4 w-4" />
            Điều Khiển 3D Mobile &amp; PC
          </div>

          <div className="space-y-2 text-xs text-slate-300">
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Di chuyển &amp; Xoay 3D</span>
              <span className="text-right font-mono text-slate-400">WASD / Joystick · Kéo xoay</span>
            </div>
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Ngắm bắn TPS</span>
              <span className="text-right font-mono text-emerald-400">Giữ bắn tay · Hoặc bật Auto</span>
            </div>
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Bí Cảnh Hang Động</span>
              <span className="text-right font-mono text-purple-300">Vào cửa hang / Mở Bản đồ (M)</span>
            </div>
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Drone &amp; Chó Robot K9</span>
              <span className="text-right font-mono text-sky-300">Hỗ trợ 3D · Tự gom chiến lợi phẩm</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="font-semibold text-white">Xưởng Lv.{maxLevel} / Tương tác</span>
              <span className="text-right font-mono text-slate-400">Phím C · Phím E mở rương/hang</span>
            </div>
          </div>

          <div className="mt-3.5 flex items-start gap-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Chơi mượt ngang màn hình trên Mobile &amp; PC. Quét sạch Bí Cảnh Hang Động, nâng cấp Lv.{maxLevel} để chinh phục 4 Rìa Địa Cầu!
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
