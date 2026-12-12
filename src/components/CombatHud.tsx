import React, { useEffect, useRef } from 'react';
import {
  Crosshair,
  Flame,
  Heart,
  Map as MapIcon,
  Pause,
  Shield,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {
  BIOME_LABELS,
  GEAR_SLOTS,
  RARITY_CONFIG,
  WEAPON_ORDER,
  WEAPONS,
} from '../game/data';
import { HudSnapshot, ToastMessage, WeaponId } from '../game/types';
import { EarthWorld, TileType } from '../game/worldMap';

interface CombatHudProps {
  hud: HudSnapshot;
  world: EarthWorld | null;
  toasts: ToastMessage[];
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenCharacter: () => void;
  onOpenWorldMap: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onUseMedkit: () => void;
  onThrowGrenade: () => void;
  onToggleAutoFire: () => void;
}

const SLOT_SHORT: Record<string, string> = {
  helmet: 'Mũ',
  jacket: 'Áo',
  pants: 'Quần',
  boots: 'Giày',
};

function tileRadarColor(tile: TileType): string {
  switch (tile) {
    case TileType.WATER:
      return '#174263';
    case TileType.BRIDGE:
      return '#8a5d32';
    case TileType.DIRT_ROAD:
    case TileType.DESERT_ROAD:
      return '#826748';
    case TileType.CAMP_FLOOR:
      return '#3c5442';
    case TileType.SAND:
      return '#9a6e40';
    case TileType.CANYON_FLOOR:
      return '#854c32';
    case TileType.SNOW:
      return '#7b94a6';
    case TileType.VOLCANIC:
      return '#382524';
    case TileType.SAKURA_GRASS:
      return '#4c5749';
    case TileType.STEEL_FLOOR:
    case TileType.HAZARD_FLOOR:
      return '#354150';
    case TileType.JUNGLE_CLIFF:
    case TileType.DESERT_MESA:
    case TileType.ICE_CLIFF:
    case TileType.BASALT_CLIFF:
    case TileType.STEEL_WALL:
      return '#111821';
    default:
      return '#264b2e';
  }
}

export const CombatHud: React.FC<CombatHudProps> = ({
  hud,
  world,
  toasts,
  muted,
  onToggleMute,
  onPause,
  onOpenCharacter,
  onOpenWorldMap,
  onSelectWeapon,
  onUseMedkit,
  onThrowGrenade,
  onToggleAutoFire,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas || !world) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 148;
    const radiusTiles = 36;
    const stepTiles = 2;
    const cells = (radiusTiles * 2) / stepTiles;
    const cellPx = size / cells;

    ctx.fillStyle = '#0c1218';
    ctx.fillRect(0, 0, size, size);

    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        const tc = hud.playerTileX - radiusTiles + gx * stepTiles;
        const tr = hud.playerTileY - radiusTiles + gy * stepTiles;
        const tile = world.getTile(tc, tr);
        ctx.fillStyle = tileRadarColor(tile);
        ctx.fillRect(gx * cellPx, gy * cellPx, cellPx + 0.5, cellPx + 0.5);
      }
    }

    const toPx = (delta: number) => size / 2 + (delta / radiusTiles) * (size / 2);

    for (const ent of hud.minimapEntities) {
      const ex = toPx(ent.dx);
      const ey = toPx(ent.dy);
      if (ent.kind === 'npc') {
        ctx.fillStyle = '#10B981';
        ctx.fillRect(ex - 2.5, ey - 2.5, 5, 5);
      } else if (ent.kind === 'landmark') {
        ctx.fillStyle = ent.unlocked ? '#38BDF8' : '#F59E0B';
        ctx.fillRect(ex - 3, ey - 3, 6, 6);
      } else if (ent.kind === 'boss') {
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(ex - 4, ey - 4, 8, 8);
      } else if (ent.kind === 'elite') {
        ctx.fillStyle = '#FBBF24';
        ctx.fillRect(ex - 2.5, ey - 2.5, 5, 5);
      } else if (ent.kind === 'loot') {
        ctx.fillStyle = '#C084FC';
        ctx.fillRect(ex - 2, ey - 2, 4, 4);
      } else {
        ctx.fillStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
      }
    }

    // Player marker at center
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(size / 2 - 3, size / 2 - 3, 6, 6);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(size / 2 - 1.5, size / 2 - 1.5, 3, 3);
  }, [world, hud.playerTileX, hud.playerTileY, hud.minimapEntities]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const xpPct =
    hud.level >= hud.maxLevel
      ? 100
      : Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const biomeMeta = BIOME_LABELS[hud.biome];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 select-none">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-4">
        {/* TOP-LEFT: Commando Vitals, Defense, Gear & Companions */}
        <div className="pointer-events-auto w-[332px] border border-slate-700/80 bg-[#0F1419]/90 p-3 shadow-2xl backdrop-blur-sm">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-mono font-bold tabular-nums">
              <span className="text-amber-400">
                LV.{hud.level}/{hud.maxLevel}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-sky-300">LC {hud.combatPower.toLocaleString()}</span>
            </div>
            <div className="flex items-center gap-1.5 font-mono font-bold text-amber-300 tabular-nums">
              <Wrench className="h-3.5 w-3.5 text-amber-400" />
              <span>{hud.scrap.toLocaleString()}</span>
            </div>
          </div>

          {/* HP Bar */}
          <div className="mt-2">
            <div className="mb-1 flex items-center justify-between text-[11px] font-semibold">
              <span className="flex items-center gap-1 text-red-400">
                <Heart className="h-3 w-3 fill-red-500 text-red-500" />
                HP
              </span>
              <span className="font-mono text-slate-200 tabular-nums">
                {hud.hp.toLocaleString()} / {hud.maxHp.toLocaleString()}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden bg-slate-900 ring-1 ring-slate-700">
              <div
                className="h-full bg-gradient-to-r from-red-600 to-rose-400 transition-all duration-150"
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          {/* Defense + Stamina + XP */}
          <div className="mt-2 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-300">
            <span className="flex items-center gap-1 text-emerald-400">
              <Shield className="h-3 w-3" />
              Thủ {hud.totalDef.toLocaleString()}
            </span>
            <span className="text-slate-400">Giảm {hud.damageReductionPct}% sát thương</span>
          </div>

          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <div>
              <div className="h-1.5 w-full overflow-hidden bg-slate-900">
                <div
                  className="h-full bg-sky-400 transition-all duration-100"
                  style={{ width: `${stamPct}%` }}
                />
              </div>
              <div className="mt-0.5 text-[10px] text-slate-400">Thể lực (Space)</div>
            </div>
            <div>
              <div className="h-1.5 w-full overflow-hidden bg-slate-900">
                <div
                  className="h-full bg-amber-400 transition-all duration-150"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
              <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-400">
                <span>Kinh nghiệm</span>
                {hud.skillPoints > 0 && (
                  <button
                    type="button"
                    onClick={onOpenCharacter}
                    className="font-mono font-bold text-amber-300 underline hover:text-amber-200 cursor-pointer"
                  >
                    +{hud.skillPoints} ĐKN
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Equipped Clothing Summary (Zero-pill inline text) */}
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-800 pt-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums">
              {GEAR_SLOTS.map((slot, idx) => {
                const item = hud.gear[slot];
                const upg = hud.gearUpgradeLevels[slot] ?? 1;
                const rConf = RARITY_CONFIG[item.rarity];
                return (
                  <React.Fragment key={slot}>
                    {idx > 0 && <span className="text-slate-700">·</span>}
                    <span style={{ color: rConf.color }} title={`${item.name} (Lv.${item.itemLevel}, Cường hoá +${upg})`}>
                      {SLOT_SHORT[slot]}+{upg}
                    </span>
                  </React.Fragment>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onOpenCharacter}
              className="whitespace-nowrap font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              Đồ (C)
            </button>
          </div>

          {/* Companions & Auto-Fire Status */}
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-800 pt-2 text-[11px]">
            <div className="min-w-0 truncate text-slate-300">
              <span className="font-mono font-semibold text-sky-300 tabular-nums">
                Drone Lv.{hud.droneLevel}
              </span>
              <span className="mx-1.5 text-slate-600">·</span>
              <span className="font-mono font-semibold text-amber-300 tabular-nums">
                K9 Lv.{hud.dogLevel}
              </span>
              {hud.companions.droneLooting ? (
                <span className="ml-2 font-semibold text-emerald-400">Drone đang nhặt đồ</span>
              ) : hud.companions.lockedTargetName ? (
                <span className="ml-2 text-slate-400">{hud.companions.lockedTargetName}</span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onToggleAutoFire}
              className={`shrink-0 whitespace-nowrap border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                hud.autoFireEnabled
                  ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300 hover:bg-emerald-900/70'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
              title="Bật/tắt nhân vật tự bắn quái gần trỏ chuột (Phím V)"
            >
              Tự bắn (V): {hud.autoFireEnabled ? 'BẬT' : 'TẮT'}
            </button>
          </div>
        </div>

        {/* TOP-CENTER: Boss Health Bar + Toasts */}
        <div className="flex flex-1 flex-col items-center gap-2 px-4">
          {hud.activeBoss && (
            <div className="w-full max-w-md border border-red-600/80 bg-[#0F1419]/92 p-3 shadow-2xl">
              <div className="flex items-center justify-between text-xs">
                <span className="font-display text-base font-extrabold tracking-wide text-red-400 uppercase">
                  {hud.activeBoss.name}
                </span>
                <span className="font-mono text-slate-300 tabular-nums">
                  Lv.{hud.activeBoss.level} · Pha {hud.activeBoss.phase}
                </span>
              </div>
              <div className="mt-1.5 h-3 w-full overflow-hidden bg-slate-900 ring-1 ring-red-900">
                <div
                  className="h-full bg-gradient-to-r from-red-700 via-red-500 to-amber-400 transition-all duration-150"
                  style={{
                    width: `${Math.max(0, Math.min(100, (hud.activeBoss.hp / Math.max(1, hud.activeBoss.maxHp)) * 100))}%`,
                  }}
                />
              </div>
              <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
                <span>{hud.activeBoss.title}</span>
                <span>
                  {hud.activeBoss.hp.toLocaleString()} / {hud.activeBoss.maxHp.toLocaleString()}
                </span>
              </div>
            </div>
          )}

          {toasts.length > 0 && (
            <div className="flex w-full max-w-md flex-col gap-1.5">
              {toasts.slice(-3).map((t) => (
                <div
                  key={t.id}
                  className={`border px-3 py-1.5 text-center text-xs font-semibold shadow-lg backdrop-blur-sm ${
                    t.tone === 'reward'
                      ? 'border-amber-500/50 bg-[#1A232D]/92 text-amber-200'
                      : t.tone === 'warning'
                      ? 'border-red-500/60 bg-red-950/90 text-red-200'
                      : t.tone === 'quest'
                      ? 'border-emerald-500/60 bg-emerald-950/90 text-emerald-200'
                      : 'border-slate-700 bg-[#0F1419]/90 text-slate-200'
                  }`}
                >
                  {t.text}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Earth Radar Minimap, Zone Level & Quick Controls */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="border border-slate-700/80 bg-[#0F1419]/90 p-2.5 shadow-2xl backdrop-blur-sm">
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div
                  className="truncate font-display text-sm font-bold tracking-wide uppercase"
                  style={{ color: biomeMeta.color }}
                >
                  {hud.landmarkName}
                </div>
                <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                  Quái Lv.{hud.zoneLevel} · Cách căn cứ {hud.distanceFromBase}m
                </div>
              </div>
              <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                {hud.playerTileX},{hud.playerTileY}
              </div>
            </div>

            <div className="relative overflow-hidden border border-slate-700">
              <canvas
                ref={minimapRef}
                width={148}
                height={148}
                className="block h-[148px] w-[148px] cursor-pointer"
                onClick={onOpenWorldMap}
                title="Mở Bản Đồ Địa Cầu (M)"
              />
            </div>

            <div className="mt-2 flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={onOpenCharacter}
                className="flex flex-1 items-center justify-center gap-1 whitespace-nowrap border border-amber-500/50 bg-amber-950/50 px-2 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-900/60 cursor-pointer"
              >
                <Wrench className="h-3.5 w-3.5" />
                Nâng Cấp (C)
              </button>
              <button
                type="button"
                onClick={onOpenWorldMap}
                className="flex flex-1 items-center justify-center gap-1 whitespace-nowrap border border-sky-500/50 bg-sky-950/50 px-2 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-900/60 cursor-pointer"
              >
                <MapIcon className="h-3.5 w-3.5" />
                Địa Cầu (M)
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className="border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={onPause}
                className="border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                title="Tạm dừng (Esc)"
              >
                <Pause className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM BAR: Interact Prompt + Weapon Belt & Tactical Items */}
      <div className="flex flex-col items-center gap-2.5">
        {hud.interactPrompt && (
          <div className="border border-amber-500/70 bg-[#0F1419]/92 px-4 py-2 text-center shadow-xl">
            <div className="text-xs font-bold text-amber-300">
              [E] {hud.interactPrompt.label}
            </div>
            <div className="text-[11px] text-slate-400">{hud.interactPrompt.sublabel}</div>
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-2 border border-slate-700/80 bg-[#0F1419]/92 px-3 py-2 shadow-2xl backdrop-blur-sm">
          {/* 4 Contra Weapons */}
          <div className="flex items-center gap-1.5">
            {WEAPON_ORDER.map((wId, idx) => {
              const def = WEAPONS[wId];
              const unlocked = hud.unlockedWeapons.includes(wId);
              const active = hud.activeWeapon === wId;
              const lv = hud.weaponLevels[wId] ?? 1;
              return (
                <button
                  key={wId}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onSelectWeapon(wId)}
                  className={`relative flex h-12 w-16 flex-col items-center justify-center border transition-colors ${
                    active
                      ? 'border-amber-400 bg-amber-500/20 text-white'
                      : unlocked
                      ? 'border-slate-700 bg-slate-900/90 text-slate-300 hover:border-slate-500 cursor-pointer'
                      : 'border-slate-800 bg-slate-950/70 text-slate-600 cursor-not-allowed'
                  }`}
                  title={unlocked ? `${def.name} (Lv.${lv}/100)` : `Mở khoá ${def.name} trong Xưởng (C)`}
                >
                  <span className="absolute top-0.5 left-1 font-mono text-[9px] text-slate-500">
                    {idx + 1}
                  </span>
                  <span
                    className="font-display text-lg font-extrabold leading-none"
                    style={{ color: unlocked ? def.color : '#475569' }}
                  >
                    {def.code}
                  </span>
                  <span className="mt-0.5 font-mono text-[9px] text-slate-400 tabular-nums">
                    {unlocked ? `Lv.${lv}` : 'Khoá'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mx-1 h-8 w-px bg-slate-800" />

          {/* Tactical Grenade & Medkit */}
          <button
            type="button"
            onClick={onThrowGrenade}
            disabled={hud.grenades <= 0 || hud.grenadeCooldown > 0}
            className="flex h-12 min-w-[68px] flex-col items-center justify-center border border-slate-700 bg-slate-900/90 px-2 text-slate-200 hover:border-orange-400 disabled:opacity-45 cursor-pointer"
            title="Ném Lựu Đạn (Phím Q)"
          >
            <div className="flex items-center gap-1 text-orange-400">
              <Flame className="h-3.5 w-3.5" />
              <span className="font-mono text-xs font-bold tabular-nums">
                {hud.grenades}/{hud.maxGrenades}
              </span>
            </div>
            <span className="text-[10px] text-slate-400">Lựu đạn (Q)</span>
          </button>

          <button
            type="button"
            onClick={onUseMedkit}
            disabled={hud.medkits <= 0 || hud.hp >= hud.maxHp}
            className="flex h-12 min-w-[68px] flex-col items-center justify-center border border-slate-700 bg-slate-900/90 px-2 text-slate-200 hover:border-emerald-400 disabled:opacity-45 cursor-pointer"
            title="Dùng Túi Cứu Thương (Phím F)"
          >
            <div className="flex items-center gap-1 text-emerald-400">
              <Heart className="h-3.5 w-3.5" />
              <span className="font-mono text-xs font-bold tabular-nums">
                {hud.medkits}/{hud.maxMedkits}
              </span>
            </div>
            <span className="text-[10px] text-slate-400">Hồi máu (F)</span>
          </button>

          <div className="hidden items-center gap-1.5 pl-2 text-[11px] text-slate-400 lg:flex">
            <Crosshair className="h-3.5 w-3.5 text-slate-500" />
            <span>Click để di chuyển · Tự bắn &amp; Tự nhặt đồ</span>
          </div>
        </div>
      </div>
    </div>
  );
};
