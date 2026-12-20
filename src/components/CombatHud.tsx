import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Camera,
  Cpu,
  Crosshair,
  DoorOpen,
  Droplets,
  Flame,
  Heart,
  Magnet,
  Map as MapIcon,
  Mountain,
  Pause,
  Repeat,
  Shield,
  Snowflake,
  Sparkles,
  Square,
  Swords,
  Timer,
  Video,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  BIOME_LABELS,
  GEAR_SET_ORDER,
  GEAR_SETS,
  getDifficultyTier,
  PERK_ORDER,
  PERKS,
  WEAPON_EVOLUTIONS,
  WEAPON_ORDER,
  WEAPONS,
} from '../game/data';
import { GearSetId, HudSnapshot, PerkId, ToastMessage, WeaponId } from '../game/types';
import { GraphicsQualityMode } from '../game/vfx3d';
import {
  clientToLocal,
  computeLogicalViewport,
  LANDSCAPE_STAGE_RESIZE_EVENT,
} from '../game/viewport';
import { EarthWorld, TileType } from '../game/worldMap';
import { MobileJoystick } from './MobileJoystick';

const PERK_SHORT_META: Record<
  PerkId,
  { code: string; Icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }> }
> = {
  vampiric: { code: 'HM', Icon: Droplets },
  chain_lightning: { code: 'SL', Icon: Zap },
  cluster_grenade: { code: 'LC', Icon: Flame },
  ricochet: { code: 'ĐN', Icon: Repeat },
  cryo_rounds: { code: 'BĂ', Icon: Snowflake },
  rapid_reload: { code: 'TĐ', Icon: Timer },
  drone_overclock: { code: 'ĐĐ', Icon: Cpu },
  lucky_scavenger: { code: 'KB', Icon: Magnet },
};

interface CombatHudProps {
  hud: HudSnapshot;
  world: EarthWorld | null;
  toasts: ToastMessage[];
  muted: boolean;
  graphicsQuality: GraphicsQualityMode;
  isRecording: boolean;
  recordSeconds: number;
  onTakeScreenshot: () => void;
  onToggleRecord: () => void;
  onToggleGraphicsQuality: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenCharacter: () => void;
  onOpenWorldMap: () => void;
  onOpenPerkDraft: () => void;
  onTriggerOverdrive: () => void;
  onLeaveArena: () => void;
  onLeaveDungeon: () => void;
  onSelectWeapon: (id: WeaponId) => void;
  onUseMedkit: () => void;
  onThrowGrenade: () => void;
  onToggleAutoFire: () => void;
  onDodgeRoll: () => void;
  onInteract: () => void;
  onJoystickMove: (dx: number, dy: number) => void;
  onCameraLook: (deltaYaw: number, deltaPitch: number) => void;
  onManualFireChange: (down: boolean) => void;
}

function formatRecordDuration(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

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

function useViewportLayout() {
  const [layout, setLayout] = useState(() => {
    const vp = computeLogicalViewport();
    return {
      isTouchOrCompact:
        vp.isCoarsePointer || vp.forcedLandscape || vp.width < 960 || vp.height <= 540,
      isNarrowPortrait: !vp.forcedLandscape && vp.width < 520,
    };
  });

  useEffect(() => {
    const update = () => {
      const vp = computeLogicalViewport();
      setLayout({
        isTouchOrCompact:
          vp.isCoarsePointer || vp.forcedLandscape || vp.width < 960 || vp.height <= 540,
        isNarrowPortrait: !vp.forcedLandscape && vp.width < 520,
      });
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.addEventListener(LANDSCAPE_STAGE_RESIZE_EVENT, update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.removeEventListener(LANDSCAPE_STAGE_RESIZE_EVENT, update);
    };
  }, []);

  return layout;
}

export const CombatHud: React.FC<CombatHudProps> = ({
  hud,
  world,
  toasts,
  muted,
  graphicsQuality,
  isRecording,
  recordSeconds,
  onTakeScreenshot,
  onToggleRecord,
  onToggleGraphicsQuality,
  onToggleMute,
  onPause,
  onOpenCharacter,
  onOpenWorldMap,
  onOpenPerkDraft,
  onTriggerOverdrive,
  onLeaveArena,
  onLeaveDungeon,
  onSelectWeapon,
  onUseMedkit,
  onThrowGrenade,
  onToggleAutoFire,
  onDodgeRoll,
  onInteract,
  onJoystickMove,
  onCameraLook,
  onManualFireChange,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const lookPointerIdRef = useRef<number | null>(null);
  const lookLastPosRef = useRef<{ x: number; y: number } | null>(null);
  const [firingHeld, setFiringHeld] = useState(false);
  const [skillInspectorOpen, setSkillInspectorOpen] = useState(false);
  const [showPerfMonitor, setShowPerfMonitor] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('ec_show_perf') !== '0';
    } catch {
      return true;
    }
  });
  const [perfExpanded, setPerfExpanded] = useState(false);
  const { isTouchOrCompact, isNarrowPortrait } = useViewportLayout();

  const togglePerfMonitor = () => {
    setShowPerfMonitor((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('ec_show_perf', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const radarSize = isNarrowPortrait ? 64 : isTouchOrCompact ? 76 : 112;

  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas || !world) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 128;
    const radiusTiles = hud.dungeon ? 28 : 36;
    const stepTiles = 2;
    const cells = (radiusTiles * 2) / stepTiles;
    const cellPx = size / cells;

    if (hud.dungeon) {
      // Dark tactical cavern radar inside Bí Cảnh
      ctx.fillStyle = '#111620';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let g = 16; g < size; g += 16) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(size, g);
        ctx.stroke();
      }
    } else {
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
    }

    const toPx = (delta: number) => size / 2 + (delta / radiusTiles) * (size / 2);

    // Draw TPS camera FOV cone centered on player
    const lookAngle = hud.tps.cameraYaw - Math.PI / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(size / 2, size / 2);
    ctx.arc(size / 2, size / 2, 26, lookAngle - 0.42, lookAngle + 0.42);
    ctx.closePath();
    ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
    ctx.fill();
    ctx.restore();

    for (const ent of hud.minimapEntities) {
      const ex = toPx(ent.dx);
      const ey = toPx(ent.dy);
      if (ex < -6 || ex > size + 6 || ey < -6 || ey > size + 6) continue;
      if (ent.kind === 'dungeon') {
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#0F1419';
        ctx.fillRect(-4.5, -4.5, 9, 9);
        ctx.fillStyle = ent.unlocked ? '#34D399' : '#C084FC';
        ctx.fillRect(-3, -3, 6, 6);
        ctx.restore();
      } else if (ent.kind === 'npc') {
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
      } else if (ent.kind === 'event') {
        ctx.fillStyle = '#0F1419';
        ctx.fillRect(ex - 4, ey - 4, 8, 8);
        ctx.fillStyle = '#FBBF24';
        ctx.fillRect(ex - 3, ey - 3, 6, 6);
      } else if (ent.kind === 'loot') {
        ctx.fillStyle = '#C084FC';
        ctx.fillRect(ex - 2, ey - 2, 4, 4);
      } else {
        ctx.fillStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
      }
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(size / 2 - 3, size / 2 - 3, 6, 6);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(size / 2 - 1.5, size / 2 - 1.5, 3, 3);
  }, [
    world,
    hud.playerTileX,
    hud.playerTileY,
    hud.minimapEntities,
    hud.dungeon,
    hud.tps.cameraYaw,
  ]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const shieldPct =
    hud.maxShieldHp > 0 ? Math.max(0, Math.min(100, (hud.shieldHp / hud.maxShieldHp) * 100)) : 0;
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const xpPct =
    hud.level >= hud.maxLevel
      ? 100
      : Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const overdriveDuration = Math.max(1, hud.skillState?.overdriveDurationSec ?? 8);
  const overdriveActive = hud.overdriveActiveTimer > 0;
  const overdrivePct = overdriveActive
    ? Math.max(0, Math.min(100, (hud.overdriveActiveTimer / overdriveDuration) * 100))
    : Math.max(0, Math.min(100, hud.overdriveCharge));
  const overdriveReady = hud.overdriveCharge >= 100 && !overdriveActive;
  const dodgeReady = hud.stamina >= 24;
  const dodgeActive = (hud.skillState?.dodgeActiveTimer ?? 0) > 0;
  const recentProcs = hud.skillState?.recentProcs ?? {};
  const lowHpAlert = hpPct < 45 && hud.medkits > 0;
  const grenadeAutoFillPct = Math.max(
    0,
    Math.min(
      100,
      ((hud.autoGrenadeInterval - hud.autoGrenadeCooldown) /
        Math.max(0.1, hud.autoGrenadeInterval)) *
        100
    )
  );
  const workshopBadgeCount = hud.skillPoints + hud.claimableAchievements.length;
  const biomeMeta = BIOME_LABELS[hud.biome];
  const diffTier = getDifficultyTier(hud.difficulty);

  const ownedPerks = useMemo(
    () =>
      PERK_ORDER.filter((id) => (hud.perks[id] ?? 0) > 0).map((id) => ({
        id,
        level: hud.perks[id] ?? 0,
        def: PERKS[id],
        meta: PERK_SHORT_META[id],
      })),
    [hud.perks]
  );

  const activeGearSets = useMemo(
    () =>
      GEAR_SET_ORDER.filter((sid) => (hud.activeSetCounts[sid] ?? 0) >= 2).map((sid) => ({
        id: sid as GearSetId,
        count: hud.activeSetCounts[sid] ?? 0,
        def: GEAR_SETS[sid],
      })),
    [hud.activeSetCounts]
  );

  const activeWeaponEvolved = hud.evolvedWeapons.includes(hud.activeWeapon);

  // TPS Crosshair metrics
  const reticleSpread = Math.round(7 + Math.min(18, hud.tps.recoilSpread * 16));
  const reticleColor = hud.tps.targetLocked ? '#F87171' : 'rgba(248, 250, 252, 0.9)';
  const hitAlpha = Math.max(0, Math.min(1, hud.tps.hitMarkerAlpha));
  const hitColor = hud.tps.hitMarkerCrit ? '#FDE047' : '#FFFFFF';

  const centerAlerts = (
    <div className="flex w-full max-w-[360px] flex-col items-center gap-1">
      {hud.dungeon && (
        <div className="pointer-events-auto flex w-full items-center justify-between gap-2 border border-purple-500/80 bg-[#0F1419]/92 px-2.5 py-1.5 shadow-lg">
          <div className="flex min-w-0 items-center gap-1.5 text-[11px]">
            <Mountain className="h-3.5 w-3.5 shrink-0 text-purple-400" />
            <span className="truncate font-display font-extrabold tracking-wide text-purple-300 uppercase">
              {hud.dungeon.name}
            </span>
            <span className="shrink-0 font-mono text-[10px] text-slate-300 tabular-nums">
              {hud.dungeon.cleared && !hud.dungeon.chestAvailable
                ? 'Đã chinh phục'
                : hud.dungeon.chestAvailable
                ? 'Mở Rương Kho Báu!'
                : hud.dungeon.bossSpawned
                ? 'ĐẤU BOSS BÍ CẢNH!'
                : `Phòng ${hud.dungeon.currentRoom}/${hud.dungeon.totalRooms} · Còn ${hud.dungeon.enemiesRemaining}`}
            </span>
          </div>
          <button
            type="button"
            onClick={onLeaveDungeon}
            className="flex shrink-0 items-center gap-1 whitespace-nowrap border border-red-500/65 bg-red-950/75 px-1.5 py-0.5 text-[10px] font-bold text-red-200 hover:bg-red-900 cursor-pointer"
          >
            <DoorOpen className="h-3 w-3" />
            Rời Hang
          </button>
        </div>
      )}

      {hud.arena.active && !hud.dungeon && (
        <div className="pointer-events-auto flex w-full items-center justify-between gap-2 border border-amber-500/75 bg-[#0F1419]/92 px-2.5 py-1 shadow-lg">
          <div className="flex min-w-0 items-center gap-1.5 text-[11px]">
            <Swords className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="truncate font-display font-extrabold text-amber-300 uppercase">
              Đợt {hud.arena.wave}
            </span>
            <span className="shrink-0 font-mono text-[10px] text-slate-300 tabular-nums">
              {hud.arena.nextWaveCountdown > 0.2
                ? `Đợt mới: ${Math.ceil(hud.arena.nextWaveCountdown)}s`
                : `Còn ${hud.arena.enemiesRemaining} quái`}
            </span>
          </div>
          <button
            type="button"
            onClick={onLeaveArena}
            className="shrink-0 whitespace-nowrap border border-red-500/60 bg-red-950/70 px-1.5 py-0.5 text-[10px] font-bold text-red-200 hover:bg-red-900 cursor-pointer"
          >
            Rời
          </button>
        </div>
      )}

      {hud.worldEvent && !hud.arena.active && !hud.dungeon && (
        <div className="w-full border border-amber-500/70 bg-[#0F1419]/90 px-2.5 py-1 shadow-lg">
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="truncate font-bold text-amber-300">{hud.worldEvent.label}</span>
            <span className="shrink-0 font-mono text-slate-300 tabular-nums">
              {hud.worldEvent.distanceMeters}m
              {hud.worldEvent.kind === 'airdrop'
                ? ` · ${hud.worldEvent.progressPct}%`
                : ` · HP ${hud.worldEvent.progressPct}%`}
            </span>
          </div>
          <div className="mt-1 h-1 w-full overflow-hidden bg-slate-900">
            <div
              className={`h-full transition-all duration-150 ${
                hud.worldEvent.kind === 'airdrop' ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
              style={{ width: `${Math.max(2, hud.worldEvent.progressPct)}%` }}
            />
          </div>
        </div>
      )}

      {hud.pendingPerkDrafts > 0 && (
        <button
          type="button"
          onClick={onOpenPerkDraft}
          className="pointer-events-auto flex items-center gap-1.5 border border-amber-400 bg-amber-500/25 px-3 py-1 text-[11px] font-extrabold text-amber-200 shadow-lg hover:bg-amber-500/35 active:scale-95 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          <span>Chọn Thẻ Kỹ Năng (+{hud.pendingPerkDrafts})</span>
        </button>
      )}

      {hud.activeBoss && (
        <div className="w-full border border-red-600/80 bg-[#0F1419]/92 px-2.5 py-1.5 shadow-xl">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate font-display text-sm font-extrabold tracking-wide text-red-400 uppercase">
              {hud.activeBoss.name}
            </span>
            <span className="shrink-0 font-mono text-[10px] text-slate-300 tabular-nums">
              Lv.{hud.activeBoss.level} · P{hud.activeBoss.phase}
            </span>
          </div>
          <div className="relative mt-1 h-2.5 w-full overflow-hidden bg-slate-900 ring-1 ring-red-900">
            <div
              className="h-full bg-gradient-to-r from-red-700 via-red-500 to-amber-400 transition-all duration-150"
              style={{
                width: `${Math.max(
                  0,
                  Math.min(100, (hud.activeBoss.hp / Math.max(1, hud.activeBoss.maxHp)) * 100)
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {toasts.length > 0 && (
        <div className="flex w-full flex-col gap-1">
          {toasts.slice(-2).map((t) => (
            <div
              key={t.id}
              className={`border px-2.5 py-1 text-center text-[11px] font-semibold shadow-md ${
                t.tone === 'reward'
                  ? 'border-amber-500/60 bg-[#1A232D]/94 text-amber-200'
                  : t.tone === 'warning'
                  ? 'border-red-500/65 bg-red-950/94 text-red-200'
                  : t.tone === 'quest'
                  ? 'border-emerald-500/65 bg-emerald-950/94 text-emerald-200'
                  : 'border-slate-700 bg-[#0F1419]/92 text-slate-200'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-hud select-none">
      {/* MOBILE / TOUCH RIGHT-SIDE TPS CAMERA LOOK ZONE (sits behind HUD buttons) */}
      {isTouchOrCompact && (
        <div
          className="pointer-events-auto absolute inset-y-12 right-0 left-[36%] z-0 touch-none"
          aria-label="Vuốt để xoay góc nhìn 3D"
          onPointerDown={(e) => {
            if (lookPointerIdRef.current !== null) return;
            lookPointerIdRef.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            lookLastPosRef.current = clientToLocal(e.currentTarget, e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (lookPointerIdRef.current !== e.pointerId || !lookLastPosRef.current) return;
            const pos = clientToLocal(e.currentTarget, e.clientX, e.clientY);
            const dx = pos.x - lookLastPosRef.current.x;
            const dy = pos.y - lookLastPosRef.current.y;
            lookLastPosRef.current = pos;
            if (dx !== 0 || dy !== 0) {
              onCameraLook(dx * 0.0068, dy * 0.0046);
            }
          }}
          onPointerUp={(e) => {
            if (lookPointerIdRef.current === e.pointerId) {
              lookPointerIdRef.current = null;
              lookLastPosRef.current = null;
            }
          }}
          onPointerCancel={(e) => {
            if (lookPointerIdRef.current === e.pointerId) {
              lookPointerIdRef.current = null;
              lookLastPosRef.current = null;
            }
          }}
        />
      )}

      {/* CENTER TPS CROSSHAIR & HIT MARKER */}
      <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
        <div className="relative h-0 w-0">
          {/* Center dot */}
          <span
            className="absolute -top-[1.5px] -left-[1.5px] h-[3px] w-[3px] rounded-full shadow-[0_0_2px_rgba(0,0,0,0.95)]"
            style={{ backgroundColor: reticleColor }}
          />
          {/* Top tick */}
          <span
            className="absolute -left-[1px] h-[7px] w-[2px] shadow-[0_0_2px_rgba(0,0,0,0.95)]"
            style={{
              bottom: `${reticleSpread}px`,
              backgroundColor: reticleColor,
            }}
          />
          {/* Bottom tick */}
          <span
            className="absolute -left-[1px] h-[7px] w-[2px] shadow-[0_0_2px_rgba(0,0,0,0.95)]"
            style={{
              top: `${reticleSpread}px`,
              backgroundColor: reticleColor,
            }}
          />
          {/* Left tick */}
          <span
            className="absolute -top-[1px] h-[2px] w-[7px] shadow-[0_0_2px_rgba(0,0,0,0.95)]"
            style={{
              right: `${reticleSpread}px`,
              backgroundColor: reticleColor,
            }}
          />
          {/* Right tick */}
          <span
            className="absolute -top-[1px] h-[2px] w-[7px] shadow-[0_0_2px_rgba(0,0,0,0.95)]"
            style={{
              left: `${reticleSpread}px`,
              backgroundColor: reticleColor,
            }}
          />

          {/* Hit Marker X */}
          {hitAlpha > 0.04 && (
            <svg
              width="28"
              height="28"
              viewBox="0 0 28 28"
              className="absolute -top-[14px] -left-[14px]"
              style={{ opacity: hitAlpha }}
            >
              <line x1="5" y1="5" x2="10.5" y2="10.5" stroke={hitColor} strokeWidth="2.2" />
              <line x1="23" y1="5" x2="17.5" y2="10.5" stroke={hitColor} strokeWidth="2.2" />
              <line x1="5" y1="23" x2="10.5" y2="17.5" stroke={hitColor} strokeWidth="2.2" />
              <line x1="23" y1="23" x2="17.5" y2="17.5" stroke={hitColor} strokeWidth="2.2" />
            </svg>
          )}
        </div>
      </div>

      {/* TOP ROW: Compact Left Vitals · Center Alerts · Tight Right Radar + 2x2 Utility Icons */}
      <div className="relative z-10 flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          {/* TOP-LEFT: Compact Vitals Strip + Live Passive Skills & Buff Bar */}
          <div
            className={`flex flex-col gap-1 ${
              isNarrowPortrait
                ? 'min-w-0 flex-1 max-w-[194px]'
                : isTouchOrCompact
                ? 'w-[214px]'
                : 'w-[266px]'
            }`}
          >
            <div className="pointer-events-auto border border-slate-700/80 bg-[#0F1419]/88 px-2 py-1.5 shadow-xl">
              {/* Row 1: Level · Power · DEF · Scrap */}
              <div className="flex items-center justify-between gap-1 font-mono text-[11px] font-bold tabular-nums">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="text-amber-400">LV.{hud.level}</span>
                  <span
                    className="shrink-0 font-mono text-[10px] font-bold"
                    style={{ color: diffTier.color }}
                    title={`Độ khó máy chủ: ${hud.difficulty} · ${diffTier.label}`}
                  >
                    ĐK.{hud.difficulty}
                  </span>
                  {!isNarrowPortrait && (
                    <>
                      <span className="text-slate-600">·</span>
                      <span className="text-sky-300">{hud.combatPower.toLocaleString()}</span>
                    </>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className="flex items-center gap-0.5 text-emerald-400"
                    title={`Giảm ${hud.damageReductionPct}% sát thương`}
                  >
                    <Shield className="h-3 w-3" />
                    {hud.totalDef.toLocaleString()}
                  </span>
                  <span className="flex items-center gap-0.5 text-amber-300">
                    <Wrench className="h-3 w-3 text-amber-400" />
                    {hud.scrap.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Row 2: HP Bar + Shield Overlay */}
              <div className="relative mt-1.5 h-4 w-full overflow-hidden bg-slate-900/95 ring-1 ring-slate-700/90">
                <div
                  className="h-full bg-gradient-to-r from-red-700 via-red-500 to-rose-400 transition-all duration-150"
                  style={{ width: `${hpPct}%` }}
                />
                {shieldPct > 0 && (
                  <div
                    className="pointer-events-none absolute top-0 left-0 h-1 bg-sky-300/95 transition-all duration-150"
                    style={{ width: `${shieldPct}%` }}
                  />
                )}
                <div className="absolute inset-0 flex items-center justify-between px-1.5 font-mono text-[10px] font-bold text-white drop-shadow tabular-nums">
                  <span className="flex items-center gap-0.5">
                    <Heart className="h-2.5 w-2.5 fill-white text-white" />
                    {hud.shieldHp > 0 ? `+${hud.shieldHp}` : 'HP'}
                  </span>
                  <span>
                    {hud.hp.toLocaleString()}/{hud.maxHp.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Row 3: Triple Hairline Bars (Stamina · XP · Overdrive) */}
              <div className="mt-1 grid grid-cols-3 gap-1">
                <div className="h-1 w-full overflow-hidden bg-slate-900" title="Thể lực (Space)">
                  <div
                    className="h-full bg-sky-400 transition-all duration-100"
                    style={{ width: `${stamPct}%` }}
                  />
                </div>
                <div className="h-1 w-full overflow-hidden bg-slate-900" title="Kinh nghiệm">
                  <div
                    className="h-full bg-amber-400 transition-all duration-150"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
                <div
                  className="h-1 w-full overflow-hidden bg-slate-900"
                  title={`Không Kích Quá Tải (${hud.overdriveCharge}%)`}
                >
                  <div
                    className={`h-full transition-all duration-150 ${
                      overdriveActive
                        ? 'bg-amber-300'
                        : overdriveReady
                        ? 'bg-orange-400'
                        : 'bg-orange-600/85'
                    }`}
                    style={{ width: `${overdrivePct}%` }}
                  />
                </div>
              </div>

              {/* Row 4: Companions + Combo/Overdrive + Auto Toggle */}
              <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
                <div className="min-w-0 truncate font-mono tabular-nums text-slate-300">
                  {overdriveActive ? (
                    <span className="font-sans font-extrabold text-amber-300">
                      QUÁ TẢI {hud.overdriveActiveTimer.toFixed(1)}s
                    </span>
                  ) : overdriveReady ? (
                    <button
                      type="button"
                      onClick={onTriggerOverdrive}
                      className="inline-flex items-center gap-0.5 bg-amber-400 px-1.5 py-0.5 font-sans text-[9px] font-black text-slate-950 uppercase cursor-pointer"
                      title="Kích hoạt Không Kích Chiến Thuật (X)"
                    >
                      <Zap className="h-2.5 w-2.5" />
                      Không Kích [X]
                    </button>
                  ) : (
                    <>
                      <span className="text-sky-300">D.{hud.droneLevel}</span>
                      <span className="mx-1 text-slate-600">·</span>
                      <span className="text-amber-300">K9.{hud.dogLevel}</span>
                      {hud.comboCount >= 3 ? (
                        <span className="ml-1.5 font-bold text-orange-300">x{hud.comboCount}</span>
                      ) : hud.companions.droneLooting ? (
                        <span className="ml-1.5 font-sans font-bold text-emerald-400">Nhặt</span>
                      ) : hud.skillPoints > 0 ? (
                        <button
                          type="button"
                          onClick={onOpenCharacter}
                          className="ml-1.5 font-bold text-amber-300 underline cursor-pointer"
                        >
                          +{hud.skillPoints}Đ
                        </button>
                      ) : null}
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onToggleAutoFire}
                  className={`shrink-0 whitespace-nowrap border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide transition-colors cursor-pointer ${
                    hud.autoFireEnabled
                      ? 'border-emerald-500/60 bg-emerald-950/75 text-emerald-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                  title="Bật/tắt chế độ Auto: tự bắn, tự ném lựu & tự Không Kích (V)"
                >
                  Auto: {hud.autoFireEnabled ? 'BẬT' : 'TẮT'}
                </button>
              </div>
            </div>

            {/* Live Passive Skills, Set Bonuses & Quick Skill Inspector Strip */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setSkillInspectorOpen(true)}
                className="flex items-center gap-1 whitespace-nowrap border border-amber-500/55 bg-[#0F1419]/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-950/70 active:scale-95 cursor-pointer"
                title="Xem toàn bộ 4 Kỹ năng chủ động, 8 Nội tại & Bộ Giáp đang kích hoạt"
              >
                <BookOpen className="h-3 w-3 text-amber-400" />
                <span>Kỹ năng</span>
                <span className="font-mono text-[9px] text-amber-300/90 tabular-nums">
                  {ownedPerks.length + activeGearSets.length > 0
                    ? `· ${ownedPerks.length}/8`
                    : ''}
                </span>
              </button>

              {activeWeaponEvolved && (
                <button
                  type="button"
                  onClick={() => setSkillInspectorOpen(true)}
                  className="flex items-center gap-0.5 whitespace-nowrap border border-amber-400/70 bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-black text-amber-200 cursor-pointer"
                  title={`Vũ khí đang dùng đã Tiến Hoá: ${WEAPON_EVOLUTIONS[hud.activeWeapon].evolvedName}`}
                >
                  ★ {hud.activeWeapon}
                </button>
              )}

              {activeGearSets.map((setInfo) => (
                <button
                  key={setInfo.id}
                  type="button"
                  onClick={() => setSkillInspectorOpen(true)}
                  className="flex items-center gap-0.5 whitespace-nowrap border bg-[#0F1419]/88 px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums cursor-pointer"
                  style={{
                    borderColor: `${setInfo.def.color}88`,
                    color: setInfo.def.color,
                  }}
                  title={`${setInfo.def.name} (${setInfo.count}/4): ${
                    setInfo.count >= 4 ? setInfo.def.bonus4Label : setInfo.def.bonus2Label
                  }`}
                >
                  <span>BỘ {setInfo.count}/4</span>
                </button>
              ))}

              {ownedPerks.slice(0, isNarrowPortrait ? 3 : 6).map(({ id, level, def, meta }) => {
                const isProccing = (recentProcs[id] ?? 0) > 0;
                const PerkIcon = meta.Icon;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSkillInspectorOpen(true)}
                    className={`flex items-center gap-0.5 whitespace-nowrap border px-1.5 py-0.5 font-mono text-[9px] font-bold tabular-nums transition-all duration-150 cursor-pointer ${
                      isProccing
                        ? 'scale-105 bg-slate-100/20 text-white shadow-[0_0_10px_rgba(251,191,36,0.55)]'
                        : 'bg-[#0F1419]/88 text-slate-200 hover:bg-slate-800/90'
                    }`}
                    style={{
                      borderColor: isProccing ? def.accentColor : `${def.accentColor}75`,
                    }}
                    title={`${def.name} (Lv.${level}/${def.maxLevel}) — ${def.detailAtLevel(level)}`}
                  >
                    <PerkIcon
                      className="h-2.5 w-2.5 shrink-0"
                      style={{ color: def.accentColor }}
                    />
                    <span>{meta.code}</span>
                    <span className="text-[8px] text-slate-400">{level}</span>
                  </button>
                );
              })}

              {ownedPerks.length > (isNarrowPortrait ? 3 : 6) && (
                <button
                  type="button"
                  onClick={() => setSkillInspectorOpen(true)}
                  className="border border-slate-700 bg-[#0F1419]/88 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-300 cursor-pointer"
                >
                  +{ownedPerks.length - (isNarrowPortrait ? 3 : 6)}
                </button>
              )}
            </div>
          </div>

          {/* TOP-CENTER: Dungeon Banner, Boss Bar & Toasts */}
          {!isNarrowPortrait && (
            <div className="flex flex-1 justify-center px-2">{centerAlerts}</div>
          )}

          {/* TOP-RIGHT: Utility Icons + Square Tactical Radar + Live FPS/CPU/RAM Monitor */}
          <div className="pointer-events-auto flex flex-col items-end gap-1">
            <div className="flex items-start gap-1.5">
              <div className="flex flex-col items-end gap-1">
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={onOpenCharacter}
                    className={`relative flex items-center justify-center border border-amber-500/60 bg-[#0F1419]/90 text-amber-300 hover:bg-amber-950/80 active:scale-95 cursor-pointer ${
                      isNarrowPortrait ? 'h-8 w-8' : 'h-9 w-9'
                    }`}
                    title="Xưởng Trang Bị, Nâng Cấp & Chiến Công (C)"
                    aria-label="Xưởng Trang Bị"
                  >
                    <Wrench className="h-4 w-4" />
                    {workshopBadgeCount > 0 && (
                      <span className="absolute -top-1 -right-1 flex h-3.5 min-w-[14px] items-center justify-center bg-amber-400 px-0.5 font-mono text-[8px] font-black text-slate-950">
                        {workshopBadgeCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenWorldMap}
                    className={`flex items-center justify-center border border-sky-500/60 bg-[#0F1419]/90 text-sky-300 hover:bg-sky-950/80 active:scale-95 cursor-pointer ${
                      isNarrowPortrait ? 'h-8 w-8' : 'h-9 w-9'
                    }`}
                    title="Bản Đồ Địa Cầu & Bí Cảnh (M)"
                    aria-label="Bản Đồ Địa Cầu & Bí Cảnh"
                  >
                    <MapIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onPause}
                    className={`flex items-center justify-center border border-slate-700/90 bg-[#0F1419]/90 text-slate-200 hover:bg-slate-800 active:scale-95 cursor-pointer ${
                      isNarrowPortrait ? 'h-8 w-8' : 'h-9 w-9'
                    }`}
                    title="Tạm dừng (Esc)"
                    aria-label="Tạm dừng"
                  >
                    <Pause className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onTakeScreenshot}
                    className={`flex items-center justify-center border border-emerald-500/55 bg-[#0F1419]/90 text-emerald-300 hover:bg-emerald-950/80 active:scale-95 cursor-pointer ${
                      isNarrowPortrait ? 'h-8 w-8' : 'h-9 w-9'
                    }`}
                    title="Chụp ảnh màn hình (.png)"
                    aria-label="Chụp ảnh màn hình"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleRecord}
                    className={`flex items-center justify-center border active:scale-95 cursor-pointer ${
                      isNarrowPortrait ? 'h-8 w-8' : 'h-9 w-9'
                    } ${
                      isRecording
                        ? 'border-red-500 bg-red-600/90 text-white shadow-[0_0_12px_rgba(239,68,68,0.65)]'
                        : 'border-rose-500/55 bg-[#0F1419]/90 text-rose-300 hover:bg-rose-950/80'
                    }`}
                    title={isRecording ? 'Dừng quay & Lưu video' : 'Quay phim gameplay (có âm thanh)'}
                    aria-label={isRecording ? 'Dừng quay phim' : 'Quay phim gameplay'}
                  >
                    {isRecording ? (
                      <Square className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Video className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleGraphicsQuality}
                    className={`flex items-center justify-center border active:scale-95 cursor-pointer ${
                      isNarrowPortrait ? 'h-8 w-8' : 'h-9 w-9'
                    } ${
                      graphicsQuality === 'high'
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                        : 'border-slate-700/90 bg-[#0F1419]/90 text-slate-400 hover:bg-slate-800'
                    }`}
                    title={
                      graphicsQuality === 'high'
                        ? 'Đồ họa: Cao (Bloom + Ánh sáng động) — Nhấn để chuyển Mượt'
                        : 'Đồ họa: Mượt (60 FPS) — Nhấn để bật Cao (Bloom)'
                    }
                    aria-label="Chuyển chất lượng đồ họa"
                  >
                    <Sparkles className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className={`flex items-center justify-center border border-slate-700/90 bg-[#0F1419]/90 text-slate-300 hover:bg-slate-800 active:scale-95 cursor-pointer ${
                      isNarrowPortrait ? 'h-8 w-8' : 'h-9 w-9'
                    }`}
                    title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                    aria-label="Âm thanh"
                  >
                    {muted ? (
                      <VolumeX className="h-4 w-4 text-slate-400" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={togglePerfMonitor}
                    className={`flex items-center justify-center border active:scale-95 cursor-pointer ${
                      isNarrowPortrait ? 'h-8 w-8' : 'h-9 w-9'
                    } ${
                      showPerfMonitor
                        ? 'border-emerald-500/70 bg-emerald-500/18 text-emerald-300 hover:bg-emerald-500/28'
                        : 'border-slate-700/90 bg-[#0F1419]/90 text-slate-400 hover:bg-slate-800'
                    }`}
                    title={showPerfMonitor ? 'Ẩn thông số FPS / CPU / RAM' : 'Hiện thông số FPS / CPU / RAM'}
                    aria-label="Thông số hiệu năng"
                  >
                    <Activity className="h-4 w-4" />
                  </button>
                </div>

                {isRecording && (
                  <button
                    type="button"
                    onClick={onToggleRecord}
                    className="flex items-center gap-1.5 whitespace-nowrap border border-red-500 bg-red-950/90 px-2 py-0.5 font-mono text-[10px] font-bold text-red-100 hover:bg-red-900 cursor-pointer tabular-nums"
                    title="Nhấn để dừng quay & tải video về máy"
                  >
                    <span className="h-2 w-2 animate-pulse bg-red-500" />
                    <span>REC {formatRecordDuration(recordSeconds)}</span>
                  </button>
                )}
              </div>

              {/* Square Tactical Radar */}
              <div
                className="flex flex-col border border-slate-700/80 bg-[#0F1419]/90 p-1 shadow-xl"
                style={{ width: radarSize + 10 }}
              >
                <div
                  className="truncate text-center font-display text-[10px] font-bold tracking-wide uppercase leading-tight"
                  style={{ color: hud.dungeon ? '#C084FC' : biomeMeta.color }}
                  title={hud.dungeon ? hud.dungeon.name : hud.landmarkName}
                >
                  {hud.dungeon ? hud.dungeon.name : hud.landmarkName}
                </div>
                <div
                  className="relative mt-0.5 overflow-hidden border border-slate-700/90"
                  style={{ width: radarSize, height: radarSize }}
                >
                  <canvas
                    ref={minimapRef}
                    width={128}
                    height={128}
                    className="block h-full w-full cursor-pointer"
                    onClick={onOpenWorldMap}
                    title="Chạm để mở Bản Đồ & Bí Cảnh (M)"
                  />
                  <div className="pointer-events-none absolute right-0 bottom-0 left-0 bg-[#0F1419]/82 px-1 py-0.5 text-center font-mono text-[8px] font-semibold text-slate-300 tabular-nums">
                    {hud.dungeon
                      ? `Bí Cảnh · Lv.${hud.dungeon.recommendedLevel}`
                      : `Lv.${hud.zoneLevel} · ${hud.distanceFromBase}m`}
                  </div>
                </div>
              </div>
            </div>

            {showPerfMonitor && hud.perf && (
              <button
                type="button"
                onClick={() => setPerfExpanded((v) => !v)}
                className="flex flex-col items-end border border-slate-700/85 bg-[#0F1419]/90 px-2 py-1 font-mono text-[10px] leading-tight shadow-lg tabular-nums hover:border-slate-500 cursor-pointer"
                title={`FPS: ${hud.perf.fps} (${hud.perf.frameMs}ms/khung) · CPU luồng chính: ${hud.perf.cpuLoadPct}%${
                  hud.perf.cpuCores ? ` (${hud.perf.cpuCores} luồng)` : ''
                } · ${
                  hud.perf.ramUsedMb !== null
                    ? `RAM tab: ${hud.perf.ramUsedMb} MB${hud.perf.ramLimitMb ? ` / ${hud.perf.ramLimitMb} MB` : ''}`
                    : hud.perf.deviceRamGb !== null
                    ? `RAM máy: ~${hud.perf.deviceRamGb} GB (trình duyệt không cấp bộ nhớ chi tiết)`
                    : 'RAM: Trình duyệt không hỗ trợ đọc bộ nhớ'
                } — Nhấn để xem chi tiết`}
              >
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <span>
                    <span className="text-slate-400">FPS </span>
                    <span
                      className={`font-bold ${
                        hud.perf.fps >= 50
                          ? 'text-emerald-400'
                          : hud.perf.fps >= 30
                          ? 'text-amber-300'
                          : 'text-red-400'
                      }`}
                    >
                      {hud.perf.fps}
                    </span>
                  </span>
                  <span className="text-slate-600">|</span>
                  <span>
                    <span className="text-slate-400">CPU </span>
                    <span
                      className={`font-bold ${
                        hud.perf.cpuLoadPct < 50
                          ? 'text-emerald-400'
                          : hud.perf.cpuLoadPct < 80
                          ? 'text-amber-300'
                          : 'text-red-400'
                      }`}
                    >
                      {hud.perf.cpuLoadPct}%
                    </span>
                  </span>
                  <span className="text-slate-600">|</span>
                  <span>
                    <span className="text-slate-400">RAM </span>
                    <span className="font-bold text-sky-300">
                      {hud.perf.ramUsedMb !== null
                        ? `${hud.perf.ramUsedMb}MB`
                        : hud.perf.deviceRamGb !== null
                        ? `~${hud.perf.deviceRamGb}GB`
                        : 'N/A'}
                    </span>
                  </span>
                </div>
                {perfExpanded && (
                  <div className="mt-0.5 flex items-center gap-2 whitespace-nowrap border-t border-slate-800 pt-0.5 text-[9px] text-slate-400">
                    <span>{hud.perf.frameMs.toFixed(1)}ms/khung</span>
                    {hud.perf.cpuCores !== null && <span>· {hud.perf.cpuCores} luồng</span>}
                    {hud.perf.ramUsedMb !== null && hud.perf.ramLimitMb !== null && (
                      <span>
                        · Heap {hud.perf.ramUsedMb}/{hud.perf.ramLimitMb}MB
                      </span>
                    )}
                  </div>
                )}
              </button>
            )}
          </div>
        </div>

        {isNarrowPortrait && <div className="flex justify-center">{centerAlerts}</div>}
      </div>

      {/* BOTTOM CONTROLS */}
      <div className="relative z-10 flex flex-col gap-1.5">
        {/* Tappable Compact Interact Prompt */}
        {hud.interactPrompt && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={onInteract}
              className="pointer-events-auto border border-amber-500/85 bg-[#0F1419]/94 px-3.5 py-1.5 text-center shadow-xl active:scale-95 cursor-pointer"
            >
              <span className="text-xs font-bold text-amber-300">
                {isTouchOrCompact ? 'Chạm: ' : '[E] '}
                {hud.interactPrompt.label}
              </span>
            </button>
          </div>
        )}

        {isTouchOrCompact ? (
          /* MOBILE / LANDSCAPE PHONE TOUCH HUD */
          <div className="flex flex-col gap-1.5">
            {isNarrowPortrait && (
              <div className="flex justify-center">
                <div className="pointer-events-auto flex items-center gap-1 border border-slate-700/80 bg-[#0F1419]/88 p-1">
                  {WEAPON_ORDER.map((wId) => {
                    const def = WEAPONS[wId];
                    const unlocked = hud.unlockedWeapons.includes(wId);
                    const evolved = hud.evolvedWeapons.includes(wId);
                    const active = hud.activeWeapon === wId;
                    const lv = hud.weaponLevels[wId] ?? 1;
                    return (
                      <button
                        key={wId}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => onSelectWeapon(wId)}
                        className={`flex h-9 w-11 flex-col items-center justify-center border transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-500/25 text-white'
                            : unlocked
                            ? 'border-slate-700 bg-slate-900/90 text-slate-300'
                            : 'border-slate-800 bg-slate-950/70 text-slate-600'
                        }`}
                      >
                        <span
                          className="font-display text-sm font-extrabold leading-none"
                          style={{ color: unlocked ? def.color : '#475569' }}
                        >
                          {def.code}
                          {evolved ? '★' : ''}
                        </span>
                        <span className="mt-0.5 font-mono text-[8px] text-slate-400 tabular-nums">
                          {unlocked ? `${lv}` : '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-end justify-between gap-2">
              {/* Left Thumb: Virtual Movement Joystick */}
              <div className="pointer-events-auto">
                <MobileJoystick onMove={onJoystickMove} />
              </div>

              {/* Center (Landscape): Compact 4-Weapon Switcher */}
              {!isNarrowPortrait && (
                <div className="pointer-events-auto flex items-center gap-1 border border-slate-700/80 bg-[#0F1419]/88 p-1">
                  {WEAPON_ORDER.map((wId) => {
                    const def = WEAPONS[wId];
                    const unlocked = hud.unlockedWeapons.includes(wId);
                    const evolved = hud.evolvedWeapons.includes(wId);
                    const active = hud.activeWeapon === wId;
                    const lv = hud.weaponLevels[wId] ?? 1;
                    return (
                      <button
                        key={wId}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => onSelectWeapon(wId)}
                        className={`flex h-10 w-10 flex-col items-center justify-center border transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-500/25 text-white'
                            : unlocked
                            ? 'border-slate-700 bg-slate-900/90 text-slate-300'
                            : 'border-slate-800 bg-slate-950/70 text-slate-600'
                        }`}
                      >
                        <span
                          className="font-display text-sm font-extrabold leading-none"
                          style={{ color: unlocked ? def.color : '#475569' }}
                        >
                          {def.code}
                          {evolved ? '★' : ''}
                        </span>
                        <span className="mt-0.5 font-mono text-[8px] text-slate-400 tabular-nums">
                          {unlocked ? `${lv}` : '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Right Thumb: Unified 4-Skill Tactile Cluster (ULT · Né · Lựu · Máu · BẮN) */}
              <div className="pointer-events-auto flex items-end gap-1.5">
                <div className={`flex items-end gap-1.5 ${isNarrowPortrait ? 'grid grid-cols-2' : ''}`}>
                  {/* Active Skill 4: Overdrive / Air Strike (Always visible on mobile!) */}
                  <button
                    type="button"
                    onClick={onTriggerOverdrive}
                    disabled={!overdriveReady}
                    className={`relative flex h-11 w-11 flex-col items-center justify-center overflow-hidden rounded-full border-2 shadow-lg transition-transform active:scale-95 ${
                      overdriveActive
                        ? 'border-amber-300 bg-amber-500/35 text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.65)]'
                        : overdriveReady
                        ? 'border-amber-400 bg-amber-500/25 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                        : 'border-amber-700/60 bg-[#0F1419]/88 text-amber-300/75'
                    }`}
                    aria-label="Không Kích Quá Tải"
                  >
                    <div
                      className={`pointer-events-none absolute right-0 bottom-0 left-0 transition-all duration-150 ${
                        overdriveActive ? 'bg-amber-400/40' : 'bg-orange-500/25'
                      }`}
                      style={{ height: `${overdrivePct}%` }}
                    />
                    <Zap className="relative z-10 h-4 w-4" />
                    <span className="relative z-10 font-mono text-[8px] font-black uppercase tabular-nums">
                      {overdriveActive
                        ? `${Math.ceil(hud.overdriveActiveTimer)}s`
                        : overdriveReady
                        ? 'ULT'
                        : `${Math.round(hud.overdriveCharge)}%`}
                    </span>
                  </button>

                  {/* Active Skill 1: Dodge Roll */}
                  <button
                    type="button"
                    onClick={onDodgeRoll}
                    disabled={!dodgeReady}
                    className={`relative flex h-11 w-11 flex-col items-center justify-center overflow-hidden rounded-full border-2 shadow-lg active:scale-95 disabled:opacity-45 ${
                      dodgeActive || (recentProcs.dodge ?? 0) > 0
                        ? 'border-cyan-300 bg-cyan-500/35 text-white'
                        : 'border-sky-400/75 bg-[#0F1419]/88 text-sky-300'
                    }`}
                    aria-label="Né đòn"
                  >
                    <div
                      className="pointer-events-none absolute right-0 bottom-0 left-0 bg-sky-500/20 transition-all duration-100"
                      style={{ height: `${stamPct}%` }}
                    />
                    <Wind className="relative z-10 h-4 w-4" />
                    <span className="relative z-10 text-[8px] font-bold uppercase">
                      {dodgeActive ? 'LĂN' : 'Né'}
                    </span>
                  </button>

                  {/* Active Skill 2: Grenade */}
                  <button
                    type="button"
                    onClick={onThrowGrenade}
                    disabled={hud.grenades <= 0 || hud.grenadeCooldown > 0}
                    className={`relative flex h-11 w-11 flex-col items-center justify-center overflow-hidden rounded-full border-2 shadow-lg active:scale-95 disabled:opacity-40 ${
                      (recentProcs.grenade ?? 0) > 0
                        ? 'border-amber-300 bg-orange-500/40 text-white'
                        : 'border-orange-500/80 bg-[#0F1419]/88 text-orange-300'
                    }`}
                    aria-label="Ném Lựu Đạn"
                  >
                    {hud.autoFireEnabled && hud.grenades > 0 && (
                      <div
                        className="pointer-events-none absolute right-0 bottom-0 left-0 bg-orange-500/28 transition-all duration-100"
                        style={{ height: `${grenadeAutoFillPct}%` }}
                      />
                    )}
                    <Flame className="relative z-10 h-4 w-4" />
                    <span className="relative z-10 font-mono text-[9px] font-bold tabular-nums">
                      {hud.grenades}
                    </span>
                  </button>

                  {/* Active Skill 3: Medkit */}
                  <button
                    type="button"
                    onClick={onUseMedkit}
                    disabled={hud.medkits <= 0 || hud.hp >= hud.maxHp}
                    className={`relative flex h-11 w-11 flex-col items-center justify-center rounded-full border-2 shadow-lg active:scale-95 disabled:opacity-40 ${
                      (recentProcs.medkit ?? 0) > 0
                        ? 'border-emerald-200 bg-emerald-500/40 text-white'
                        : lowHpAlert
                        ? 'border-emerald-300 bg-emerald-950/90 text-emerald-200 shadow-[0_0_12px_rgba(52,211,153,0.55)]'
                        : 'border-emerald-500/80 bg-[#0F1419]/88 text-emerald-300'
                    }`}
                    aria-label="Hồi máu"
                  >
                    <Heart className="h-4 w-4" />
                    <span className="font-mono text-[9px] font-bold tabular-nums">{hud.medkits}</span>
                  </button>
                </div>

                {/* Hold-to-Fire TPS Trigger Button */}
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setFiringHeld(true);
                    onManualFireChange(true);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    setFiringHeld(false);
                    onManualFireChange(false);
                  }}
                  onPointerCancel={() => {
                    setFiringHeld(false);
                    onManualFireChange(false);
                  }}
                  onPointerLeave={() => {
                    if (firingHeld) {
                      setFiringHeld(false);
                      onManualFireChange(false);
                    }
                  }}
                  className={`flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full border-2 shadow-xl transition-transform ${
                    firingHeld
                      ? 'scale-95 border-amber-300 bg-red-600/90 text-white'
                      : 'border-red-500 bg-red-950/90 text-red-200'
                  }`}
                  aria-label="Giữ để bắn"
                >
                  <Crosshair className="h-5 w-5" />
                  <span className="text-[8px] font-black uppercase">Bắn</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* DESKTOP BOTTOM WEAPON BELT + UNIFIED 4-SLOT ACTIVE SKILL BAR */
          <div className="flex flex-col items-center gap-1">
            <div className="pointer-events-auto flex items-center gap-1.5 border border-slate-700/85 bg-[#0F1419]/92 px-2.5 py-1.5 shadow-2xl">
              {/* 4 Weapon Slots */}
              {WEAPON_ORDER.map((wId, idx) => {
                const def = WEAPONS[wId];
                const unlocked = hud.unlockedWeapons.includes(wId);
                const evolved = hud.evolvedWeapons.includes(wId);
                const active = hud.activeWeapon === wId;
                const lv = hud.weaponLevels[wId] ?? 1;
                return (
                  <button
                    key={wId}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => onSelectWeapon(wId)}
                    className={`relative flex h-12 w-13 flex-col items-center justify-center border transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-white'
                        : unlocked
                        ? 'border-slate-700 bg-slate-900/90 text-slate-300 hover:border-slate-500 cursor-pointer'
                        : 'border-slate-800 bg-slate-950/70 text-slate-600 cursor-not-allowed'
                    }`}
                    title={
                      unlocked
                        ? `${def.name}${evolved ? ' ★ (Tiến Hoá)' : ''} (Lv.${lv}/100)`
                        : `Mở khoá ${def.name} trong Xưởng (C)`
                    }
                  >
                    <span className="absolute top-0.5 left-1 font-mono text-[8px] text-slate-500">
                      {idx + 1}
                    </span>
                    <span
                      className="font-display text-base font-extrabold leading-none"
                      style={{ color: unlocked ? def.color : '#475569' }}
                    >
                      {def.code}
                      {evolved ? '★' : ''}
                    </span>
                    <span className="mt-0.5 font-mono text-[8px] text-slate-400 tabular-nums">
                      {unlocked ? `Lv.${lv}` : 'Khoá'}
                    </span>
                  </button>
                );
              })}

              <div className="mx-0.5 h-8 w-px bg-slate-700/80" />

              {/* Skill 1: Dodge Roll [Space] */}
              <button
                type="button"
                onClick={onDodgeRoll}
                disabled={!dodgeReady}
                className={`relative flex h-12 min-w-[66px] flex-col items-center justify-center overflow-hidden border px-2 transition-colors disabled:opacity-45 cursor-pointer ${
                  dodgeActive || (recentProcs.dodge ?? 0) > 0
                    ? 'border-cyan-300 bg-cyan-500/28 text-white'
                    : 'border-slate-700 bg-slate-900/90 text-slate-200 hover:border-sky-400'
                }`}
                title="Lộn Né Đòn (Space) · Tốn 24 Thể lực · Miễn sát thương 0.34s"
              >
                <span className="absolute top-0.5 left-1 font-mono text-[8px] text-slate-500">
                  SPC
                </span>
                <div
                  className="pointer-events-none absolute right-0 bottom-0 left-0 h-0.5 bg-sky-400/90 transition-all duration-100"
                  style={{ width: `${stamPct}%` }}
                />
                <div className="flex items-center gap-1 text-sky-300">
                  <Wind className="h-3.5 w-3.5" />
                  <span className="text-[11px] font-bold">
                    {dodgeActive ? 'Đang né' : 'Né'}
                  </span>
                </div>
                <span className="font-mono text-[8px] text-slate-400 tabular-nums">
                  {dodgeReady ? 'Sẵn sàng' : `${Math.round(hud.stamina)}/24`}
                </span>
              </button>

              {/* Skill 2: Grenade [Q] */}
              <button
                type="button"
                onClick={onThrowGrenade}
                disabled={hud.grenades <= 0 || hud.grenadeCooldown > 0}
                className={`relative flex h-12 min-w-[68px] flex-col items-center justify-center overflow-hidden border px-2 transition-colors disabled:opacity-45 cursor-pointer ${
                  (recentProcs.grenade ?? 0) > 0
                    ? 'border-amber-300 bg-orange-500/30 text-white'
                    : 'border-slate-700 bg-slate-900/90 text-slate-200 hover:border-orange-400'
                }`}
                title={
                  hud.autoFireEnabled
                    ? `Ném Lựu Đạn (Q) · Auto tự ném mỗi ${hud.autoGrenadeInterval.toFixed(1)}s`
                    : 'Ném Lựu Đạn nổ diện rộng (Q)'
                }
              >
                <span className="absolute top-0.5 left-1 font-mono text-[8px] text-slate-500">
                  Q
                </span>
                {hud.autoFireEnabled && hud.grenades > 0 && (
                  <div
                    className="pointer-events-none absolute right-0 bottom-0 left-0 h-0.5 bg-orange-400/90 transition-all duration-100"
                    style={{ width: `${grenadeAutoFillPct}%` }}
                  />
                )}
                <div className="flex items-center gap-1 text-orange-400">
                  <Flame className="h-3.5 w-3.5" />
                  <span className="font-mono text-[11px] font-bold tabular-nums">
                    {hud.grenades}/{hud.maxGrenades}
                  </span>
                </div>
                <span className="font-mono text-[8px] text-slate-400 tabular-nums">
                  {hud.grenadeCooldown > 0.05
                    ? `Hồi ${hud.grenadeCooldown.toFixed(1)}s`
                    : hud.autoFireEnabled
                    ? hud.autoGrenadeCooldown <= 0.1
                      ? 'Auto: Sẵn'
                      : `Auto ${Math.ceil(hud.autoGrenadeCooldown)}s`
                    : 'Lựu Đạn'}
                </span>
              </button>

              {/* Skill 3: Medkit [F] */}
              <button
                type="button"
                onClick={onUseMedkit}
                disabled={hud.medkits <= 0 || hud.hp >= hud.maxHp}
                className={`relative flex h-12 min-w-[64px] flex-col items-center justify-center border px-2 transition-colors disabled:opacity-45 cursor-pointer ${
                  (recentProcs.medkit ?? 0) > 0
                    ? 'border-emerald-200 bg-emerald-500/35 text-white'
                    : lowHpAlert
                    ? 'border-emerald-400 bg-emerald-950/75 text-emerald-100 shadow-[0_0_10px_rgba(52,211,153,0.35)]'
                    : 'border-slate-700 bg-slate-900/90 text-slate-200 hover:border-emerald-400'
                }`}
                title="Túi Y Tế Hồi Máu (F)"
              >
                <span className="absolute top-0.5 left-1 font-mono text-[8px] text-slate-500">
                  F
                </span>
                <div className="flex items-center gap-1 text-emerald-400">
                  <Heart className="h-3.5 w-3.5" />
                  <span className="font-mono text-[11px] font-bold tabular-nums">
                    {hud.medkits}/{hud.maxMedkits}
                  </span>
                </div>
                <span className="text-[8px] text-slate-400">
                  {lowHpAlert ? 'Hồi ngay!' : 'Hồi Máu'}
                </span>
              </button>

              {/* Skill 4: Overdrive / Orbital Air Strike [X] (Always visible!) */}
              <button
                type="button"
                onClick={onTriggerOverdrive}
                disabled={!overdriveReady}
                className={`relative flex h-12 min-w-[82px] flex-col items-center justify-center overflow-hidden border px-2 transition-colors cursor-pointer disabled:cursor-default ${
                  overdriveActive
                    ? 'border-amber-300 bg-amber-500/30 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.4)]'
                    : overdriveReady
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                    : 'border-slate-700 bg-slate-900/90 text-slate-300'
                }`}
                title="Không Kích Quá Tải (X) · Tăng mạnh tốc bắn, sát thương & gọi mưa tên lửa"
              >
                <span className="absolute top-0.5 left-1 font-mono text-[8px] text-slate-400">
                  X
                </span>
                <div
                  className={`pointer-events-none absolute right-0 bottom-0 left-0 transition-all duration-150 ${
                    overdriveActive ? 'h-1 bg-amber-300' : 'h-0.5 bg-orange-400/90'
                  }`}
                  style={{ width: `${overdrivePct}%` }}
                />
                <div className="flex items-center gap-1 text-amber-300">
                  <Zap className="h-3.5 w-3.5" />
                  <span className="font-mono text-[11px] font-extrabold tabular-nums">
                    {overdriveActive
                      ? `${hud.overdriveActiveTimer.toFixed(1)}s`
                      : `${Math.round(hud.overdriveCharge)}%`}
                  </span>
                </div>
                <span className="text-[8px] font-semibold uppercase tracking-wide text-amber-200/90">
                  {overdriveActive
                    ? 'Đang bật!'
                    : overdriveReady
                    ? 'Không Kích!'
                    : 'Quá Tải'}
                </span>
              </button>
            </div>

            <div className="bg-[#0F1419]/80 px-2.5 py-0.5 font-mono text-[10px] text-slate-400">
              WASD di chuyển · Chuột xoay &amp; bắn · Space né · Q lựu · F máu · X Không Kích · E tương tác
            </div>
          </div>
        )}
      </div>

      {/* QUICK IN-COMBAT SKILL INSPECTOR (Desktop Modal / Mobile Drawer) */}
      {skillInspectorOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-40 flex items-end justify-center bg-slate-950/75 p-2 sm:items-center sm:p-4"
          onClick={() => setSkillInspectorOpen(false)}
        >
          <div
            className="flex max-h-[84vh] w-full max-w-2xl flex-col overflow-hidden border border-slate-700 bg-[#0F1419]/98 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-sm font-extrabold tracking-wide text-white uppercase">
                  <Sparkles className="h-4 w-4 text-amber-400" />
                  Bảng Kỹ Năng Chiến Đấu
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Theo dõi 4 kỹ năng chủ động, {ownedPerks.length}/8 nội tại đang hoạt động &amp; hiệu ứng Bộ Giáp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSkillInspectorOpen(false)}
                className="flex h-8 w-8 items-center justify-center border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500 hover:text-white cursor-pointer"
                aria-label="Đóng bảng kỹ năng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {/* Section 1: 4 Active Combat Skills */}
              <div>
                <div className="mb-2 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                  1. Kỹ Năng Chủ Động (4)
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {/* Dodge */}
                  <div className="flex flex-col justify-between border border-slate-800 bg-[#141C25] p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Wind className="h-4 w-4 shrink-0 text-sky-400" />
                        <span className="text-xs font-bold text-white">Lộn Né Đòn</span>
                        <span className="border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[9px] text-slate-300">
                          Space
                        </span>
                      </div>
                      <span
                        className={`font-mono text-[10px] font-bold ${
                          dodgeActive
                            ? 'text-cyan-300'
                            : dodgeReady
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {dodgeActive ? 'ĐANG NÉ' : dodgeReady ? 'SẴN SÀNG' : `${Math.round(hud.stamina)}/24`}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      Lộn nhanh tránh đạn, miễn nhiễm sát thương 0.34s (tốn 24 thể lực).
                      {(hud.activeSetCounts.desert ?? 0) >= 4 && (
                        <span className="text-amber-300"> · Đang kích hoạt thả mìn lửa (Bộ Sahara 4/4)!</span>
                      )}
                    </p>
                  </div>

                  {/* Grenade */}
                  <div className="flex flex-col justify-between border border-slate-800 bg-[#141C25] p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Flame className="h-4 w-4 shrink-0 text-orange-400" />
                        <span className="text-xs font-bold text-white">Lựu Đạn Nổ</span>
                        <span className="border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[9px] text-slate-300">
                          Q
                        </span>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-orange-300 tabular-nums">
                        {hud.grenades}/{hud.maxGrenades}
                        {hud.autoFireEnabled ? ' · AUTO' : ''}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      Ném lựu đạn gây sát thương diện rộng. Khi bật Auto sẽ tự động ném mỗi{' '}
                      <span className="font-mono text-slate-200">{hud.autoGrenadeInterval.toFixed(1)}s</span>.
                    </p>
                  </div>

                  {/* Medkit */}
                  <div className="flex flex-col justify-between border border-slate-800 bg-[#141C25] p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Heart className="h-4 w-4 shrink-0 text-emerald-400" />
                        <span className="text-xs font-bold text-white">Túi Y Tế</span>
                        <span className="border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[9px] text-slate-300">
                          F
                        </span>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
                        {hud.medkits}/{hud.maxMedkits}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      Hồi phục nhanh một phần lớn HP tối đa ngay giữa trận chiến.
                    </p>
                  </div>

                  {/* Overdrive / Air Strike */}
                  <div
                    className={`flex flex-col justify-between border p-2.5 ${
                      overdriveActive || overdriveReady
                        ? 'border-amber-500/70 bg-amber-950/25'
                        : 'border-slate-800 bg-[#141C25]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Zap className="h-4 w-4 shrink-0 text-amber-400" />
                        <span className="text-xs font-bold text-white">Không Kích Quá Tải</span>
                        <span className="border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[9px] text-slate-300">
                          X
                        </span>
                      </div>
                      <span className="font-mono text-[10px] font-extrabold text-amber-300 tabular-nums">
                        {overdriveActive
                          ? `ĐANG BẬT ${hud.overdriveActiveTimer.toFixed(1)}s`
                          : overdriveReady
                          ? 'SẴN SÀNG 100%'
                          : `NẠP ${Math.round(hud.overdriveCharge)}%`}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      Tích năng lượng khi hạ quái. Kích hoạt tăng mạnh tốc bắn, sát thương &amp; gọi mưa tên lửa diệt đàn quái trong{' '}
                      <span className="font-mono text-slate-200">{overdriveDuration}s</span>.
                    </p>
                    {overdriveReady && (
                      <button
                        type="button"
                        onClick={() => {
                          onTriggerOverdrive();
                          setSkillInspectorOpen(false);
                        }}
                        className="mt-2 w-full border border-amber-400 bg-amber-500/25 py-1 text-[11px] font-extrabold text-amber-200 hover:bg-amber-500/35 cursor-pointer"
                      >
                        Kích hoạt Không Kích ngay
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Section 2: All 8 Passive Perks (Owned first, then Unlearned) */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    2. Kỹ Năng Nội Tại · Thẻ Chiến Thuật ({ownedPerks.length}/8)
                  </span>
                  {hud.pendingPerkDrafts > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSkillInspectorOpen(false);
                        onOpenPerkDraft();
                      }}
                      className="border border-amber-400 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200 cursor-pointer"
                    >
                      Chọn thẻ mới (+{hud.pendingPerkDrafts})
                    </button>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {[...PERK_ORDER]
                    .sort((a, b) => (hud.perks[b] ?? 0) - (hud.perks[a] ?? 0))
                    .map((id) => {
                      const def = PERKS[id];
                      const meta = PERK_SHORT_META[id];
                      const PerkIcon = meta.Icon;
                      const lv = hud.perks[id] ?? 0;
                      const owned = lv > 0;
                      const proccing = (recentProcs[id] ?? 0) > 0;
                      return (
                        <div
                          key={id}
                          className={`border p-2.5 transition-colors ${
                            owned
                              ? 'bg-[#141C25]'
                              : 'border-slate-800/70 bg-[#0C1117] opacity-65'
                          }`}
                          style={owned ? { borderColor: `${def.accentColor}88` } : undefined}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <PerkIcon
                                className="h-3.5 w-3.5 shrink-0"
                                style={{ color: owned ? def.accentColor : '#64748B' }}
                              />
                              <span className="truncate text-xs font-bold text-white">
                                {def.name}
                              </span>
                            </div>
                            <span
                              className="shrink-0 font-mono text-[10px] font-bold tabular-nums"
                              style={{ color: owned ? def.accentColor : '#64748B' }}
                            >
                              {owned ? `Lv.${lv}/${def.maxLevel}` : 'Chưa mở'}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                            {owned ? def.detailAtLevel(lv) : def.shortDesc}
                          </p>
                          <div className="mt-1 flex items-center justify-between text-[10px]">
                            {def.synergyWeapon ? (
                              <span className="text-slate-400">
                                Cộng hưởng Tiến Hoá: <strong className="text-amber-300">Súng {def.synergyWeapon}</strong>
                              </span>
                            ) : (
                              <span className="text-slate-500">Nội tại hỗ trợ toàn diện</span>
                            )}
                            {proccing && (
                              <span className="font-bold text-amber-300">Vừa kích hoạt</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Section 3: Gear Set Bonuses & Weapon Evolutions */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="border border-slate-800 bg-[#141C25] p-3">
                  <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    3. Hiệu Ứng Bộ Giáp Đang Mặc
                  </div>
                  {activeGearSets.length === 0 ? (
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      Mặc từ 2 món cùng bộ (Rừng Rậm, Sahara, Siberia, Andes, Tokyo) để kích hoạt kỹ năng bộ.
                    </p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {activeGearSets.map(({ id, count, def }) => (
                        <div key={id} className="text-[11px]">
                          <div className="font-bold" style={{ color: def.color }}>
                            {def.name} ({count}/4 món)
                          </div>
                          <div className="text-slate-300">• 2/4: {def.bonus2Label}</div>
                          {count >= 4 ? (
                            <div className="text-amber-200">• 4/4: {def.bonus4Label}</div>
                          ) : (
                            <div className="text-slate-500">• 4/4 (chưa đủ): {def.bonus4Label}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border border-slate-800 bg-[#141C25] p-3">
                  <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                    4. Tiến Hoá Siêu Vũ Khí (★)
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {WEAPON_ORDER.map((wId) => {
                      const evo = WEAPON_EVOLUTIONS[wId];
                      const evolved = hud.evolvedWeapons.includes(wId);
                      const wLv = hud.weaponLevels[wId] ?? 1;
                      const pLv = hud.perks[evo.requiredPerk] ?? 0;
                      return (
                        <div key={wId} className="flex items-start justify-between gap-2 text-[11px]">
                          <div className="min-w-0">
                            <span
                              className="font-bold"
                              style={{ color: evolved ? evo.color : '#CBD5E1' }}
                            >
                              {evolved ? `★ ${evo.evolvedName}` : `Súng ${wId} → ${evo.evolvedName}`}
                            </span>
                            {!evolved && (
                              <div className="text-[10px] text-slate-500">
                                Cần Súng {wId} Lv.{wLv}/{evo.requiredWeaponLevel} + {PERKS[evo.requiredPerk].name} Lv.{pLv}/{evo.requiredPerkLevel}
                              </div>
                            )}
                          </div>
                          <span
                            className={`shrink-0 font-mono text-[10px] font-bold ${
                              evolved ? 'text-amber-300' : 'text-slate-500'
                            }`}
                          >
                            {evolved ? 'ĐÃ BẬT' : 'Chưa'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
