import React from 'react';
import { Minus, Plus, RotateCcw, ShieldAlert, SlidersHorizontal, Skull, UserMinus, X } from 'lucide-react';
import {
  clampDifficulty,
  computeDifficultyModifiers,
  getDifficultyTier,
  MAX_DIFFICULTY,
} from '../game/data';

interface DifficultyModalProps {
  difficulty: number;
  onChangeDifficulty: (nextLevel: number) => void;
  onClose: () => void;
}

const PRESET_TICKS = [0, 25, 50, 75, 100] as const;

export const DifficultyModal: React.FC<DifficultyModalProps> = ({
  difficulty,
  onChangeDifficulty,
  onClose,
}) => {
  const level = clampDifficulty(difficulty);
  const dm = computeDifficultyModifiers(level);
  const tier = getDifficultyTier(level);

  const bonusPct = Math.round(dm.relativeBonusRatio * 100);
  const powerPct = Math.round(dm.relativePowerRatio * 100);
  const powerLossPct = 100 - powerPct;
  const resourcePct = Math.round(dm.relativeResourceRatio * 100);
  const resourceLossPct = 100 - resourcePct;
  const speedGainPct = Math.round((dm.relativeMonsterSpeedMult - 1) * 100);
  const fireRateGainPct = Math.round((dm.relativeMonsterFireRateMult - 1) * 100);

  const adjust = (delta: number) => {
    onChangeDifficulty(clampDifficulty(level + delta));
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 safe-modal sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[94%] w-full max-w-2xl flex-col border border-slate-700 bg-[#0F1419] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2.5 sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 shrink-0 text-amber-400" />
              <h2 className="truncate font-display text-lg sm:text-2xl font-extrabold tracking-wide text-white uppercase">
                Quản Trị Độ Khó (Admin)
              </h2>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400">
              Mức cơ bản là 0 · Mỗi +1 điểm: Tăng mạnh nhân vật -1 điểm, Sức mạnh quái vật +1 điểm.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            aria-label="Đóng"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto p-3.5 sm:p-5">
          {/* Primary Slider & Stepper Control */}
          <div className="border border-slate-800 bg-[#141C24] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <div className="font-mono text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                  ĐỘ KHÓ HIỆN TẠI
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span
                    className="font-mono text-3xl sm:text-4xl font-black leading-none tabular-nums"
                    style={{ color: tier.color }}
                  >
                    {level}
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-500 tabular-nums">
                    / {MAX_DIFFICULTY}
                  </span>
                </div>
              </div>

              <div className="text-right">
                <div className="font-mono text-[10px] font-bold tracking-widest text-slate-500 uppercase">
                  CẤP ĐỘ THỬ THÁCH
                </div>
                <div
                  className="font-display text-lg sm:text-xl font-extrabold tracking-wide uppercase"
                  style={{ color: tier.color }}
                >
                  {tier.label}
                </div>
              </div>
            </div>

            {/* Range Slider */}
            <div className="mt-3.5">
              <input
                type="range"
                min={0}
                max={MAX_DIFFICULTY}
                step={1}
                value={level}
                onChange={(e) => onChangeDifficulty(Number(e.target.value))}
                aria-label="Thanh trượt độ khó trò chơi từ 0 đến 100"
                className="h-2.5 w-full cursor-pointer appearance-none bg-slate-900 accent-amber-400"
              />
              <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] tabular-nums">
                {PRESET_TICKS.map((tick) => (
                  <button
                    key={tick}
                    type="button"
                    onClick={() => onChangeDifficulty(tick)}
                    className={`px-1 py-0.5 transition-colors cursor-pointer ${
                      level === tick
                        ? 'font-black text-amber-300 underline'
                        : 'text-slate-500 hover:text-slate-200'
                    }`}
                  >
                    {tick === 0 ? '0 (Cơ bản)' : tick}
                  </button>
                ))}
              </div>
            </div>

            {/* Precision Steppers */}
            <div className="mt-3 grid grid-cols-5 gap-1.5 sm:gap-2">
              <button
                type="button"
                disabled={level <= 0}
                onClick={() => adjust(-10)}
                className="flex items-center justify-center gap-0.5 whitespace-nowrap border border-slate-700 bg-slate-900 px-2 py-2 font-mono text-xs font-bold text-slate-200 hover:border-slate-500 disabled:opacity-35 cursor-pointer"
              >
                -10
              </button>
              <button
                type="button"
                disabled={level <= 0}
                onClick={() => adjust(-1)}
                className="flex items-center justify-center gap-1 whitespace-nowrap border border-emerald-600/60 bg-emerald-950/40 px-2 py-2 font-mono text-xs font-bold text-emerald-300 hover:bg-emerald-900/50 disabled:opacity-35 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
                1
              </button>
              <button
                type="button"
                disabled={level === 0}
                onClick={() => onChangeDifficulty(0)}
                className="flex items-center justify-center gap-1 whitespace-nowrap border border-slate-700 bg-slate-900 px-2 py-2 text-[11px] font-bold text-slate-300 hover:border-amber-400 hover:text-amber-200 disabled:opacity-35 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Mức 0
              </button>
              <button
                type="button"
                disabled={level >= MAX_DIFFICULTY}
                onClick={() => adjust(1)}
                className="flex items-center justify-center gap-1 whitespace-nowrap border border-amber-500/70 bg-amber-950/45 px-2 py-2 font-mono text-xs font-bold text-amber-300 hover:bg-amber-900/55 disabled:opacity-35 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                1
              </button>
              <button
                type="button"
                disabled={level >= MAX_DIFFICULTY}
                onClick={() => adjust(10)}
                className="flex items-center justify-center gap-0.5 whitespace-nowrap border border-red-500/70 bg-red-950/50 px-2 py-2 font-mono text-xs font-bold text-red-300 hover:bg-red-900/60 disabled:opacity-35 cursor-pointer"
              >
                +10
              </button>
            </div>
          </div>

          {/* 2-Column Live Breakdown */}
          <div className="grid gap-3 short-landscape:grid-cols-2 sm:grid-cols-2">
            {/* Player Power Reduction */}
            <div className="border border-sky-800/60 bg-[#141C24] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-display text-sm sm:text-base font-extrabold text-sky-300 uppercase">
                  <UserMinus className="h-4 w-4 shrink-0" />
                  Tăng Mạnh Nhân Vật
                </div>
                <span className="font-mono text-xs font-black text-amber-300 tabular-nums">
                  {dm.playerBoostPoints}/100 điểm
                </span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden bg-slate-900">
                <div
                  className={`h-full transition-all duration-150 ${
                    dm.playerBoostPoints >= 70
                      ? 'bg-emerald-400'
                      : dm.playerBoostPoints >= 35
                      ? 'bg-amber-400'
                      : 'bg-red-500'
                  }`}
                  style={{ width: `${dm.playerBoostPoints}%` }}
                />
              </div>

              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-1.5">
                  <span className="text-slate-300">Thẻ, Bộ Đồ, Chiến Công &amp; Chỉ Số</span>
                  <span className="shrink-0 font-mono font-bold text-amber-300 tabular-nums">
                    {bonusPct}% {level > 0 ? `(-${level}%)` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-1.5">
                  <span className="text-slate-300">Súng, Drone, K9 &amp; Giáp cường hoá</span>
                  <span className="shrink-0 font-mono font-bold text-sky-300 tabular-nums">
                    {powerPct}% {powerLossPct > 0 ? `(-${powerLossPct}%)` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">Kinh nghiệm (XP) &amp; Scrap</span>
                  <span className="shrink-0 font-mono font-bold text-slate-200 tabular-nums">
                    {resourcePct}% {resourceLossPct > 0 ? `(-${resourceLossPct}%)` : ''}
                  </span>
                </div>
              </div>
            </div>

            {/* Monster Power Escalation */}
            <div className="border border-red-800/60 bg-[#141C24] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-display text-sm sm:text-base font-extrabold text-red-400 uppercase">
                  <Skull className="h-4 w-4 shrink-0" />
                  Sức Mạnh Quái Vật
                </div>
                <span className="font-mono text-xs font-black text-red-300 tabular-nums">
                  {dm.monsterPowerPoints}/200 điểm
                </span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden bg-slate-900">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 via-orange-500 to-red-600 transition-all duration-150"
                  style={{ width: `${(dm.monsterPowerPoints / 200) * 100}%` }}
                />
              </div>

              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-1.5">
                  <span className="text-slate-300">Máu (HP) Quái &amp; Boss</span>
                  <span className="shrink-0 font-mono font-bold text-red-400 tabular-nums">
                    +{level}% ({dm.relativeMonsterMult.toFixed(2)}x)
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-1.5">
                  <span className="text-slate-300">Sát thương Quái &amp; Boss</span>
                  <span className="shrink-0 font-mono font-bold text-orange-400 tabular-nums">
                    +{level}% ({dm.relativeMonsterMult.toFixed(2)}x)
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-300">Tốc chạy / Tốc bắn Quái</span>
                  <span className="shrink-0 font-mono font-bold text-amber-300 tabular-nums">
                    +{speedGainPct}% / +{fireRateGainPct}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Info & Confirm */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Thay đổi có hiệu lực ngay lập tức lên nhân vật và toàn bộ quái trên bản đồ.
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="whitespace-nowrap border border-amber-400 bg-amber-500 px-5 py-2 font-display text-sm font-extrabold text-slate-950 uppercase hover:bg-amber-400 cursor-pointer"
            >
              Áp Dụng &amp; Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
