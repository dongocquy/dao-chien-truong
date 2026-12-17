import React, { useEffect } from 'react';
import { Flame, Sparkles, Zap } from 'lucide-react';
import { PerkDraftChoice } from '../game/types';

interface PerkDraftModalProps {
  choices: PerkDraftChoice[];
  remainingDrafts: number;
  onChoose: (index: number) => void;
  onDefer: () => void;
}

export const PerkDraftModal: React.FC<PerkDraftModalProps> = ({
  choices,
  remainingDrafts,
  onChoose,
  onDefer,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Digit1' && choices[0]) onChoose(0);
      else if (e.code === 'Digit2' && choices[1]) onChoose(1);
      else if (e.code === 'Digit3' && choices[2]) onChoose(2);
      else if (e.code === 'Escape') onDefer();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choices, onChoose, onDefer]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06090D]/82 backdrop-blur-xs safe-modal">
      <div className="flex max-h-full w-full max-w-[780px] flex-col overflow-hidden border border-amber-500/60 bg-[#0F1419] shadow-2xl">
        {/* Compact Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-[#141C24] px-3.5 py-2 sm:px-5 sm:py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
            <h2 className="truncate font-display text-base font-extrabold tracking-wide text-amber-300 uppercase sm:text-lg">
              Chọn Thẻ Kỹ Năng Chiến Đấu
            </h2>
            {remainingDrafts > 1 && (
              <span className="shrink-0 border border-amber-500/50 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 tabular-nums">
                Còn {remainingDrafts} lượt
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onDefer}
            className="shrink-0 whitespace-nowrap border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white cursor-pointer"
          >
            Để sau
          </button>
        </div>

        {/* 3-Card Grid (fits landscape phones without clipping) */}
        <div className="grid grid-cols-1 gap-2.5 overflow-y-auto p-3 short-landscape:grid-cols-3 sm:grid-cols-3 sm:gap-3 sm:p-4">
          {choices.map((choice, idx) => {
            const isEvo = choice.kind === 'evolution';
            return (
              <button
                key={`${choice.kind}_${choice.perkId ?? choice.weaponId ?? idx}`}
                type="button"
                onClick={() => onChoose(idx)}
                className={`group relative flex flex-col justify-between border p-3 text-left transition-all active:scale-[0.98] cursor-pointer ${
                  isEvo
                    ? 'border-amber-400 bg-gradient-to-b from-amber-950/60 via-[#181E26] to-[#11171F] hover:border-amber-300'
                    : 'border-slate-700/90 bg-[#141C24] hover:border-sky-400/80 hover:bg-[#19232E]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1 font-mono text-[10px] font-extrabold uppercase tracking-wider"
                      style={{ color: choice.accentColor }}
                    >
                      {isEvo ? (
                        <>
                          <Flame className="h-3.5 w-3.5" />
                          SIÊU VŨ KHÍ ★
                        </>
                      ) : (
                        <>
                          <Zap className="h-3.5 w-3.5" />
                          {choice.subtitle}
                        </>
                      )}
                    </span>
                    <span className="font-mono text-[10px] font-bold text-slate-500">[{idx + 1}]</span>
                  </div>

                  <div
                    className="mt-1.5 font-display text-base font-extrabold leading-tight sm:text-lg"
                    style={{ color: isEvo ? '#FDE68A' : '#F8FAFC' }}
                  >
                    {choice.title}
                  </div>

                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                    {choice.description}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-800/90 pt-2">
                  <span className="font-mono text-[11px] font-bold tabular-nums text-slate-400">
                    {isEvo
                      ? 'TIẾN HOÁ VĨNH VIỄN'
                      : choice.currentLevel === 0
                      ? `Mới · Lv.1/${choice.maxLevel}`
                      : `Lv.${choice.currentLevel} → Lv.${choice.nextLevel}/${choice.maxLevel}`}
                  </span>
                  <span
                    className={`whitespace-nowrap px-2 py-0.5 text-[11px] font-extrabold uppercase ${
                      isEvo
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-sky-500/20 text-sky-300 group-hover:bg-sky-400 group-hover:text-slate-950'
                    }`}
                  >
                    Chọn
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
