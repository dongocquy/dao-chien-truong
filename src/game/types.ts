export type GameScreen = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER' | 'VICTORY';

export type ActiveModal = 'NONE' | 'NPC_DIALOGUE' | 'CHARACTER' | 'WORLD_MAP' | 'PERK_DRAFT';

export type BiomeId =
  | 'BASE'
  | 'AMAZON'
  | 'RED_RIVER'
  | 'EUROPE_PLAINS'
  | 'SAKURA_VALLEY'
  | 'SAHARA'
  | 'GRAND_CANYON'
  | 'SIBERIA'
  | 'SAVANNAH'
  | 'HIMALAYA'
  | 'ANDES_VOLCANO'
  | 'TOKYO_RUINS'
  | 'ARCTIC_RIM'
  | 'ANTARCTICA_RIM'
  | 'MARIANA_RIM'
  | 'PACIFIC_RIM';

export type WeaponId = 'R' | 'S' | 'M' | 'L';

export type GearSlot = 'helmet' | 'jacket' | 'pants' | 'boots';

export type GearRarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type GearSetId = 'jungle' | 'desert' | 'arctic' | 'volcanic' | 'cyber';

export type PerkId =
  | 'vampiric'
  | 'chain_lightning'
  | 'cluster_grenade'
  | 'ricochet'
  | 'cryo_rounds'
  | 'rapid_reload'
  | 'drone_overclock'
  | 'lucky_scavenger';

export type AchievementId =
  | 'kills_50'
  | 'kills_300'
  | 'landmarks_6'
  | 'landmarks_all'
  | 'loot_100'
  | 'level_50'
  | 'level_100'
  | 'rim_all'
  | 'arena_wave_5';

export interface GearItem {
  id: string;
  slot: GearSlot;
  name: string;
  rarity: GearRarity;
  setId: GearSetId;
  itemLevel: number; // 1..100
  def: number;
  hpBonus: number;
  speedBonus: number; // % bonus (0..25)
  powerScore: number;
}

export interface GearSetDef {
  id: GearSetId;
  name: string;
  color: string;
  regionHint: string;
  bonus2Label: string;
  bonus4Label: string;
}

export interface PerkDef {
  id: PerkId;
  name: string;
  shortDesc: string;
  detailAtLevel: (lv: number) => string;
  maxLevel: number;
  accentColor: string;
  synergyWeapon?: WeaponId;
}

export interface WeaponEvolutionDef {
  weaponId: WeaponId;
  evolvedName: string;
  requiredPerk: PerkId;
  requiredWeaponLevel: number;
  requiredPerkLevel: number;
  description: string;
  color: string;
}

export interface PerkDraftChoice {
  kind: 'perk' | 'evolution';
  perkId?: PerkId;
  weaponId?: WeaponId;
  title: string;
  subtitle: string;
  description: string;
  currentLevel: number;
  nextLevel: number;
  maxLevel: number;
  accentColor: string;
}

export interface AchievementDef {
  id: AchievementId;
  name: string;
  description: string;
  target: number;
  rewardLabel: string;
  bonusType: 'damage' | 'fireRate' | 'speed' | 'defense' | 'loot' | 'hp' | 'all';
  bonusPct: number;
}

export type EnemyKind =
  | 'soldier'
  | 'turret'
  | 'flamer'
  | 'sniper'
  | 'heavy_mech'
  | 'frost_golem'
  | 'magma_tank'
  | 'supply_drone'
  | 'zone_boss'
  | 'rim_overlord';

export interface PlayerAttributes {
  vitality: number;
  firepower: number;
  agility: number;
  crit: number;
}

export interface WeaponDef {
  id: WeaponId;
  code: string;
  name: string;
  subtitle: string;
  description: string;
  unlockCost: number;
  baseDamage: number;
  fireInterval: number;
  bulletSpeed: number;
  projectileCount: (level: number) => number;
  spreadAngle: number;
  pierce: boolean;
  color: string;
  glowColor: string;
  range: number;
}

export interface EarthLandmark {
  id: string;
  name: string;
  region: string;
  biome: BiomeId;
  tileX: number; // relative to center (0,0), range -1500..1500
  tileY: number;
  recommendedLevel: number;
  isRim?: boolean;
}

export interface NpcDef {
  id: string;
  name: string;
  roleTitle: string;
  role: 'commander' | 'weaponsmith' | 'medic';
  portrait: string;
  tileX: number;
  tileY: number;
  accentColor: string;
  greeting: string;
}

export interface SavedGameState {
  version: number;
  savedAt: number;
  playerX: number;
  playerY: number;
  hp: number;
  level: number;
  xp: number;
  skillPoints: number;
  scrap: number;
  medkits: number;
  grenades: number;
  activeWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  weaponLevels: Record<WeaponId, number>; // 1..100
  gear: Record<GearSlot, GearItem>;
  gearUpgradeLevels: Record<GearSlot, number>; // 1..100
  droneLevel: number; // 1..100
  dogLevel: number; // 1..100
  pouchLevel: number; // 1..20
  attributes: PlayerAttributes;
  discoveredLandmarks: string[];
  defeatedRimBosses: string[];
  totalKills: number;
  totalLootCollected: number;
  maxDistanceTiles: number;
  playTimeSec: number;
  // Extended RPG Progression (migrated safely from older v2 saves)
  perks?: Partial<Record<PerkId, number>>;
  evolvedWeapons?: WeaponId[];
  claimedAchievements?: AchievementId[];
  bestArenaWave?: number;
  pendingPerkDrafts?: number;
  difficulty?: number; // 0..100 admin difficulty
  clearedDungeons?: string[];
}

export interface ActiveBossHud {
  id: string;
  name: string;
  title: string;
  level: number;
  hp: number;
  maxHp: number;
  phase: number;
  portrait?: string;
}

export interface WorldEventHud {
  kind: 'airdrop' | 'convoy';
  label: string;
  distanceMeters: number;
  progressPct: number; // 0..100 capture progress or remaining HP
  timeLeftSec: number;
}

export interface ArenaHudState {
  active: boolean;
  wave: number;
  bestWave: number;
  enemiesRemaining: number;
  nextWaveCountdown: number;
}

export interface ActiveDungeonHud {
  id: string;
  name: string;
  theme: 'stone_cave' | 'crystal_cavern' | 'crimson_bunker' | 'frost_sanctum' | 'magma_core';
  recommendedLevel: number;
  currentRoom: number;
  totalRooms: number;
  enemiesRemaining: number;
  roomCleared: boolean;
  bossSpawned: boolean;
  cleared: boolean;
  chestAvailable: boolean;
}

export interface MinimapEntity {
  dx: number; // relative offset from player in tiles (-radarRadius..radarRadius)
  dy: number;
  kind: 'npc' | 'enemy' | 'elite' | 'boss' | 'landmark' | 'loot' | 'event' | 'dungeon';
  unlocked?: boolean;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'reward' | 'warning' | 'quest';
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  shieldHp: number;
  maxShieldHp: number;
  totalDef: number;
  damageReductionPct: number;
  stamina: number;
  maxStamina: number;
  level: number;
  maxLevel: number;
  xp: number;
  xpToNext: number;
  skillPoints: number;
  scrap: number;
  medkits: number;
  maxMedkits: number;
  grenades: number;
  maxGrenades: number;
  activeWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  weaponLevels: Record<WeaponId, number>;
  evolvedWeapons: WeaponId[];
  gear: Record<GearSlot, GearItem>;
  gearUpgradeLevels: Record<GearSlot, number>;
  activeSetCounts: Partial<Record<GearSetId, number>>;
  droneLevel: number;
  dogLevel: number;
  pouchLevel: number;
  attributes: PlayerAttributes;
  perks: Partial<Record<PerkId, number>>;
  pendingPerkDrafts: number;
  perkDraftChoices: PerkDraftChoice[] | null;
  claimedAchievements: AchievementId[];
  claimableAchievements: AchievementId[];
  overdriveCharge: number; // 0..100
  overdriveActiveTimer: number;
  comboCount: number;
  comboTimer: number;
  worldEvent: WorldEventHud | null;
  arena: ArenaHudState;
  biome: BiomeId;
  landmarkName: string;
  zoneLevel: number;
  distanceFromBase: number;
  worldRadiusTiles: number;
  playerTileX: number;
  playerTileY: number;
  activeBoss: ActiveBossHud | null;
  interactPrompt: {
    label: string;
    sublabel: string;
    kind: 'npc' | 'landmark' | 'dungeon_portal' | 'dungeon_exit' | 'dungeon_chest';
    id: string;
  } | null;
  discoveredLandmarks: string[];
  defeatedRimBosses: string[];
  clearedDungeons: string[];
  totalKills: number;
  totalLootCollected: number;
  maxDistanceTiles: number;
  playTimeSec: number;
  minimapEntities: MinimapEntity[];
  grenadeCooldown: number;
  autoGrenadeCooldown: number;
  autoGrenadeInterval: number;
  companions: {
    droneLocked: boolean;
    droneLooting: boolean;
    droneTier: number;
    dogLocked: boolean;
    dogTier: number;
    lockedTargetName: string | null;
  };
  autoFireEnabled: boolean;
  combatPower: number;
  difficulty: number; // 0..100
  dungeon: ActiveDungeonHud | null;
  tps: {
    cameraYaw: number;
    pointerLocked: boolean;
    targetLocked: boolean;
    hitMarkerAlpha: number;
    hitMarkerCrit: boolean;
    recoilSpread: number;
  };
  skillState: {
    overdriveDurationSec: number;
    dodgeActiveTimer: number;
    recentProcs: Partial<Record<PerkId | 'dodge' | 'grenade' | 'medkit' | 'overdrive', number>>;
  };
  perf: PerformanceHudStats;
}

export interface PerformanceHudStats {
  fps: number;
  frameMs: number;
  cpuLoadPct: number;
  ramUsedMb: number | null;
  ramTotalMb: number | null;
  ramLimitMb: number | null;
  deviceRamGb: number | null;
  cpuCores: number | null;
}
