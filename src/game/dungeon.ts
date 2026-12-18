import { DungeonConfigItem, DungeonThemeId } from '../../shared/systemConfig';

export interface DungeonObstacle {
  id: string;
  kind: 'pillar' | 'crate' | 'stalagmite' | 'crystal' | 'bunker_wall';
  x: number;
  y: number;
  width: number;
  depth: number;
  height: number;
  blocksBullets: boolean;
}

export interface DungeonLightAnchor {
  x: number;
  y: number;
  height: number;
  color: number;
  intensity: number;
  distance: number;
}

export interface DungeonThemePalette {
  name: string;
  floorColor: number;
  wallColor: number;
  ceilingColor: number;
  fogColor: number;
  fogDensity: number;
  accentHex: string;
  accentColor: number;
  ambientSky: number;
  ambientGround: number;
  torchColor: number;
}

export const DUNGEON_THEME_PALETTES: Record<DungeonThemeId, DungeonThemePalette> = {
  stone_cave: {
    name: 'Hang Đá Hoang Sơ',
    floorColor: 0x3b352d,
    wallColor: 0x2c2721,
    ceilingColor: 0x1c1814,
    fogColor: 0x1a1714,
    fogDensity: 0.015,
    accentHex: '#F59E0B',
    accentColor: 0xf59e0b,
    ambientSky: 0x8b7355,
    ambientGround: 0x29231d,
    torchColor: 0xff9b3d,
  },
  crystal_cavern: {
    name: 'Động Tinh Thể',
    floorColor: 0x222d3a,
    wallColor: 0x1b2434,
    ceilingColor: 0x111722,
    fogColor: 0x131d2b,
    fogDensity: 0.014,
    accentHex: '#38BDF8',
    accentColor: 0x38bdf8,
    ambientSky: 0x5ea6d8,
    ambientGround: 0x1a2636,
    torchColor: 0x38bdf8,
  },
  crimson_bunker: {
    name: 'Hầm Căn Cứ Red Falcon',
    floorColor: 0x2c323a,
    wallColor: 0x232830,
    ceilingColor: 0x16191f,
    fogColor: 0x18171c,
    fogDensity: 0.014,
    accentHex: '#EF4444',
    accentColor: 0xef4444,
    ambientSky: 0x8a5b5b,
    ambientGround: 0x1f242c,
    torchColor: 0xf87171,
  },
  frost_sanctum: {
    name: 'Thánh Địa Băng Hà',
    floorColor: 0x455a6e,
    wallColor: 0x334b63,
    ceilingColor: 0x1c2e40,
    fogColor: 0x1d3142,
    fogDensity: 0.014,
    accentHex: '#7DD3FC',
    accentColor: 0x7dd3fc,
    ambientSky: 0x99d6f5,
    ambientGround: 0x2a3c4d,
    torchColor: 0x7dd3fc,
  },
  magma_core: {
    name: 'Hầm Lõi Nham Thạch',
    floorColor: 0x2f2321,
    wallColor: 0x241918,
    ceilingColor: 0x170e0e,
    fogColor: 0x21110e,
    fogDensity: 0.015,
    accentHex: '#F97316',
    accentColor: 0xf97316,
    ambientSky: 0xb55331,
    ambientGround: 0x2a1410,
    torchColor: 0xff6224,
  },
};

export interface DungeonArenaLayout {
  config: DungeonConfigItem;
  palette: DungeonThemePalette;
  halfWidth: number; // simulation px from center (X in [-halfWidth, halfWidth])
  halfLength: number; // simulation px from center (Y in [-halfLength, halfLength])
  spawnX: number;
  spawnY: number;
  exitX: number;
  exitY: number;
  bossX: number;
  bossY: number;
  chestX: number;
  chestY: number;
  obstacles: DungeonObstacle[];
  lights: DungeonLightAnchor[];
}

export function buildDungeonArenaLayout(config: DungeonConfigItem): DungeonArenaLayout {
  const palette = DUNGEON_THEME_PALETTES[config.theme] ?? DUNGEON_THEME_PALETTES.stone_cave;
  const halfWidth = 460;
  const halfLength = 680;
  const obstacles: DungeonObstacle[] = [];
  const lights: DungeonLightAnchor[] = [];

  // Deterministic cover & cavern pillars arranged for 3D TPS tactical firefights
  const isBunker = config.theme === 'crimson_bunker';
  const coverKind: DungeonObstacle['kind'] = isBunker
    ? 'bunker_wall'
    : config.theme === 'crystal_cavern' || config.theme === 'frost_sanctum'
    ? 'crystal'
    : 'stalagmite';

  // Flanking cavern support pillars (clear central sightline with cover pockets)
  const pillarRows = [-420, -170, 80, 330];
  pillarRows.forEach((py, rowIdx) => {
    const sideOffset = rowIdx % 2 === 0 ? 255 : 225;
    obstacles.push(
      {
        id: `dg_pil_l_${rowIdx}`,
        kind: 'pillar',
        x: -sideOffset,
        y: py,
        width: 62,
        depth: 62,
        height: 180,
        blocksBullets: true,
      },
      {
        id: `dg_pil_r_${rowIdx}`,
        kind: 'pillar',
        x: sideOffset,
        y: py,
        width: 62,
        depth: 62,
        height: 180,
        blocksBullets: true,
      }
    );

    // Low chest-high tactical cover barriers between pillars (TPS cover)
    const offset = rowIdx % 2 === 0 ? 0 : 120;
    if (offset === 0) {
      obstacles.push({
        id: `dg_cov_c_${rowIdx}`,
        kind: isBunker ? 'crate' : coverKind,
        x: 0,
        y: py + 55,
        width: 96,
        depth: 38,
        height: 44,
        blocksBullets: true,
      });
    } else {
      obstacles.push(
        {
          id: `dg_cov_l_${rowIdx}`,
          kind: isBunker ? 'crate' : coverKind,
          x: -115,
          y: py + 45,
          width: 72,
          depth: 36,
          height: 44,
          blocksBullets: true,
        },
        {
          id: `dg_cov_r_${rowIdx}`,
          kind: isBunker ? 'crate' : coverKind,
          x: 115,
          y: py + 45,
          width: 72,
          depth: 36,
          height: 44,
          blocksBullets: true,
        }
      );
    }

    // Glowing wall sconces / crystal clusters along both cave walls
    lights.push(
      {
        x: -halfWidth + 46,
        y: py,
        height: 68,
        color: palette.torchColor,
        intensity: 3.4,
        distance: 28,
      },
      {
        x: halfWidth - 46,
        y: py,
        height: 68,
        color: palette.torchColor,
        intensity: 3.4,
        distance: 28,
      }
    );
  });

  // Boss altar focal light at northern end
  lights.push({
    x: 0,
    y: -490,
    height: 92,
    color: palette.accentColor,
    intensity: 5.0,
    distance: 36,
  });

  // Entrance portal warm beacon at southern end
  lights.push({
    x: 0,
    y: 590,
    height: 76,
    color: 0x34d399,
    intensity: 3.8,
    distance: 26,
  });

  return {
    config,
    palette,
    halfWidth,
    halfLength,
    spawnX: 0,
    spawnY: 500,
    exitX: 0,
    exitY: 600,
    bossX: 0,
    bossY: -470,
    chestX: 0,
    chestY: -420,
    obstacles,
    lights,
  };
}

export function collidesDungeonArena(
  layout: DungeonArenaLayout,
  x: number,
  y: number,
  radius: number
): boolean {
  const margin = 30;
  if (
    x - radius < -layout.halfWidth + margin ||
    x + radius > layout.halfWidth - margin ||
    y - radius < -layout.halfLength + margin ||
    y + radius > layout.halfLength - margin
  ) {
    return true;
  }

  for (const ob of layout.obstacles) {
    const hw = ob.width * 0.5 + radius;
    const hd = ob.depth * 0.5 + radius;
    if (Math.abs(x - ob.x) < hw && Math.abs(y - ob.y) < hd) {
      return true;
    }
  }
  return false;
}

export function blocksBulletsDungeonArena(
  layout: DungeonArenaLayout,
  x: number,
  y: number
): boolean {
  if (
    x < -layout.halfWidth + 16 ||
    x > layout.halfWidth - 16 ||
    y < -layout.halfLength + 16 ||
    y > layout.halfLength - 16
  ) {
    return true;
  }

  for (const ob of layout.obstacles) {
    if (!ob.blocksBullets) continue;
    if (
      Math.abs(x - ob.x) < ob.width * 0.5 &&
      Math.abs(y - ob.y) < ob.depth * 0.5
    ) {
      return true;
    }
  }
  return false;
}
