import { RARITY_CONFIG, TILE_SIZE, WEAPONS } from './data';
import {
  EarthLandmark,
  EnemyKind,
  GearItem,
  GearRarity,
  NpcDef,
  WeaponId,
} from './types';
import { TileType, WorldProp } from './worldMap';

export interface RenderPlayer {
  /** Moving while in combat: slower, and the only way to fire on the move */
  isWalking?: boolean;
  x: number;
  y: number;
  aimAngle: number;
  walkCycle: number;
  isMoving: boolean;
  isRolling: boolean;
  rollAngle: number;
  rollTimer: number;
  invulnTimer: number;
  hitFlash: number;
  muzzleFlash: number;
  activeWeapon: WeaponId;
  afterimages: { x: number; y: number; alpha: number }[];
  gearColors: {
    helmet: string;
    jacket: string;
    pants: string;
    boots: string;
    hasMythic: boolean;
    hasLegendary: boolean;
  };
  shieldRatio?: number;
  volcanicAura?: boolean;
  overdriveActive?: boolean;
  weaponEvolved?: boolean;
}

export interface RenderCompanionDrone {
  x: number;
  y: number;
  z: number;
  level: number;
  aimAngle: number;
  muzzleFlash: number;
  lockedTargetX: number | null;
  lockedTargetY: number | null;
  lootTargetX?: number | null;
  lootTargetY?: number | null;
}

export interface RenderRobotDog {
  x: number;
  y: number;
  level: number;
  aimAngle: number;
  moveAngle: number;
  walkCycle: number;
  isMoving: boolean;
  muzzleFlash: number;
  lockedTargetX: number | null;
  lockedTargetY: number | null;
}

export interface RenderEnemy {
  id: string;
  kind: EnemyKind;
  level: number;
  isElite?: boolean;
  x: number;
  y: number;
  z: number;
  radius: number;
  hp: number;
  maxHp: number;
  aimAngle: number;
  walkCycle: number;
  hitFlash: number;
  isBoss?: boolean;
  bossPhase?: number;
  telegraphTimer?: number;
  telegraphAngle?: number;
  chillTimer?: number;
  stunTimer?: number;
  markedTimer?: number;
}

export interface RenderLightningArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  alpha: number;
}

export interface RenderAirDrop {
  x: number;
  y: number;
  z: number;
  captureRadius: number;
  captureProgress: number; // 0..1
  inRange: boolean;
}

export interface RenderProjectile {
  /** 3D spawn height; set when fired from a custom model's barrel */
  height?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  glow: string;
  fromPlayer: boolean;
  source?: 'player' | 'drone' | 'dog' | 'enemy';
  isLaser?: boolean;
  angle: number;
}

export interface RenderGrenade {
  x: number;
  y: number;
  z: number;
  radius: number;
  fuseRatio: number;
}

export interface RenderTelegraph {
  x: number;
  y: number;
  radius: number;
  progress: number;
  color: string;
}

export interface RenderPickup {
  x: number;
  y: number;
  kind: 'scrap' | 'medkit' | 'grenade' | 'gear' | 'magnet';
  amount: number;
  bobPhase: number;
  gearItem?: GearItem;
  rarity?: GearRarity;
}

export interface RenderParticle {
  x: number;
  y: number;
  z: number;
  size: number;
  color: string;
  alpha: number;
  shape?: 'square' | 'ring';
}

export interface RenderDamageText {
  x: number;
  y: number;
  text: string;
  color: string;
  crit: boolean;
  alpha: number;
}

function tileHash(c: number, r: number): number {
  let n = Math.imul(c, 374761393) + Math.imul(r, 668265263);
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) % 100;
}

export function drawGroundTile(
  ctx: CanvasRenderingContext2D,
  tile: TileType,
  c: number,
  r: number,
  px: number,
  py: number,
  time: number,
  mask = 15
): void {
  const s = TILE_SIZE;
  const h = tileHash(c, r);
  const h2 = tileHash(c + 17, r - 29);

  switch (tile) {
    case TileType.WATER: {
      // Deep water base with subtle tonal variation
      ctx.fillStyle = h < 45 ? '#123a57' : '#154263';
      ctx.fillRect(px, py, s, s);
      // Animated pixel ripples & light glints
      const waveOffset = Math.floor(Math.sin(time * 2.2 + c * 0.6 + r * 0.45) * 3);
      ctx.fillStyle = '#1d567e';
      ctx.fillRect(px + (((h % 14) + waveOffset + 16) % 22), py + (h % 20) + 5, 9, 2);
      if (h < 42) {
        ctx.fillStyle = '#3b82b0';
        ctx.fillRect(px + (((h * 3 + waveOffset + 20) % 22)), py + ((h * 5) % 20) + 6, 5, 2);
      }
      if (h2 < 14) {
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(px + ((h2 * 5 + waveOffset + 16) % 24), py + ((h2 * 3) % 22) + 5, 2, 2);
      }

      // Neighbor-aware riverbank & animated shoreline foam (1=N, 2=S, 4=E, 8=W)
      const foamShift = Math.round(Math.sin(time * 3.1 + c * 0.8 + r * 0.8));
      if ((mask & 1) === 0) {
        // North shore bank with overhanging earth shadow + foam
        ctx.fillStyle = '#2e261d';
        ctx.fillRect(px, py, s, 4);
        ctx.fillStyle = '#0c273d';
        ctx.fillRect(px, py + 4, s, 3);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.fillRect(px + 2, py + 7 + Math.max(0, foamShift), s - 4, 2);
      }
      if ((mask & 2) === 0) {
        // South shore rim
        ctx.fillStyle = '#1b4e73';
        ctx.fillRect(px, py + s - 6, s, 3);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
        ctx.fillRect(px + 3, py + s - 4 + Math.min(0, foamShift), s - 6, 2);
        ctx.fillStyle = '#2d261e';
        ctx.fillRect(px, py + s - 2, s, 2);
      }
      if ((mask & 8) === 0) {
        // West shore edge
        ctx.fillStyle = '#2d261e';
        ctx.fillRect(px, py, 3, s);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.42)';
        ctx.fillRect(px + 3 + Math.max(0, foamShift), py + 3, 2, s - 6);
      }
      if ((mask & 4) === 0) {
        // East shore edge
        ctx.fillStyle = '#2d261e';
        ctx.fillRect(px + s - 3, py, 3, s);
        ctx.fillStyle = 'rgba(186, 230, 253, 0.42)';
        ctx.fillRect(px + s - 5 + Math.min(0, foamShift), py + 3, 2, s - 6);
      }
      break;
    }
    case TileType.GRASS: {
      // Rich low-contrast 16-bit forest turf
      ctx.fillStyle = h < 34 ? '#25482c' : h < 68 ? '#214228' : '#294e30';
      ctx.fillRect(px, py, s, s);
      // Soft mossy patch variation
      if (h2 < 24) {
        ctx.fillStyle = '#1d3b23';
        ctx.fillRect(px + (h % 14) + 2, py + (h2 % 14) + 2, 12, 8);
        ctx.fillRect(px + (h % 14) + 4, py + (h2 % 14) + 10, 8, 3);
      }
      // Subtle pixel grass blades
      if (h % 4 === 0) {
        const gx = px + (h % 20) + 4;
        const gy = py + ((h * 3) % 20) + 4;
        ctx.fillStyle = '#19331f';
        ctx.fillRect(gx, gy + 3, 6, 2);
        ctx.fillStyle = '#36693f';
        ctx.fillRect(gx, gy, 2, 4);
        ctx.fillRect(gx + 3, gy + 1, 2, 3);
        ctx.fillStyle = '#48824f';
        ctx.fillRect(gx, gy, 2, 1);
      }
      // Occasional tiny wildflower or pebble
      if (h2 === 7 || h2 === 41) {
        ctx.fillStyle = '#2f5c37';
        ctx.fillRect(px + (h % 20) + 4, py + ((h2 * 3) % 20) + 6, 5, 3);
        ctx.fillStyle = h2 === 7 ? '#fef08a' : '#f8fafc';
        ctx.fillRect(px + (h % 20) + 5, py + ((h2 * 3) % 20) + 5, 2, 2);
      } else if (h2 === 88) {
        ctx.fillStyle = '#3a4a42';
        ctx.fillRect(px + (h % 22) + 4, py + ((h * 5) % 22) + 4, 3, 2);
      }
      break;
    }
    case TileType.SAKURA_GRASS: {
      ctx.fillStyle = h < 50 ? '#2b4d34' : '#26462f';
      ctx.fillRect(px, py, s, s);
      if (h % 5 === 0) {
        ctx.fillStyle = '#396b45';
        ctx.fillRect(px + (h % 20) + 4, py + ((h * 3) % 20) + 5, 2, 4);
        ctx.fillRect(px + (h % 20) + 7, py + ((h * 3) % 20) + 6, 2, 3);
      }
      // Fallen cherry blossom petals
      if (h % 3 === 0) {
        ctx.fillStyle = '#f472b6';
        ctx.fillRect(px + (h % 22) + 3, py + ((h * 5) % 22) + 3, 3, 2);
      }
      if (h2 % 4 === 0) {
        ctx.fillStyle = '#fbcfe8';
        ctx.fillRect(px + ((h2 * 2) % 22) + 4, py + ((h2 * 3) % 22) + 4, 2, 2);
      }
      break;
    }
    case TileType.CAMP_FLOOR: {
      ctx.fillStyle = h < 50 ? '#3f5040' : '#3a4a3b';
      ctx.fillRect(px, py, s, s);
      if (h % 4 === 0) {
        ctx.fillStyle = '#4f6250';
        ctx.fillRect(px + (h % 22) + 3, py + ((h * 3) % 22) + 3, 4, 2);
      }
      if (h2 % 7 === 0) {
        ctx.fillStyle = '#2d3b2f';
        ctx.fillRect(px + (h2 % 22) + 4, py + ((h2 * 5) % 22) + 4, 3, 2);
      }
      break;
    }
    case TileType.DIRT_ROAD: {
      ctx.fillStyle = h < 50 ? '#6e573e' : '#665038';
      ctx.fillRect(px, py, s, s);
      // Warm compacted earth texture & pebbles
      if (h % 3 === 0) {
        ctx.fillStyle = '#80664a';
        ctx.fillRect(px + (h % 20) + 4, py + ((h * 5) % 20) + 4, 4, 2);
      }
      if (h2 % 5 === 0) {
        ctx.fillStyle = '#53402c';
        ctx.fillRect(px + (h2 % 22) + 3, py + ((h2 * 3) % 22) + 4, 3, 2);
      }
      // Soft organic grass/pebble border along road edges
      ctx.fillStyle = '#284c2f';
      if ((mask & 1) === 0) {
        ctx.fillRect(px + (h % 6), py, 7, 2);
        ctx.fillRect(px + 14 + (h2 % 6), py, 8, 2);
      }
      if ((mask & 2) === 0) {
        ctx.fillRect(px + 2 + (h2 % 6), py + s - 2, 7, 2);
        ctx.fillRect(px + 16 + (h % 5), py + s - 2, 7, 2);
      }
      if ((mask & 8) === 0) {
        ctx.fillRect(px, py + (h % 7), 2, 8);
        ctx.fillRect(px, py + 15 + (h2 % 6), 2, 7);
      }
      if ((mask & 4) === 0) {
        ctx.fillRect(px + s - 2, py + 2 + (h2 % 6), 2, 8);
        ctx.fillRect(px + s - 2, py + 16 + (h % 5), 2, 7);
      }
      break;
    }
    case TileType.BRIDGE: {
      ctx.fillStyle = '#123a57';
      ctx.fillRect(px, py, s, s);
      ctx.fillStyle = '#52341a';
      ctx.fillRect(px, py, s, s);
      ctx.fillStyle = '#7c532e';
      ctx.fillRect(px + 1, py + 1, s - 2, s - 2);
      // Individual wooden planks with nail heads
      for (let y = 0; y < s; y += 6) {
        ctx.fillStyle = '#4a2e16';
        ctx.fillRect(px, py + y, s, 1);
        ctx.fillStyle = y % 12 === 0 ? '#8c5f36' : '#734c29';
        ctx.fillRect(px + 3, py + y + 1, s - 6, 4);
      }
      // Side wooden guard rails
      ctx.fillStyle = '#a37142';
      ctx.fillRect(px + 1, py, 3, s);
      ctx.fillRect(px + s - 4, py, 3, s);
      ctx.fillStyle = '#3b2410';
      ctx.fillRect(px + 1, py + 4, 3, 2);
      ctx.fillRect(px + 1, py + s - 6, 3, 2);
      ctx.fillRect(px + s - 4, py + 4, 3, 2);
      ctx.fillRect(px + s - 4, py + s - 6, 3, 2);
      break;
    }
    case TileType.SAND: {
      ctx.fillStyle = h < 34 ? '#9c7143' : h < 68 ? '#93683c' : '#a47747';
      ctx.fillRect(px, py, s, s);
      // Wind-sculpted desert dune ripples
      if (h % 3 === 0) {
        const sx = px + (h % 14) + 2;
        const sy = py + ((h * 3) % 20) + 4;
        ctx.fillStyle = '#b78955';
        ctx.fillRect(sx, sy, 9, 2);
        ctx.fillRect(sx + 4, sy - 1, 5, 1);
        ctx.fillStyle = '#7d5630';
        ctx.fillRect(sx + 1, sy + 2, 8, 1);
      }
      if (h2 % 11 === 0) {
        ctx.fillStyle = '#6e4a28';
        ctx.fillRect(px + (h2 % 22) + 4, py + ((h2 * 3) % 22) + 4, 3, 2);
      }
      break;
    }
    case TileType.CANYON_FLOOR: {
      ctx.fillStyle = h < 50 ? '#874c31' : '#7d452c';
      ctx.fillRect(px, py, s, s);
      if (h % 4 === 0) {
        ctx.fillStyle = '#9e5d3f';
        ctx.fillRect(px + (h % 16) + 3, py + ((h * 3) % 20) + 4, 8, 2);
        ctx.fillStyle = '#5e321e';
        ctx.fillRect(px + (h % 16) + 4, py + ((h * 3) % 20) + 6, 6, 1);
      }
      break;
    }
    case TileType.DESERT_ROAD: {
      ctx.fillStyle = h < 50 ? '#7c5837' : '#735132';
      ctx.fillRect(px, py, s, s);
      if (h % 4 === 0) {
        ctx.fillStyle = '#926a44';
        ctx.fillRect(px + (h % 20) + 3, py + ((h * 5) % 20) + 3, 4, 2);
      }
      ctx.fillStyle = '#9c7143';
      if ((mask & 1) === 0) ctx.fillRect(px + (h % 10), py, 10, 2);
      if ((mask & 2) === 0) ctx.fillRect(px + (h2 % 10), py + s - 2, 10, 2);
      if ((mask & 8) === 0) ctx.fillRect(px, py + (h % 10), 2, 10);
      if ((mask & 4) === 0) ctx.fillRect(px + s - 2, py + (h2 % 10), 2, 10);
      break;
    }
    case TileType.SNOW: {
      ctx.fillStyle = h < 34 ? '#738b9d' : h < 68 ? '#7c95a8' : '#6b8294';
      ctx.fillRect(px, py, s, s);
      // Soft sunlit snow drifts & crisp blue shadows
      if (h % 3 === 0) {
        const sx = px + (h % 14) + 3;
        const sy = py + ((h * 3) % 20) + 4;
        ctx.fillStyle = '#a8c2d4';
        ctx.fillRect(sx, sy, 8, 2);
        ctx.fillStyle = '#556c7e';
        ctx.fillRect(sx + 1, sy + 2, 7, 1);
      }
      if (h2 % 13 === 0) {
        ctx.fillStyle = '#d4e8f5';
        ctx.fillRect(px + (h2 % 22) + 4, py + ((h2 * 5) % 22) + 4, 2, 2);
      }
      break;
    }
    case TileType.VOLCANIC: {
      ctx.fillStyle = h < 50 ? '#2b2121' : '#241b1c';
      ctx.fillRect(px, py, s, s);
      if (h % 9 === 0) {
        const glow = 0.55 + 0.35 * Math.sin(time * 3 + c + r);
        ctx.fillStyle = '#181112';
        ctx.fillRect(px + (h % 14) + 3, py + ((h * 3) % 18) + 3, 10, 4);
        ctx.fillStyle = `rgba(234, 88, 12, ${glow.toFixed(2)})`;
        ctx.fillRect(px + (h % 14) + 4, py + ((h * 3) % 18) + 4, 8, 2);
        ctx.fillStyle = `rgba(254, 240, 138, ${(glow * 0.7).toFixed(2)})`;
        ctx.fillRect(px + (h % 14) + 6, py + ((h * 3) % 18) + 4, 3, 1);
      } else if (h % 4 === 0) {
        ctx.fillStyle = '#3b2e2f';
        ctx.fillRect(px + (h % 20) + 3, py + ((h * 5) % 20) + 3, 5, 3);
        ctx.fillStyle = '#1a1314';
        ctx.fillRect(px + (h % 20) + 4, py + ((h * 5) % 20) + 6, 4, 1);
      }
      break;
    }
    case TileType.STEEL_FLOOR: {
      ctx.fillStyle = h < 50 ? '#2b3440' : '#262f3a';
      ctx.fillRect(px, py, s, s);
      ctx.fillStyle = '#1e252e';
      ctx.fillRect(px, py, s, 1);
      ctx.fillRect(px, py, 1, s);
      ctx.fillStyle = '#3d4a5a';
      ctx.fillRect(px + 3, py + 3, 2, 2);
      ctx.fillRect(px + s - 5, py + s - 5, 2, 2);
      break;
    }
    case TileType.HAZARD_FLOOR: {
      ctx.fillStyle = '#303945';
      ctx.fillRect(px, py, s, s);
      ctx.fillStyle = '#b88924';
      ctx.fillRect(px + 2, py + 2, s - 4, 3);
      ctx.fillRect(px + 2, py + s - 5, s - 4, 3);
      ctx.fillStyle = '#1b2028';
      for (let i = 0; i < s - 4; i += 8) {
        ctx.fillRect(px + 2 + i, py + 2, 4, 3);
        ctx.fillRect(px + 2 + i, py + s - 5, 4, 3);
      }
      break;
    }
    default: {
      ctx.fillStyle = '#1c242b';
      ctx.fillRect(px, py, s, s);
      break;
    }
  }
}

export function drawExtrudedWallTile(
  ctx: CanvasRenderingContext2D,
  tile: TileType,
  c: number,
  r: number,
  px: number,
  py: number,
  time: number,
  mask = 0
): void {
  const s = TILE_SIZE;
  const h = tileHash(c, r);
  const h2 = tileHash(c - 13, r + 37);
  const hasN = (mask & 1) !== 0;
  const hasS = (mask & 2) !== 0;
  const hasE = (mask & 4) !== 0;
  const hasW = (mask & 8) !== 0;

  if (
    tile === TileType.JUNGLE_CLIFF ||
    tile === TileType.DESERT_MESA ||
    tile === TileType.ICE_CLIFF ||
    tile === TileType.BASALT_CLIFF
  ) {
    // Organic connected 2.5D mountain/cliff plateaus with natural strata & chamfered corners
    const isJungle = tile === TileType.JUNGLE_CLIFF;
    const isMesa = tile === TileType.DESERT_MESA;
    const isIce = tile === TileType.ICE_CLIFF;
    const height = isJungle ? 18 : isMesa ? 20 : 22;

    const palette = isJungle
      ? {
          outline: '#141e16',
          topBase: h < 50 ? '#2b5431' : '#264c2c',
          topHi: '#427844',
          topShade: '#1d3c23',
          lipDark: '#1c2e1e',
          faceDark: '#363029',
          faceMid: '#4c443a',
          faceLight: '#63594c',
          crack: '#211c17',
        }
      : isMesa
      ? {
          outline: '#361a0e',
          topBase: h < 50 ? '#a65e3a' : '#9c5634',
          topHi: '#c47950',
          topShade: '#7d4225',
          lipDark: '#5c2c16',
          faceDark: '#69341d',
          faceMid: '#854528',
          faceLight: '#9e5735',
          crack: '#472112',
        }
      : isIce
      ? {
          outline: '#1c3142',
          topBase: h < 50 ? '#a5cde3' : '#98c2db',
          topHi: '#d8effa',
          topShade: '#76a4c2',
          lipDark: '#476e8c',
          faceDark: '#345570',
          faceMid: '#4e799c',
          faceLight: '#75a6cc',
          crack: '#243c52',
        }
      : {
          outline: '#120d0e',
          topBase: h < 50 ? '#362a2d' : '#2f2427',
          topHi: '#524045',
          topShade: '#21181b',
          lipDark: '#171113',
          faceDark: '#1d1618',
          faceMid: '#2d2225',
          faceLight: '#403136',
          crack: '#0f0b0c',
        };

    // Cast ground shadow ONLY on exposed South / East edges
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    if (!hasS) {
      ctx.fillRect(px + (hasW ? 0 : 4), py + s - 2, s - (hasW ? 0 : 4) + (hasE ? 0 : 5), 8);
    }
    if (!hasE) {
      ctx.fillRect(px + s - 1, py + (hasN ? -height : 4 - height), 7, s + height - (hasN ? 0 : 4));
    }

    // 1. Vertical 2.5D Rock Cliff Face (ONLY when South neighbor is open ground!)
    if (!hasS) {
      const faceY = py + s - height;
      const trimL = hasW ? 0 : 2;
      const trimR = hasE ? 0 : 2;
      const fw = s - trimL - trimR;

      // Base rock wall + dark bottom contact line
      ctx.fillStyle = palette.faceDark;
      ctx.fillRect(px + trimL, faceY, fw, height);
      ctx.fillStyle = palette.outline;
      ctx.fillRect(px + trimL, py + s - 2, fw, 2);

      // Horizontal geological rock strata layers
      ctx.fillStyle = palette.faceMid;
      ctx.fillRect(px + trimL + 1, faceY + 3, fw - 2, 5);
      ctx.fillRect(px + trimL + 2, faceY + 11, fw - 4, 4);
      ctx.fillStyle = palette.faceLight;
      ctx.fillRect(px + trimL + 2, faceY + 3, Math.max(4, fw - 8 - (h % 6)), 2);

      // Chiseled vertical rock fractures / columns
      const fx1 = px + 6 + (h % 6);
      const fx2 = px + 19 + (h2 % 5);
      ctx.fillStyle = palette.crack;
      ctx.fillRect(fx1, faceY + 2, 2, height - 4);
      ctx.fillRect(fx2, faceY + 5, 2, height - 7);
      ctx.fillStyle = palette.faceLight;
      ctx.fillRect(fx1 + 2, faceY + 4, 1, height - 8);

      // Biome-specific cliff face details!
      if (isJungle) {
        // Draped moss & hanging jungle vines spilling over the cliff lip
        ctx.fillStyle = '#2d5c33';
        ctx.fillRect(px + trimL, faceY, fw, 3);
        ctx.fillStyle = '#407d44';
        ctx.fillRect(px + 4 + (h % 6), faceY + 2, 4, 4 + (h % 5));
        ctx.fillRect(px + 18 + (h2 % 6), faceY + 2, 3, 3 + (h2 % 6));
      } else if (isMesa) {
        // Warm terracotta & ochre sandstone bands
        ctx.fillStyle = '#b8683e';
        ctx.fillRect(px + trimL, faceY + 7, fw, 2);
        ctx.fillStyle = '#572916';
        ctx.fillRect(px + trimL, faceY + 13, fw, 2);
      } else if (isIce) {
        // Faceted glacial sheen & hanging icicles
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(px + 5 + (h % 8), faceY + 1, 3, 6);
        ctx.fillRect(px + 18 + (h2 % 6), faceY + 1, 2, 8);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(px + 6 + (h % 8), faceY + 1, 1, 4);
      } else {
        // Glowing volcanic magma fissure inside dark basalt cliff
        if (h % 3 === 0) {
          const pulse = 0.58 + 0.42 * Math.sin(time * 3.4 + c * 0.7);
          ctx.fillStyle = `rgba(249, 115, 22, ${pulse.toFixed(2)})`;
          ctx.fillRect(px + 6 + (h % 6), faceY + 8, 12, 2);
          ctx.fillRect(px + 10 + (h % 6), faceY + 10, 4, 3);
          ctx.fillStyle = `rgba(254, 240, 138, ${(pulse * 0.85).toFixed(2)})`;
          ctx.fillRect(px + 9 + (h % 6), faceY + 8, 5, 1);
        }
      }

      // Exposed West/East cliff side outlines
      ctx.fillStyle = palette.outline;
      if (!hasW) ctx.fillRect(px + trimL, faceY, 2, height);
      if (!hasE) ctx.fillRect(px + s - trimR - 2, faceY, 2, height);
    }

    // 2. Elevated Mountain Plateau Top Surface (seamless across connected neighbors!)
    const topY = py - height;
    const insetN = hasN ? 0 : 2;
    const insetW = hasW ? 0 : 2;
    const insetE = hasE ? 0 : 2;
    const topX = px + insetW;
    const topW = s - insetW - insetE;
    const topH = s - insetN;

    ctx.fillStyle = palette.topBase;
    ctx.fillRect(topX, topY + insetN, topW, topH);

    // Subtle terraced ridge & summit stone texture on plateau interior
    if (h % 3 === 0) {
      ctx.fillStyle = palette.topShade;
      ctx.fillRect(topX + 4 + (h % 10), topY + insetN + 6 + (h2 % 10), 10, 5);
    }
    if (h2 % 4 === 0) {
      ctx.fillStyle = palette.topHi;
      ctx.fillRect(topX + 5 + (h2 % 12), topY + insetN + 4 + (h % 10), 7, 3);
    }
    // Occasional summit outcrop pebble / grass tuft on the plateau top
    if (hasN && hasS && hasE && hasW && h % 5 === 0) {
      ctx.fillStyle = palette.faceDark;
      ctx.fillRect(px + 10, topY + 12, 11, 7);
      ctx.fillStyle = palette.faceMid;
      ctx.fillRect(px + 11, topY + 11, 9, 4);
      ctx.fillStyle = palette.topHi;
      ctx.fillRect(px + 12, topY + 11, 5, 2);
    }

    // Outer plateau rim highlights & dark crisp 16-bit outlines ONLY on exposed edges
    if (!hasN) {
      ctx.fillStyle = palette.outline;
      ctx.fillRect(topX, topY + insetN, topW, 2);
      ctx.fillStyle = palette.topHi;
      ctx.fillRect(topX + (hasW ? 0 : 2), topY + insetN + 2, topW - (hasW ? 0 : 2) - (hasE ? 0 : 2), 3);
    }
    if (!hasW) {
      ctx.fillStyle = palette.outline;
      ctx.fillRect(topX, topY + insetN, 2, topH);
      ctx.fillStyle = palette.topHi;
      ctx.fillRect(topX + 2, topY + insetN + (hasN ? 0 : 2), 2, topH - (hasN ? 0 : 2) - (hasS ? 0 : 3));
    }
    if (!hasE) {
      ctx.fillStyle = palette.outline;
      ctx.fillRect(px + s - insetE - 2, topY + insetN, 2, topH);
      ctx.fillStyle = palette.topShade;
      ctx.fillRect(px + s - insetE - 4, topY + insetN + (hasN ? 0 : 2), 2, topH - (hasN ? 0 : 2));
    }
    if (!hasS) {
      // Overhanging lip casting subtle shadow onto vertical cliff face
      ctx.fillStyle = palette.lipDark;
      ctx.fillRect(topX, py + s - height - 3, topW, 3);
      ctx.fillStyle = palette.topHi;
      ctx.fillRect(topX + 2, py + s - height - 4, Math.max(0, topW - 4), 1);
    }

    // Chamfer exposed outer corners slightly for organic rounded mountain silhouette
    ctx.fillStyle = palette.outline;
    if (!hasN && !hasW) ctx.fillRect(topX + 2, topY + insetN + 2, 2, 2);
    if (!hasN && !hasE) ctx.fillRect(px + s - insetE - 4, topY + insetN + 2, 2, 2);
    return;
  }

  if (tile === TileType.STEEL_WALL) {
    const height = 24;
    if (!hasS) {
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.fillRect(px + 5, py + s - 2, s, 8);
      ctx.fillStyle = '#252e3a';
      ctx.fillRect(px, py + s - height, s, height);
      ctx.fillStyle = '#181e26';
      ctx.fillRect(px + 3, py + s - height + 4, s - 6, height - 8);
      if (h % 5 === 0) {
        const pulse = 0.65 + 0.35 * Math.sin(time * 4 + c);
        ctx.fillStyle = `rgba(245, 158, 11, ${pulse.toFixed(2)})`;
        ctx.fillRect(px + 7, py + s - 13, s - 14, 3);
      }
      ctx.fillStyle = '#0f1419';
      ctx.fillRect(px, py + s - 2, s, 2);
    }
    ctx.fillStyle = '#3c4858';
    ctx.fillRect(px, py - height, s, s);
    if (!hasN) {
      ctx.fillStyle = '#151c24';
      ctx.fillRect(px, py - height, s, 2);
      ctx.fillStyle = '#5b6c82';
      ctx.fillRect(px + 1, py - height + 2, s - 2, 3);
    }
    if (!hasS) {
      ctx.fillStyle = '#1a212a';
      ctx.fillRect(px, py + s - height - 2, s, 2);
    }
    if (!hasW) {
      ctx.fillStyle = '#151c24';
      ctx.fillRect(px, py - height, 2, s);
    }
    if (!hasE) {
      ctx.fillStyle = '#151c24';
      ctx.fillRect(px + s - 2, py - height, 2, s);
    }
  } else if (tile === TileType.SANDBAG) {
    const height = 9;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(px + 3, py + 5, s, s - 4);
    ctx.fillStyle = '#403624';
    ctx.fillRect(px, py + s - height - 1, s, height + 1);
    ctx.fillStyle = '#6f6144';
    ctx.fillRect(px + 1, py + s - height, s - 2, height - 1);
    ctx.fillStyle = '#9b8963';
    ctx.fillRect(px + 2, py + 4 - height, 13, 14);
    ctx.fillRect(px + 17, py + 4 - height, 13, 14);
    ctx.fillRect(px + 4, py + 15 - height, 24, 12);
    ctx.fillStyle = '#c2b088';
    ctx.fillRect(px + 4, py + 6 - height, 9, 4);
    ctx.fillRect(px + 19, py + 6 - height, 9, 4);
  } else if (tile === TileType.CRATE) {
    const height = 14;
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(px + 5, py + 6, s - 2, s - 2);
    ctx.fillStyle = '#332010';
    ctx.fillRect(px + 2, py + s - height - 1, s - 4, height);
    ctx.fillStyle = '#694726';
    ctx.fillRect(px + 3, py + s - height, s - 6, height - 2);
    ctx.fillStyle = '#332010';
    ctx.fillRect(px + 2, py + 3 - height, s - 4, s - 4);
    ctx.fillStyle = '#926538';
    ctx.fillRect(px + 3, py + 4 - height, s - 6, s - 6);
    ctx.fillStyle = '#b88551';
    ctx.fillRect(px + 5, py + 6 - height, s - 10, 3);
    ctx.fillStyle = '#334155';
    ctx.fillRect(px + 3, py + 4 - height, 4, 4);
    ctx.fillRect(px + s - 7, py + 4 - height, 4, 4);
  }
}

/** Helper: draws an outlined 16-bit pixel cluster (rounded stepped rectangle) */
function drawPixelBlob(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  outline: string,
  fill: string
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  const w = Math.round(rx);
  const h = Math.round(ry);
  // Outer dark stepped pixel silhouette
  ctx.fillStyle = outline;
  ctx.fillRect(x - w + 1, y - h - 1, (w - 1) * 2, h * 2 + 2);
  ctx.fillRect(x - w - 1, y - h + 1, w * 2 + 2, (h - 1) * 2);
  // Inner color fill
  ctx.fillStyle = fill;
  ctx.fillRect(x - w + 1, y - h, (w - 1) * 2, h * 2);
  ctx.fillRect(x - w, y - h + 1, w * 2, (h - 1) * 2);
}

export function drawProp25D(ctx: CanvasRenderingContext2D, prop: WorldProp, time: number): void {
  const x = Math.round(prop.x);
  const y = Math.round(prop.y);
  const { kind, seed } = prop;

  switch (kind) {
    case 'oak': {
      // Handcrafted 16-bit Broadleaf Oak Tree (gnarled trunk + multi-lobe sunlit foliage)
      const sway = Math.round(Math.sin(time * 1.6 + seed) * 1.6);
      // Soft dual-layer contact shadow
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(x + 7, y + 4, 24, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 2, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Flared root & bark trunk with dark outline
      ctx.fillStyle = '#1b120c';
      ctx.fillRect(x - 7, y - 5, 14, 7);
      ctx.fillRect(x - 5, y - 24, 10, 21);
      ctx.fillStyle = '#5c3c24';
      ctx.fillRect(x - 6, y - 4, 12, 5);
      ctx.fillRect(x - 4, y - 23, 8, 20);
      ctx.fillStyle = '#785032';
      ctx.fillRect(x - 4, y - 22, 3, 18);
      ctx.fillStyle = '#3d2616';
      ctx.fillRect(x + 1, y - 21, 3, 17);

      // Canopy shadow underside lobes (deep cool forest green)
      const cy = y - 34;
      drawPixelBlob(ctx, x - 11 + sway, cy + 4, 11, 9, '#0f2416', '#1b4525');
      drawPixelBlob(ctx, x + 11 + sway, cy + 5, 11, 9, '#0f2416', '#16381e');
      drawPixelBlob(ctx, x + sway, cy + 7, 13, 9, '#0f2416', '#1b4525');

      // Mid-canopy lush green puffs
      drawPixelBlob(ctx, x - 9 + sway, cy - 3, 11, 9, '#0f2416', '#2b6b35');
      drawPixelBlob(ctx, x + 9 + sway, cy - 2, 10, 9, '#0f2416', '#245c2d');
      drawPixelBlob(ctx, x + sway, cy - 9, 13, 10, '#0f2416', '#337a3b');

      // Sunlit upper-left leaf clusters (warm hue-shifted emerald/lime)
      ctx.fillStyle = '#4c9e47';
      ctx.fillRect(x - 14 + sway, cy - 8, 10, 6);
      ctx.fillRect(x - 8 + sway, cy - 15, 13, 7);
      ctx.fillRect(x + 3 + sway, cy - 9, 8, 5);
      ctx.fillStyle = '#73bf5a';
      ctx.fillRect(x - 12 + sway, cy - 8, 5, 3);
      ctx.fillRect(x - 6 + sway, cy - 15, 7, 3);
      break;
    }
    case 'palm': {
      // Handcrafted 16-bit Tropical Palm with curved ringed trunk, coconuts & arching fronds
      const sway = Math.sin(time * 2.0 + seed) * 2.6;
      const swayI = Math.round(sway);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(x + 10, y + 4, 21, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(x + 1, y + 2, 9, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Curved ringed trunk with dark outline
      const leanDir = seed % 2 > 1 ? 1 : -1;
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const ty = y - i * 6;
        const tx = Math.round(x + leanDir * Math.sin(t * 1.4) * 5 + sway * t);
        const halfW = i === 0 ? 5 : i < 3 ? 4 : 3;
        ctx.fillStyle = '#1f130b';
        ctx.fillRect(tx - halfW - 1, ty - 7, halfW * 2 + 2, 8);
        ctx.fillStyle = i % 2 === 0 ? '#784f30' : '#633e23';
        ctx.fillRect(tx - halfW, ty - 6, halfW * 2, 6);
        ctx.fillStyle = '#94653f';
        ctx.fillRect(tx - halfW, ty - 6, Math.max(2, halfW - 1), 3);
      }

      const cx = Math.round(x + leanDir * Math.sin(1.4) * 5 + swayI);
      const cy = y - 40;

      // Coconuts tucked under the crown
      ctx.fillStyle = '#24140a';
      ctx.fillRect(cx - 5, cy + 1, 10, 6);
      ctx.fillStyle = '#5c3317';
      ctx.fillRect(cx - 4, cy + 2, 4, 4);
      ctx.fillRect(cx + 1, cy + 2, 4, 4);

      // 7 arching multi-segment palm fronds
      const frondAngles = [-2.75, -2.05, -1.25, -0.45, 0.35, 1.15, 2.25];
      for (const baseA of frondAngles) {
        const a = baseA + sway * 0.025;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        for (let seg = 1; seg <= 4; seg++) {
          const dist = seg * 6.2;
          const droop = seg * seg * 0.72;
          const fx = Math.round(cx + cos * dist);
          const fy = Math.round(cy + sin * dist * 0.65 + droop);
          const fw = seg === 4 ? 5 : 7;
          const fh = seg === 4 ? 4 : 5;
          ctx.fillStyle = '#102916';
          ctx.fillRect(fx - Math.floor(fw / 2) - 1, fy - Math.floor(fh / 2) - 1, fw + 2, fh + 2);
          ctx.fillStyle = seg <= 2 ? '#235e2e' : seg === 3 ? '#34803d' : '#4fa34d';
          ctx.fillRect(fx - Math.floor(fw / 2), fy - Math.floor(fh / 2), fw, fh);
          if (seg >= 2) {
            ctx.fillStyle = '#74c261';
            ctx.fillRect(fx - Math.floor(fw / 2), fy - Math.floor(fh / 2), Math.max(2, fw - 2), 2);
          }
        }
      }
      // Sunlit center crown bud
      ctx.fillStyle = '#4fa34d';
      ctx.fillRect(cx - 3, cy - 3, 6, 5);
      break;
    }
    case 'sakura': {
      // Handcrafted 16-bit Japanese Cherry Blossom Tree with drifting animated petals
      const sway = Math.round(Math.sin(time * 1.7 + seed) * 1.8);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(x + 7, y + 4, 23, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Twisted cherrywood trunk & forked branches
      ctx.fillStyle = '#211314';
      ctx.fillRect(x - 7, y - 4, 14, 6);
      ctx.fillRect(x - 5, y - 26, 10, 23);
      ctx.fillRect(x - 12, y - 30, 8, 5);
      ctx.fillRect(x + 4, y - 29, 9, 5);
      ctx.fillStyle = '#573634';
      ctx.fillRect(x - 4, y - 25, 8, 22);
      ctx.fillRect(x - 11, y - 29, 7, 3);
      ctx.fillRect(x + 4, y - 28, 7, 3);
      ctx.fillStyle = '#734a47';
      ctx.fillRect(x - 4, y - 24, 3, 20);

      // Cloud-like blossom canopy clusters (cool plum shade -> vibrant pink -> pastel cream highlight)
      const cy = y - 36;
      drawPixelBlob(ctx, x - 12 + sway, cy + 4, 11, 8, '#4a1530', '#9d174d');
      drawPixelBlob(ctx, x + 12 + sway, cy + 5, 11, 8, '#4a1530', '#831843');
      drawPixelBlob(ctx, x + sway, cy + 6, 13, 8, '#4a1530', '#be185d');

      drawPixelBlob(ctx, x - 10 + sway, cy - 3, 11, 9, '#4a1530', '#ec4899');
      drawPixelBlob(ctx, x + 10 + sway, cy - 2, 11, 8, '#4a1530', '#db2777');
      drawPixelBlob(ctx, x + sway, cy - 9, 13, 9, '#4a1530', '#f472b6');

      ctx.fillStyle = '#fbcfe8';
      ctx.fillRect(x - 14 + sway, cy - 8, 10, 5);
      ctx.fillRect(x - 7 + sway, cy - 15, 12, 6);
      ctx.fillRect(x + 4 + sway, cy - 8, 7, 4);
      ctx.fillStyle = '#fdf2f8';
      ctx.fillRect(x - 5 + sway, cy - 15, 6, 2);
      ctx.fillRect(x - 12 + sway, cy - 8, 4, 2);

      // 2 gently drifting petals falling beneath the canopy
      for (let i = 0; i < 2; i++) {
        const phase = (time * 0.45 + seed * 0.13 + i * 0.5) % 1;
        const pxPetal = Math.round(x - 12 + i * 20 + Math.sin(time * 2.5 + seed + i * 3) * 8);
        const pyPetal = Math.round(cy + 10 + phase * 30);
        ctx.fillStyle = phase > 0.85 ? 'rgba(251,207,232,0.45)' : '#fbcfe8';
        ctx.fillRect(pxPetal, pyPetal, 2, 2);
      }
      break;
    }
    case 'pine':
    case 'snow_pine': {
      // Stepped-silhouette 16-bit Conifer / Himalayan Snow Pine (no boxy rectangles!)
      const isSnow = kind === 'snow_pine';
      const sway = Math.round(Math.sin(time * 1.4 + seed) * 1.1);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(x + 5, y + 3, 16, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Trunk with outline
      ctx.fillStyle = '#1b120c';
      ctx.fillRect(x - 4, y - 13, 8, 14);
      ctx.fillStyle = '#573a26';
      ctx.fillRect(x - 3, y - 12, 6, 12);
      ctx.fillStyle = '#734f35';
      ctx.fillRect(x - 3, y - 12, 2, 11);

      const outline = isSnow ? '#142630' : '#0d2114';
      const dark = isSnow ? '#234252' : '#163b22';
      const mid = isSnow ? '#335d70' : '#235933';
      const hi = isSnow ? '#4d7e94' : '#387d48';

      // 4 tiered jagged bough layers from bottom to spire tip
      const tiers = [
        { yOff: -12, halfW: 16, h: 11, swayMul: 0.2 },
        { yOff: -22, halfW: 13, h: 11, swayMul: 0.5 },
        { yOff: -32, halfW: 9, h: 10, swayMul: 0.8 },
        { yOff: -41, halfW: 5, h: 9, swayMul: 1.0 },
      ];

      for (const tier of tiers) {
        const tx = Math.round(x + sway * tier.swayMul);
        const ty = y + tier.yOff;
        // Dark stepped outer edge
        ctx.fillStyle = outline;
        ctx.fillRect(tx - tier.halfW - 1, ty - tier.h + 3, tier.halfW * 2 + 2, tier.h - 2);
        ctx.fillRect(tx - tier.halfW + 2, ty - tier.h - 1, (tier.halfW - 2) * 2, tier.h + 2);
        // Deep shadowed lower needles
        ctx.fillStyle = dark;
        ctx.fillRect(tx - tier.halfW, ty - tier.h + 4, tier.halfW * 2, tier.h - 4);
        // Mid evergreen needles (tapered)
        ctx.fillStyle = mid;
        ctx.fillRect(tx - tier.halfW + 2, ty - tier.h + 1, Math.max(2, (tier.halfW - 2) * 2), tier.h - 3);
        // Sunlit left bough highlight
        ctx.fillStyle = hi;
        ctx.fillRect(tx - tier.halfW + 2, ty - tier.h + 1, Math.max(2, tier.halfW - 1), Math.max(2, tier.h - 5));
        // Jagged overhanging needle tips at bottom edge
        ctx.fillStyle = dark;
        ctx.fillRect(tx - tier.halfW + 1, ty - 1, 3, 2);
        ctx.fillRect(tx - 2, ty, 4, 2);
        ctx.fillRect(tx + tier.halfW - 4, ty - 1, 3, 2);

        if (isSnow) {
          // Thick draped snow cap on upper bough ridge with cool ice underside
          ctx.fillStyle = '#b9d6e8';
          ctx.fillRect(tx - tier.halfW + 2, ty - tier.h + 2, Math.max(2, (tier.halfW - 2) * 2), 4);
          ctx.fillStyle = '#eff6ff';
          ctx.fillRect(tx - tier.halfW + 3, ty - tier.h + 1, Math.max(2, (tier.halfW - 3) * 2), 3);
        }
      }
      // Spire tip pixel
      ctx.fillStyle = isSnow ? '#eff6ff' : hi;
      ctx.fillRect(x + sway - 1, y - 51, 2, 3);
      break;
    }
    case 'bush': {
      // Organic multi-lobe 16-bit shrub with dark outline & wild berries
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 2, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      drawPixelBlob(ctx, x - 5, y - 5, 7, 6, '#0f2416', '#1c4724');
      drawPixelBlob(ctx, x + 5, y - 5, 7, 6, '#0f2416', '#173b1e');
      drawPixelBlob(ctx, x, y - 9, 8, 6, '#0f2416', '#2e6e36');
      ctx.fillStyle = '#4c994a';
      ctx.fillRect(x - 6, y - 13, 7, 4);
      ctx.fillRect(x - 9, y - 9, 5, 3);
      ctx.fillStyle = '#73bf5a';
      ctx.fillRect(x - 5, y - 13, 3, 2);

      // Tiny berries or blossoms on half of bushes
      if (Math.floor(seed) % 2 === 0) {
        ctx.fillStyle = Math.floor(seed) % 4 === 0 ? '#f87171' : '#fde047';
        ctx.fillRect(x - 4, y - 8, 2, 2);
        ctx.fillRect(x + 3, y - 10, 2, 2);
        ctx.fillRect(x + 1, y - 5, 2, 2);
      }
      break;
    }
    case 'flower_patch': {
      // Lush non-blocking ferns & wildflowers
      const sInt = Math.floor(seed);
      const petalColor =
        sInt % 3 === 0 ? '#fef08a' : sInt % 3 === 1 ? '#f9a8d4' : '#e0f2fe';
      ctx.fillStyle = '#193b21';
      ctx.fillRect(x - 8, y - 2, 16, 4);
      ctx.fillStyle = '#2f6e3a';
      ctx.fillRect(x - 7, y - 5, 3, 5);
      ctx.fillRect(x - 2, y - 7, 3, 6);
      ctx.fillRect(x + 4, y - 4, 3, 4);
      ctx.fillStyle = '#4c994a';
      ctx.fillRect(x - 6, y - 6, 2, 3);
      ctx.fillRect(x + 1, y - 6, 2, 3);
      // Tiny blossoms
      ctx.fillStyle = petalColor;
      ctx.fillRect(x - 7, y - 7, 2, 2);
      ctx.fillRect(x - 1, y - 8, 3, 2);
      ctx.fillRect(x + 5, y - 6, 2, 2);
      break;
    }
    case 'stump': {
      // Mossy cut tree stump with annual rings & tiny red mushroom
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 2, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1b120c';
      ctx.fillRect(x - 9, y - 8, 18, 10);
      ctx.fillStyle = '#5c3c24';
      ctx.fillRect(x - 8, y - 6, 16, 7);
      ctx.fillStyle = '#3d2616';
      ctx.fillRect(x + 2, y - 5, 5, 6);
      // Light wood grain top cut
      ctx.fillStyle = '#b5885c';
      ctx.fillRect(x - 7, y - 9, 14, 5);
      ctx.fillStyle = '#8c623d';
      ctx.fillRect(x - 4, y - 8, 8, 3);
      // Moss patch & tiny mushroom
      ctx.fillStyle = '#3d7a40';
      ctx.fillRect(x - 8, y - 4, 5, 3);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x + 6, y - 2, 2, 3);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(x + 5, y - 4, 4, 2);
      break;
    }
    case 'rock_moss':
    case 'rock_desert':
    case 'rock_ice':
    case 'rock_volcanic': {
      // Chiseled 16-bit Faceted Natural Boulders & Crags matching biome palettes
      const isMoss = kind === 'rock_moss';
      const isDesert = kind === 'rock_desert';
      const isIce = kind === 'rock_ice';
      const large = Math.floor(seed) % 2 === 0;
      const rw = large ? 15 : 12;
      const rh = large ? 12 : 10;

      const pal = isMoss
        ? { out: '#181e21', dark: '#3e4a4f', mid: '#5c6b70', hi: '#85969c', accent: '#3c7a42', accentHi: '#5ea658' }
        : isDesert
        ? { out: '#361b0e', dark: '#733b20', mid: '#9c5533', hi: '#c77a50', accent: '#542815', accentHi: '#d99668' }
        : isIce
        ? { out: '#182e40', dark: '#396280', mid: '#6ba0c4', hi: '#c9e8fa', accent: '#274863', accentHi: '#eff6ff' }
        : { out: '#0e0a0b', dark: '#241b1d', mid: '#3a2c2f', hi: '#594448', accent: '#ea580c', accentHi: '#fef08a' };

      // Ground contact shadow
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(x + 4, y + 3, rw + 2, Math.round(rh * 0.52), 0, 0, Math.PI * 2);
      ctx.fill();

      // Main stepped boulder silhouette (outlined)
      ctx.fillStyle = pal.out;
      ctx.fillRect(x - rw, y - rh + 2, rw * 2, rh);
      ctx.fillRect(x - rw + 3, y - rh - 3, rw * 2 - 6, rh + 6);
      ctx.fillRect(x - rw + 6, y - rh - 6, rw * 2 - 12, 4);

      // Deep shaded lower-right plane
      ctx.fillStyle = pal.dark;
      ctx.fillRect(x - rw + 1, y - rh + 3, rw * 2 - 2, rh - 2);
      ctx.fillRect(x - rw + 4, y - rh - 2, rw * 2 - 8, rh + 3);

      // Mid faceted face
      ctx.fillStyle = pal.mid;
      ctx.fillRect(x - rw + 2, y - rh + 1, rw * 2 - 6, rh - 3);
      ctx.fillRect(x - rw + 5, y - rh - 3, rw * 2 - 11, rh - 2);
      ctx.fillRect(x - rw + 7, y - rh - 5, Math.max(4, rw * 2 - 15), 4);

      // Sunlit upper-left beveled facet
      ctx.fillStyle = pal.hi;
      ctx.fillRect(x - rw + 5, y - rh - 3, Math.max(4, rw - 4), 4);
      ctx.fillRect(x - rw + 3, y - rh + 1, Math.max(3, rw - 6), 3);

      // Rock crack / crease
      ctx.fillStyle = pal.out;
      ctx.fillRect(x + 1, y - rh + 1, 2, 6);
      ctx.fillRect(x + 3, y - rh + 5, 3, 2);

      // Secondary companion rock tucked beside large boulder
      if (large) {
        ctx.fillStyle = pal.out;
        ctx.fillRect(x + rw - 6, y - 5, 9, 8);
        ctx.fillStyle = pal.dark;
        ctx.fillRect(x + rw - 5, y - 4, 7, 6);
        ctx.fillStyle = pal.mid;
        ctx.fillRect(x + rw - 5, y - 4, 5, 3);
      }

      // Biome detail overlay
      if (isMoss) {
        ctx.fillStyle = pal.accent;
        ctx.fillRect(x - rw + 5, y - rh - 4, rw - 2, 4);
        ctx.fillRect(x - rw + 3, y - rh, 5, 3);
        ctx.fillStyle = pal.accentHi;
        ctx.fillRect(x - rw + 6, y - rh - 4, Math.max(3, rw - 6), 2);
      } else if (isDesert) {
        // Horizontal sedimentary ridge band
        ctx.fillStyle = pal.accent;
        ctx.fillRect(x - rw + 2, y - 3, rw * 2 - 4, 2);
      } else if (isIce) {
        // Sharp crystalline spire highlight
        ctx.fillStyle = pal.accentHi;
        ctx.fillRect(x - 3, y - rh - 8, 4, 7);
        ctx.fillStyle = pal.hi;
        ctx.fillRect(x + 2, y - rh - 5, 3, 5);
      } else {
        // Glowing magma vein pulse inside volcanic rock
        const pulse = 0.55 + 0.45 * Math.sin(time * 3.8 + seed);
        ctx.fillStyle = `rgba(234, 88, 12, ${pulse.toFixed(2)})`;
        ctx.fillRect(x - 3, y - rh + 2, 7, 2);
        ctx.fillStyle = `rgba(254, 240, 138, ${(pulse * 0.85).toFixed(2)})`;
        ctx.fillRect(x - 1, y - rh + 2, 3, 1);
      }
      break;
    }
    case 'cactus': {
      // Outlined fluted Saguaro cactus with sunlit edge & desert bloom
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath();
      ctx.ellipse(x + 3, y + 2, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dark outline
      ctx.fillStyle = '#112414';
      ctx.fillRect(x - 5, y - 27, 10, 29);
      ctx.fillRect(x - 13, y - 20, 9, 6);
      ctx.fillRect(x - 13, y - 26, 6, 10);
      ctx.fillRect(x + 4, y - 16, 9, 6);
      ctx.fillRect(x + 7, y - 23, 6, 11);

      // Mid green cactus body
      ctx.fillStyle = '#2d6634';
      ctx.fillRect(x - 4, y - 26, 8, 27);
      ctx.fillRect(x - 12, y - 19, 8, 4);
      ctx.fillRect(x - 12, y - 25, 4, 9);
      ctx.fillRect(x + 4, y - 15, 8, 4);
      ctx.fillRect(x + 8, y - 22, 4, 10);

      // Sunlit left rib & dark right shadow rib
      ctx.fillStyle = '#4c994a';
      ctx.fillRect(x - 3, y - 25, 2, 24);
      ctx.fillRect(x - 11, y - 24, 2, 7);
      ctx.fillRect(x + 9, y - 21, 1, 8);
      ctx.fillStyle = '#1e4724';
      ctx.fillRect(x + 2, y - 24, 2, 23);

      // Tiny yellow/pink desert cactus flower on top
      if (Math.floor(seed) % 2 === 0) {
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(x - 2, y - 29, 4, 3);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(x - 1, y - 29, 2, 2);
      }
      break;
    }
    case 'ruin_pillar': {
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(x + 4, y + 3, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2e190e';
      ctx.fillRect(x - 11, y - 29, 22, 31);
      ctx.fillStyle = '#73442a';
      ctx.fillRect(x - 10, y - 26, 20, 27);
      ctx.fillStyle = '#57311d';
      ctx.fillRect(x + 3, y - 25, 7, 25);
      ctx.fillStyle = '#9e6340';
      ctx.fillRect(x - 10, y - 28, 20, 7);
      ctx.fillStyle = '#bd7f59';
      ctx.fillRect(x - 9, y - 28, 12, 3);
      // Weathered stone cracks
      ctx.fillStyle = '#3b2012';
      ctx.fillRect(x - 4, y - 18, 2, 9);
      ctx.fillRect(x + 2, y - 12, 5, 2);
      break;
    }
    case 'wreck': {
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      ctx.beginPath();
      ctx.ellipse(x + 3, y + 3, 21, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c120d';
      ctx.fillRect(x - 17, y - 15, 34, 19);
      ctx.fillStyle = '#523426';
      ctx.fillRect(x - 16, y - 14, 32, 17);
      ctx.fillStyle = '#6f4835';
      ctx.fillRect(x - 12, y - 18, 22, 10);
      ctx.fillStyle = '#8c5d46';
      ctx.fillRect(x - 10, y - 17, 12, 3);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x - 13, y - 6, 8, 5);
      ctx.fillRect(x + 5, y - 6, 8, 5);
      break;
    }
    case 'lava_vent': {
      const pulse = 0.65 + 0.35 * Math.sin(time * 5 + seed);
      ctx.fillStyle = `rgba(249, 115, 22, ${(pulse * 0.25).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y - 4, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#120d0e';
      ctx.fillRect(x - 12, y - 15, 24, 18);
      ctx.fillStyle = '#2c2124';
      ctx.fillRect(x - 11, y - 14, 22, 16);
      ctx.fillStyle = '#453438';
      ctx.fillRect(x - 9, y - 13, 8, 5);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(x - 6, y - 16, 12, 6);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(x - 3, y - 15, 6, 3);
      break;
    }
    case 'steel_pylon': {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(x - 8, y - 2, 22, 10);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - 9, y - 31, 18, 34);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x - 8, y - 30, 16, 32);
      ctx.fillStyle = '#475569';
      ctx.fillRect(x - 7, y - 29, 5, 30);
      const glow = 0.6 + 0.4 * Math.sin(time * 5 + seed);
      ctx.fillStyle = `rgba(239, 68, 68, ${glow.toFixed(2)})`;
      ctx.fillRect(x - 4, y - 22, 8, 4);
      break;
    }
    case 'lamp': {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
      ctx.beginPath();
      ctx.arc(x, y - 4, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - 3, y - 29, 6, 31);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x - 2, y - 28, 4, 29);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x - 4, y - 31, 8, 5);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(x - 2, y - 30, 4, 3);
      break;
    }
    case 'campfire': {
      const flicker = Math.sin(time * 14) * 3;
      const glowGrad = ctx.createRadialGradient(x, y - 6, 4, x, y - 6, 68 + flicker);
      glowGrad.addColorStop(0, 'rgba(251, 146, 60, 0.35)');
      glowGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(x, y - 6, 68 + flicker, 0, Math.PI * 2);
      ctx.fill();
      // Stone fire ring
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x - 11, y - 6, 22, 12);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(x - 10, y - 5, 5, 4);
      ctx.fillRect(x + 5, y - 5, 5, 4);
      ctx.fillRect(x - 4, y + 1, 8, 4);
      ctx.fillStyle = '#5c3a21';
      ctx.fillRect(x - 7, y - 3, 14, 4);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(x - 6, y - 14 - flicker * 0.4, 12, 12);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x - 4, y - 18 + flicker * 0.3, 8, 12);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(x - 2, y - 13, 4, 7);
      break;
    }
    case 'tent_cmd':
    case 'tent_forge':
    case 'tent_med': {
      const roofColor = kind === 'tent_cmd' ? '#365336' : kind === 'tent_forge' ? '#4b3b2d' : '#2e5148';
      const roofHi = kind === 'tent_cmd' ? '#4d734d' : kind === 'tent_forge' ? '#6b533d' : '#3e7264';
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(x - 26, y - 8, 58, 22);
      ctx.fillStyle = '#121916';
      ctx.fillRect(x - 27, y - 23, 54, 28);
      ctx.fillStyle = '#262f28';
      ctx.fillRect(x - 26, y - 22, 52, 26);
      ctx.fillStyle = '#0f1419';
      ctx.fillRect(x - 8, y - 12, 16, 16);
      ctx.fillStyle = '#121916';
      ctx.fillRect(x - 29, y - 35, 58, 20);
      ctx.fillStyle = roofColor;
      ctx.fillRect(x - 28, y - 34, 56, 18);
      ctx.fillStyle = roofHi;
      ctx.fillRect(x - 24, y - 38, 48, 8);
      if (kind === 'tent_med') {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x - 7, y - 32, 14, 10);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(x - 2, y - 31, 4, 8);
        ctx.fillRect(x - 4, y - 29, 8, 4);
      } else if (kind === 'tent_forge') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(x - 6, y - 30, 12, 4);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(x - 3, y - 26, 6, 3);
      } else {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(x - 2, y - 48, 2, 12);
        ctx.fillRect(x, y - 48, 10, 6);
      }
      break;
    }
  }
}

export function drawLandmark25D(
  ctx: CanvasRenderingContext2D,
  lm: EarthLandmark,
  unlocked: boolean,
  time: number
): void {
  const x = lm.tileX * TILE_SIZE + TILE_SIZE / 2;
  const y = lm.tileY * TILE_SIZE + TILE_SIZE / 2;

  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#334155';
  ctx.fillRect(x - 16, y - 6, 32, 12);
  ctx.fillStyle = lm.isRim ? '#dc2626' : unlocked ? '#10b981' : '#64748b';
  ctx.fillRect(x - 12, y - 4, 24, 8);

  ctx.fillStyle = '#475569';
  ctx.fillRect(x - 3, y - 32, 6, 28);
  const pulse = 0.55 + 0.45 * Math.sin(time * 5);
  ctx.fillStyle = lm.isRim
    ? `rgba(239, 68, 68, ${(pulse * 0.45).toFixed(2)})`
    : unlocked
    ? `rgba(16, 185, 129, ${(pulse * 0.4).toFixed(2)})`
    : 'rgba(245, 158, 11, 0.35)';
  ctx.beginPath();
  ctx.arc(x, y - 34, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = lm.isRim ? '#f87171' : unlocked ? '#34d399' : '#fbbf24';
  ctx.fillRect(x - 4, y - 37, 8, 6);

  // Floating landmark sign
  ctx.font = '700 11px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  const label = `${lm.name.toUpperCase()} (LV.${lm.recommendedLevel})`;
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(15, 20, 25, 0.85)';
  ctx.fillRect(x - tw / 2 - 5, y - 56, tw + 10, 15);
  ctx.fillStyle = lm.isRim ? '#fca5a5' : unlocked ? '#6ee7b7' : '#fde68a';
  ctx.fillText(label, x, y - 45);
}

function shadeHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 0xff) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 0xff) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((num & 0xff) * factor)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function drawNpc25D(ctx: CanvasRenderingContext2D, npc: NpcDef, time: number): void {
  const x = npc.tileX * TILE_SIZE + TILE_SIZE / 2;
  const y = npc.tileY * TILE_SIZE + TILE_SIZE / 2;
  const breathe = Math.sin(time * 3.4 + npc.tileX) * 0.9;
  const bob = Math.round(breathe);

  // Soft dual-layer contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 12, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 8, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const vestBase =
    npc.role === 'commander' ? '#4d5d3b' : npc.role === 'weaponsmith' ? '#7c4a24' : '#2d6a58';
  const vestDark = shadeHex(vestBase, 0.62);
  const vestLight = shadeHex(vestBase, 1.28);

  // Boots & Legs (outlined)
  ctx.fillStyle = '#0c1118';
  ctx.fillRect(x - 7, y - 9, 6, 11);
  ctx.fillRect(x + 1, y - 9, 6, 11);
  ctx.fillStyle = '#273449';
  ctx.fillRect(x - 6, y - 8, 4, 6);
  ctx.fillRect(x + 2, y - 8, 4, 6);
  ctx.fillStyle = '#18181b';
  ctx.fillRect(x - 6, y - 3, 4, 4);
  ctx.fillRect(x + 2, y - 3, 4, 4);

  // Role back accessory (Commander radio antenna / Medic pack)
  if (npc.role === 'commander') {
    ctx.fillStyle = '#0c1118';
    ctx.fillRect(x + 6, y - 32 + bob, 2, 16);
    ctx.fillStyle = Math.floor(time * 3) % 2 === 0 ? '#ef4444' : '#fbbf24';
    ctx.fillRect(x + 6, y - 33 + bob, 2, 2);
  } else if (npc.role === 'medic') {
    ctx.fillStyle = '#0c1118';
    ctx.fillRect(x - 10, y - 20 + bob, 4, 11);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(x - 9, y - 19 + bob, 2, 9);
  }

  // Torso with dark outline & beveled tactical vest
  ctx.fillStyle = '#0c1118';
  ctx.fillRect(x - 9, y - 21 + bob, 18, 14);
  ctx.fillStyle = vestBase;
  ctx.fillRect(x - 8, y - 20 + bob, 16, 12);
  ctx.fillStyle = vestLight;
  ctx.fillRect(x - 7, y - 20 + bob, 14, 3);
  ctx.fillStyle = vestDark;
  ctx.fillRect(x - 8, y - 12 + bob, 16, 4);

  // Belt & buckle
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x - 8, y - 11 + bob, 16, 2);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(x - 2, y - 11 + bob, 4, 2);

  // Role chest insignia
  if (npc.role === 'commander') {
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(x - 8, y - 20 + bob, 3, 2);
    ctx.fillRect(x + 5, y - 20 + bob, 3, 2);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x - 5, y - 16 + bob, 3, 2);
  } else if (npc.role === 'weaponsmith') {
    ctx.fillStyle = '#3f2e21';
    ctx.fillRect(x - 5, y - 19 + bob, 10, 10);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x + 6, y - 15 + bob, 4, 2);
    ctx.fillRect(x + 8, y - 17 + bob, 2, 6);
  } else {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x - 4, y - 18 + bob, 8, 6);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(x - 1, y - 17 + bob, 2, 4);
    ctx.fillRect(x - 2, y - 16 + bob, 4, 2);
  }

  // Head (outlined + shaded skin)
  ctx.fillStyle = '#0c1118';
  ctx.fillRect(x - 6, y - 31 + bob, 12, 11);
  ctx.fillStyle = '#f2c199';
  ctx.fillRect(x - 5, y - 30 + bob, 10, 9);
  ctx.fillStyle = '#d99b6c';
  ctx.fillRect(x - 5, y - 23 + bob, 10, 2);

  // Expressive Eyes
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 3, y - 27 + bob, 2, 2);
  ctx.fillRect(x + 1, y - 27 + bob, 2, 2);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(x - 2, y - 27 + bob, 1.5, 2);
  ctx.fillRect(x + 2, y - 27 + bob, 1.5, 2);

  // Role Headgear
  if (npc.role === 'commander') {
    ctx.fillStyle = '#0c1118';
    ctx.fillRect(x - 8, y - 34 + bob, 15, 5);
    ctx.fillStyle = '#365314';
    ctx.fillRect(x - 7, y - 33 + bob, 13, 3);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x - 2, y - 32 + bob, 3, 2);
  } else if (npc.role === 'weaponsmith') {
    ctx.fillStyle = '#0c1118';
    ctx.fillRect(x - 7, y - 34 + bob, 14, 6);
    ctx.fillStyle = '#292524';
    ctx.fillRect(x - 6, y - 33 + bob, 12, 4);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x - 5, y - 31 + bob, 4, 3);
    ctx.fillRect(x + 1, y - 31 + bob, 4, 3);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(x - 4, y - 31 + bob, 2, 1);
    ctx.fillRect(x + 2, y - 31 + bob, 2, 1);
  } else {
    ctx.fillStyle = '#0c1118';
    ctx.fillRect(x - 7, y - 34 + bob, 14, 6);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 6, y - 33 + bob, 12, 4);
    ctx.fillStyle = '#34d399';
    ctx.fillRect(x - 2, y - 32 + bob, 4, 2);
  }
}

export function drawCommando25D(ctx: CanvasRenderingContext2D, p: RenderPlayer, time: number): void {
  const { x, y, aimAngle, isMoving, isRolling, walkCycle, gearColors } = p;
  const facingLeft = Math.cos(aimAngle) < 0;
  const dir = facingLeft ? -1 : 1;

  // Stylized dodge-roll silhouette afterimages
  for (const ghost of p.afterimages) {
    const a = ghost.alpha * 0.42;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.fillStyle = p.overdriveActive ? '#fbbf24' : '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(ghost.x, ghost.y - 14, 8, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(ghost.x - 6, ghost.y - 25, 12, 3);
    ctx.restore();
  }

  if (p.invulnTimer > 0 && Math.floor(time * 24) % 2 === 0 && !p.isRolling) {
    return;
  }

  // Volcanic 4-piece burn aura
  if (p.volcanicAura) {
    const r = 92 + Math.sin(time * 7) * 4;
    ctx.save();
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.36)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.56, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Overdrive golden battle aura + rising energy sparks
  if (p.overdriveActive) {
    const pulse = 0.48 + 0.28 * Math.sin(time * 14);
    ctx.save();
    const grad = ctx.createRadialGradient(x, y - 14, 4, x, y - 14, 26);
    grad.addColorStop(0, 'rgba(251, 191, 36, 0.24)');
    grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y - 14, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 21, 10.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Rising golden aura motes
    ctx.fillStyle = '#fef08a';
    for (let i = 0; i < 4; i++) {
      const phase = (time * 2.6 + i * 0.25) % 1;
      const sx = x + Math.sin(time * 5 + i * 2.1) * 14;
      const sy = y + 2 - phase * 36;
      ctx.globalAlpha = 1 - phase;
      ctx.fillRect(sx - 1, sy - 1, 2.5, 2.5);
    }
    ctx.restore();
  }

  // Mythic / Legendary ground power ring
  if (gearColors.hasMythic || gearColors.hasLegendary) {
    const pulse = 0.28 + 0.16 * Math.sin(time * 5);
    ctx.strokeStyle = gearColors.hasMythic
      ? `rgba(248, 113, 113, ${pulse.toFixed(2)})`
      : `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 16, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Dual-layer grounded contact shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2.5, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  const flash = p.hitFlash > 0;
  const ink = '#0b1017';
  const jacketMid = flash ? '#ffffff' : gearColors.jacket;
  const jacketDark = flash ? '#e2e8f0' : shadeHex(gearColors.jacket, 0.58);
  const jacketLight = flash ? '#ffffff' : shadeHex(gearColors.jacket, 1.32);
  const pantsMid = flash ? '#ffffff' : gearColors.pants;
  const pantsDark = flash ? '#e2e8f0' : shadeHex(gearColors.pants, 0.6);
  const pantsLight = flash ? '#ffffff' : shadeHex(gearColors.pants, 1.25);
  const bootsMid = flash ? '#ffffff' : gearColors.boots;
  const bootsDark = flash ? '#e2e8f0' : shadeHex(gearColors.boots, 0.52);
  const helmetMid = flash ? '#ffffff' : gearColors.helmet;
  const helmetDark = flash ? '#e2e8f0' : shadeHex(gearColors.helmet, 0.58);
  const helmetLight = flash ? '#ffffff' : shadeHex(gearColors.helmet, 1.36);

  // Stylized tucked combat dodge-roll
  if (isRolling) {
    ctx.save();
    ctx.translate(x, y - 11);
    ctx.rotate(p.rollTimer * 20 * dir);
    // Outlined tucked armor ball
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = jacketMid;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = jacketLight;
    ctx.fillRect(-5, -7, 10, 4);
    // Crimson bandana streak
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-9, -2.5, 18, 4.5);
    ctx.fillStyle = '#fca5a5';
    ctx.fillRect(-7, -1.5, 10, 1.5);
    ctx.restore();
    return;
  }

  // Fluid run stride + idle breathing micro-motion
  const runSin = isMoving ? Math.sin(walkCycle * 15) : 0;
  const stepL = runSin * 3.4;
  const stepR = -stepL;
  const liftL = isMoving ? Math.max(0, -runSin) * 2.2 : 0;
  const liftR = isMoving ? Math.max(0, runSin) * 2.2 : 0;
  const idleBreathe = isMoving ? 0 : Math.sin(time * 4.4) * 0.7;
  const bob = (isMoving ? Math.abs(Math.cos(walkCycle * 15)) * -2.2 : idleBreathe);
  const leanX = isMoving ? dir * 1.1 : 0;
  const bx = x + leanX;

  // --- 1. TACTICAL BACKPACK + COMMS ANTENNA (behind torso) ---
  const packX = bx - dir * 8.5;
  ctx.fillStyle = ink;
  ctx.fillRect(packX - 3, y - 24 + bob, 7, 13);
  ctx.fillStyle = '#334155';
  ctx.fillRect(packX - 2, y - 23 + bob, 5, 11);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(packX - 2, y - 23 + bob, 5, 3);
  // Energy cell / status light on backpack
  ctx.fillStyle = gearColors.hasMythic
    ? '#f87171'
    : gearColors.hasLegendary || p.overdriveActive
    ? '#fbbf24'
    : '#38bdf8';
  ctx.fillRect(packX - 1, y - 18 + bob, 3, 4);
  // Radio antenna
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(packX, y - 34 + bob, 1.5, 11);
  ctx.fillStyle = Math.floor(time * 4) % 2 === 0 ? '#38bdf8' : '#f87171';
  ctx.fillRect(packX - 0.5, y - 35 + bob, 2.5, 2);

  // --- 2. ARTICULATED LEGS, KNEE PADS & COMBAT BOOTS ---
  const drawLeg = (lx: number, strideY: number, lift: number) => {
    const legTop = y - 13 + strideY * 0.45 - lift * 0.5;
    const bootTop = y - 6 + strideY - lift;
    // Ink outline
    ctx.fillStyle = ink;
    ctx.fillRect(lx - 1, legTop - 1, 7, 14);
    // Tactical pants + shading
    ctx.fillStyle = pantsMid;
    ctx.fillRect(lx, legTop, 5, 7);
    ctx.fillStyle = pantsDark;
    ctx.fillRect(lx + (facingLeft ? 3 : 0), legTop, 2, 7);
    // Armored knee pad highlight
    ctx.fillStyle = pantsLight;
    ctx.fillRect(lx + (facingLeft ? 0 : 2), legTop + 3, 3, 2.5);
    // Heavy combat boot + steel toe cap + sole
    ctx.fillStyle = bootsMid;
    ctx.fillRect(lx, bootTop, 5.5, 5.5);
    ctx.fillStyle = bootsDark;
    ctx.fillRect(lx, bootTop + 4, 6, 2);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(lx + (facingLeft ? 0 : 3.5), bootTop + 2, 2, 2);
  };

  if (facingLeft) {
    drawLeg(x + 1, stepR, liftR);
    drawLeg(x - 6, stepL, liftL);
  } else {
    drawLeg(x - 6, stepL, liftL);
    drawLeg(x + 1, stepR, liftR);
  }

  // --- 3. ARMORED COMMANDO TORSO, PAULDRONS & TACTICAL RIG ---
  // Outer dark pixel-art ink silhouette
  ctx.fillStyle = ink;
  ctx.fillRect(bx - 9, y - 24 + bob, 18, 14);

  // Core armor plate
  ctx.fillStyle = jacketMid;
  ctx.fillRect(bx - 8, y - 23 + bob, 16, 12);

  // Volumetric shading: top bevel light + bottom shadow
  ctx.fillStyle = jacketLight;
  ctx.fillRect(bx - 7, y - 23 + bob, 14, 3.5);
  ctx.fillStyle = jacketDark;
  ctx.fillRect(bx - 8, y - 15 + bob, 16, 4);

  // Center tactical chest plate & cross-strap
  ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
  ctx.fillRect(bx - 5, y - 22 + bob, 10, 6);
  ctx.fillStyle = jacketLight;
  ctx.fillRect(bx - 4, y - 21 + bob, 8, 2);
  // Glowing tactical core badge (shifts with mythic/legendary/overdrive)
  ctx.fillStyle = p.overdriveActive
    ? '#fde047'
    : gearColors.hasMythic
    ? '#f87171'
    : gearColors.hasLegendary
    ? '#fbbf24'
    : '#38bdf8';
  ctx.fillRect(bx - 1.5, y - 20 + bob, 3, 3);

  // Tactical utility belt + ammo pouches + brass buckle
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(bx - 8, y - 14 + bob, 16, 3);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(bx - 7, y - 14 + bob, 4, 3);
  ctx.fillRect(bx + 3, y - 14 + bob, 4, 3);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(bx - 2, y - 14 + bob, 4, 2.5);

  // Armored Pauldrons (Shoulder Pads) with metallic rim
  const trim = gearColors.hasMythic ? '#f87171' : gearColors.hasLegendary ? '#fbbf24' : '#cbd5e1';
  ctx.fillStyle = ink;
  ctx.fillRect(bx - 11, y - 24 + bob, 5, 6);
  ctx.fillRect(bx + 6, y - 24 + bob, 5, 6);
  ctx.fillStyle = jacketMid;
  ctx.fillRect(bx - 10, y - 23 + bob, 3.5, 4);
  ctx.fillRect(bx + 6.5, y - 23 + bob, 3.5, 4);
  ctx.fillStyle = flash ? '#ffffff' : trim;
  ctx.fillRect(bx - 10, y - 23 + bob, 3.5, 1.5);
  ctx.fillRect(bx + 6.5, y - 23 + bob, 3.5, 1.5);

  // --- 4. SCULPTED HEAD, EYES, TACTICAL HELMET & FLUTTERING CONTRA BANDANA ---
  // Neck
  ctx.fillStyle = flash ? '#ffffff' : '#c98b5b';
  ctx.fillRect(bx - 2.5, y - 25 + bob, 5, 2.5);

  // Head outline
  ctx.fillStyle = ink;
  ctx.fillRect(bx - 7, y - 35 + bob, 14, 12);

  // Skin with warm sunlight + jaw shadow
  ctx.fillStyle = flash ? '#ffffff' : '#f4c69e';
  ctx.fillRect(bx - 6, y - 33 + bob, 12, 9);
  ctx.fillStyle = flash ? '#ffffff' : '#d69766';
  ctx.fillRect(bx - 6, y - 26 + bob, 12, 2);
  ctx.fillStyle = flash ? '#ffffff' : '#fce0c5';
  ctx.fillRect(bx + (facingLeft ? -5 : 2), y - 30 + bob, 3, 2);

  // Expressive Eyes + Focused Brow tracking aim direction
  const eyeBaseX = bx + (facingLeft ? -4.5 : -0.5);
  // Brow shadow
  ctx.fillStyle = '#3f2314';
  ctx.fillRect(eyeBaseX - 0.5, y - 30.5 + bob, 6.5, 1.3);
  // White sclera
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(eyeBaseX, y - 29 + bob, 2.2, 2.2);
  ctx.fillRect(eyeBaseX + 3.5, y - 29 + bob, 2.2, 2.2);
  // Crisp dark pupils shifted toward facing side
  const pupilShift = facingLeft ? 0 : 0.8;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(eyeBaseX + pupilShift, y - 29 + bob, 1.4, 2.2);
  ctx.fillRect(eyeBaseX + 3.5 + pupilShift, y - 29 + bob, 1.4, 2.2);

  // Tactical Combat Helmet (sculpted dome + specular highlight + ear-comms + visor)
  ctx.fillStyle = ink;
  ctx.fillRect(bx - 8, y - 39 + bob, 16, 7);
  ctx.fillStyle = helmetMid;
  ctx.fillRect(bx - 7, y - 38 + bob, 14, 5.5);
  ctx.fillStyle = helmetLight;
  ctx.fillRect(bx - 5, y - 38 + bob, 10, 2);
  ctx.fillStyle = helmetDark;
  ctx.fillRect(bx - 7, y - 34 + bob, 14, 1.5);
  // Side ear-comms mic
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(bx - dir * 7.5, y - 34 + bob, 2, 4);
  // Tactical helmet visor / optic strip
  ctx.fillStyle = gearColors.hasMythic
    ? '#fca5a5'
    : gearColors.hasLegendary
    ? '#fde047'
    : '#38bdf8';
  ctx.fillRect(bx + (facingLeft ? -6 : 1), y - 36 + bob, 5, 1.8);

  // Iconic Contra Red Bandana + 3-Segment Dynamic Fluttering Tails
  const tailDir = -dir;
  const speedFreq = isMoving ? 20 : 12;
  const amp = isMoving ? 2.8 : 1.4;
  const f1 = Math.sin(time * speedFreq) * amp;
  const f2 = Math.sin(time * speedFreq - 1.1) * (amp * 1.4);

  // Bandana tails (outlined for crisp readability)
  ctx.fillStyle = ink;
  ctx.fillRect(bx + tailDir * 6.5, y - 33.5 + bob, tailDir * 6, 4);
  ctx.fillRect(bx + tailDir * 10.5, y - 32 + bob + f1 * 0.45, tailDir * 6, 3.8);
  ctx.fillRect(bx + tailDir * 14.5, y - 30.5 + bob + f2 * 0.55, tailDir * 5, 3);

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(bx + tailDir * 6.5, y - 32.5 + bob, tailDir * 5.5, 2.2);
  ctx.fillRect(bx + tailDir * 10.5, y - 31 + bob + f1 * 0.45, tailDir * 5.5, 2);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(bx + tailDir * 14.5, y - 29.8 + bob + f2 * 0.55, tailDir * 4.2, 1.6);

  // Forehead bandana wrap + highlight
  ctx.fillStyle = ink;
  ctx.fillRect(bx - 7.5, y - 33.5 + bob, 15, 3.6);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(bx - 6.5, y - 32.7 + bob, 13, 2.2);
  ctx.fillStyle = '#f87171';
  ctx.fillRect(bx - 4, y - 32.7 + bob, 7, 1);

  // --- 5. BESPOKE 360° WEAPON MODEL (UPRIGHT WHEN AIMING LEFT + RECOIL + EVOLVED GLOW) ---
  const shoulderY = y - 17.5 + bob;
  const recoil = p.muzzleFlash > 0 ? 2.6 : 0;
  ctx.save();
  ctx.translate(bx, shoulderY);
  ctx.rotate(aimAngle);
  if (facingLeft) {
    ctx.scale(1, -1);
  }
  ctx.translate(-recoil, 0);

  const wDef = WEAPONS[p.activeWeapon];
  const evolved = Boolean(p.weaponEvolved);

  // Rear armored forearm + tactical glove gripping stock/trigger
  ctx.fillStyle = ink;
  ctx.fillRect(-1, -2.5, 9, 6);
  ctx.fillStyle = flash ? '#ffffff' : '#e0a97e';
  ctx.fillRect(0, -1.5, 5, 4);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(4.5, -1.5, 3.5, 4); // tactical glove

  if (p.activeWeapon === 'R') {
    // [R] Tactical Pulse Assault Rifle
    ctx.fillStyle = ink;
    ctx.fillRect(2, -4.5, 21, 8.5);
    // Stock & Receiver
    ctx.fillStyle = '#334155';
    ctx.fillRect(3, -3.5, 13, 5.5);
    ctx.fillStyle = evolved ? '#fbbf24' : '#64748b';
    ctx.fillRect(5, -3, 10, 2);
    // Curved Magazine
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(10, 2, 3.5, 5);
    ctx.fillStyle = evolved ? '#f59e0b' : '#475569';
    ctx.fillRect(10.5, 3, 2.5, 2);
    // Red-dot holo sight
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(6, -6, 5, 2.5);
    ctx.fillStyle = evolved ? '#fde047' : '#38bdf8';
    ctx.fillRect(7.5, -5.2, 2.5, 1.2);
    // Barrel & Flash suppressor
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(16, -2.2, 6, 3);
    ctx.fillStyle = evolved ? '#fde047' : '#cbd5e1';
    ctx.fillRect(21, -2.8, 3, 4.2);
  } else if (p.activeWeapon === 'S') {
    // [S] Heavy Spread Combat Shotgun
    ctx.fillStyle = ink;
    ctx.fillRect(2, -4.8, 21, 9.5);
    // Receiver
    ctx.fillStyle = '#292524';
    ctx.fillRect(3, -3.8, 12, 6.5);
    // Wide red/orange thermal shroud
    ctx.fillStyle = evolved ? '#fbbf24' : wDef.color;
    ctx.fillRect(8, -3.5, 11, 3.2);
    // Under-barrel pump grip
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(11, 0.5, 7, 3.2);
    // Flared spread choke muzzle
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(19, -3.8, 4.5, 6);
    ctx.fillStyle = evolved ? '#fef08a' : '#fb923c';
    ctx.fillRect(21.5, -2.8, 2, 4);
  } else if (p.activeWeapon === 'M') {
    // [M] Heavy Vulcan Machine Gun
    ctx.fillStyle = ink;
    ctx.fillRect(2, -5.2, 23, 10.5);
    // Main chassis
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(3, -4.2, 14, 7.5);
    // Underslung Ammo Drum
    ctx.fillStyle = '#365314';
    ctx.fillRect(8, 2.5, 7, 5);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(9.5, 3.5, 4, 2);
    // Twin rotary barrels + golden cooling shroud
    ctx.fillStyle = evolved ? '#fde047' : wDef.color;
    ctx.fillRect(6, -3.2, 13, 2.4);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(16, -3.5, 8, 2);
    ctx.fillRect(16, -0.5, 8, 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(22, -4, 2.5, 6);
  } else {
    // [L] Railgun / Plasma Laser Cannon
    ctx.fillStyle = ink;
    ctx.fillRect(2, -5.2, 24, 10);
    // Sleek chassis
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(3, -4.2, 15, 7.5);
    // Glowing magnetic accelerator rails
    ctx.fillStyle = '#64748b';
    ctx.fillRect(12, -4, 13, 2.2);
    ctx.fillRect(12, 1.2, 13, 2.2);
    // Pulsing plasma core strip between rails
    const glow = 0.72 + 0.28 * Math.sin(time * 16);
    ctx.fillStyle = evolved ? '#fde047' : wDef.color;
    ctx.globalAlpha = glow;
    ctx.fillRect(7, -1.6, 17, 2.6);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(9, -0.9, 13, 1.2);
  }

  // Front hand gripping handguard
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(11.5, 0.8, 3.5, 3.2);

  // Evolved weapon subtle energy aura along barrel
  if (evolved) {
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(4, -4.2, 19, 7.5);
  }

  // Crisp Starburst Muzzle Flash
  if (p.muzzleFlash > 0) {
    const mx = p.activeWeapon === 'L' || p.activeWeapon === 'M' ? 26 : 24;
    ctx.fillStyle = evolved ? '#fde047' : wDef.glowColor;
    ctx.beginPath();
    ctx.arc(mx, -0.5, evolved ? 9 : 7, 0, Math.PI * 2);
    ctx.fill();
    // 4-point pixel flash cross
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mx - 2, -5.5, 4, 10);
    ctx.fillRect(mx - 5, -2.5, 11, 4);
  }
  ctx.restore();

  // Energy Shield Dome drawn cleanly OVER character so it wraps the hero
  if (p.shieldRatio && p.shieldRatio > 0) {
    ctx.save();
    const shieldAlpha = 0.45 + 0.22 * Math.sin(time * 8);
    ctx.strokeStyle = `rgba(56, 189, 248, ${shieldAlpha.toFixed(2)})`;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.11)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y - 16, 19, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Top specular glass arc on shield
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x - 4, y - 24, 10, Math.PI * 1.15, Math.PI * 1.75);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawEnemy25D(ctx: CanvasRenderingContext2D, e: RenderEnemy, time: number): void {
  const { x, y, z, kind, hitFlash, aimAngle, walkCycle, isElite } = e;
  const flash = hitFlash > 0;
  const drawY = y - z;

  if (isElite && !e.isBoss) {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 3, e.radius + 5, e.radius * 0.5 + 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y + 4, e.radius * 0.95, e.radius * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  switch (kind) {
    case 'soldier': {
      const step = Math.sin(walkCycle * 11) * 2.5;
      ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
      ctx.fillRect(x - 5, drawY - 6 + step, 4, 7);
      ctx.fillRect(x + 1, drawY - 6 - step, 4, 7);
      ctx.fillStyle = flash ? '#ffffff' : isElite ? '#7f1d1d' : '#334155';
      ctx.fillRect(x - 7, drawY - 19, 14, 13);
      ctx.fillStyle = flash ? '#ffffff' : '#475569';
      ctx.fillRect(x - 6, drawY - 27, 12, 9);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(x - 4, drawY - 24, 8, 3);
      ctx.save();
      ctx.translate(x, drawY - 14);
      ctx.rotate(aimAngle);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, -2, 13, 4);
      ctx.restore();
      break;
    }
    case 'flamer': {
      const step = Math.sin(walkCycle * 9) * 2;
      ctx.fillStyle = flash ? '#ffffff' : '#292524';
      ctx.fillRect(x - 6, drawY - 7 + step, 5, 8);
      ctx.fillRect(x + 1, drawY - 7 - step, 5, 8);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(x - 10, drawY - 21, 5, 12);
      ctx.fillStyle = flash ? '#ffffff' : '#c2410c';
      ctx.fillRect(x - 8, drawY - 22, 16, 15);
      ctx.fillStyle = flash ? '#ffffff' : '#44403c';
      ctx.fillRect(x - 6, drawY - 30, 12, 9);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(x - 4, drawY - 27, 8, 3);
      break;
    }
    case 'sniper': {
      if (e.telegraphTimer && e.telegraphTimer > 0 && e.telegraphAngle !== undefined) {
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(x, drawY - 14);
        ctx.lineTo(x + Math.cos(e.telegraphAngle) * 340, drawY - 14 + Math.sin(e.telegraphAngle) * 340);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = flash ? '#ffffff' : '#451a03';
      ctx.fillRect(x - 7, drawY - 20, 14, 20);
      ctx.fillStyle = flash ? '#ffffff' : '#78350f';
      ctx.fillRect(x - 6, drawY - 28, 12, 9);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(x - 4, drawY - 25, 8, 2);
      break;
    }
    case 'turret': {
      ctx.fillStyle = flash ? '#ffffff' : '#334155';
      ctx.fillRect(x - 14, drawY - 14, 28, 18);
      ctx.fillStyle = flash ? '#ffffff' : '#475569';
      ctx.fillRect(x - 11, drawY - 22, 22, 12);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(x - 3, drawY - 19, 6, 4);
      ctx.save();
      ctx.translate(x, drawY - 14);
      ctx.rotate(aimAngle);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(4, -5, 16, 4);
      ctx.fillRect(4, 1, 16, 4);
      ctx.restore();
      break;
    }
    case 'frost_golem': {
      const stomp = Math.sin(walkCycle * 6) * 2.5;
      ctx.fillStyle = flash ? '#ffffff' : '#1e3a5f';
      ctx.fillRect(x - 12, drawY - 10 + stomp, 8, 12);
      ctx.fillRect(x + 4, drawY - 10 - stomp, 8, 12);
      ctx.fillStyle = flash ? '#ffffff' : '#38bdf8';
      ctx.fillRect(x - 16, drawY - 34, 32, 26);
      ctx.fillStyle = flash ? '#ffffff' : '#bae6fd';
      ctx.fillRect(x - 12, drawY - 38, 24, 10);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x - 7, drawY - 28, 14, 5);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(x - 5, drawY - 27, 4, 3);
      ctx.fillRect(x + 1, drawY - 27, 4, 3);
      break;
    }
    case 'magma_tank': {
      ctx.fillStyle = flash ? '#ffffff' : '#1c1917';
      ctx.fillRect(x - 18, drawY - 16, 36, 18);
      ctx.fillStyle = flash ? '#ffffff' : '#7c2d12';
      ctx.fillRect(x - 14, drawY - 26, 28, 16);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(x - 8, drawY - 21, 16, 6);
      ctx.save();
      ctx.translate(x, drawY - 18);
      ctx.rotate(aimAngle);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, -4, 20, 8);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(20, -2.5, 4, 5);
      ctx.restore();
      break;
    }
    case 'heavy_mech': {
      const stomp = Math.sin(walkCycle * 7) * 3;
      ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
      ctx.fillRect(x - 13, drawY - 10 + stomp, 8, 12);
      ctx.fillRect(x + 5, drawY - 10 - stomp, 8, 12);
      ctx.fillStyle = flash ? '#ffffff' : '#334155';
      ctx.fillRect(x - 16, drawY - 34, 32, 26);
      ctx.fillStyle = flash ? '#ffffff' : '#475569';
      ctx.fillRect(x - 14, drawY - 38, 28, 10);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x - 8, drawY - 28, 16, 5);
      break;
    }
    case 'supply_drone': {
      const bob = Math.sin(time * 8) * 3;
      ctx.fillStyle = flash ? '#ffffff' : '#991b1b';
      ctx.fillRect(x - 14, drawY - 10 + bob, 28, 16);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x - 10, drawY - 12 + bob, 20, 6);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(x - 4, drawY - 6 + bob, 8, 8);
      break;
    }
    case 'zone_boss': {
      const legSwing = Math.sin(time * 8) * 5;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 5;
      for (let i = -1; i <= 1; i++) {
        const ly = drawY - 12 + i * 11;
        const off = i % 2 === 0 ? legSwing : -legSwing;
        ctx.beginPath();
        ctx.moveTo(x - 20, ly);
        ctx.lineTo(x - 42, ly + off);
        ctx.moveTo(x + 20, ly);
        ctx.lineTo(x + 42, ly - off);
        ctx.stroke();
      }
      ctx.fillStyle = flash ? '#ffffff' : '#7c2d12';
      ctx.fillRect(x - 28, drawY - 38, 56, 38);
      ctx.fillStyle = flash ? '#ffffff' : '#9a3412';
      ctx.fillRect(x - 22, drawY - 46, 44, 14);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(x - 10, drawY - 26, 20, 7);
      break;
    }
    case 'rim_overlord': {
      const hover = Math.sin(time * 3.5) * 6;
      const by = drawY + hover;
      const wingFlap = Math.sin(time * 5) * 6;

      if (e.telegraphTimer && e.telegraphTimer > 0 && e.telegraphAngle !== undefined) {
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x, by - 26);
        ctx.lineTo(x + Math.cos(e.telegraphAngle) * 460, by - 26 + Math.sin(e.telegraphAngle) * 460);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = flash ? '#ffffff' : '#334155';
      ctx.beginPath();
      ctx.moveTo(x - 24, by - 36);
      ctx.lineTo(x - 70, by - 60 + wingFlap);
      ctx.lineTo(x - 56, by - 14 + wingFlap);
      ctx.lineTo(x - 24, by - 16);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + 24, by - 36);
      ctx.lineTo(x + 70, by - 60 + wingFlap);
      ctx.lineTo(x + 56, by - 14 + wingFlap);
      ctx.lineTo(x + 24, by - 16);
      ctx.fill();

      ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
      ctx.fillRect(x - 32, by - 58, 64, 56);
      ctx.fillStyle = flash ? '#ffffff' : '#475569';
      ctx.fillRect(x - 26, by - 66, 52, 16);

      const glow = 0.7 + 0.3 * Math.sin(time * 8);
      ctx.fillStyle = `rgba(220, 38, 38, ${glow.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, by - 28, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(x, by - 28, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  // Status effect overlays: Cryo Slow, K9 Mark, Stun
  if (e.chillTimer && e.chillTimer > 0) {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, e.radius + 3, e.radius * 0.5 + 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (e.markedTimer && e.markedTimer > 0) {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 6, drawY - 46);
    ctx.lineTo(x + 6, drawY - 46);
    ctx.lineTo(x, drawY - 38);
    ctx.closePath();
    ctx.stroke();
  }
  if (e.stunTimer && e.stunTimer > 0) {
    const spin = time * 9;
    ctx.fillStyle = '#fde047';
    for (let s = 0; s < 3; s++) {
      const sa = spin + (s * Math.PI * 2) / 3;
      ctx.fillRect(x + Math.cos(sa) * 9 - 1.5, drawY - 38 + Math.sin(sa) * 3 - 1.5, 3, 3);
    }
  }

  // Overhead HP bar & Level tag for non-boss enemies
  if (!e.isBoss) {
    const bw = Math.max(26, e.radius * 1.9);
    const bx = x - bw / 2;
    const by = drawY - (kind === 'heavy_mech' || kind === 'frost_golem' ? 46 : 36);
    if (e.hp < e.maxHp || isElite) {
      ctx.fillStyle = 'rgba(15, 20, 25, 0.85)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
      ctx.fillStyle = isElite ? '#f59e0b' : '#dc2626';
      ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 3);
    }
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = isElite ? '#fbbf24' : '#cbd5e1';
    ctx.fillText(`Lv.${e.level}`, x, by - 3);
  }
}

export function drawPickup25D(ctx: CanvasRenderingContext2D, p: RenderPickup, time: number): void {
  const bob = Math.sin(time * 5 + p.bobPhase) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 3, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const py = p.y - 6 + bob;
  if (p.kind === 'magnet') {
    const pulse = 10 + Math.sin(time * 10) * 3;
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, py, pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Vertical cyan loot flare
    const grad = ctx.createLinearGradient(p.x, py - 34, p.x, py + 4);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.55)');
    ctx.fillStyle = grad;
    ctx.fillRect(p.x - 3, py - 34, 6, 38);

    // 16-bit Horseshoe Magnet Icon (U-shape red/blue + silver tips)
    ctx.fillStyle = '#0f1419';
    ctx.fillRect(p.x - 8, py - 7, 16, 15);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(p.x - 6, py - 5, 4, 8);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(p.x + 2, py - 5, 4, 8);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(p.x - 6, py + 2, 12, 4);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(p.x - 6, py - 6, 4, 3);
    ctx.fillRect(p.x + 2, py - 6, 4, 3);
    ctx.restore();
    return;
  }

  if (p.kind === 'gear' && p.rarity) {
    const rConf = RARITY_CONFIG[p.rarity];
    // Vertical glowing 2.5D loot beam for equipment drops!
    const grad = ctx.createLinearGradient(p.x, py - 38, p.x, py + 4);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, rConf.color);
    ctx.save();
    ctx.globalAlpha = 0.48;
    ctx.fillStyle = grad;
    ctx.fillRect(p.x - 4, py - 38, 8, 42);
    ctx.restore();

    ctx.fillStyle = '#0f1419';
    ctx.fillRect(p.x - 7, py - 7, 14, 14);
    ctx.fillStyle = rConf.color;
    ctx.fillRect(p.x - 5, py - 5, 10, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(p.x - 2, py - 2, 4, 4);
    return;
  }

  if (p.kind === 'scrap') {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(p.x - 5, py - 5, 10, 10);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(p.x - 3, py - 3, 4, 4);
  } else if (p.kind === 'medkit') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(p.x - 6, py - 5, 12, 10);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(p.x - 1.5, py - 4, 3, 8);
    ctx.fillRect(p.x - 4, py - 1.5, 8, 3);
  } else {
    ctx.fillStyle = '#3f6212';
    ctx.fillRect(p.x - 5, py - 5, 10, 10);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(p.x - 2, py - 7, 4, 3);
  }
}

export function drawProjectile25D(ctx: CanvasRenderingContext2D, b: RenderProjectile): void {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);

  if (b.isLaser) {
    ctx.fillStyle = b.glow;
    ctx.fillRect(-16, -4, 32, 8);
    ctx.fillStyle = b.color;
    ctx.fillRect(-14, -2, 28, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-10, -1, 20, 2);
  } else {
    ctx.fillStyle = b.glow;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius + 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-1.5, -1.5, 3, 3);
  }
  ctx.restore();
}

export function drawGrenade25D(ctx: CanvasRenderingContext2D, g: RenderGrenade): void {
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(g.x, g.y, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (g.fuseRatio > 0.55) {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(g.x, g.y, g.radius * g.fuseRatio, 0, Math.PI * 2);
    ctx.stroke();
  }
  const gy = g.y - g.z;
  ctx.fillStyle = '#365314';
  ctx.fillRect(g.x - 4, gy - 4, 8, 8);
  ctx.fillStyle = g.fuseRatio > 0.75 ? '#ef4444' : '#f59e0b';
  ctx.fillRect(g.x - 2, gy - 6, 4, 3);
}

export function drawTelegraph(ctx: CanvasRenderingContext2D, t: RenderTelegraph): void {
  ctx.save();
  ctx.fillStyle = 'rgba(220, 38, 38, 0.16)';
  ctx.beginPath();
  ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = t.color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
  ctx.beginPath();
  ctx.arc(t.x, t.y, t.radius * t.progress, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawParticles(ctx: CanvasRenderingContext2D, particles: RenderParticle[]): void {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
    if (p.shape === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y - p.z, p.size, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.z - p.size / 2, p.size, p.size);
    }
    ctx.restore();
  }
}

export function drawDamageTexts(ctx: CanvasRenderingContext2D, texts: RenderDamageText[]): void {
  ctx.save();
  ctx.textAlign = 'center';
  for (const t of texts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, t.alpha));
    ctx.font = t.crit ? '800 14px "JetBrains Mono", monospace' : '700 11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#0f1419';
    ctx.fillText(t.text, t.x + 1, t.y + 1);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.restore();
}

export function drawCompanionDrone25D(
  ctx: CanvasRenderingContext2D,
  d: RenderCompanionDrone,
  time: number
): void {
  const hover = Math.sin(time * 6.5) * 3.5;
  const drawY = d.y - d.z + hover;
  const tier = d.level >= 100 ? 5 : d.level >= 75 ? 4 : d.level >= 50 ? 3 : d.level >= 25 ? 2 : 1;
  const trimColor =
    tier === 5 ? '#f87171' : tier === 4 ? '#fbbf24' : tier === 3 ? '#c084fc' : tier === 2 ? '#38bdf8' : '#64748b';

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(d.x, d.y + 3, 9 + tier, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tier 3+ Plasma Halo
  if (tier >= 3) {
    ctx.save();
    ctx.strokeStyle = tier === 5 ? 'rgba(248,113,113,0.65)' : tier === 4 ? 'rgba(251,191,36,0.55)' : 'rgba(192,132,252,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(d.x, drawY, 15 + tier, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (d.lockedTargetX !== null && d.lockedTargetY !== null) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(d.x, drawY);
    ctx.lineTo(d.lockedTargetX, d.lockedTargetY);
    ctx.stroke();
    ctx.restore();
  } else if (d.lootTargetX !== undefined && d.lootTargetX !== null && d.lootTargetY !== undefined && d.lootTargetY !== null) {
    ctx.save();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(d.x, drawY + 4);
    ctx.lineTo(d.lootTargetX, d.lootTargetY - 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
    ctx.beginPath();
    ctx.arc(d.lootTargetX, d.lootTargetY - 4, 10 + Math.sin(time * 12) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const rotorW = 7 + Math.abs(Math.sin(time * 38)) * 7;
  // Spinning dual rotors + thruster exhaust glow
  ctx.fillStyle = tier >= 4 ? '#fde047' : 'rgba(226, 232, 240, 0.8)';
  ctx.fillRect(d.x - 13 - rotorW / 2, drawY - 11, rotorW, 2);
  ctx.fillRect(d.x + 13 - rotorW / 2, drawY - 11, rotorW, 2);
  ctx.fillStyle = '#0b1017';
  ctx.fillRect(d.x - 15, drawY - 9, 4, 5);
  ctx.fillRect(d.x + 11, drawY - 9, 4, 5);
  ctx.fillRect(d.x - 15, drawY - 6, 30, 4);
  ctx.fillStyle = '#475569';
  ctx.fillRect(d.x - 14, drawY - 8, 2, 4);
  ctx.fillRect(d.x + 12, drawY - 8, 2, 4);
  ctx.fillRect(d.x - 14, drawY - 5, 28, 2);

  // Subtle hover thruster flame beneath chassis
  const flameH = 3 + Math.sin(time * 28) * 1.5;
  ctx.fillStyle = trimColor;
  ctx.fillRect(d.x - 2, drawY + 5, 4, flameH);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(d.x - 1, drawY + 5, 2, flameH * 0.55);

  // Tier 2+ Wing Fin Extensions
  if (tier >= 2) {
    ctx.fillStyle = '#0b1017';
    ctx.fillRect(d.x - 18, drawY - 5, 5, 7);
    ctx.fillRect(d.x + 13, drawY - 5, 5, 7);
    ctx.fillStyle = trimColor;
    ctx.fillRect(d.x - 17, drawY - 4, 3.5, 5);
    ctx.fillRect(d.x + 13.5, drawY - 4, 3.5, 5);
  }

  // Outlined beveled drone hull
  ctx.fillStyle = '#0b1017';
  ctx.fillRect(d.x - 10, drawY - 10, 20, 16);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(d.x - 9, drawY - 7, 18, 12);
  ctx.fillStyle = '#475569';
  ctx.fillRect(d.x - 8, drawY - 9, 16, 5);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(d.x - 6, drawY - 9, 12, 1.5);
  ctx.fillStyle = trimColor;
  ctx.fillRect(d.x - 5, drawY - 7.5, 10, 2);

  // Tier 5 Omega Crown Fin
  if (tier === 5) {
    ctx.fillStyle = '#0b1017';
    ctx.fillRect(d.x - 4, drawY - 14, 8, 5);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(d.x - 3, drawY - 13, 6, 3);
  }

  // Glowing scanner optic eye
  const eyeX = d.x + Math.cos(d.aimAngle) * 3;
  const eyeY = drawY - 1 + Math.sin(d.aimAngle) * 2;
  ctx.fillStyle = '#0b1017';
  ctx.fillRect(eyeX - 4, eyeY - 3, 8, 6);
  ctx.fillStyle = tier === 5 ? '#f87171' : '#0ea5e9';
  ctx.fillRect(eyeX - 3, eyeY - 2, 6, 4);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(eyeX - 1.5, eyeY - 1, 3, 2);

  // Underslung turret
  ctx.save();
  ctx.translate(d.x, drawY + 4);
  ctx.rotate(d.aimAngle);
  ctx.fillStyle = '#0b1017';
  ctx.fillRect(1, -2.5, 12 + tier, 5);
  ctx.fillStyle = '#334155';
  ctx.fillRect(2, -1.5, 10 + tier, 3);
  ctx.fillStyle = trimColor;
  ctx.fillRect(9, -1, 3 + tier, 2);
  if (d.muzzleFlash > 0) {
    ctx.fillStyle = trimColor;
    ctx.beginPath();
    ctx.arc(14 + tier, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(12 + tier, -1.5, 4, 3);
  }
  ctx.restore();
}

export function drawRobotDog25D(
  ctx: CanvasRenderingContext2D,
  dog: RenderRobotDog,
  time: number
): void {
  const { x, y, aimAngle, walkCycle, isMoving, level } = dog;
  const facingLeft = Math.cos(aimAngle) < 0;
  const dir = facingLeft ? -1 : 1;
  const stride = isMoving ? Math.sin(walkCycle * 16) * 3.5 : 0;
  const bob = isMoving ? Math.abs(Math.cos(walkCycle * 16)) * -1.8 : Math.sin(time * 4.8) * 0.5;
  const tier = level >= 100 ? 5 : level >= 75 ? 4 : level >= 50 ? 3 : level >= 25 ? 2 : 1;
  const stripeColor =
    tier === 5 ? '#f87171' : tier === 4 ? '#fbbf24' : tier === 3 ? '#c084fc' : tier === 2 ? '#38bdf8' : '#dc2626';

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 13.5 + tier, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tier 4+ Ground Energy Aura
  if (tier >= 4) {
    ctx.strokeStyle = tier === 5 ? 'rgba(248,113,113,0.55)' : 'rgba(251,191,36,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 16.5, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Articulated cyber legs with dark outline + metallic knee joints
  const legOffsets = [
    { ox: -dir * 8, st: stride },
    { ox: -dir * 4, st: -stride },
    { ox: dir * 4, st: -stride },
    { ox: dir * 8, st: stride },
  ];
  for (const leg of legOffsets) {
    ctx.fillStyle = '#0b1017';
    ctx.fillRect(x + leg.ox - 3, y - 8 + leg.st, 6, 10);
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + leg.ox - 2, y - 7 + leg.st, 4, 8);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x + leg.ox - 1.5, y - 4 + leg.st, 3, 2);
  }

  // Wagging cyber antenna tail
  const wag = Math.sin(time * 12) * 2.5;
  ctx.fillStyle = '#0b1017';
  ctx.fillRect(x - dir * 13, y - 19 + bob + wag * 0.4, 5, 9);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(x - dir * 12, y - 16 + bob + wag * 0.4, 3, 5);
  ctx.fillStyle = stripeColor;
  ctx.fillRect(x - dir * 12, y - 18 + bob + wag * 0.5, 3, 2.5);

  // Outlined beveled K9 chassis
  ctx.fillStyle = '#0b1017';
  ctx.fillRect(x - 11, y - 18 + bob, 22, 13);
  ctx.fillStyle = '#334155';
  ctx.fillRect(x - 10, y - 15 + bob, 20, 9);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(x - 9, y - 17 + bob, 18, 4);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(x - 7, y - 17 + bob, 14, 1.5);
  ctx.fillStyle = stripeColor;
  ctx.fillRect(x - 6, y - 13 + bob, 12, 2.2);

  // Tier 2+ Shoulder Armor Plates
  if (tier >= 2) {
    ctx.fillStyle = stripeColor;
    ctx.fillRect(x - 9, y - 18 + bob, 5, 3);
    ctx.fillRect(x + 4, y - 18 + bob, 5, 3);
  }

  // Sculpted Cyber Hound Head + Glowing Visor + Alert Ears
  const headX = x + dir * 9.5;
  const headY = y - 18 + bob;
  ctx.fillStyle = '#0b1017';
  ctx.fillRect(headX - 6, headY - 5, 12, 10);
  ctx.fillStyle = '#475569';
  ctx.fillRect(headX - 5, headY - 4, 10, 8);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(headX - 4, headY - 4, 8, 2);
  // Ears
  ctx.fillStyle = '#0b1017';
  ctx.fillRect(headX - dir * 3 - 2, headY - 9, 5, 5);
  ctx.fillStyle = tier >= 3 ? stripeColor : '#334155';
  ctx.fillRect(headX - dir * 3 - 1, headY - 8, 3, 4);
  // Glowing Visor Eye
  ctx.fillStyle = tier === 5 ? '#f87171' : '#f59e0b';
  ctx.fillRect(headX + dir * 1 - 2, headY - 3, 5.5, 2.5);
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(headX + dir * 2 - 1, headY - 2.5, 2, 1.4);

  // Dorsal Twin-Barrel Auto Turret
  ctx.save();
  ctx.translate(x - dir * 1, y - 18.5 + bob);
  ctx.rotate(aimAngle);
  ctx.fillStyle = '#0b1017';
  ctx.fillRect(-4, -4.5, 9, 9);
  ctx.fillStyle = '#334155';
  ctx.fillRect(-3, -3.5, 7, 7);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(2, -3, 10 + tier, 2);
  ctx.fillRect(2, 1, 10 + tier, 2);
  ctx.fillStyle = stripeColor;
  ctx.fillRect(10, -3, 2 + tier, 2);
  ctx.fillRect(10, 1, 2 + tier, 2);
  if (dog.muzzleFlash > 0) {
    ctx.fillStyle = stripeColor;
    ctx.beginPath();
    ctx.arc(14 + tier, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(12 + tier, -2, 4, 4);
  }
  ctx.restore();
}

export function drawTargetLockReticle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  time: number
): void {
  const pulse = Math.sin(time * 10) * 2;
  const r = Math.max(14, radius + 6 + pulse);
  const len = 6;
  ctx.save();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - r, y - r + len);
  ctx.lineTo(x - r, y - r);
  ctx.lineTo(x - r + len, y - r);
  ctx.moveTo(x + r - len, y - r);
  ctx.lineTo(x + r, y - r);
  ctx.lineTo(x + r, y - r + len);
  ctx.moveTo(x + r, y + r - len);
  ctx.lineTo(x + r, y + r);
  ctx.lineTo(x + r - len, y + r);
  ctx.moveTo(x - r + len, y + r);
  ctx.lineTo(x - r, y + r);
  ctx.lineTo(x - r, y + r - len);
  ctx.stroke();
  ctx.restore();
}

export function drawMoveTargetMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pulse: number,
  time: number
): void {
  ctx.save();
  if (pulse < 1) {
    const r = 6 + (1 - pulse) * 16;
    ctx.strokeStyle = `rgba(52, 211, 153, ${(1 - pulse) * 0.85})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(x, y, 9, 5, 0, 0, Math.PI * 2);
  ctx.stroke();
  const bob = Math.sin(time * 9) * 2.5;
  ctx.fillStyle = '#34d399';
  ctx.beginPath();
  ctx.moveTo(x, y - 5 + bob);
  ctx.lineTo(x - 5, y - 12 + bob);
  ctx.lineTo(x + 5, y - 12 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawCrosshair(ctx: CanvasRenderingContext2D, mx: number, my: number, firing: boolean): void {
  ctx.save();
  const r = firing ? 11 : 9;
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mx - r - 4, my);
  ctx.lineTo(mx - r + 2, my);
  ctx.moveTo(mx + r - 2, my);
  ctx.lineTo(mx + r + 4, my);
  ctx.moveTo(mx, my - r - 4);
  ctx.lineTo(mx, my - r + 2);
  ctx.moveTo(mx, my + r - 2);
  ctx.lineTo(mx, my + r + 4);
  ctx.stroke();
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
  ctx.restore();
}

export function drawLightningArcs(ctx: CanvasRenderingContext2D, arcs: RenderLightningArc[]): void {
  if (!arcs.length) return;
  ctx.save();
  for (const arc of arcs) {
    ctx.globalAlpha = Math.max(0, Math.min(1, arc.alpha));
    ctx.strokeStyle = arc.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(arc.x1, arc.y1);
    const steps = 4;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const jx = (Math.random() - 0.5) * 16;
      const jy = (Math.random() - 0.5) * 16;
      ctx.lineTo(arc.x1 + (arc.x2 - arc.x1) * t + jx, arc.y1 + (arc.y2 - arc.y1) * t + jy);
    }
    ctx.lineTo(arc.x2, arc.y2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawAirDrop25D(ctx: CanvasRenderingContext2D, drop: RenderAirDrop, time: number): void {
  const { x, y, z, captureRadius, captureProgress, inRange } = drop;

  // Capture perimeter ring on the ground
  ctx.save();
  ctx.strokeStyle = inRange ? 'rgba(52, 211, 153, 0.85)' : 'rgba(251, 191, 36, 0.65)';
  ctx.fillStyle = inRange ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, captureRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (captureProgress > 0) {
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, captureRadius - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * captureProgress);
    ctx.stroke();
  }

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + 6, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const cy = y - z;
  // Parachute if still descending
  if (z > 4) {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 14, cy - 22);
    ctx.lineTo(x - 24, cy - 50);
    ctx.moveTo(x + 14, cy - 22);
    ctx.lineTo(x + 24, cy - 50);
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(x, cy - 48, 24, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(x, cy - 48, 12, Math.PI, 0);
    ctx.fill();
  }

  // Vertical flare beam
  const beamAlpha = 0.25 + 0.12 * Math.sin(time * 8);
  const grad = ctx.createLinearGradient(x, cy - 120, x, cy);
  grad.addColorStop(0, 'rgba(251, 191, 36, 0)');
  grad.addColorStop(1, `rgba(251, 191, 36, ${beamAlpha.toFixed(2)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(x - 10, cy - 120, 20, 115);

  // Military Supply Crate 2.5D
  ctx.fillStyle = '#92400e';
  ctx.fillRect(x - 16, cy - 20, 32, 22);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(x - 16, cy - 26, 32, 8);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(x - 12, cy - 14, 24, 3);
  ctx.fillRect(x - 3, cy - 18, 6, 12);

  // Label
  ctx.font = '800 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = inRange ? '#34d399' : '#fbbf24';
  const pct = Math.round(captureProgress * 100);
  ctx.fillText(z > 4 ? 'HÒM TIẾP TẾ ĐANG RƠI' : `HÒM TIẾP TẾ (${pct}%)`, x, cy - 32);
  ctx.restore();
}

export function drawArenaBoundary(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  time: number
): void {
  ctx.save();
  const alpha = 0.45 + 0.2 * Math.sin(time * 4);
  ctx.strokeStyle = `rgba(245, 158, 11, ${alpha.toFixed(2)})`;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawOffscreenEventPointer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  targetScreenX: number,
  targetScreenY: number,
  label: string,
  distanceMeters: number,
  color: string
): void {
  if (targetScreenX >= 36 && targetScreenX <= w - 36 && targetScreenY >= 36 && targetScreenY <= h - 36) {
    return;
  }
  const cx = w / 2;
  const cy = h / 2;
  const angle = Math.atan2(targetScreenY - cy, targetScreenX - cx);
  const padX = Math.min(w * 0.42, w / 2 - 44);
  const padY = Math.min(h * 0.36, h / 2 - 64);
  const px = cx + Math.cos(angle) * padX;
  const py = cy + Math.sin(angle) * padY;

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(-8, -8);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#0f1419';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f1419';
  ctx.fillRect(px - 44, py + 12, 88, 16);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(px - 44, py + 12, 88, 16);
  ctx.fillStyle = color;
  ctx.fillText(`${label} ${distanceMeters}m`, px, py + 23);
  ctx.restore();
}
