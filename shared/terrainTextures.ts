export type TerrainSurfaceCategory = 'ground' | 'wall' | 'dungeon';

export type TerrainSurfaceId =
  | 'grass'
  | 'sakura_grass'
  | 'snow'
  | 'sand'
  | 'canyon'
  | 'volcanic'
  | 'dirt_road'
  | 'bridge'
  | 'camp_floor'
  | 'steel_floor'
  | 'water'
  | 'cliff_rock'
  | 'cliff_ice'
  | 'wall_military'
  | 'cave_floor'
  | 'bunker_floor';

export interface TerrainSurfaceMeta {
  id: TerrainSurfaceId;
  category: TerrainSurfaceCategory;
  label: string;
  description: string;
  defaultColorHex: string;
  defaultTileRepeat: number;
  defaultRoughness: number;
  defaultMetalness: number;
  animatedUv?: boolean;
}

export interface TerrainTextureSlotConfig {
  enabled: boolean;
  /** Uploaded texture URL (/api/assets/tex_...) or HTTPS seamless image URL */
  imageUrl: string;
  assetName: string;
  /** How many world tiles (1 tile = 1.6m) one texture image spans seamlessly (1..8) */
  tileRepeat: number;
  /** Optional tint hex (#ffffff = preserve original uploaded image colors) */
  tintColor: string;
  /** PBR roughness (0.08..1.0) */
  roughness: number;
  /** PBR metalness (0.0..0.9) */
  metalness: number;
}

export interface StoredTextureAssetSummary {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  byteSize: number;
  createdAt: string;
  createdBy: string;
}

export const TERRAIN_SURFACE_CATALOG: TerrainSurfaceMeta[] = [
  {
    id: 'grass',
    category: 'ground',
    label: 'Thảm Cỏ Xanh',
    description: 'Mặt đất cỏ rừng Amazon, Đồng Bằng Châu Âu và Đồng Bằng Sông Hồng',
    defaultColorHex: '#3f7340',
    defaultTileRepeat: 3,
    defaultRoughness: 0.9,
    defaultMetalness: 0.02,
  },
  {
    id: 'sakura_grass',
    category: 'ground',
    label: 'Cỏ Hoa Anh Đào',
    description: 'Thảm cỏ xanh pha cánh hoa rơi tại Thung Lũng Anh Đào',
    defaultColorHex: '#5d7858',
    defaultTileRepeat: 3,
    defaultRoughness: 0.88,
    defaultMetalness: 0.02,
  },
  {
    id: 'snow',
    category: 'ground',
    label: 'Mặt Băng & Tuyết',
    description: 'Bề mặt tuyết phủ và băng giá tại Siberia, Himalaya, Bắc Cực & Nam Cực',
    defaultColorHex: '#cbe0ec',
    defaultTileRepeat: 3.5,
    defaultRoughness: 0.36,
    defaultMetalness: 0.08,
  },
  {
    id: 'sand',
    category: 'ground',
    label: 'Cát Sa Mạc & Thảo Nguyên',
    description: 'Mặt cát gợn sóng tại Sa Mạc Sahara và Thảo Nguyên Savannah',
    defaultColorHex: '#c99c61',
    defaultTileRepeat: 3.5,
    defaultRoughness: 0.92,
    defaultMetalness: 0.02,
  },
  {
    id: 'canyon',
    category: 'ground',
    label: 'Đất Đỏ Hẻm Núi',
    description: 'Mặt đất đá đỏ trầm tích tại Hẻm Núi Grand Canyon',
    defaultColorHex: '#9c5a3b',
    defaultTileRepeat: 3,
    defaultRoughness: 0.9,
    defaultMetalness: 0.04,
  },
  {
    id: 'volcanic',
    category: 'ground',
    label: 'Đất Núi Lửa & Nham Thạch',
    description: 'Mặt đá bazan đen nứt mạch nham thạch tại Andes & Vành Đai Tận Thế',
    defaultColorHex: '#3b2c2a',
    defaultTileRepeat: 3,
    defaultRoughness: 0.82,
    defaultMetalness: 0.12,
  },
  {
    id: 'dirt_road',
    category: 'ground',
    label: 'Đường Đất & Quốc Lộ',
    description: '4 tuyến đường chính nối từ Căn Cứ Địa Cầu đi khắp các lục địa',
    defaultColorHex: '#917452',
    defaultTileRepeat: 2.5,
    defaultRoughness: 0.9,
    defaultMetalness: 0.03,
  },
  {
    id: 'bridge',
    category: 'ground',
    label: 'Mặt Cầu Gỗ',
    description: 'Các cây cầu ván gỗ bắc ngang qua sông trên bản đồ',
    defaultColorHex: '#8f6239',
    defaultTileRepeat: 2,
    defaultRoughness: 0.84,
    defaultMetalness: 0.05,
  },
  {
    id: 'camp_floor',
    category: 'ground',
    label: 'Sàn Căn Cứ Địa Cầu',
    description: 'Nền sân bê tông chiến thuật bên trong khu vực Căn Cứ An Toàn',
    defaultColorHex: '#4c634f',
    defaultTileRepeat: 2.5,
    defaultRoughness: 0.78,
    defaultMetalness: 0.12,
  },
  {
    id: 'steel_floor',
    category: 'ground',
    label: 'Sàn Thép Đô Thị & Rìa Cực',
    description: 'Sàn kim loại tại Phế Tích Tokyo và Trạm Rìa Mariana',
    defaultColorHex: '#45505e',
    defaultTileRepeat: 2.5,
    defaultRoughness: 0.46,
    defaultMetalness: 0.48,
  },
  {
    id: 'water',
    category: 'ground',
    label: 'Mặt Nước & Biển (Trôi Sóng)',
    description: 'Sông suối và đại dương rìa bản đồ (tự động trôi UV tạo gợn sóng)',
    defaultColorHex: '#1a5b85',
    defaultTileRepeat: 4,
    defaultRoughness: 0.22,
    defaultMetalness: 0.2,
    animatedUv: true,
  },
  {
    id: 'cliff_rock',
    category: 'wall',
    label: 'Vách Đá & Núi Tự Nhiên',
    description: 'Vách núi rừng, vách hẻm núi sa mạc, vách đá bazan và vách hang động',
    defaultColorHex: '#5c5852',
    defaultTileRepeat: 2,
    defaultRoughness: 0.9,
    defaultMetalness: 0.06,
  },
  {
    id: 'cliff_ice',
    category: 'wall',
    label: 'Vách Băng Hà',
    description: 'Vách băng cao và dãy núi tuyết tại vùng lạnh Siberia & Cực Địa Cầu',
    defaultColorHex: '#88bdd6',
    defaultTileRepeat: 2,
    defaultRoughness: 0.34,
    defaultMetalness: 0.14,
  },
  {
    id: 'wall_military',
    category: 'wall',
    label: 'Tường Thép, Bao Cát & Công Sự',
    description: 'Tường bao quanh Căn Cứ, tường thép pháo đài và hàng rào chiến thuật',
    defaultColorHex: '#6c6a5b',
    defaultTileRepeat: 1.5,
    defaultRoughness: 0.72,
    defaultMetalness: 0.28,
  },
  {
    id: 'cave_floor',
    category: 'dungeon',
    label: 'Sàn Hang Đá & Động Tinh Thể',
    description: 'Nền đá tự nhiên bên trong các Bí Cảnh Hang Động, Băng Hà và Nham Thạch',
    defaultColorHex: '#6c6862',
    defaultTileRepeat: 3,
    defaultRoughness: 0.86,
    defaultMetalness: 0.06,
  },
  {
    id: 'bunker_floor',
    category: 'dungeon',
    label: 'Sàn Hầm Căn Cứ Red Falcon',
    description: 'Nền kim loại chống trượt bên trong Bí Cảnh Hầm Căn Cứ',
    defaultColorHex: '#4f5866',
    defaultTileRepeat: 2.5,
    defaultRoughness: 0.48,
    defaultMetalness: 0.46,
  },
];

export const TERRAIN_SURFACE_MAP: Record<TerrainSurfaceId, TerrainSurfaceMeta> = Object.fromEntries(
  TERRAIN_SURFACE_CATALOG.map((meta) => [meta.id, meta])
) as Record<TerrainSurfaceId, TerrainSurfaceMeta>;

export function createDefaultTerrainTextureSlot(id: TerrainSurfaceId): TerrainTextureSlotConfig {
  const meta = TERRAIN_SURFACE_MAP[id];
  return {
    enabled: false,
    imageUrl: '',
    assetName: '',
    tileRepeat: meta.defaultTileRepeat,
    tintColor: '#ffffff',
    roughness: meta.defaultRoughness,
    metalness: meta.defaultMetalness,
  };
}

export function createDefaultTerrainTextureSlots(): Record<TerrainSurfaceId, TerrainTextureSlotConfig> {
  const result = {} as Record<TerrainSurfaceId, TerrainTextureSlotConfig>;
  for (const meta of TERRAIN_SURFACE_CATALOG) {
    result[meta.id] = createDefaultTerrainTextureSlot(meta.id);
  }
  return result;
}
