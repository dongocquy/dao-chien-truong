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
}

export interface RenderProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  glow: string;
  fromPlayer: boolean;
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
  kind: 'scrap' | 'medkit' | 'grenade' | 'gear';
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
  time: number
): void {
  const s = TILE_SIZE;
  const h = tileHash(c, r);

  switch (tile) {
    case TileType.WATER: {
      ctx.fillStyle = '#143b59';
      ctx.fillRect(px, py, s, s);
      const waveOffset = Math.floor(Math.sin(time * 2.5 + c * 0.7 + r * 0.5) * 3);
      ctx.fillStyle = '#1d5278';
      ctx.fillRect(px + (((h % 12) + waveOffset + 16) % 24), py + (h % 20) + 4, 8, 2);
      if (h < 35) {
        ctx.fillStyle = '#387ba8';
        ctx.fillRect(px + (((h * 3 + waveOffset + 20) % 22)), py + ((h * 5) % 22) + 4, 5, 2);
      }
      break;
    }
    case TileType.GRASS: {
      ctx.fillStyle = h < 33 ? '#24452b' : h < 66 ? '#203f27' : '#284a2f';
      ctx.fillRect(px, py, s, s);
      if (h % 5 === 0) {
        ctx.fillStyle = '#34633d';
        ctx.fillRect(px + (h % 22) + 3, py + ((h * 3) % 22) + 3, 2, 4);
        ctx.fillRect(px + (h % 22) + 6, py + ((h * 3) % 22) + 4, 2, 3);
      }
      break;
    }
    case TileType.SAKURA_GRASS: {
      ctx.fillStyle = h < 50 ? '#2b4a33' : '#26432e';
      ctx.fillRect(px, py, s, s);
      if (h % 3 === 0) {
        ctx.fillStyle = '#f9a8d4';
        ctx.fillRect(px + (h % 24) + 2, py + ((h * 5) % 24) + 2, 3, 2);
      }
      if (h % 7 === 0) {
        ctx.fillStyle = '#fbcfe8';
        ctx.fillRect(px + ((h * 2) % 22) + 4, py + ((h * 3) % 22) + 4, 2, 2);
      }
      break;
    }
    case TileType.CAMP_FLOOR: {
      ctx.fillStyle = h < 50 ? '#3d4f3f' : '#38493a';
      ctx.fillRect(px, py, s, s);
      if (h % 4 === 0) {
        ctx.fillStyle = '#4e6150';
        ctx.fillRect(px + (h % 24) + 2, py + ((h * 3) % 24) + 2, 3, 2);
      }
      break;
    }
    case TileType.DIRT_ROAD: {
      ctx.fillStyle = h < 50 ? '#6e573e' : '#665038';
      ctx.fillRect(px, py, s, s);
      if (h % 3 === 0) {
        ctx.fillStyle = '#80664a';
        ctx.fillRect(px + (h % 22) + 4, py + ((h * 5) % 22) + 4, 3, 2);
      }
      break;
    }
    case TileType.BRIDGE: {
      ctx.fillStyle = '#143b59';
      ctx.fillRect(px, py, s, s);
      ctx.fillStyle = '#7c532e';
      ctx.fillRect(px, py + 1, s, s - 2);
      ctx.fillStyle = '#5c3b1e';
      for (let y = 0; y < s; y += 6) ctx.fillRect(px, py + y, s, 1);
      ctx.fillStyle = '#996a3d';
      ctx.fillRect(px + 2, py + 2, 3, s - 4);
      ctx.fillRect(px + s - 5, py + 2, 3, s - 4);
      break;
    }
    case TileType.SAND: {
      ctx.fillStyle = h < 33 ? '#9a6e40' : h < 66 ? '#91663b' : '#a37544';
      ctx.fillRect(px, py, s, s);
      if (h % 4 === 0) {
        ctx.fillStyle = '#b48552';
        ctx.fillRect(px + (h % 18) + 2, py + ((h * 3) % 24) + 3, 7, 2);
      }
      break;
    }
    case TileType.CANYON_FLOOR: {
      ctx.fillStyle = h < 50 ? '#874c31' : '#7d452c';
      ctx.fillRect(px, py, s, s);
      if (h % 4 === 0) {
        ctx.fillStyle = '#9c5c3e';
        ctx.fillRect(px + (h % 18) + 3, py + ((h * 3) % 22) + 4, 6, 2);
      }
      break;
    }
    case TileType.DESERT_ROAD: {
      ctx.fillStyle = h < 50 ? '#7c5837' : '#735132';
      ctx.fillRect(px, py, s, s);
      break;
    }
    case TileType.SNOW: {
      ctx.fillStyle = h < 33 ? '#6d8597' : h < 66 ? '#768fa1' : '#657c8d';
      ctx.fillRect(px, py, s, s);
      if (h % 4 === 0) {
        ctx.fillStyle = '#9db7c9';
        ctx.fillRect(px + (h % 20) + 3, py + ((h * 3) % 22) + 3, 6, 2);
      }
      if (h % 11 === 0) {
        ctx.fillStyle = '#4e6475';
        ctx.fillRect(px + (h % 20) + 4, py + ((h * 7) % 20) + 4, 4, 2);
      }
      break;
    }
    case TileType.VOLCANIC: {
      ctx.fillStyle = h < 50 ? '#2b2121' : '#241b1c';
      ctx.fillRect(px, py, s, s);
      if (h % 9 === 0) {
        const glow = 0.55 + 0.35 * Math.sin(time * 3 + c + r);
        ctx.fillStyle = `rgba(234, 88, 12, ${glow.toFixed(2)})`;
        ctx.fillRect(px + (h % 16) + 4, py + ((h * 3) % 20) + 4, 8, 2);
      } else if (h % 5 === 0) {
        ctx.fillStyle = '#3b2e2f';
        ctx.fillRect(px + (h % 22) + 3, py + ((h * 5) % 22) + 3, 4, 3);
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
  time: number
): void {
  const s = TILE_SIZE;
  const h = tileHash(c, r);

  if (tile === TileType.JUNGLE_CLIFF) {
    const height = 18;
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(px + 6, py + 6, s, s);
    ctx.fillStyle = '#2d2a24';
    ctx.fillRect(px, py + s - height, s, height);
    ctx.fillStyle = '#3d382f';
    ctx.fillRect(px + 2, py + s - height + 3, s - 4, 5);
    ctx.fillStyle = '#294c2e';
    ctx.fillRect(px, py - height, s, s);
    ctx.fillStyle = '#3b6b3e';
    ctx.fillRect(px + 2, py - height + 2, s - 4, 4);
    ctx.fillStyle = '#1a331e';
    ctx.fillRect(px, py + s - height - 2, s, 2);
  } else if (tile === TileType.DESERT_MESA) {
    const height = 20;
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(px + 7, py + 7, s, s);
    ctx.fillStyle = '#6c3923';
    ctx.fillRect(px, py + s - height, s, height);
    ctx.fillStyle = '#82462b';
    ctx.fillRect(px, py + s - height + 4, s, 4);
    ctx.fillStyle = '#995736';
    ctx.fillRect(px, py - height, s, s);
    ctx.fillStyle = '#b46b45';
    ctx.fillRect(px + 2, py - height + 2, s - 4, 4);
    ctx.fillStyle = '#62311c';
    ctx.fillRect(px, py + s - height - 2, s, 2);
  } else if (tile === TileType.ICE_CLIFF) {
    const height = 22;
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(px + 7, py + 7, s, s);
    ctx.fillStyle = '#385770';
    ctx.fillRect(px, py + s - height, s, height);
    ctx.fillStyle = '#537c9e';
    ctx.fillRect(px + 3, py + s - height + 4, s - 6, 6);
    ctx.fillStyle = '#9cc5de';
    ctx.fillRect(px, py - height, s, s);
    ctx.fillStyle = '#cce7f7';
    ctx.fillRect(px + 2, py - height + 2, s - 4, 4);
    ctx.fillStyle = '#2c465c';
    ctx.fillRect(px, py + s - height - 2, s, 2);
  } else if (tile === TileType.BASALT_CLIFF) {
    const height = 22;
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(px + 7, py + 7, s, s);
    ctx.fillStyle = '#1f181a';
    ctx.fillRect(px, py + s - height, s, height);
    if (h % 4 === 0) {
      const pulse = 0.6 + 0.4 * Math.sin(time * 3.5 + c);
      ctx.fillStyle = `rgba(249, 115, 22, ${pulse.toFixed(2)})`;
      ctx.fillRect(px + 6, py + s - 12, s - 12, 3);
    }
    ctx.fillStyle = '#34282b';
    ctx.fillRect(px, py - height, s, s);
    ctx.fillStyle = '#47363a';
    ctx.fillRect(px + 2, py - height + 2, s - 4, 4);
    ctx.fillStyle = '#171113';
    ctx.fillRect(px, py + s - height - 2, s, 2);
  } else if (tile === TileType.STEEL_WALL) {
    const height = 24;
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(px + 7, py + 7, s, s);
    ctx.fillStyle = '#252e3a';
    ctx.fillRect(px, py + s - height, s, height);
    ctx.fillStyle = '#181e26';
    ctx.fillRect(px + 3, py + s - height + 4, s - 6, height - 8);
    if (h % 5 === 0) {
      const pulse = 0.65 + 0.35 * Math.sin(time * 4 + c);
      ctx.fillStyle = `rgba(245, 158, 11, ${pulse.toFixed(2)})`;
      ctx.fillRect(px + 7, py + s - 13, s - 14, 3);
    }
    ctx.fillStyle = '#3c4858';
    ctx.fillRect(px, py - height, s, s);
    ctx.fillStyle = '#526277';
    ctx.fillRect(px + 2, py - height + 2, s - 4, 3);
    ctx.fillStyle = '#1a212a';
    ctx.fillRect(px, py + s - height - 2, s, 2);
  } else if (tile === TileType.SANDBAG) {
    const height = 9;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(px + 3, py + 5, s, s - 4);
    ctx.fillStyle = '#6f6144';
    ctx.fillRect(px + 1, py + s - height, s - 2, height);
    ctx.fillStyle = '#9b8963';
    ctx.fillRect(px + 2, py + 4 - height, 13, 14);
    ctx.fillRect(px + 17, py + 4 - height, 13, 14);
    ctx.fillRect(px + 4, py + 15 - height, 24, 12);
    ctx.fillStyle = '#b4a27b';
    ctx.fillRect(px + 4, py + 6 - height, 9, 4);
    ctx.fillRect(px + 19, py + 6 - height, 9, 4);
  } else if (tile === TileType.CRATE) {
    const height = 14;
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(px + 5, py + 6, s - 2, s - 2);
    ctx.fillStyle = '#694726';
    ctx.fillRect(px + 3, py + s - height, s - 6, height - 2);
    ctx.fillStyle = '#926538';
    ctx.fillRect(px + 3, py + 4 - height, s - 6, s - 6);
    ctx.fillStyle = '#b3804c';
    ctx.fillRect(px + 5, py + 6 - height, s - 10, 3);
    ctx.fillStyle = '#334155';
    ctx.fillRect(px + 3, py + 4 - height, 4, 4);
    ctx.fillRect(px + s - 7, py + 4 - height, 4, 4);
  }
}

export function drawProp25D(ctx: CanvasRenderingContext2D, prop: WorldProp, time: number): void {
  const { x, y, kind, seed } = prop;

  switch (kind) {
    case 'palm': {
      const sway = Math.sin(time * 1.9 + seed) * 2.5;
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(x + 10, y + 4, 20, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        const ty = y - i * 6;
        const tx = x + Math.sin(i * 0.3 + seed) * 2 + (sway * i) / 6;
        ctx.fillStyle = i % 2 === 0 ? '#6e492c' : '#573720';
        ctx.fillRect(tx - 4, ty - 6, 8, 7);
      }
      const cx = x + sway;
      const cy = y - 36;
      for (const a of [0, 0.9, 1.8, 2.7, 3.6, 4.5, 5.4]) {
        const fx = cx + Math.cos(a) * 18;
        const fy = cy + Math.sin(a) * 12;
        ctx.fillStyle = '#1b4d27';
        ctx.fillRect(cx + Math.cos(a) * 6 - 5, cy + Math.sin(a) * 4 - 3, 10, 6);
        ctx.fillStyle = '#2d7238';
        ctx.fillRect(fx - 6, fy - 4, 12, 7);
        ctx.fillStyle = '#43964d';
        ctx.fillRect(fx - 4, fy - 3, 7, 3);
      }
      break;
    }
    case 'sakura': {
      const sway = Math.sin(time * 1.7 + seed) * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(x + 6, y + 4, 18, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a3225';
      ctx.fillRect(x - 4, y - 28, 8, 28);
      ctx.fillStyle = '#be185d';
      ctx.fillRect(x - 18 + sway, y - 42, 36, 18);
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(x - 16 + sway, y - 46, 32, 16);
      ctx.fillStyle = '#fbcfe8';
      ctx.fillRect(x - 10 + sway, y - 44, 16, 8);
      break;
    }
    case 'pine':
    case 'snow_pine': {
      const isSnow = kind === 'snow_pine';
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(x + 5, y + 3, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4a3222';
      ctx.fillRect(x - 3, y - 12, 6, 12);
      ctx.fillStyle = isSnow ? '#2d4b57' : '#1b4328';
      ctx.fillRect(x - 14, y - 22, 28, 12);
      ctx.fillStyle = isSnow ? '#3d6373' : '#265c36';
      ctx.fillRect(x - 10, y - 34, 20, 14);
      ctx.fillStyle = isSnow ? '#cbd5e1' : '#357a47';
      ctx.fillRect(x - 6, y - 42, 12, 10);
      if (isSnow) {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(x - 12, y - 23, 24, 3);
        ctx.fillRect(x - 8, y - 35, 16, 3);
      }
      break;
    }
    case 'bush': {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x - 10, y - 2, 22, 8);
      ctx.fillStyle = '#1c4223';
      ctx.fillRect(x - 11, y - 12, 22, 14);
      ctx.fillStyle = '#2d6634';
      ctx.fillRect(x - 9, y - 15, 18, 12);
      ctx.fillStyle = '#448c48';
      ctx.fillRect(x - 6, y - 14, 7, 5);
      break;
    }
    case 'cactus': {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x - 4, y - 1, 14, 6);
      ctx.fillStyle = '#2d5c33';
      ctx.fillRect(x - 4, y - 24, 8, 25);
      ctx.fillRect(x - 11, y - 18, 7, 4);
      ctx.fillRect(x - 11, y - 23, 4, 8);
      ctx.fillRect(x + 4, y - 14, 7, 4);
      ctx.fillRect(x + 7, y - 20, 4, 9);
      break;
    }
    case 'ruin_pillar': {
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(x - 8, y - 2, 24, 12);
      ctx.fillStyle = '#73442a';
      ctx.fillRect(x - 10, y - 26, 20, 28);
      ctx.fillStyle = '#9a603e';
      ctx.fillRect(x - 10, y - 28, 20, 8);
      break;
    }
    case 'wreck': {
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      ctx.fillRect(x - 18, y - 4, 38, 16);
      ctx.fillStyle = '#523426';
      ctx.fillRect(x - 16, y - 14, 32, 18);
      ctx.fillStyle = '#6f4835';
      ctx.fillRect(x - 12, y - 18, 22, 10);
      break;
    }
    case 'lava_vent': {
      const pulse = 0.65 + 0.35 * Math.sin(time * 5 + seed);
      ctx.fillStyle = `rgba(249, 115, 22, ${(pulse * 0.25).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y - 4, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#271e20';
      ctx.fillRect(x - 11, y - 14, 22, 16);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(x - 6, y - 16, 12, 6);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(x - 3, y - 15, 6, 3);
      break;
    }
    case 'steel_pylon': {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(x - 8, y - 2, 22, 10);
      ctx.fillStyle = '#334155';
      ctx.fillRect(x - 8, y - 30, 16, 32);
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
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x - 2, y - 28, 4, 30);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(x - 4, y - 31, 8, 5);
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
      ctx.fillStyle = '#475569';
      ctx.fillRect(x - 10, y - 5, 20, 10);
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
      ctx.fillStyle = '#262f28';
      ctx.fillRect(x - 26, y - 22, 52, 26);
      ctx.fillStyle = '#0f1419';
      ctx.fillRect(x - 8, y - 12, 16, 16);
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

export function drawNpc25D(ctx: CanvasRenderingContext2D, npc: NpcDef, time: number): void {
  const x = npc.tileX * TILE_SIZE + TILE_SIZE / 2;
  const y = npc.tileY * TILE_SIZE + TILE_SIZE / 2;
  const bob = Math.round(Math.sin(time * 3 + npc.tileX) * 1.2);

  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 10, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x - 6, y - 6, 4, 7);
  ctx.fillRect(x + 2, y - 6, 4, 7);

  ctx.fillStyle = npc.role === 'commander' ? '#4d5d3b' : npc.role === 'weaponsmith' ? '#6b4423' : '#356052';
  ctx.fillRect(x - 7, y - 18 + bob, 14, 13);

  ctx.fillStyle = '#eab68c';
  ctx.fillRect(x - 5, y - 27 + bob, 10, 9);

  if (npc.role === 'commander') {
    ctx.fillStyle = '#365314';
    ctx.fillRect(x - 7, y - 30 + bob, 13, 4);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x - 2, y - 29 + bob, 3, 2);
  } else if (npc.role === 'weaponsmith') {
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(x - 6, y - 30 + bob, 12, 4);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x - 5, y - 28 + bob, 4, 3);
    ctx.fillRect(x + 1, y - 28 + bob, 4, 3);
  } else {
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(x - 6, y - 30 + bob, 12, 5);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(x + 3, y - 16 + bob, 3, 3);
  }

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(x - 3, y - 23 + bob, 2, 2);
  ctx.fillRect(x + 2, y - 23 + bob, 2, 2);
}

export function drawCommando25D(ctx: CanvasRenderingContext2D, p: RenderPlayer, time: number): void {
  for (const ghost of p.afterimages) {
    ctx.fillStyle = `rgba(220, 38, 38, ${(ghost.alpha * 0.35).toFixed(2)})`;
    ctx.fillRect(ghost.x - 7, ghost.y - 22, 14, 22);
  }

  if (p.invulnTimer > 0 && Math.floor(time * 24) % 2 === 0 && !p.isRolling) {
    return;
  }

  const { x, y, aimAngle, isMoving, isRolling, walkCycle, gearColors } = p;
  const facingLeft = Math.cos(aimAngle) < 0;

  // Subtle mythic/legendary ground aura when geared up
  if (gearColors.hasMythic || gearColors.hasLegendary) {
    const pulse = 0.25 + 0.15 * Math.sin(time * 5);
    ctx.strokeStyle = gearColors.hasMythic
      ? `rgba(248, 113, 113, ${pulse.toFixed(2)})`
      : `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 15, 7.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 11, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isRolling) {
    ctx.save();
    ctx.translate(x, y - 10);
    ctx.rotate(p.rollTimer * 18 * (facingLeft ? -1 : 1));
    ctx.fillStyle = gearColors.jacket;
    ctx.fillRect(-8, -8, 16, 16);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-8, -3, 16, 4);
    ctx.restore();
    return;
  }

  const step = isMoving ? Math.sin(walkCycle * 14) * 3 : 0;
  const bob = isMoving ? Math.abs(Math.cos(walkCycle * 14)) * -2 : 0;
  const flash = p.hitFlash > 0;

  // Boots (tinted by equipped Boots rarity!)
  ctx.fillStyle = flash ? '#ffffff' : gearColors.boots;
  ctx.fillRect(x - 6, y - 6 + step, 5, 7);
  ctx.fillRect(x + 1, y - 6 - step, 5, 7);
  // Pants (tinted by equipped Pants rarity!)
  ctx.fillStyle = flash ? '#ffffff' : gearColors.pants;
  ctx.fillRect(x - 6, y - 12 + step * 0.5, 5, 7);
  ctx.fillRect(x + 1, y - 12 - step * 0.5, 5, 7);

  // Jacket / Armor Vest (tinted by equipped Jacket rarity!)
  ctx.fillStyle = flash ? '#ffffff' : gearColors.jacket;
  ctx.fillRect(x - 7, y - 22 + bob, 14, 11);
  ctx.fillStyle = flash ? '#ffffff' : 'rgba(255,255,255,0.18)';
  ctx.fillRect(x - 5, y - 21 + bob, 10, 4);
  // Tactical belt
  ctx.fillStyle = flash ? '#ffffff' : '#b45309';
  ctx.fillRect(x - 6, y - 14 + bob, 12, 2);

  // Head
  ctx.fillStyle = flash ? '#ffffff' : '#f1c29b';
  ctx.fillRect(x - 5, y - 31 + bob, 10, 9);
  // Tactical Helmet (tinted by equipped Helmet rarity!)
  ctx.fillStyle = flash ? '#ffffff' : gearColors.helmet;
  ctx.fillRect(x - 6, y - 34 + bob, 12, 5);

  // Iconic Contra Red Bandana + fluttering tails
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(x - 6, y - 30 + bob, 12, 3);
  const tailDir = facingLeft ? 1 : -1;
  const flutter = Math.sin(time * 16) * 2;
  ctx.fillRect(x + tailDir * 6, y - 30 + bob, tailDir * 6, 2);
  ctx.fillRect(x + tailDir * 9, y - 28 + bob + flutter * 0.5, tailDir * 5, 2);

  // Eyes
  ctx.fillStyle = '#0f172a';
  const eyeOff = facingLeft ? -3 : 1;
  ctx.fillRect(x + eyeOff, y - 26 + bob, 2, 2);
  ctx.fillRect(x + eyeOff + 3, y - 26 + bob, 2, 2);

  // Weapon aimed 360°
  const shoulderY = y - 17 + bob;
  ctx.save();
  ctx.translate(x, shoulderY);
  ctx.rotate(aimAngle);

  const wDef = WEAPONS[p.activeWeapon];
  ctx.fillStyle = flash ? '#ffffff' : '#e0a97e';
  ctx.fillRect(0, -2, 8, 4);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(4, -3, p.activeWeapon === 'L' ? 18 : 15, 6);
  ctx.fillStyle = p.activeWeapon === 'R' ? '#64748b' : wDef.color;
  ctx.fillRect(7, -2, p.activeWeapon === 'M' ? 13 : 10, 3);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(18, -1.5, 4, 3);

  if (p.muzzleFlash > 0) {
    ctx.fillStyle = wDef.glowColor;
    ctx.beginPath();
    ctx.arc(24, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(21, -2.5, 7, 5);
  }
  ctx.restore();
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
  const trimColor = d.level >= 90 ? '#f87171' : d.level >= 50 ? '#fbbf24' : '#64748b';

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(d.x, d.y + 3, 9, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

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

  const rotorW = 6 + Math.abs(Math.sin(time * 36)) * 6;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
  ctx.fillRect(d.x - 12 - rotorW / 2, drawY - 10, rotorW, 2);
  ctx.fillRect(d.x + 12 - rotorW / 2, drawY - 10, rotorW, 2);
  ctx.fillStyle = '#334155';
  ctx.fillRect(d.x - 13, drawY - 8, 2, 4);
  ctx.fillRect(d.x + 11, drawY - 8, 2, 4);
  ctx.fillRect(d.x - 13, drawY - 5, 26, 3);

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(d.x - 9, drawY - 7, 18, 12);
  ctx.fillStyle = '#475569';
  ctx.fillRect(d.x - 7, drawY - 9, 14, 5);
  ctx.fillStyle = trimColor;
  ctx.fillRect(d.x - 5, drawY - 8, 10, 2);

  const eyeX = d.x + Math.cos(d.aimAngle) * 3;
  const eyeY = drawY - 1 + Math.sin(d.aimAngle) * 2;
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(eyeX - 3, eyeY - 2, 6, 4);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(eyeX - 1.5, eyeY - 1, 3, 2);

  ctx.save();
  ctx.translate(d.x, drawY + 4);
  ctx.rotate(d.aimAngle);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(2, -1.5, 10, 3);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(9, -1, 3, 2);
  if (d.muzzleFlash > 0) {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(14, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(12, -1.5, 4, 3);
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
  const bob = isMoving ? Math.abs(Math.cos(walkCycle * 16)) * -1.8 : 0;
  const stripeColor = level >= 90 ? '#f87171' : level >= 50 ? '#fbbf24' : '#dc2626';

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 13, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x - dir * 8 - 2, y - 7 + stride, 4, 8);
  ctx.fillRect(x - dir * 4 - 2, y - 7 - stride, 4, 8);
  ctx.fillRect(x + dir * 4 - 2, y - 7 - stride, 4, 8);
  ctx.fillRect(x + dir * 8 - 2, y - 7 + stride, 4, 8);

  const wag = Math.sin(time * 12) * 2.5;
  ctx.fillStyle = '#475569';
  ctx.fillRect(x - dir * 12, y - 16 + bob + wag * 0.4, 3, 6);
  ctx.fillStyle = stripeColor;
  ctx.fillRect(x - dir * 12, y - 18 + bob + wag * 0.5, 3, 2);

  ctx.fillStyle = '#334155';
  ctx.fillRect(x - 10, y - 15 + bob, 20, 9);
  ctx.fillStyle = '#475569';
  ctx.fillRect(x - 8, y - 17 + bob, 16, 4);
  ctx.fillStyle = stripeColor;
  ctx.fillRect(x - 6, y - 13 + bob, 12, 2);

  const headX = x + dir * 9;
  const headY = y - 18 + bob;
  ctx.fillStyle = '#475569';
  ctx.fillRect(headX - 5, headY - 4, 10, 8);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(headX - dir * 3 - 1, headY - 8, 3, 4);
  ctx.fillRect(headX - dir * 1 - 1, headY - 7, 3, 3);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(headX + dir * 1 - 2, headY - 3, 5, 2.5);

  ctx.save();
  ctx.translate(x - dir * 1, y - 18 + bob);
  ctx.rotate(aimAngle);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-3, -3.5, 7, 7);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(2, -3, 10, 2);
  ctx.fillRect(2, 1, 10, 2);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(10, -3, 2, 2);
  ctx.fillRect(10, 1, 2, 2);
  if (dog.muzzleFlash > 0) {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(14, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(12, -2, 4, 4);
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
