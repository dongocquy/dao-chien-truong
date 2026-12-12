import React from 'react';
import { Play, RotateCcw, Shield, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { ASSETS, MAX_LEVEL } from '../game/data';
import { SavedGameState } from '../game/types';

interface TitleScreenProps {
  savedGame: SavedGameState | null;
  muted: boolean;
  onToggleMute: () => void;
  onContinue: () => void;
  onNewGame: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedGame,
  muted,
  onToggleMute,
  onContinue,
  onNewGame,
}) => {
  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-[#0F1419] text-slate-100">
      {/* Full-bleed Pixel Art Key Art Background */}
      <img
        src={ASSETS.titleKeyArt}
        alt="Ảnh bìa chiến trường Red Falcon 16-bit"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover opacity-50"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0F1419] via-[#0F1419]/85 to-[#0F1419]/55" />

      {/* Mute Button Top-Right */}
      <button
        type="button"
        onClick={onToggleMute}
        className="absolute top-5 right-5 z-20 flex items-center gap-2 border border-slate-700 bg-[#0F1419]/85 px-3 py-2 text-xs font-bold text-slate-200 hover:border-slate-500 cursor-pointer"
      >
        {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-amber-400" />}
        {muted ? 'Âm thanh: Tắt' : 'Âm thanh: Bật'}
      </button>

      {/* Main Content */}
      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-12 md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl space-y-5">
          <div className="font-mono text-xs font-bold tracking-[0.22em] text-red-400 uppercase">
            2.5D PIXEL ART 16-BIT · THẾ GIỚI MỞ ĐỊA CẦU 3000×3000
          </div>

          <h1 className="font-display text-5xl font-black leading-[0.95] tracking-tight text-white uppercase sm:text-6xl">
            RED FALCON
            <span className="block text-amber-400">CHIẾN TRƯỜNG ĐỊA CẦU</span>
          </h1>

          <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
            Khám phá thế giới rộng lớn mô phỏng các địa danh Trái Đất từ Sông Hồng, Amazon, Sahara, Himalaya đến 4 Rìa Cực Địa Cầu Lv.100. Tự động bắn quái, tự động nhặt và thay quần áo phòng thủ mạnh hơn, Drone tự gom đồ khi hết quái — tập trung cày cấp và nâng toàn bộ trang bị, súng, Drone &amp; Chó Robot lên Cấp 100!
          </p>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {savedGame ? (
              <>
                <button
                  type="button"
                  onClick={onContinue}
                  className="flex items-center gap-2.5 whitespace-nowrap border border-red-500 bg-red-600 px-6 py-3.5 font-display text-lg font-extrabold tracking-wide text-white uppercase shadow-lg hover:bg-red-500 cursor-pointer"
                >
                  <Play className="h-5 w-5 fill-current" />
                  Tiếp Tục Chiến Dịch (Lv.{savedGame.level})
                </button>
                <button
                  type="button"
                  onClick={onNewGame}
                  className="flex items-center gap-2 whitespace-nowrap border border-slate-600 bg-slate-900/90 px-5 py-3.5 text-sm font-bold text-slate-200 hover:border-slate-400 hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  Chơi Mới
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onNewGame}
                className="flex items-center gap-2.5 whitespace-nowrap border border-red-500 bg-red-600 px-7 py-3.5 font-display text-lg font-extrabold tracking-wide text-white uppercase shadow-lg hover:bg-red-500 cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                Xuất Kích Ngay
              </button>
            )}
          </div>

          {savedGame && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-slate-400 tabular-nums">
              <span className="text-amber-300">
                Cấp {savedGame.level}/{MAX_LEVEL}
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
        <div className="w-full max-w-sm border border-slate-700/90 bg-[#0F1419]/92 p-5 shadow-2xl backdrop-blur-sm">
          <div className="mb-3 flex items-center gap-2 font-display text-lg font-extrabold tracking-wide text-amber-300 uppercase">
            <Sparkles className="h-4 w-4" />
            Cơ Chế Chiến Đấu &amp; Cày Đồ
          </div>

          <div className="space-y-2.5 text-xs text-slate-300">
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Di chuyển</span>
              <span className="text-right font-mono text-slate-400">Click chuột hoặc WASD</span>
            </div>
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Tự động nổ súng</span>
              <span className="text-right font-mono text-emerald-400">Ưu tiên gần trỏ chuột (V)</span>
            </div>
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Drone &amp; Chó Robot</span>
              <span className="text-right font-mono text-sky-300">Tự bắn · Drone tự nhặt đồ</span>
            </div>
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Quần áo phòng thủ</span>
              <span className="text-right font-mono text-amber-300">Tự rớt · Tự mặc đồ xịn hơn</span>
            </div>
            <div className="flex justify-between gap-3 border-b border-slate-800 pb-2">
              <span className="font-semibold text-white">Né đòn / Lựu đạn / Y tế</span>
              <span className="text-right font-mono text-slate-400">Space · Q · F</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="font-semibold text-white">Xưởng Lv.100 / Bản đồ</span>
              <span className="text-right font-mono text-slate-400">Phím C · Phím M</span>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Để chinh phục 4 Rìa Địa Cầu theo mọi hướng, hãy nâng Cấp 100 cho Đặc Nhiệm, Súng, 4 món Quần Áo, Drone và Chó Robot!
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
