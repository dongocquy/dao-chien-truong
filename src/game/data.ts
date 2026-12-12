import {
  BiomeId,
  EarthLandmark,
  GearItem,
  GearRarity,
  GearSlot,
  NpcDef,
  PlayerAttributes,
  SavedGameState,
  WeaponDef,
  WeaponId,
} from './types';

export const ASSETS = {
  titleKeyArt: '/src/assets/images/title_key_art_1797057495185.jpg',
  portraitCommander: '/src/assets/images/portrait_commander_1797057496050.jpg',
  portraitWeaponsmith: '/src/assets/images/portrait_weaponsmith_1797057499331.jpg',
  portraitMedic: '/src/assets/images/portrait_medic_1797057500006.jpg',
  portraitBossFalcon: '/src/assets/images/portrait_boss_falcon_1797057497035.jpg',
} as const;

export const SAVE_STORAGE_KEY = 'red_falcon_earth_save_v2';

export const TILE_SIZE = 32;
export const WORLD_RADIUS_TILES = 1500; // 3000 x 3000 tiles (~96,000 x 96,000 px!)
export const MAX_LEVEL = 100;
export const MAX_POUCH_LEVEL = 20;

export const RARITY_CONFIG: Record<
  GearRarity,
  { label: string; color: string; border: string; mult: number; outfitTint: string }
> = {
  common: {
    label: 'Thường',
    color: '#cbd5e1',
    border: '#475569',
    mult: 1.0,
    outfitTint: '#4d7c0f',
  },
  rare: {
    label: 'Hiếm',
    color: '#38bdf8',
    border: '#0284c7',
    mult: 1.32,
    outfitTint: '#0369a1',
  },
  epic: {
    label: 'Sử Thi',
    color: '#c084fc',
    border: '#9333ea',
    mult: 1.72,
    outfitTint: '#7e22ce',
  },
  legendary: {
    label: 'Huyền Thoại',
    color: '#fbbf24',
    border: '#d97706',
    mult: 2.25,
    outfitTint: '#b45309',
  },
  mythic: {
    label: 'Thần Thoại',
    color: '#f87171',
    border: '#dc2626',
    mult: 3.0,
    outfitTint: '#b91c1c',
  },
};

export const GEAR_SLOT_LABELS: Record<GearSlot, string> = {
  helmet: 'Mũ Chiến Đấu',
  jacket: 'Áo Giáp',
  pants: 'Quần Chiến Thuật',
  boots: 'Giày Bốt',
};

export const GEAR_SLOTS: GearSlot[] = ['helmet', 'jacket', 'pants', 'boots'];

const GEAR_NAME_PREFIXES: Record<GearRarity, string[]> = {
  common: ['Vải Bố', 'Dã Chiến', 'Tuần Tra'],
  rare: ['Hợp Kim', 'Đặc Nhiệm', 'Kevlar'],
  epic: ['Titan', 'Phản Lực', 'Bão Thép'],
  legendary: ['Diều Hâu Đỏ', 'Vệ Binh Địa Cầu', 'Lõi Plasma'],
  mythic: ['Vô Cực Omega', 'Thiên Thạch', 'Huyền Tích Địa Cầu'],
};

const GEAR_SLOT_BASE_NAMES: Record<GearSlot, string> = {
  helmet: 'Mũ',
  jacket: 'Áo Giáp',
  pants: 'Quần Giáp',
  boots: 'Giày Chiến',
};

export const BIOME_LABELS: Record<
  BiomeId,
  { name: string; region: string; color: string; groundHex: string }
> = {
  BASE: { name: 'Căn Cứ Địa Cầu', region: 'Trung Tâm An Toàn', color: '#10B981', groundHex: '#3d4f3f' },
  AMAZON: { name: 'Rừng Rậm Amazon', region: 'Nam Mỹ', color: '#4ADE80', groundHex: '#234a2b' },
  RED_RIVER: { name: 'Đồng Bằng Sông Hồng', region: 'Đông Nam Á', color: '#34D399', groundHex: '#2d5733' },
  EUROPE_PLAINS: { name: 'Thảo Nguyên Châu Âu', region: 'Tây Bắc Âu', color: '#86EFAC', groundHex: '#365436' },
  SAKURA_VALLEY: { name: 'Thung Lũng Phú Sĩ', region: 'Đông Á', color: '#F9A8D4', groundHex: '#33523a' },
  SAHARA: { name: 'Sa Mạc Sahara', region: 'Bắc Phi', color: '#FBBF24', groundHex: '#a37544' },
  GRAND_CANYON: { name: 'Hẻm Núi Grand Canyon', region: 'Bắc Mỹ', color: '#FB923C', groundHex: '#8d5336' },
  SIBERIA: { name: 'Rừng Băng Siberia', region: 'Bắc Á', color: '#7DD3FC', groundHex: '#5c7282' },
  SAVANNAH: { name: 'Xavan Kilimanjaro', region: 'Đông Phi', color: '#EAB308', groundHex: '#7d6b38' },
  HIMALAYA: { name: 'Đỉnh Tuyết Himalaya', region: 'Nóc Nhà Thế Giới', color: '#E0F2FE', groundHex: '#7b92a3' },
  ANDES_VOLCANO: { name: 'Vành Đai Lửa Andes', region: 'Núi Lửa Nam Mỹ', color: '#F97316', groundHex: '#3d2d2a' },
  TOKYO_RUINS: { name: 'Đô Thị Thép Tokyo', region: 'Thái Bình Dương', color: '#94A3B8', groundHex: '#2d3744' },
  ARCTIC_RIM: { name: 'Thành Cổ Bắc Cực', region: 'Rìa Cực Bắc · Lv.100', color: '#38BDF8', groundHex: '#3c5368' },
  ANTARCTICA_RIM: { name: 'Lõi Băng Nam Cực', region: 'Rìa Cực Nam · Lv.100', color: '#60A5FA', groundHex: '#33465c' },
  MARIANA_RIM: { name: 'Pháo Đài Mariana', region: 'Rìa Cực Đông · Lv.100', color: '#EF4444', groundHex: '#222a36' },
  PACIFIC_RIM: { name: 'Vành Đai Tận Thế', region: 'Rìa Cực Tây · Lv.100', color: '#F87171', groundHex: '#2e2226' },
};

export const EARTH_LANDMARKS: EarthLandmark[] = [
  { id: 'lm_base', name: 'Căn Cứ Địa Cầu', region: 'Trung Tâm', biome: 'BASE', tileX: 0, tileY: 0, recommendedLevel: 1 },
  // Ring 1 (Lv. 5–18)
  { id: 'lm_red_river', name: 'Đồng Bằng Sông Hồng', region: 'Đông Nam Á', biome: 'RED_RIVER', tileX: 140, tileY: 120, recommendedLevel: 10 },
  { id: 'lm_amazon', name: 'Rừng Rậm Amazon', region: 'Nam Mỹ', biome: 'AMAZON', tileX: -155, tileY: 135, recommendedLevel: 12 },
  { id: 'lm_europe', name: 'Thảo Nguyên Alps', region: 'Châu Âu', biome: 'EUROPE_PLAINS', tileX: -145, tileY: -130, recommendedLevel: 11 },
  { id: 'lm_sakura', name: 'Thung Lũng Phú Sĩ', region: 'Nhật Bản', biome: 'SAKURA_VALLEY', tileX: 160, tileY: -135, recommendedLevel: 13 },
  // Ring 2 (Lv. 28–45)
  { id: 'lm_sahara', name: 'Kim Tự Tháp Sahara', region: 'Ai Cập · Bắc Phi', biome: 'SAHARA', tileX: 460, tileY: 85, recommendedLevel: 32 },
  { id: 'lm_canyon', name: 'Hẻm Núi Grand Canyon', region: 'Hoa Kỳ', biome: 'GRAND_CANYON', tileX: -480, tileY: 40, recommendedLevel: 34 },
  { id: 'lm_siberia', name: 'Rừng Taiga Siberia', region: 'Bắc Á', biome: 'SIBERIA', tileX: -60, tileY: -470, recommendedLevel: 33 },
  { id: 'lm_savannah', name: 'Đỉnh Kilimanjaro', region: 'Châu Phi', biome: 'SAVANNAH', tileX: 70, tileY: 490, recommendedLevel: 35 },
  // Ring 3 (Lv. 55–75)
  { id: 'lm_himalaya', name: 'Đỉnh Tuyết Everest', region: 'Himalaya', biome: 'HIMALAYA', tileX: 280, tileY: -780, recommendedLevel: 60 },
  { id: 'lm_andes', name: 'Vành Đai Lửa Andes', region: 'Nam Mỹ', biome: 'ANDES_VOLCANO', tileX: -320, tileY: 790, recommendedLevel: 62 },
  { id: 'lm_tokyo', name: 'Đô Thị Thép Tokyo', region: 'Viễn Đông', biome: 'TOKYO_RUINS', tileX: 830, tileY: -220, recommendedLevel: 64 },
  { id: 'lm_greenland', name: 'Pháo Đài Greenland', region: 'Bắc Đại Tây Dương', biome: 'SIBERIA', tileX: -820, tileY: -260, recommendedLevel: 63 },
  // Ring 4: 4 Cardinal World's Edge Rim Citadels (Lv. 98–100)
  { id: 'lm_north_pole', name: 'Thành Cổ Bắc Cực', region: 'Rìa Cực Bắc', biome: 'ARCTIC_RIM', tileX: 0, tileY: -1410, recommendedLevel: 100, isRim: true },
  { id: 'lm_south_pole', name: 'Lõi Băng Nam Cực', region: 'Rìa Cực Nam', biome: 'ANTARCTICA_RIM', tileX: 0, tileY: 1410, recommendedLevel: 100, isRim: true },
  { id: 'lm_mariana', name: 'Pháo Đài Vực Mariana', region: 'Rìa Cực Đông', biome: 'MARIANA_RIM', tileX: 1410, tileY: 0, recommendedLevel: 100, isRim: true },
  { id: 'lm_pacific_rim', name: 'Vành Đai Tận Thế', region: 'Rìa Cực Tây', biome: 'PACIFIC_RIM', tileX: -1410, tileY: 0, recommendedLevel: 100, isRim: true },
];

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  R: {
    id: 'R',
    code: 'R',
    name: 'Súng Trường M41',
    subtitle: 'Cân bằng · Xuyên suốt Lv.1–100',
    description: 'Súng trường đặc nhiệm bền bỉ. Tăng số nòng từ 1 → 2 → 3 tia ở cấp cao.',
    unlockCost: 0,
    baseDamage: 20,
    fireInterval: 0.16,
    bulletSpeed: 620,
    projectileCount: (lv) => (lv >= 70 ? 3 : lv >= 25 ? 2 : 1),
    spreadAngle: 0.08,
    pierce: false,
    color: '#FDE047',
    glowColor: '#F59E0B',
    range: 490,
  },
  S: {
    id: 'S',
    code: 'S',
    name: 'Đạn Chùm Spread',
    subtitle: 'Biểu tượng Contra · Quét đàn quái',
    description: 'Bắn chùm đạn hình quạt (3 → 5 → 7 → 9 tia theo cấp nâng cấp). Cày quái cực nhanh!',
    unlockCost: 120,
    baseDamage: 15,
    fireInterval: 0.31,
    bulletSpeed: 540,
    projectileCount: (lv) => (lv >= 80 ? 9 : lv >= 45 ? 7 : lv >= 15 ? 5 : 3),
    spreadAngle: 0.68,
    pierce: false,
    color: '#F87171',
    glowColor: '#DC2626',
    range: 400,
  },
  M: {
    id: 'M',
    code: 'M',
    name: 'Súng Máy Hạng Nặng',
    subtitle: 'Liên thanh bão đạn · Tốc độ cực đại',
    description: 'Xả đạn siêu tốc kèm 2 nòng ở cấp 50+, nghiền nát mục tiêu liên tục.',
    unlockCost: 220,
    baseDamage: 14,
    fireInterval: 0.082,
    bulletSpeed: 680,
    projectileCount: (lv) => (lv >= 50 ? 2 : 1),
    spreadAngle: 0.12,
    pierce: false,
    color: '#FBBF24',
    glowColor: '#EA580C',
    range: 480,
  },
  L: {
    id: 'L',
    code: 'L',
    name: 'Pháo Tia Laser',
    subtitle: 'Xuyên giáp toàn tuyến · Diệt Boss',
    description: 'Luồng tia năng lượng xuyên qua cả đàn quái và giáp dày, mở khoá 2–3 tia ở cấp cao.',
    unlockCost: 380,
    baseDamage: 40,
    fireInterval: 0.34,
    bulletSpeed: 880,
    projectileCount: (lv) => (lv >= 85 ? 3 : lv >= 35 ? 2 : 1),
    spreadAngle: 0.07,
    pierce: true,
    color: '#38BDF8',
    glowColor: '#0284C7',
    range: 640,
  },
};

export const WEAPON_ORDER: WeaponId[] = ['R', 'S', 'M', 'L'];

export const MEDKIT_COST = 40;
export const GRENADE_COST = 30;

export const NPCS: NpcDef[] = [
  {
    id: 'commander',
    name: 'Chỉ Huy Trần',
    roleTitle: 'Trạm Chỉ Huy Địa Cầu',
    role: 'commander',
    portrait: ASSETS.portraitCommander,
    tileX: -3,
    tileY: -3,
    accentColor: '#DC2626',
    greeting:
      'Thế giới bên ngoài vô cùng rộng lớn! Càng đi xa Căn Cứ Địa Cầu, quái vật càng mạnh đến tận Cấp 100 ở 4 Rìa Địa Cầu. Hãy cày cấp, nhặt đồ tự động và nâng cấp toàn bộ trang bị lên Cấp 100!',
  },
  {
    id: 'weaponsmith',
    name: 'Thợ Rèn Minh',
    roleTitle: 'Xưởng Nâng Cấp Lv.100',
    role: 'weaponsmith',
    portrait: ASSETS.portraitWeaponsmith,
    tileX: 4,
    tileY: -2,
    accentColor: '#F59E0B',
    greeting:
      'Anh có thể nâng cấp Súng, Quần Áo Phòng Thủ, Drone và Chó Robot lên tận Cấp 100 tại đây — hoặc nhấn phím C bất cứ lúc nào trên chiến trường!',
  },
  {
    id: 'medic',
    name: 'Quân Y Lan',
    roleTitle: 'Trạm Quân Y Căn Cứ',
    role: 'medic',
    portrait: ASSETS.portraitMedic,
    tileX: -5,
    tileY: 3,
    accentColor: '#10B981',
    greeting:
      'Về Căn Cứ là máu tự hồi đầy ngay. Cần thêm Túi Cứu Thương hay Lựu Đạn trước khi tiến ra Rìa Bản Đồ cứ ghé tôi nhé!',
  },
];

// --- SCALING MATH (Lv. 1 -> Lv. 100) ---

/** Enemy zone level from distance in tiles from Base (0,0) */
export function computeZoneLevel(distTiles: number): number {
  if (distTiles <= 38) return 1;
  const normalized = Math.max(0, Math.min(1, (distTiles - 38) / (WORLD_RADIUS_TILES - 120)));
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(1 + Math.pow(normalized, 0.94) * 99)));
}

/** Enemy stat multiplier at level 1..100: exponential so Rim Lv.100 genuinely demands Lv.100 full gear */
export function enemyHpMultiplier(level: number): number {
  return Math.pow(1.072, level - 1) * (1 + (level - 1) * 0.14);
}

export function enemyDamageMultiplier(level: number): number {
  return Math.pow(1.055, level - 1) * (1 + (level - 1) * 0.08);
}

export function xpRequiredForLevel(level: number): number {
  if (level >= MAX_LEVEL) return 999999999;
  return Math.floor(85 * Math.pow(1.075, level - 1) + level * 45);
}

export function weaponDamageAtLevel(id: WeaponId, lv: number): number {
  const def = WEAPONS[id];
  return Math.round(def.baseDamage * Math.pow(1.064, lv - 1) * (1 + (lv - 1) * 0.12));
}

export function weaponFireIntervalAtLevel(id: WeaponId, lv: number): number {
  const def = WEAPONS[id];
  const speedBonus = Math.min(0.45, (lv - 1) * 0.0045);
  return Math.max(0.048, def.fireInterval * (1 - speedBonus));
}

export function upgradeCostForLevel(currentLevel: number, baseCost = 35): number {
  if (currentLevel >= MAX_LEVEL) return 0;
  return Math.round(baseCost * Math.pow(1.058, currentLevel - 1) + currentLevel * 12);
}

export function companionDamageAtLevel(kind: 'drone' | 'dog', lv: number): number {
  const base = kind === 'drone' ? 12 : 14;
  return Math.round(base * Math.pow(1.066, lv - 1) * (1 + (lv - 1) * 0.14));
}

export function pouchUpgradeCost(level: number): number {
  return Math.round(60 * Math.pow(1.22, level - 1));
}

export function computeMaxMedkits(pouchLevel: number): number {
  return 3 + (pouchLevel - 1);
}

export function computeMaxGrenades(pouchLevel: number): number {
  return 4 + (pouchLevel - 1) * 2;
}

/** Generate a randomized piece of clothing/armor gear for a given level & slot */
export function generateGearDrop(
  zoneLevel: number,
  forcedSlot?: GearSlot,
  forcedRarity?: GearRarity,
  luckBonus = 0
): GearItem {
  const slot = forcedSlot ?? GEAR_SLOTS[Math.floor(Math.random() * GEAR_SLOTS.length)];
  const itemLevel = Math.max(1, Math.min(MAX_LEVEL, zoneLevel + Math.floor(Math.random() * 3) - 1));

  let rarity: GearRarity = forcedRarity ?? 'common';
  if (!forcedRarity) {
    const roll = Math.random() * 100 + luckBonus + itemLevel * 0.28;
    if (roll > 112) rarity = 'mythic';
    else if (roll > 94) rarity = 'legendary';
    else if (roll > 74) rarity = 'epic';
    else if (roll > 46) rarity = 'rare';
    else rarity = 'common';
  }

  const rConf = RARITY_CONFIG[rarity];
  const levelCurve = Math.pow(1.062, itemLevel - 1) * (1 + (itemLevel - 1) * 0.12);

  // Slot stat specialization
  const slotDefWeight = slot === 'jacket' ? 1.45 : slot === 'pants' ? 1.15 : slot === 'helmet' ? 1.05 : 0.9;
  const slotHpWeight = slot === 'jacket' ? 1.4 : slot === 'helmet' ? 1.1 : slot === 'pants' ? 1.0 : 0.85;
  const variance = 0.92 + Math.random() * 0.16;

  const def = Math.max(2, Math.round(6 * levelCurve * rConf.mult * slotDefWeight * variance));
  const hpBonus = Math.max(8, Math.round(18 * levelCurve * rConf.mult * slotHpWeight * variance));
  const speedBonus =
    slot === 'boots'
      ? Math.min(30, Math.round((3 + itemLevel * 0.15) * (0.7 + rConf.mult * 0.3)))
      : slot === 'pants'
      ? Math.min(14, Math.round((1 + itemLevel * 0.06) * (0.7 + rConf.mult * 0.25)))
      : 0;

  const powerScore = Math.round(def * 3.2 + hpBonus * 0.65 + speedBonus * 12);
  const prefixes = GEAR_NAME_PREFIXES[rarity];
  const prefix = prefixes[(itemLevel + slot.length) % prefixes.length];
  const name = `${GEAR_SLOT_BASE_NAMES[slot]} ${prefix}`;

  return {
    id: `gear_${slot}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    slot,
    name,
    rarity,
    itemLevel,
    def,
    hpBonus,
    speedBonus,
    powerScore,
  };
}

export function computeEffectiveGearStats(
  item: GearItem,
  upgradeLevel: number
): { def: number; hp: number; speed: number; power: number } {
  const upgMult = Math.pow(1.032, upgradeLevel - 1) * (1 + (upgradeLevel - 1) * 0.05);
  const def = Math.round(item.def * upgMult);
  const hp = Math.round(item.hpBonus * upgMult);
  const speed = item.speedBonus;
  const power = Math.round(def * 3.2 + hp * 0.65 + speed * 12);
  return { def, hp, speed, power };
}

export function computeTotalDefenseAndHp(
  level: number,
  attributes: PlayerAttributes,
  gear: Record<GearSlot, GearItem>,
  gearUpgradeLevels: Record<GearSlot, number>
): { maxHp: number; totalDef: number; speedBonusPct: number } {
  let gearDef = 0;
  let gearHp = 0;
  let speedBonusPct = 0;
  for (const slot of GEAR_SLOTS) {
    const eff = computeEffectiveGearStats(gear[slot], gearUpgradeLevels[slot] ?? 1);
    gearDef += eff.def;
    gearHp += eff.hp;
    speedBonusPct += eff.speed;
  }
  const baseHp = Math.round(120 * Math.pow(1.046, level - 1) + (level - 1) * 28 + attributes.vitality * 32 * Math.pow(1.03, level - 1));
  const baseDef = Math.round(level * 4 + attributes.vitality * 3);
  return {
    maxHp: baseHp + gearHp,
    totalDef: baseDef + gearDef,
    speedBonusPct: Math.min(48, speedBonusPct),
  };
}

/** Diminishing-returns defense mitigation relative to incoming attacker level */
export function computeDamageReduction(totalDef: number, attackerLevel: number): number {
  const levelArmorCurve = 80 * Math.pow(1.058, attackerLevel - 1);
  return Math.min(0.86, totalDef / (totalDef + levelArmorCurve));
}

export function computeSalvageValue(item: GearItem): number {
  const rConf = RARITY_CONFIG[item.rarity];
  return Math.max(12, Math.round(14 * Math.pow(1.052, item.itemLevel - 1) * rConf.mult));
}

export function createStarterGear(): Record<GearSlot, GearItem> {
  return {
    helmet: generateGearDrop(1, 'helmet', 'common'),
    jacket: generateGearDrop(1, 'jacket', 'common'),
    pants: generateGearDrop(1, 'pants', 'common'),
    boots: generateGearDrop(1, 'boots', 'common'),
  };
}

export function createNewSaveState(): SavedGameState {
  return {
    version: 2,
    savedAt: Date.now(),
    playerX: 0,
    playerY: 32,
    hp: 180,
    level: 1,
    xp: 0,
    skillPoints: 0,
    scrap: 80,
    medkits: 3,
    grenades: 4,
    activeWeapon: 'R',
    unlockedWeapons: ['R'],
    weaponLevels: { R: 1, S: 1, M: 1, L: 1 },
    gear: createStarterGear(),
    gearUpgradeLevels: { helmet: 1, jacket: 1, pants: 1, boots: 1 },
    droneLevel: 1,
    dogLevel: 1,
    pouchLevel: 1,
    attributes: {
      vitality: 0,
      firepower: 0,
      agility: 0,
      crit: 0,
    },
    discoveredLandmarks: ['lm_base'],
    defeatedRimBosses: [],
    totalKills: 0,
    totalLootCollected: 0,
    maxDistanceTiles: 0,
    playTimeSec: 0,
  };
}

export function loadSavedGame(): SavedGameState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedGameState;
    if (!parsed || parsed.version !== 2 || !parsed.gear || typeof parsed.droneLevel !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function persistSavedGame(state: SavedGameState): void {
  try {
    localStorage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({ ...state, savedAt: Date.now() })
    );
  } catch {
    // Ignore quota errors
  }
}

export function clearSavedGame(): void {
  try {
    localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
