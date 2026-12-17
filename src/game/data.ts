import {
  AchievementDef,
  AchievementId,
  BiomeId,
  EarthLandmark,
  GearItem,
  GearRarity,
  GearSetDef,
  GearSetId,
  GearSlot,
  NpcDef,
  PerkDef,
  PerkId,
  PlayerAttributes,
  SavedGameState,
  WeaponDef,
  WeaponEvolutionDef,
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
export const DIFFICULTY_STORAGE_KEY = 'red_falcon_difficulty_v2';

export const TILE_SIZE = 32;
export const WORLD_RADIUS_TILES = 1500; // 3000 x 3000 tiles (~96,000 x 96,000 px!)
export const MAX_LEVEL = 100;
export const MAX_POUCH_LEVEL = 20;
export const MAX_DIFFICULTY = 100;

/** Previous Difficulty 70/100 values promoted to the new Difficulty 0 (baseline) */
const BASELINE_PLAYER_BONUS = 0.3;
const BASELINE_PLAYER_POWER = 0.51;
const BASELINE_RESOURCE_GAIN = 0.475;
const BASELINE_MONSTER_HP = 1.7;
const BASELINE_MONSTER_DAMAGE = 1.7;
const BASELINE_MONSTER_SPEED = 1.175;
const BASELINE_MONSTER_FIRE_RATE = 1.21;

export interface DifficultyModifiers {
  level: number; // 0..100
  playerBoostPoints: number; // 100 -> 0 (giảm 1 điểm mỗi +1 độ khó)
  monsterPowerPoints: number; // 100 -> 200 (tăng 1 điểm mỗi +1 độ khó)
  /** Effective multiplier for Perks, Sets, Achievements, Skill Attributes, Luck (0.30 at D=0 -> 0.00 at D=100) */
  playerBonusRatio: number;
  /** Effective multiplier for Weapon, Companion, Grenade, Airstrike, Gear DEF/HP (0.51 at D=0 -> 0.16 at D=100) */
  playerPowerMult: number;
  /** Effective multiplier for XP & Scrap gain (0.475 at D=0 -> 0.15 at D=100) */
  resourceGainMult: number;
  /** Effective Monster HP multiplier (1.70x at D=0 -> 3.40x at D=100) */
  monsterHpMult: number;
  /** Effective Monster Damage multiplier (1.70x at D=0 -> 3.40x at D=100) */
  monsterDamageMult: number;
  /** Effective Monster speed multiplier (1.175x at D=0 -> 1.469x at D=100) */
  monsterSpeedMult: number;
  /** Effective Monster fire-rate multiplier (1.21x at D=0 -> 1.573x at D=100) */
  monsterFireRateMult: number;
  /** Relative display metrics normalized to Difficulty 0 = 100% / 1.00x */
  relativeBonusRatio: number;
  relativePowerRatio: number;
  relativeResourceRatio: number;
  relativeMonsterMult: number;
  relativeMonsterSpeedMult: number;
  relativeMonsterFireRateMult: number;
}

export function clampDifficulty(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(MAX_DIFFICULTY, Math.round(val)));
}

export function computeDifficultyModifiers(difficulty: number): DifficultyModifiers {
  const level = clampDifficulty(difficulty);
  const playerBoostPoints = 100 - level;
  const monsterPowerPoints = 100 + level;

  const relativeBonusRatio = playerBoostPoints / 100; // 1.00 -> 0.00 (-1%/pt)
  const relativePowerRatio = 0.31 + 0.69 * relativeBonusRatio; // 1.00 -> 0.31
  const relativeResourceRatio = 0.32 + 0.68 * relativeBonusRatio; // 1.00 -> 0.32
  const relativeMonsterMult = monsterPowerPoints / 100; // 1.00x -> 2.00x (+1%/pt)
  const relativeMonsterSpeedMult = 1 + level * 0.0025; // 1.00x -> 1.25x
  const relativeMonsterFireRateMult = 1 + level * 0.003; // 1.00x -> 1.30x

  return {
    level,
    playerBoostPoints,
    monsterPowerPoints,
    playerBonusRatio: BASELINE_PLAYER_BONUS * relativeBonusRatio,
    playerPowerMult: BASELINE_PLAYER_POWER * relativePowerRatio,
    resourceGainMult: BASELINE_RESOURCE_GAIN * relativeResourceRatio,
    monsterHpMult: BASELINE_MONSTER_HP * relativeMonsterMult,
    monsterDamageMult: BASELINE_MONSTER_DAMAGE * relativeMonsterMult,
    monsterSpeedMult: BASELINE_MONSTER_SPEED * relativeMonsterSpeedMult,
    monsterFireRateMult: BASELINE_MONSTER_FIRE_RATE * relativeMonsterFireRateMult,
    relativeBonusRatio,
    relativePowerRatio,
    relativeResourceRatio,
    relativeMonsterMult,
    relativeMonsterSpeedMult,
    relativeMonsterFireRateMult,
  };
}

export function getDifficultyTier(difficulty: number): { label: string; color: string } {
  const d = clampDifficulty(difficulty);
  if (d === 0) return { label: 'Cơ Bản', color: '#34D399' };
  if (d < 25) return { label: 'Thử Thách', color: '#38BDF8' };
  if (d < 50) return { label: 'Khắc Nghiệt', color: '#FBBF24' };
  if (d < 75) return { label: 'Ác Mộng', color: '#FB923C' };
  if (d < 100) return { label: 'Địa Ngục', color: '#F87171' };
  return { label: 'Tận Thế 100', color: '#EF4444' };
}

export function loadStoredDifficulty(): number {
  try {
    const raw = localStorage.getItem(DIFFICULTY_STORAGE_KEY);
    if (raw === null) return 0;
    return clampDifficulty(Number(raw));
  } catch {
    return 0;
  }
}

export function persistDifficulty(level: number): void {
  try {
    localStorage.setItem(DIFFICULTY_STORAGE_KEY, String(clampDifficulty(level)));
  } catch {
    // Ignore storage errors
  }
}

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

export const GEAR_SETS: Record<GearSetId, GearSetDef> = {
  jungle: {
    id: 'jungle',
    name: 'Đặc Nhiệm Rừng Rậm',
    color: '#4ADE80',
    regionHint: 'Amazon · Sông Hồng · Châu Âu · Phú Sĩ',
    bonus2Label: '+12% Tốc chạy & hồi Thể lực nhanh +35%',
    bonus4Label: 'Tự hồi 3% HP mỗi 3 giây khi chiến đấu',
  },
  desert: {
    id: 'desert',
    name: 'Bão Cát Sahara',
    color: '#FBBF24',
    regionHint: 'Sahara · Grand Canyon · Kilimanjaro',
    bonus2Label: '+12% Tỉ lệ Chí Mạng & +25% Sát thương Bạo Kích',
    bonus4Label: 'Lộn né thả mìn lửa nổ 450% sát thương quanh vị trí cũ',
  },
  arctic: {
    id: 'arctic',
    name: 'Giáp Băng Siberia',
    color: '#38BDF8',
    regionHint: 'Siberia · Himalaya · Bắc Cực · Nam Cực',
    bonus2Label: '+22% Phòng Thủ tổng',
    bonus4Label: 'Khiên Năng Lượng 25% HP tối đa (tự nạp lại sau 8s)',
  },
  volcanic: {
    id: 'volcanic',
    name: 'Lõi Núi Lửa Andes',
    color: '#F97316',
    regionHint: 'Vành Đai Lửa Andes · Vành Đai Tận Thế',
    bonus2Label: '+20% Sát thương Vũ Khí & Lựu Đạn',
    bonus4Label: 'Hào quang Dung Nham đốt cháy mọi quái ở gần mỗi giây',
  },
  cyber: {
    id: 'cyber',
    name: 'Vệ Binh Đô Thị Tokyo',
    color: '#C084FC',
    regionHint: 'Đô Thị Tokyo · Mariana · Hòm Tiếp Tế',
    bonus2Label: '+28% Sát thương Drone & Chó Robot K9',
    bonus4Label: 'Tích thanh Quá Tải (Overdrive) nhanh gấp đôi (+100%)',
  },
};

export const GEAR_SET_ORDER: GearSetId[] = ['jungle', 'desert', 'arctic', 'volcanic', 'cyber'];

export function biomeToGearSet(biome: BiomeId): GearSetId {
  switch (biome) {
    case 'AMAZON':
    case 'RED_RIVER':
    case 'EUROPE_PLAINS':
    case 'SAKURA_VALLEY':
      return 'jungle';
    case 'SAHARA':
    case 'GRAND_CANYON':
    case 'SAVANNAH':
      return 'desert';
    case 'SIBERIA':
    case 'HIMALAYA':
    case 'ARCTIC_RIM':
    case 'ANTARCTICA_RIM':
      return 'arctic';
    case 'ANDES_VOLCANO':
    case 'PACIFIC_RIM':
      return 'volcanic';
    case 'TOKYO_RUINS':
    case 'MARIANA_RIM':
    case 'BASE':
    default:
      return 'cyber';
  }
}

export const PERKS: Record<PerkId, PerkDef> = {
  vampiric: {
    id: 'vampiric',
    name: 'Hút Máu Chiến Thuật',
    shortDesc: 'Hồi máu ngay mỗi khi hạ gục quái',
    detailAtLevel: (lv) => `Hồi ${(2 + lv * 1.5).toFixed(1)}% HP tối đa mỗi khi diệt quái`,
    maxLevel: 5,
    accentColor: '#F43F5E',
  },
  chain_lightning: {
    id: 'chain_lightning',
    name: 'Sét Lan Cao Thế',
    shortDesc: 'Đạn phóng tia sét giật lan sang nhiều quái',
    detailAtLevel: (lv) => `${16 + lv * 10}% kích hoạt sét lan ${2 + Math.floor(lv / 2)} mục tiêu (65% ST)`,
    maxLevel: 5,
    accentColor: '#38BDF8',
    synergyWeapon: 'M',
  },
  cluster_grenade: {
    id: 'cluster_grenade',
    name: 'Lựu Đạn Phân Mảnh',
    shortDesc: 'Lựu đạn nổ tung thêm bom chùm xung quanh',
    detailAtLevel: (lv) => `Mỗi quả lựu đạn tách thêm ${1 + lv} bom con (55% ST nổ)`,
    maxLevel: 5,
    accentColor: '#FB923C',
    synergyWeapon: 'S',
  },
  ricochet: {
    id: 'ricochet',
    name: 'Đạn Nảy Phản Xạ',
    shortDesc: 'Đạn tự nảy sang quái lân cận khi trúng mục tiêu',
    detailAtLevel: (lv) => `Đạn súng nảy sang ${1 + Math.floor(lv / 2)} quái gần đó (75% ST)`,
    maxLevel: 5,
    accentColor: '#FDE047',
    synergyWeapon: 'R',
  },
  cryo_rounds: {
    id: 'cryo_rounds',
    name: 'Đạn Băng Giá',
    shortDesc: 'Làm chậm tốc độ quái & tăng sát thương lên quái bị lạnh',
    detailAtLevel: (lv) => `Làm chậm quái ${24 + lv * 8}% trong 2.5s (+${lv * 6}% sát thương)`,
    maxLevel: 5,
    accentColor: '#7DD3FC',
    synergyWeapon: 'L',
  },
  rapid_reload: {
    id: 'rapid_reload',
    name: 'Nòng Làm Mát Siêu Tốc',
    shortDesc: 'Tăng tốc độ xả đạn cho nhân vật & đồng đội',
    detailAtLevel: (lv) => `+${lv * 9}% tốc độ bắn cho Súng, Drone và Chó K9`,
    maxLevel: 5,
    accentColor: '#FBBF24',
  },
  drone_overclock: {
    id: 'drone_overclock',
    name: 'Ép Xung Đồng Đội',
    shortDesc: 'Tăng mạnh hoả lực & giảm hồi chiêu của Drone + K9',
    detailAtLevel: (lv) => `+${lv * 18}% sát thương Drone/K9 & giảm ${lv * 8}% hồi chiêu kỹ năng`,
    maxLevel: 5,
    accentColor: '#A78BFA',
  },
  lucky_scavenger: {
    id: 'lucky_scavenger',
    name: 'Nam Châm Kho Báu',
    shortDesc: 'Tăng lượng Scrap, XP và tỉ lệ rơi đồ quý hiếm',
    detailAtLevel: (lv) => `+${lv * 16}% Scrap/XP & +${lv * 6} Điểm May Mắn rơi đồ`,
    maxLevel: 5,
    accentColor: '#34D399',
  },
};

export const PERK_ORDER: PerkId[] = [
  'vampiric',
  'chain_lightning',
  'cluster_grenade',
  'ricochet',
  'cryo_rounds',
  'rapid_reload',
  'drone_overclock',
  'lucky_scavenger',
];

export const WEAPON_EVOLUTIONS: Record<WeaponId, WeaponEvolutionDef> = {
  R: {
    weaponId: 'R',
    evolvedName: 'M41-NOVA SIÊU PHẢN XẠ',
    requiredPerk: 'ricochet',
    requiredWeaponLevel: 10,
    requiredPerkLevel: 2,
    description: 'Tiến hoá từ Súng R + Đạn Nảy: +40% sát thương, +1 nòng xuyên giáp & đạn luôn nảy!',
    color: '#FDE047',
  },
  S: {
    weaponId: 'S',
    evolvedName: 'HOẢ LONG PHÁO SPREAD',
    requiredPerk: 'cluster_grenade',
    requiredWeaponLevel: 10,
    requiredPerkLevel: 2,
    description: 'Tiến hoá từ Súng S + Lựu Đạn Chùm: +35% sát thương, mỗi viên đạn nổ lửa AoE!',
    color: '#F97316',
  },
  M: {
    weaponId: 'M',
    evolvedName: 'BÃO SÉT GATLING OMEGA',
    requiredPerk: 'chain_lightning',
    requiredWeaponLevel: 10,
    requiredPerkLevel: 2,
    description: 'Tiến hoá từ Súng M + Sét Lan: +35% sát thương, tốc độ cực đại & kích sét liên tục!',
    color: '#38BDF8',
  },
  L: {
    weaponId: 'L',
    evolvedName: 'PHÁO CỰC QUANG TUYỆT ĐỐI',
    requiredPerk: 'cryo_rounds',
    requiredWeaponLevel: 10,
    requiredPerkLevel: 2,
    description: 'Tiến hoá từ Súng L + Đạn Băng: +45% sát thương, tia Laser rộng xuyên băng toàn tuyến!',
    color: '#7DD3FC',
  },
};

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'kills_50',
    name: 'Thợ Săn Mở Màn',
    description: 'Tiêu diệt tổng cộng 50 quái vật trên Địa Cầu',
    target: 50,
    rewardLabel: '+6% Sát thương vĩnh viễn',
    bonusType: 'damage',
    bonusPct: 6,
  },
  {
    id: 'kills_300',
    name: 'Cơn Bão Đạn Thép',
    description: 'Tiêu diệt tổng cộng 300 quái vật',
    target: 300,
    rewardLabel: '+10% Tốc độ bắn vĩnh viễn',
    bonusType: 'fireRate',
    bonusPct: 10,
  },
  {
    id: 'loot_100',
    name: 'Vua Nhặt Kho Báu',
    description: 'Thu thập 100 vật phẩm & trang bị',
    target: 100,
    rewardLabel: '+15% Scrap & XP vĩnh viễn',
    bonusType: 'loot',
    bonusPct: 15,
  },
  {
    id: 'landmarks_6',
    name: 'Nhà Thám Hiểm Châu Lục',
    description: 'Khám phá ít nhất 6 địa danh Trái Đất',
    target: 6,
    rewardLabel: '+10% Tốc độ chạy vĩnh viễn',
    bonusType: 'speed',
    bonusPct: 10,
  },
  {
    id: 'arena_wave_5',
    name: 'Chiến Binh Đấu Trường',
    description: 'Vượt qua Đợt 5 trong Đấu Trường Sinh Tồn Vô Tận',
    target: 5,
    rewardLabel: '+12% Sát thương vĩnh viễn',
    bonusType: 'damage',
    bonusPct: 12,
  },
  {
    id: 'level_50',
    name: 'Đặc Nhiệm Tinh Nhuệ',
    description: 'Đạt nhân vật Cấp 50',
    target: 50,
    rewardLabel: '+15% HP tối đa vĩnh viễn',
    bonusType: 'hp',
    bonusPct: 15,
  },
  {
    id: 'landmarks_all',
    name: 'Chinh Phục 17 Kỳ Quan',
    description: 'Khám phá toàn bộ 17/17 địa danh Địa Cầu',
    target: 17,
    rewardLabel: '+18% Phòng Thủ vĩnh viễn',
    bonusType: 'defense',
    bonusPct: 18,
  },
  {
    id: 'level_100',
    name: 'Huyền Thoại Cấp 100',
    description: 'Đạt cấp tối đa Lv.100',
    target: 100,
    rewardLabel: '+18% Tất cả chỉ số vĩnh viễn',
    bonusType: 'all',
    bonusPct: 18,
  },
  {
    id: 'rim_all',
    name: 'Chúa Tể Toàn Địa Cầu',
    description: 'Hạ gục cả 4/4 Boss Rìa Bản Đồ Lv.100',
    target: 4,
    rewardLabel: '+25% Tất cả chỉ số vĩnh viễn',
    bonusType: 'all',
    bonusPct: 25,
  },
];

export function computeAchievementBonuses(claimed: AchievementId[]): {
  damagePct: number;
  fireRatePct: number;
  speedPct: number;
  defensePct: number;
  lootPct: number;
  hpPct: number;
} {
  const res = { damagePct: 0, fireRatePct: 0, speedPct: 0, defensePct: 0, lootPct: 0, hpPct: 0 };
  const set = new Set(claimed);
  for (const a of ACHIEVEMENTS) {
    if (!set.has(a.id)) continue;
    if (a.bonusType === 'all') {
      res.damagePct += a.bonusPct;
      res.defensePct += a.bonusPct;
      res.hpPct += a.bonusPct;
      res.lootPct += Math.round(a.bonusPct * 0.5);
    } else if (a.bonusType === 'damage') res.damagePct += a.bonusPct;
    else if (a.bonusType === 'fireRate') res.fireRatePct += a.bonusPct;
    else if (a.bonusType === 'speed') res.speedPct += a.bonusPct;
    else if (a.bonusType === 'defense') res.defensePct += a.bonusPct;
    else if (a.bonusType === 'loot') res.lootPct += a.bonusPct;
    else if (a.bonusType === 'hp') res.hpPct += a.bonusPct;
  }
  return res;
}

export function computeCompanionTier(level: number): number {
  if (level >= 100) return 5;
  if (level >= 75) return 4;
  if (level >= 50) return 3;
  if (level >= 25) return 2;
  return 1;
}

export const COMPANION_TIER_LABELS: Record<number, { name: string; color: string }> = {
  1: { name: 'Mk.I Cơ Bản', color: '#94A3B8' },
  2: { name: 'Mk.II Xung Kích', color: '#38BDF8' },
  3: { name: 'Mk.III Chiến Giáp', color: '#C084FC' },
  4: { name: 'Mk.IV Huyền Thoại', color: '#FBBF24' },
  5: { name: 'Mk.V Omega Lv.100', color: '#F87171' },
};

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
    roleTitle: 'Trạm Chỉ Huy & Đấu Trường',
    role: 'commander',
    portrait: ASSETS.portraitCommander,
    tileX: -3,
    tileY: -3,
    accentColor: '#DC2626',
    greeting:
      'Thế giới bên ngoài vô cùng rộng lớn! Hãy săn Hòm Tiếp Tế, hoàn thiện Bộ Trang Bị theo từng vùng đất, kích hoạt Tiến Hoá Siêu Vũ Khí và thử sức tại Đấu Trường Sinh Tồn Vô Tận!',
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
      'Anh có thể nâng cấp Súng, Quần Áo Phòng Thủ, Drone và Chó Robot lên tận Cấp 100 tại đây — Drone và Chó K9 sẽ tiến hoá ngoại hình & mở chiêu riêng ở mốc Lv.25 / 50 / 75 / 100!',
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
      'Về Căn Cứ là máu tự hồi đầy ngay. Cần thêm Túi Cứu Thương hay Lựu Đạn trước khi tiến ra Rìa Bản Đồ hay Đấu Trường Vô Tận cứ ghé tôi nhé!',
  },
];

// --- SCALING MATH (Lv. 1 -> Lv. 100) ---

export function computeZoneLevel(distTiles: number): number {
  if (distTiles <= 38) return 1;
  const normalized = Math.max(0, Math.min(1, (distTiles - 38) / (WORLD_RADIUS_TILES - 120)));
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(1 + Math.pow(normalized, 0.94) * 99)));
}

export function enemyHpMultiplier(level: number, difficulty = 0): number {
  const dm = computeDifficultyModifiers(difficulty);
  return Math.pow(1.072, level - 1) * (1 + (level - 1) * 0.14) * dm.monsterHpMult;
}

export function enemyDamageMultiplier(level: number, difficulty = 0): number {
  const dm = computeDifficultyModifiers(difficulty);
  return Math.pow(1.055, level - 1) * (1 + (level - 1) * 0.08) * dm.monsterDamageMult;
}

export function xpRequiredForLevel(level: number): number {
  if (level >= MAX_LEVEL) return 999999999;
  return Math.floor(85 * Math.pow(1.075, level - 1) + level * 45);
}

export function weaponDamageAtLevel(id: WeaponId, lv: number, difficulty = 0): number {
  const def = WEAPONS[id];
  const dm = computeDifficultyModifiers(difficulty);
  return Math.max(
    1,
    Math.round(def.baseDamage * Math.pow(1.064, lv - 1) * (1 + (lv - 1) * 0.12) * dm.playerPowerMult)
  );
}

export function weaponFireIntervalAtLevel(id: WeaponId, lv: number, difficulty = 0): number {
  const def = WEAPONS[id];
  const dm = computeDifficultyModifiers(difficulty);
  const speedBonus = Math.min(0.45, (lv - 1) * 0.0045) * dm.playerBonusRatio;
  return Math.max(0.048, def.fireInterval * (1 - speedBonus));
}

export function upgradeCostForLevel(currentLevel: number, baseCost = 35): number {
  if (currentLevel >= MAX_LEVEL) return 0;
  return Math.round(baseCost * Math.pow(1.058, currentLevel - 1) + currentLevel * 12);
}

export function companionDamageAtLevel(kind: 'drone' | 'dog', lv: number, difficulty = 0): number {
  const base = kind === 'drone' ? 12 : 14;
  const dm = computeDifficultyModifiers(difficulty);
  return Math.max(
    1,
    Math.round(base * Math.pow(1.066, lv - 1) * (1 + (lv - 1) * 0.14) * dm.playerPowerMult)
  );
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

export function computeActiveSetCounts(
  gear: Record<GearSlot, GearItem>
): Partial<Record<GearSetId, number>> {
  const counts: Partial<Record<GearSetId, number>> = {};
  for (const slot of GEAR_SLOTS) {
    const sid = gear[slot]?.setId ?? 'jungle';
    counts[sid] = (counts[sid] ?? 0) + 1;
  }
  return counts;
}

/** Generate a randomized piece of clothing/armor gear for a given level, slot, & biome set */
export function generateGearDrop(
  zoneLevel: number,
  forcedSlot?: GearSlot,
  forcedRarity?: GearRarity,
  luckBonus = 0,
  biome: BiomeId = 'AMAZON',
  forcedSetId?: GearSetId
): GearItem {
  const slot = forcedSlot ?? GEAR_SLOTS[Math.floor(Math.random() * GEAR_SLOTS.length)];
  const itemLevel = Math.max(1, Math.min(MAX_LEVEL, zoneLevel + Math.floor(Math.random() * 3) - 1));
  const setId = forcedSetId ?? biomeToGearSet(biome);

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
  const setTag =
    setId === 'jungle'
      ? 'Amazon'
      : setId === 'desert'
      ? 'Sahara'
      : setId === 'arctic'
      ? 'Siberia'
      : setId === 'volcanic'
      ? 'Andes'
      : 'Tokyo';
  const name = `${GEAR_SLOT_BASE_NAMES[slot]} ${prefix} ${setTag}`;

  return {
    id: `gear_${slot}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    slot,
    name,
    rarity,
    setId,
    itemLevel,
    def,
    hpBonus,
    speedBonus,
    powerScore,
  };
}

export function computeEffectiveGearStats(
  item: GearItem,
  upgradeLevel: number,
  difficulty = 0
): { def: number; hp: number; speed: number; power: number } {
  const dm = computeDifficultyModifiers(difficulty);
  const upgMult = Math.pow(1.032, upgradeLevel - 1) * (1 + (upgradeLevel - 1) * 0.05);
  const def = Math.max(1, Math.round(item.def * upgMult * dm.playerPowerMult));
  const hp = Math.max(2, Math.round(item.hpBonus * upgMult * dm.playerPowerMult));
  const speed = Math.round(item.speedBonus * dm.playerBonusRatio);
  const power = Math.round(def * 3.2 + hp * 0.65 + speed * 12);
  return { def, hp, speed, power };
}

export function computeTotalDefenseAndHp(
  level: number,
  attributes: PlayerAttributes,
  gear: Record<GearSlot, GearItem>,
  gearUpgradeLevels: Record<GearSlot, number>,
  claimedAchievements: AchievementId[] = [],
  difficulty = 0
): { maxHp: number; totalDef: number; speedBonusPct: number } {
  const dm = computeDifficultyModifiers(difficulty);
  let gearDef = 0;
  let gearHp = 0;
  let speedBonusPct = 0;
  for (const slot of GEAR_SLOTS) {
    const eff = computeEffectiveGearStats(gear[slot], gearUpgradeLevels[slot] ?? 1, difficulty);
    gearDef += eff.def;
    gearHp += eff.hp;
    speedBonusPct += eff.speed;
  }

  const sets = computeActiveSetCounts(gear);
  const ach = computeAchievementBonuses(claimedAchievements);

  const vitEffective = attributes.vitality * dm.playerBonusRatio;
  const baseHp = Math.round(
    (120 * Math.pow(1.046, level - 1) + (level - 1) * 28) * dm.playerPowerMult +
      vitEffective * 32 * Math.pow(1.03, level - 1)
  );
  const baseDef = Math.round(level * 4 * dm.playerPowerMult + vitEffective * 3);

  const arcticDefMult = (sets.arctic ?? 0) >= 2 ? 1 + 0.22 * dm.playerBonusRatio : 1.0;
  const jungleSpeedBonus = (sets.jungle ?? 0) >= 2 ? Math.round(12 * dm.playerBonusRatio) : 0;

  const totalHp = Math.max(
    60,
    Math.round((baseHp + gearHp) * (1 + (ach.hpPct * dm.playerBonusRatio) / 100))
  );
  const totalDef = Math.max(
    1,
    Math.round((baseDef + gearDef) * arcticDefMult * (1 + (ach.defensePct * dm.playerBonusRatio) / 100))
  );

  return {
    maxHp: totalHp,
    totalDef,
    speedBonusPct: Math.min(68, speedBonusPct + jungleSpeedBonus + Math.round(ach.speedPct * dm.playerBonusRatio)),
  };
}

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
    helmet: generateGearDrop(1, 'helmet', 'common', 0, 'AMAZON', 'jungle'),
    jacket: generateGearDrop(1, 'jacket', 'common', 0, 'AMAZON', 'jungle'),
    pants: generateGearDrop(1, 'pants', 'common', 0, 'AMAZON', 'jungle'),
    boots: generateGearDrop(1, 'boots', 'common', 0, 'AMAZON', 'jungle'),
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
    perks: {},
    evolvedWeapons: [],
    claimedAchievements: [],
    bestArenaWave: 0,
    pendingPerkDrafts: 0,
    difficulty: loadStoredDifficulty(),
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
    // Seamlessly backfill setId on legacy gear items
    for (const slot of GEAR_SLOTS) {
      if (parsed.gear[slot] && !parsed.gear[slot].setId) {
        parsed.gear[slot].setId = 'jungle';
      }
    }
    parsed.perks = parsed.perks ?? {};
    parsed.evolvedWeapons = parsed.evolvedWeapons ?? [];
    parsed.claimedAchievements = parsed.claimedAchievements ?? [];
    parsed.bestArenaWave = parsed.bestArenaWave ?? 0;
    parsed.pendingPerkDrafts = parsed.pendingPerkDrafts ?? 0;
    parsed.difficulty = loadStoredDifficulty();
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
