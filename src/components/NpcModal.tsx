import React from 'react';
import { Flame, Heart, Map as MapIcon, Shield, Swords, Wrench, X } from 'lucide-react';
import {
  EARTH_LANDMARKS,
  getGrenadeCost,
  getMedkitCost,
  NPCS,
} from '../game/data';
import { HudSnapshot } from '../game/types';

interface NpcModalProps {
  npcId: string;
  hud: HudSnapshot;
  onClose: () => void;
  onOpenCharacter: () => void;
  onOpenWorldMap: () => void;
  onFullHeal: () => void;
  onBuyMedkit: () => void;
  onBuyGrenade: () => void;
  onStartArena: () => void;
  onLeaveArena: () => void;
}

export const NpcModal: React.FC<NpcModalProps> = ({
  npcId,
  hud,
  onClose,
  onOpenCharacter,
  onOpenWorldMap,
  onFullHeal,
  onBuyMedkit,
  onBuyGrenade,
  onStartArena,
  onLeaveArena,
}) => {
  const npc = NPCS.find((n) => n.id === npcId) ?? NPCS[0];
  const medkitCost = getMedkitCost();
  const grenadeCost = getGrenadeCost();

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 safe-modal sm:p-4 backdrop-blur-sm">
      <div className="max-h-[92%] w-full max-w-2xl overflow-y-auto border border-slate-700 bg-[#0F1419] text-slate-100 shadow-2xl">
        {/* Header with Pixel Portrait */}
        <div className="flex items-center justify-between border-b border-slate-800 p-4">
          <div className="flex items-center gap-4">
            <img
              src={npc.portrait}
              alt={`Chân dung ${npc.name}`}
              referrerPolicy="no-referrer"
              className="h-16 w-16 border border-slate-700 object-cover"
            />
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-wide text-white uppercase">
                {npc.name}
              </h2>
              <div className="text-xs font-semibold" style={{ color: npc.accentColor }}>
                {npc.roleTitle}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          <p className="border border-slate-800 bg-[#141C24] p-4 text-sm leading-relaxed text-slate-200">
            “{npc.greeting}”
          </p>

          {npc.role === 'commander' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3 border border-slate-800 bg-[#141C24] p-3.5 font-mono text-xs tabular-nums">
                <div>
                  <div className="text-slate-400">Địa danh Địa Cầu</div>
                  <div className="mt-1 text-base font-bold text-emerald-400">
                    {hud.discoveredLandmarks.length} / {EARTH_LANDMARKS.length}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Chúa Tể Rìa Lv.100</div>
                  <div className="mt-1 text-base font-bold text-red-400">
                    {hud.defeatedRimBosses.length} / 4
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Khoảng cách xa nhất</div>
                  <div className="mt-1 text-base font-bold text-sky-300">
                    {hud.maxDistanceTiles} / {hud.worldRadiusTiles}m
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWorldMap();
                  }}
                  className="flex items-center gap-2 whitespace-nowrap border border-sky-500/60 bg-sky-950/60 px-4 py-2 text-xs font-bold text-sky-200 hover:bg-sky-900/70 cursor-pointer"
                >
                  <MapIcon className="h-4 w-4" />
                  Mở Bản Đồ Địa Cầu (M)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCharacter();
                  }}
                  className="flex items-center gap-2 whitespace-nowrap border border-amber-500/60 bg-amber-950/60 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-900/70 cursor-pointer"
                >
                  <Shield className="h-4 w-4" />
                  Xem Trang Bị &amp; Nâng Cấp (C)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (hud.arena.active) onLeaveArena();
                    else onStartArena();
                  }}
                  className="flex items-center gap-2 whitespace-nowrap border border-orange-500/70 bg-orange-950/60 px-4 py-2 text-xs font-bold text-orange-200 hover:bg-orange-900/70 cursor-pointer"
                >
                  <Swords className="h-4 w-4" />
                  {hud.arena.active
                    ? `Rời Đấu Trường (Đợt ${hud.arena.wave})`
                    : `Đấu Trường Sinh Tồn (Kỷ lục: Đợt ${hud.arena.bestWave})`}
                </button>
              </div>
            </div>
          )}

          {npc.role === 'weaponsmith' && (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#141C24] p-4">
              <div className="text-xs text-slate-300">
                Hiện có{' '}
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {hud.scrap.toLocaleString()} Scrap
                </span>{' '}
                để nâng Súng, Quần Áo, Drone và Chó Robot lên Lv.100.
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCharacter();
                }}
                className="flex items-center gap-2 whitespace-nowrap border border-amber-500 bg-amber-600/25 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-600/40 cursor-pointer"
              >
                <Wrench className="h-4 w-4" />
                Mở Xưởng Nâng Cấp Lv.100
              </button>
            </div>
          )}

          {npc.role === 'medic' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#141C24] p-3.5">
                <div className="text-xs text-slate-300">
                  Sinh lực hiện tại:{' '}
                  <span className="font-mono font-bold text-emerald-400 tabular-nums">
                    {hud.hp.toLocaleString()} / {hud.maxHp.toLocaleString()}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onFullHeal}
                  className="flex items-center gap-1.5 whitespace-nowrap border border-emerald-500/70 bg-emerald-950/60 px-4 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900/70 cursor-pointer"
                >
                  <Heart className="h-3.5 w-3.5" />
                  Hồi Đầy Máu (Miễn Phí)
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                <button
                  type="button"
                  disabled={hud.medkits >= hud.maxMedkits || hud.scrap < medkitCost}
                  onClick={onBuyMedkit}
                  className="flex items-center justify-between border border-slate-700 bg-[#141C24] px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:border-emerald-500 disabled:opacity-40 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <Heart className="h-3.5 w-3.5" />
                    Mua Túi Y Tế ({hud.medkits}/{hud.maxMedkits})
                  </span>
                  <span className="font-mono text-amber-300 tabular-nums">{medkitCost}</span>
                </button>
                <button
                  type="button"
                  disabled={hud.grenades >= hud.maxGrenades || hud.scrap < grenadeCost}
                  onClick={onBuyGrenade}
                  className="flex items-center justify-between border border-slate-700 bg-[#141C24] px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:border-orange-500 disabled:opacity-40 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 text-orange-400">
                    <Flame className="h-3.5 w-3.5" />
                    Mua Lựu Đạn ({hud.grenades}/{hud.maxGrenades})
                  </span>
                  <span className="font-mono text-amber-300 tabular-nums">{grenadeCost}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
