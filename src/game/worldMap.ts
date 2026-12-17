import { computeZoneLevel, EARTH_LANDMARKS, TILE_SIZE, WORLD_RADIUS_TILES } from './data';
import { BiomeId } from './types';

export enum TileType {
  WATER = 0,
  GRASS = 1,
  DIRT_ROAD = 2,
  BRIDGE = 3,
  SAND = 4,
  DESERT_ROAD = 5,
  STEEL_FLOOR = 6,
  HAZARD_FLOOR = 7,
  CAMP_FLOOR = 8,
  SNOW = 9,
  VOLCANIC = 15,
  CANYON_FLOOR = 16,
  SAKURA_GRASS = 17,
  JUNGLE_CLIFF = 10,
  DESERT_MESA = 11,
  STEEL_WALL = 12,
  SANDBAG = 13,
  CRATE = 14,
  ICE_CLIFF = 18,
  BASALT_CLIFF = 19,
}

export interface WorldProp {
  id: string;
  kind:
    | 'palm'
    | 'oak'
    | 'sakura'
    | 'pine'
    | 'snow_pine'
    | 'bush'
    | 'flower_patch'
    | 'stump'
    | 'rock_moss'
    | 'rock_desert'
    | 'rock_ice'
    | 'rock_volcanic'
    | 'cactus'
    | 'ruin_pillar'
    | 'wreck'
    | 'lava_vent'
    | 'steel_pylon'
    | 'lamp'
    | 'campfire'
    | 'tent_cmd'
    | 'tent_forge'
    | 'tent_med';
  x: number;
  y: number;
  radius: number;
  solid: boolean;
  seed: number;
}

export const CHUNK_SIZE = 16;

export interface WorldChunk {
  cx: number;
  cy: number;
  tiles: Uint8Array;
  props: WorldProp[];
}

export function isSolidTile(t: TileType): boolean {
  return (
    t === TileType.WATER ||
    t === TileType.JUNGLE_CLIFF ||
    t === TileType.DESERT_MESA ||
    t === TileType.STEEL_WALL ||
    t === TileType.SANDBAG ||
    t === TileType.CRATE ||
    t === TileType.ICE_CLIFF ||
    t === TileType.BASALT_CLIFF
  );
}

export function blocksBulletsTile(t: TileType): boolean {
  return (
    t === TileType.JUNGLE_CLIFF ||
    t === TileType.DESERT_MESA ||
    t === TileType.STEEL_WALL ||
    t === TileType.CRATE ||
    t === TileType.ICE_CLIFF ||
    t === TileType.BASALT_CLIFF
  );
}

function hashInt(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hashInt(xi, yi);
  const b = hashInt(xi + 1, yi);
  const c = hashInt(xi, yi + 1);
  const d = hashInt(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x: number, y: number): number {
  return smoothNoise(x, y) * 0.65 + smoothNoise(x * 2.1 + 17.3, y * 2.1 - 9.7) * 0.35;
}

/** Deterministic Earth Biome lookup for any tile (c, r) in the 3000x3000 world */
export function getBiomeAtTile(c: number, r: number): BiomeId {
  const dist = Math.hypot(c, r);
  if (dist <= 26) return 'BASE';

  // Angle in degrees (-180..180): 0=East, 90=South, -90=North, +-180=West
  const warp = (smoothNoise(c * 0.012, r * 0.012) - 0.5) * 48;
  const effDist = dist + warp;
  const angle = Math.atan2(r, c); // -PI..PI

  // Ring 4: World's Edge Rim (Lv. 80–100 in EVERY direction)
  if (effDist >= 1060) {
    if (angle >= -Math.PI * 0.75 && angle < -Math.PI * 0.25) return 'ARCTIC_RIM';
    if (angle >= Math.PI * 0.25 && angle < Math.PI * 0.75) return 'ANTARCTICA_RIM';
    if (angle >= -Math.PI * 0.25 && angle < Math.PI * 0.25) return 'MARIANA_RIM';
    return 'PACIFIC_RIM';
  }

  // Ring 3: Outer Continents (Lv. 48–80)
  if (effDist >= 640) {
    if (angle >= -Math.PI * 0.75 && angle < -Math.PI * 0.25) return 'HIMALAYA';
    if (angle >= Math.PI * 0.25 && angle < Math.PI * 0.75) return 'ANDES_VOLCANO';
    if (angle >= -Math.PI * 0.25 && angle < Math.PI * 0.25) return 'TOKYO_RUINS';
    return 'SIBERIA';
  }

  // Ring 2: Mid Continents (Lv. 22–48)
  if (effDist >= 300) {
    if (angle >= -Math.PI * 0.75 && angle < -Math.PI * 0.25) return 'SIBERIA';
    if (angle >= Math.PI * 0.25 && angle < Math.PI * 0.75) return 'SAVANNAH';
    if (angle >= -Math.PI * 0.25 && angle < Math.PI * 0.25) return 'SAHARA';
    return 'GRAND_CANYON';
  }

  // Ring 1: Inner Continents (Lv. 1–22)
  if (c >= 0 && r >= 0) return 'RED_RIVER';
  if (c < 0 && r >= 0) return 'AMAZON';
  if (c < 0 && r < 0) return 'EUROPE_PLAINS';
  return 'SAKURA_VALLEY';
}

function isNearAnyLandmark(c: number, r: number, clearRadius: number): boolean {
  for (const lm of EARTH_LANDMARKS) {
    if (Math.abs(c - lm.tileX) <= clearRadius && Math.abs(r - lm.tileY) <= clearRadius) {
      return true;
    }
  }
  return false;
}

function isOnHighway(c: number, r: number): boolean {
  // 4 major Earth highways stretching North/South/East/West from Base to all 4 World Rim Citadels
  const wobbleX = Math.round(Math.sin(r * 0.035) * 4);
  const wobbleY = Math.round(Math.sin(c * 0.035) * 4);
  if (Math.abs(c - wobbleX) <= 1) return true;
  if (Math.abs(r - wobbleY) <= 1) return true;
  return false;
}

export function computeTileAt(c: number, r: number): TileType {
  const dist = Math.hypot(c, r);

  // Outer world edge ocean/barrier at radius >= 1500
  if (dist >= WORLD_RADIUS_TILES) {
    return TileType.WATER;
  }

  // Central Earth Base (radius <= 16)
  if (Math.abs(c) <= 14 && Math.abs(r) <= 14) {
    const onWall = Math.abs(c) === 14 || Math.abs(r) === 14;
    const onGate = Math.abs(c) <= 2 || Math.abs(r) <= 2;
    if (onWall && !onGate) return TileType.SANDBAG;
    if (onGate) return TileType.DIRT_ROAD;
    return TileType.CAMP_FLOOR;
  }

  const biome = getBiomeAtTile(c, r);
  const highway = isOnHighway(c, r);
  const nearLandmark = isNearAnyLandmark(c, r, 10);

  // Rivers (thin winding noise bands)
  const riverVal = Math.abs(fbm(c * 0.024 + 41.2, r * 0.024 - 19.8) - 0.5);
  const isRiver = riverVal < 0.022 && dist > 30 && !nearLandmark;

  if (isRiver) {
    if (highway) return TileType.BRIDGE;
    // Allow bridges periodically so player is never trapped by a river
    if ((Math.abs(c) % 28 < 3) || (Math.abs(r) % 28 < 3)) return TileType.BRIDGE;
    return TileType.WATER;
  }

  if (highway) {
    if (biome === 'TOKYO_RUINS' || biome === 'MARIANA_RIM' || biome === 'ARCTIC_RIM' || biome === 'ANTARCTICA_RIM' || biome === 'PACIFIC_RIM') {
      return TileType.HAZARD_FLOOR;
    }
    if (biome === 'SAHARA' || biome === 'GRAND_CANYON' || biome === 'SAVANNAH') {
      return TileType.DESERT_ROAD;
    }
    return TileType.DIRT_ROAD;
  }

  // Natural cliffs / mesas / fortress walls via clustered FBM noise (kept clear around landmarks)
  const ridge = fbm(c * 0.075 - 11.4, r * 0.075 + 23.1);
  if (!nearLandmark && ridge > 0.775) {
    if (biome === 'SAHARA' || biome === 'GRAND_CANYON' || biome === 'SAVANNAH') return TileType.DESERT_MESA;
    if (biome === 'SIBERIA' || biome === 'HIMALAYA' || biome === 'ARCTIC_RIM' || biome === 'ANTARCTICA_RIM') return TileType.ICE_CLIFF;
    if (biome === 'ANDES_VOLCANO' || biome === 'PACIFIC_RIM') return TileType.BASALT_CLIFF;
    if (biome === 'TOKYO_RUINS' || biome === 'MARIANA_RIM') return TileType.STEEL_WALL;
    return TileType.JUNGLE_CLIFF;
  }

  // Occasional tactical crates in urban/fortress zones
  if (!nearLandmark && (biome === 'TOKYO_RUINS' || biome === 'MARIANA_RIM' || biome === 'ARCTIC_RIM') && hashInt(c, r) > 0.988) {
    return TileType.CRATE;
  }

  // Base walkable biome ground
  switch (biome) {
    case 'BASE':
      return TileType.CAMP_FLOOR;
    case 'SAKURA_VALLEY':
      return TileType.SAKURA_GRASS;
    case 'AMAZON':
    case 'RED_RIVER':
    case 'EUROPE_PLAINS':
      return TileType.GRASS;
    case 'SAHARA':
    case 'SAVANNAH':
      return TileType.SAND;
    case 'GRAND_CANYON':
      return TileType.CANYON_FLOOR;
    case 'SIBERIA':
    case 'HIMALAYA':
    case 'ARCTIC_RIM':
    case 'ANTARCTICA_RIM':
      return TileType.SNOW;
    case 'ANDES_VOLCANO':
    case 'PACIFIC_RIM':
      return TileType.VOLCANIC;
    case 'TOKYO_RUINS':
    case 'MARIANA_RIM':
      return hashInt(c, r) > 0.92 ? TileType.HAZARD_FLOOR : TileType.STEEL_FLOOR;
  }
}

export class EarthWorld {
  private chunkCache = new Map<string, WorldChunk>();
  private readonly maxCachedChunks = 80;
  public readonly worldAtlasCanvas: HTMLCanvasElement;
  public readonly baseProps: WorldProp[];

  constructor() {
    this.baseProps = [
      { id: 'base_campfire', kind: 'campfire', x: 0, y: -16, radius: 14, solid: true, seed: 1 },
      { id: 'base_cmd_tent', kind: 'tent_cmd', x: -5 * TILE_SIZE, y: -5 * TILE_SIZE, radius: 22, solid: true, seed: 2 },
      { id: 'base_forge_tent', kind: 'tent_forge', x: 6 * TILE_SIZE, y: -4 * TILE_SIZE, radius: 22, solid: true, seed: 3 },
      { id: 'base_med_tent', kind: 'tent_med', x: -7 * TILE_SIZE, y: 4 * TILE_SIZE, radius: 20, solid: true, seed: 4 },
      // Natural camp perimeter accents (trees, mossy boulders, bushes & wildflowers)
      { id: 'base_oak_nw', kind: 'oak', x: -11 * TILE_SIZE, y: -10 * TILE_SIZE, radius: 11, solid: true, seed: 11 },
      { id: 'base_oak_ne', kind: 'oak', x: 11 * TILE_SIZE, y: -10 * TILE_SIZE, radius: 11, solid: true, seed: 17 },
      { id: 'base_palm_se', kind: 'palm', x: 10 * TILE_SIZE, y: 10 * TILE_SIZE, radius: 10, solid: true, seed: 23 },
      { id: 'base_pine_sw', kind: 'pine', x: -11 * TILE_SIZE, y: 10 * TILE_SIZE, radius: 10, solid: true, seed: 31 },
      { id: 'base_rock_1', kind: 'rock_moss', x: 9 * TILE_SIZE, y: 6 * TILE_SIZE, radius: 12, solid: true, seed: 42 },
      { id: 'base_rock_2', kind: 'rock_moss', x: -10 * TILE_SIZE, y: -2 * TILE_SIZE, radius: 11, solid: true, seed: 55 },
      { id: 'base_bush_1', kind: 'bush', x: 4 * TILE_SIZE, y: 9 * TILE_SIZE, radius: 9, solid: false, seed: 63 },
      { id: 'base_bush_2', kind: 'bush', x: -5 * TILE_SIZE, y: 10 * TILE_SIZE, radius: 9, solid: false, seed: 71 },
      { id: 'base_flower_1', kind: 'flower_patch', x: 4 * TILE_SIZE, y: -9 * TILE_SIZE, radius: 6, solid: false, seed: 83 },
      { id: 'base_flower_2', kind: 'flower_patch', x: -9 * TILE_SIZE, y: 7 * TILE_SIZE, radius: 6, solid: false, seed: 91 },
    ];
    this.worldAtlasCanvas = this.buildAtlasCanvas();
  }

  private chunkKey(cx: number, cy: number): string {
    return `${cx},${cy}`;
  }

  public getChunk(cx: number, cy: number): WorldChunk {
    const key = this.chunkKey(cx, cy);
    const existing = this.chunkCache.get(key);
    if (existing) return existing;

    const tiles = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
    const props: WorldProp[] = [];
    const baseC = cx * CHUNK_SIZE;
    const baseR = cy * CHUNK_SIZE;

    for (let lr = 0; lr < CHUNK_SIZE; lr++) {
      for (let lc = 0; lc < CHUNK_SIZE; lc++) {
        const c = baseC + lc;
        const r = baseR + lr;
        const t = computeTileAt(c, r);
        tiles[lr * CHUNK_SIZE + lc] = t;

        // Deterministic organic props on open walkable terrain
        if (
          (lc % 2 === 0 && lr % 2 === 0) &&
          !isSolidTile(t) &&
          t !== TileType.DIRT_ROAD &&
          t !== TileType.DESERT_ROAD &&
          t !== TileType.BRIDGE &&
          t !== TileType.CAMP_FLOOR &&
          !isNearAnyLandmark(c, r, 7)
        ) {
          const h = hashInt(c + 313, r - 577);
          const jitterX = (hashInt(c - 91, r + 47) - 0.5) * 14;
          const jitterY = (hashInt(c + 67, r - 131) - 0.5) * 14;
          const biome = getBiomeAtTile(c, r);
          const wx = (c + 0.5) * TILE_SIZE + jitterX;
          const wy = (r + 0.5) * TILE_SIZE + jitterY;
          const seed = h * 100;

          if ((biome === 'AMAZON' || biome === 'RED_RIVER') && h < 0.22) {
            if (h < 0.06) {
              props.push({ id: `p_${c}_${r}`, kind: 'palm', x: wx, y: wy, radius: 10, solid: true, seed });
            } else if (h < 0.105) {
              props.push({ id: `p_${c}_${r}`, kind: 'oak', x: wx, y: wy, radius: 11, solid: true, seed });
            } else if (h < 0.135) {
              props.push({ id: `p_${c}_${r}`, kind: 'rock_moss', x: wx, y: wy, radius: 12, solid: true, seed });
            } else if (h < 0.175) {
              props.push({ id: `p_${c}_${r}`, kind: 'bush', x: wx, y: wy, radius: 9, solid: false, seed });
            } else if (h < 0.195) {
              props.push({ id: `p_${c}_${r}`, kind: 'stump', x: wx, y: wy, radius: 8, solid: false, seed });
            } else {
              props.push({ id: `p_${c}_${r}`, kind: 'flower_patch', x: wx, y: wy, radius: 6, solid: false, seed });
            }
          } else if (biome === 'SAKURA_VALLEY' && h < 0.21) {
            if (h < 0.09) {
              props.push({ id: `p_${c}_${r}`, kind: 'sakura', x: wx, y: wy, radius: 11, solid: true, seed });
            } else if (h < 0.125) {
              props.push({ id: `p_${c}_${r}`, kind: 'rock_moss', x: wx, y: wy, radius: 11, solid: true, seed });
            } else if (h < 0.17) {
              props.push({ id: `p_${c}_${r}`, kind: 'bush', x: wx, y: wy, radius: 9, solid: false, seed });
            } else {
              props.push({ id: `p_${c}_${r}`, kind: 'flower_patch', x: wx, y: wy, radius: 6, solid: false, seed });
            }
          } else if (biome === 'EUROPE_PLAINS' && h < 0.20) {
            if (h < 0.06) {
              props.push({ id: `p_${c}_${r}`, kind: 'pine', x: wx, y: wy, radius: 10, solid: true, seed });
            } else if (h < 0.105) {
              props.push({ id: `p_${c}_${r}`, kind: 'oak', x: wx, y: wy, radius: 11, solid: true, seed });
            } else if (h < 0.135) {
              props.push({ id: `p_${c}_${r}`, kind: 'rock_moss', x: wx, y: wy, radius: 12, solid: true, seed });
            } else if (h < 0.17) {
              props.push({ id: `p_${c}_${r}`, kind: 'bush', x: wx, y: wy, radius: 9, solid: false, seed });
            } else if (h < 0.185) {
              props.push({ id: `p_${c}_${r}`, kind: 'stump', x: wx, y: wy, radius: 8, solid: false, seed });
            } else {
              props.push({ id: `p_${c}_${r}`, kind: 'flower_patch', x: wx, y: wy, radius: 6, solid: false, seed });
            }
          } else if ((biome === 'SAHARA' || biome === 'GRAND_CANYON' || biome === 'SAVANNAH') && h < 0.145) {
            if (h < 0.045) {
              props.push({ id: `p_${c}_${r}`, kind: 'cactus', x: wx, y: wy, radius: 9, solid: true, seed });
            } else if (h < 0.095) {
              props.push({ id: `p_${c}_${r}`, kind: 'rock_desert', x: wx, y: wy, radius: 13, solid: true, seed });
            } else if (h < 0.125) {
              props.push({ id: `p_${c}_${r}`, kind: 'ruin_pillar', x: wx, y: wy, radius: 10, solid: true, seed });
            } else {
              props.push({ id: `p_${c}_${r}`, kind: 'wreck', x: wx, y: wy, radius: 15, solid: true, seed });
            }
          } else if ((biome === 'SIBERIA' || biome === 'HIMALAYA' || biome === 'ARCTIC_RIM' || biome === 'ANTARCTICA_RIM') && h < 0.17) {
            if (h < 0.105) {
              props.push({ id: `p_${c}_${r}`, kind: 'snow_pine', x: wx, y: wy, radius: 10, solid: true, seed });
            } else {
              props.push({ id: `p_${c}_${r}`, kind: 'rock_ice', x: wx, y: wy, radius: 12, solid: true, seed });
            }
          } else if ((biome === 'ANDES_VOLCANO' || biome === 'PACIFIC_RIM') && h < 0.13) {
            if (h < 0.055) {
              props.push({ id: `p_${c}_${r}`, kind: 'rock_volcanic', x: wx, y: wy, radius: 13, solid: true, seed });
            } else if (h < 0.095) {
              props.push({ id: `p_${c}_${r}`, kind: 'lava_vent', x: wx, y: wy, radius: 12, solid: true, seed });
            } else {
              props.push({ id: `p_${c}_${r}`, kind: 'wreck', x: wx, y: wy, radius: 15, solid: true, seed });
            }
          } else if ((biome === 'TOKYO_RUINS' || biome === 'MARIANA_RIM') && h < 0.075) {
            props.push({ id: `p_${c}_${r}`, kind: h < 0.045 ? 'steel_pylon' : 'lamp', x: wx, y: wy, radius: 9, solid: true, seed });
          }
        }
      }
    }

    const chunk: WorldChunk = { cx, cy, tiles, props };
    if (this.chunkCache.size >= this.maxCachedChunks) {
      const firstKey = this.chunkCache.keys().next().value;
      if (firstKey !== undefined) this.chunkCache.delete(firstKey);
    }
    this.chunkCache.set(key, chunk);
    return chunk;
  }

  public getTile(c: number, r: number): TileType {
    const cx = Math.floor(c / CHUNK_SIZE);
    const cy = Math.floor(r / CHUNK_SIZE);
    const chunk = this.getChunk(cx, cy);
    const lc = ((c % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lr = ((r % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return chunk.tiles[lr * CHUNK_SIZE + lc] as TileType;
  }

  public getBiomeAtWorld(x: number, y: number): BiomeId {
    return getBiomeAtTile(Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE));
  }

  public getZoneLevelAtWorld(x: number, y: number): number {
    const distTiles = Math.hypot(x / TILE_SIZE, y / TILE_SIZE);
    return computeZoneLevel(distTiles);
  }

  public getPropsInBounds(minX: number, minY: number, maxX: number, maxY: number): WorldProp[] {
    const minCx = Math.floor(minX / (CHUNK_SIZE * TILE_SIZE));
    const maxCx = Math.floor(maxX / (CHUNK_SIZE * TILE_SIZE));
    const minCy = Math.floor(minY / (CHUNK_SIZE * TILE_SIZE));
    const maxCy = Math.floor(maxY / (CHUNK_SIZE * TILE_SIZE));
    const out: WorldProp[] = [];

    // Include central base structures when near origin
    if (minX < 400 && maxX > -400 && minY < 400 && maxY > -400) {
      for (const bp of this.baseProps) out.push(bp);
    }

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const chunk = this.getChunk(cx, cy);
        for (const p of chunk.props) {
          if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) {
            out.push(p);
          }
        }
      }
    }
    return out;
  }

  private buildAtlasCanvas(): HTMLCanvasElement {
    const size = 240;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const img = ctx.createImageData(size, size);
    const data = img.data;
    const span = WORLD_RADIUS_TILES * 2.08;

    const biomeRgb: Record<BiomeId, [number, number, number]> = {
      BASE: [48, 128, 92],
      AMAZON: [32, 82, 46],
      RED_RIVER: [40, 96, 56],
      EUROPE_PLAINS: [56, 98, 58],
      SAKURA_VALLEY: [92, 74, 92],
      SAHARA: [164, 118, 62],
      GRAND_CANYON: [138, 76, 48],
      SIBERIA: [88, 116, 134],
      SAVANNAH: [132, 110, 52],
      HIMALAYA: [148, 174, 192],
      ANDES_VOLCANO: [72, 46, 42],
      TOKYO_RUINS: [48, 58, 72],
      ARCTIC_RIM: [54, 98, 132],
      ANTARCTICA_RIM: [48, 78, 116],
      MARIANA_RIM: [44, 34, 48],
      PACIFIC_RIM: [78, 34, 40],
    };

    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const c = Math.round(((px / size) - 0.5) * span);
        const r = Math.round(((py / size) - 0.5) * span);
        const dist = Math.hypot(c, r);
        const o = (py * size + px) * 4;

        if (dist >= WORLD_RADIUS_TILES) {
          data[o] = 14;
          data[o + 1] = 36;
          data[o + 2] = 58;
          data[o + 3] = 255;
          continue;
        }

        const biome = getBiomeAtTile(c, r);
        const rgb = biomeRgb[biome];
        // Subtle radial danger ring lines on atlas
        const onRing =
          Math.abs(dist - 300) < 10 ||
          Math.abs(dist - 640) < 10 ||
          Math.abs(dist - 1060) < 10;
        const onRoad = Math.abs(c) < 12 || Math.abs(r) < 12;

        data[o] = Math.min(255, rgb[0] + (onRoad ? 28 : onRing ? 18 : 0));
        data[o + 1] = Math.min(255, rgb[1] + (onRoad ? 24 : onRing ? 18 : 0));
        data[o + 2] = Math.min(255, rgb[2] + (onRoad ? 14 : onRing ? 18 : 0));
        data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }
}
