export type GameScreen = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER' | 'VICTORY';

export type ActiveModal = 'NONE' | 'NPC_DIALOGUE' | 'CHARACTER' | 'WORLD_MAP';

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

export interface GearItem {
  id: string;
  slot: GearSlot;
  name: string;
  rarity: GearRarity;
  itemLevel: number; // 1..100
  def: number;
  hpBonus: number;
  speedBonus: number; // % bonus (0..25)
  powerScore: number;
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

export interface MinimapEntity {
  dx: number; // relative offset from player in tiles (-radarRadius..radarRadius)
  dy: number;
  kind: 'npc' | 'enemy' | 'elite' | 'boss' | 'landmark' | 'loot';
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
  gear: Record<GearSlot, GearItem>;
  gearUpgradeLevels: Record<GearSlot, number>;
  droneLevel: number;
  dogLevel: number;
  pouchLevel: number;
  attributes: PlayerAttributes;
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
    kind: 'npc' | 'landmark';
    id: string;
  } | null;
  discoveredLandmarks: string[];
  defeatedRimBosses: string[];
  totalKills: number;
  totalLootCollected: number;
  maxDistanceTiles: number;
  playTimeSec: number;
  minimapEntities: MinimapEntity[];
  grenadeCooldown: number;
  companions: {
    droneLocked: boolean;
    droneLooting: boolean;
    dogLocked: boolean;
    lockedTargetName: string | null;
  };
  autoFireEnabled: boolean;
  combatPower: number;
}
