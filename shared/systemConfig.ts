import {
  createDefaultModelSlot,
  createDefaultModelSlots,
  MODEL_SLOT_CATALOG,
  ModelSlotConfig,
  ModelSlotId,
} from './modelSlots';
import {
  createDefaultTerrainTextureSlot,
  createDefaultTerrainTextureSlots,
  TERRAIN_SURFACE_CATALOG,
  TerrainSurfaceId,
  TerrainTextureSlotConfig,
} from './terrainTextures';

export type { ModelSlotCategory, ModelSlotConfig, ModelSlotId, ModelSlotMeta, StoredModelAssetSummary } from './modelSlots';
export { createDefaultModelSlot, createDefaultModelSlots, MODEL_SLOT_CATALOG, MODEL_SLOT_MAP } from './modelSlots';
export type {
  StoredTextureAssetSummary,
  TerrainSurfaceCategory,
  TerrainSurfaceId,
  TerrainSurfaceMeta,
  TerrainTextureSlotConfig,
} from './terrainTextures';
export {
  createDefaultTerrainTextureSlot,
  createDefaultTerrainTextureSlots,
  TERRAIN_SURFACE_CATALOG,
  TERRAIN_SURFACE_MAP,
} from './terrainTextures';

export type WeaponKey = 'R' | 'S' | 'M' | 'L';

export type DungeonThemeId =
  | 'stone_cave'
  | 'crystal_cavern'
  | 'crimson_bunker'
  | 'frost_sanctum'
  | 'magma_core';

export type DungeonRewardRarity = 'rare' | 'epic' | 'legendary' | 'mythic';

export interface DungeonConfigItem {
  id: string;
  name: string;
  subtitle: string;
  theme: DungeonThemeId;
  recommendedLevel: number;
  rooms: number;
  enemiesPerRoom: number;
  difficultyBonus: number;
  scrapBonusMult: number;
  guaranteedRarity: DungeonRewardRarity;
  portalTileX: number;
  portalTileY: number;
}

export interface WeaponBalanceConfig {
  unlockCost: number;
  baseDamage: number;
  fireInterval: number;
  bulletSpeed: number;
  range: number;
}

export interface SystemConfig {
  general: {
    gameTitle: string;
    gameSubtitle: string;
    announcementText: string;
    announcementTone: 'info' | 'warning' | 'event';
    maintenanceMode: boolean;
    maintenanceMessage: string;
    configPollIntervalSec: number;
  };
  difficulty: {
    level: number;
    maxDifficulty: number;
    baselinePlayerBonus: number;
    baselinePlayerPower: number;
    baselineResourceGain: number;
    baselineMonsterHp: number;
    baselineMonsterDamage: number;
    baselineMonsterSpeed: number;
    baselineMonsterFireRate: number;
    monsterSpeedStepPerPoint: number;
    monsterFireRateStepPerPoint: number;
  };
  combat: {
    autoGrenadeBaseIntervalSec: number;
    autoGrenadeMinIntervalSec: number;
    autoGrenadePouchReductionSec: number;
    medkitHealPct: number;
    overdriveDurationSec: number;
    overdriveMissileCount: number;
    overdriveChargeMult: number;
    grenadeDamageMult: number;
    airstrikeDamageMult: number;
    companionDamageMult: number;
    maxDamageReductionCap: number;
  };
  economy: {
    xpGainMult: number;
    scrapGainMult: number;
    upgradeCostMult: number;
    medkitCost: number;
    grenadeCost: number;
    gearDropChanceNormal: number;
    magnetDropChanceNormal: number;
    magnetDropChanceElite: number;
    magnetDropChanceBoss: number;
    magnetSweepDurationSec: number;
    medkitDropChance: number;
    grenadeDropChance: number;
    starterScrap: number;
    starterMedkits: number;
    starterGrenades: number;
  };
  world: {
    maxLevel: number;
    maxPouchLevel: number;
    safeBaseRadiusTiles: number;
    baseMobCap: number;
    maxMobCap: number;
    eliteSpawnChance: number;
    eliteHpMult: number;
    eliteDamageMult: number;
    bossSpawnMinLandmarkLevel: number;
    weaponUnlockCostMult: number;
  };
  weapons: Record<WeaponKey, WeaponBalanceConfig>;
  dungeons: {
    overworldPatrolDensity: number;
    dungeonLootMult: number;
    dungeonBossHpMult: number;
    dungeonBossDamageMult: number;
    items: DungeonConfigItem[];
  };
  models3d: {
    slots: Record<ModelSlotId, ModelSlotConfig>;
  };
  terrainTextures: {
    slots: Record<TerrainSurfaceId, TerrainTextureSlotConfig>;
  };
}

export interface SystemConfigEnvelope {
  version: number;
  updatedAt: string;
  updatedBy: string;
  config: SystemConfig;
}

export interface AuditLogEntry {
  id: number;
  version: number;
  actor: string;
  action: string;
  summary: string;
  createdAt: string;
}

export interface DifficultyModifiers {
  level: number;
  maxDifficulty: number;
  playerBoostPoints: number;
  monsterPowerPoints: number;
  playerBonusRatio: number;
  playerPowerMult: number;
  resourceGainMult: number;
  monsterHpMult: number;
  monsterDamageMult: number;
  monsterSpeedMult: number;
  monsterFireRateMult: number;
  relativeBonusRatio: number;
  relativePowerRatio: number;
  relativeResourceRatio: number;
  relativeMonsterMult: number;
  relativeMonsterSpeedMult: number;
  relativeMonsterFireRateMult: number;
}

export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  general: {
    gameTitle: 'RED FALCON',
    gameSubtitle: 'CHIẾN TRƯỜNG ĐỊA CẦU',
    announcementText: '',
    announcementTone: 'info',
    maintenanceMode: false,
    maintenanceMessage: 'Hệ thống đang bảo trì cân bằng chiến trường. Vui lòng quay lại sau ít phút.',
    configPollIntervalSec: 30,
  },
  difficulty: {
    level: 0,
    maxDifficulty: 100,
    baselinePlayerBonus: 0.21,
    baselinePlayerPower: 0.404,
    baselineResourceGain: 0.378,
    baselineMonsterHp: 2.21,
    baselineMonsterDamage: 2.21,
    baselineMonsterSpeed: 1.263,
    baselineMonsterFireRate: 1.319,
    monsterSpeedStepPerPoint: 0.0025,
    monsterFireRateStepPerPoint: 0.003,
  },
  combat: {
    autoGrenadeBaseIntervalSec: 6.0,
    autoGrenadeMinIntervalSec: 3.6,
    autoGrenadePouchReductionSec: 0.12,
    medkitHealPct: 0.55,
    overdriveDurationSec: 8.0,
    overdriveMissileCount: 6,
    overdriveChargeMult: 1.0,
    grenadeDamageMult: 1.0,
    airstrikeDamageMult: 1.0,
    companionDamageMult: 1.0,
    maxDamageReductionCap: 0.86,
  },
  economy: {
    xpGainMult: 1.0,
    scrapGainMult: 1.0,
    upgradeCostMult: 1.0,
    medkitCost: 40,
    grenadeCost: 30,
    gearDropChanceNormal: 0.36,
    magnetDropChanceNormal: 0.15,
    magnetDropChanceElite: 0.38,
    magnetDropChanceBoss: 0.85,
    magnetSweepDurationSec: 2.8,
    medkitDropChance: 0.12,
    grenadeDropChance: 0.1,
    starterScrap: 80,
    starterMedkits: 3,
    starterGrenades: 4,
  },
  world: {
    maxLevel: 100,
    maxPouchLevel: 20,
    safeBaseRadiusTiles: 24,
    baseMobCap: 11,
    maxMobCap: 18,
    eliteSpawnChance: 0.14,
    eliteHpMult: 2.4,
    eliteDamageMult: 1.35,
    bossSpawnMinLandmarkLevel: 30,
    weaponUnlockCostMult: 1.0,
  },
  weapons: {
    R: {
      unlockCost: 0,
      baseDamage: 18,
      fireInterval: 0.16,
      bulletSpeed: 620,
      range: 490,
    },
    S: {
      unlockCost: 120,
      baseDamage: 15,
      fireInterval: 0.31,
      bulletSpeed: 540,
      range: 400,
    },
    M: {
      unlockCost: 220,
      baseDamage: 14,
      fireInterval: 0.082,
      bulletSpeed: 680,
      range: 480,
    },
    L: {
      unlockCost: 380,
      baseDamage: 40,
      fireInterval: 0.34,
      bulletSpeed: 880,
      range: 640,
    },
  },
  dungeons: {
    overworldPatrolDensity: 0.22,
    dungeonLootMult: 2.2,
    dungeonBossHpMult: 1.25,
    dungeonBossDamageMult: 1.15,
    items: [
      {
        id: 'dg_stone_hollow',
        name: 'Hang Đá Hoang Sơ',
        subtitle: 'Bí Cảnh Tân Thủ · Cửa Đông Căn Cứ',
        theme: 'stone_cave',
        recommendedLevel: 1,
        rooms: 3,
        enemiesPerRoom: 5,
        difficultyBonus: 0,
        scrapBonusMult: 1.8,
        guaranteedRarity: 'rare',
        portalTileX: 20,
        portalTileY: 12,
      },
      {
        id: 'dg_crystal_cavern',
        name: 'Động Tinh Thể Đột Biến',
        subtitle: 'Bí Cảnh Rừng Rậm · Quái Đột Biến',
        theme: 'crystal_cavern',
        recommendedLevel: 14,
        rooms: 3,
        enemiesPerRoom: 6,
        difficultyBonus: 6,
        scrapBonusMult: 2.1,
        guaranteedRarity: 'epic',
        portalTileX: -28,
        portalTileY: 22,
      },
      {
        id: 'dg_crimson_bunker',
        name: 'Hầm Căn Cứ Red Falcon',
        subtitle: 'Bí Cảnh Ngầm · Cơ Giáp & Tháp Pháo',
        theme: 'crimson_bunker',
        recommendedLevel: 32,
        rooms: 4,
        enemiesPerRoom: 7,
        difficultyBonus: 12,
        scrapBonusMult: 2.5,
        guaranteedRarity: 'epic',
        portalTileX: 46,
        portalTileY: -22,
      },
      {
        id: 'dg_frost_sanctum',
        name: 'Thánh Địa Băng Hà Cổ',
        subtitle: 'Bí Cảnh Băng Tuyết · Người Băng Khổng Lồ',
        theme: 'frost_sanctum',
        recommendedLevel: 55,
        rooms: 4,
        enemiesPerRoom: 8,
        difficultyBonus: 18,
        scrapBonusMult: 2.9,
        guaranteedRarity: 'legendary',
        portalTileX: -26,
        portalTileY: -48,
      },
      {
        id: 'dg_magma_core',
        name: 'Hầm Lõi Nham Thạch',
        subtitle: 'Bí Cảnh Cực Hạn · Chúa Tể Địa Tâm',
        theme: 'magma_core',
        recommendedLevel: 80,
        rooms: 4,
        enemiesPerRoom: 9,
        difficultyBonus: 25,
        scrapBonusMult: 3.5,
        guaranteedRarity: 'mythic',
        portalTileX: 54,
        portalTileY: 50,
      },
    ],
  },
  models3d: {
    slots: createDefaultModelSlots(),
  },
  terrainTextures: {
    slots: createDefaultTerrainTextureSlots(),
  },
};

export function cloneDefaultSystemConfig(): SystemConfig {
  return JSON.parse(JSON.stringify(DEFAULT_SYSTEM_CONFIG)) as SystemConfig;
}

function clampNum(val: unknown, min: number, max: number, fallback: number, decimals = 4): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.max(min, Math.min(max, num));
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  return Math.round(clampNum(val, min, max, fallback, 0));
}

function sanitizeText(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

function sanitizeModelUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().slice(0, 1024);
  if (!trimmed) return '';
  if (/^\/api\/assets\/[a-zA-Z0-9_-]{4,64}$/.test(trimmed)) return trimmed;
  if (/^\/models\/[a-zA-Z0-9._/-]{1,120}\.(glb|gltf)$/i.test(trimmed) && !trimmed.includes('..')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : fallback;
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as Record<string, unknown>) : {};
}

export function sanitizeSystemConfig(raw: unknown): SystemConfig {
  const root = asRecord(raw);
  const g = asRecord(root.general);
  const d = asRecord(root.difficulty);
  const c = asRecord(root.combat);
  const e = asRecord(root.economy);
  const w = asRecord(root.world);
  const weapRoot = asRecord(root.weapons);
  const dgRoot = asRecord(root.dungeons);
  const m3dRoot = asRecord(asRecord(root.models3d).slots);
  const texRoot = asRecord(asRecord(root.terrainTextures).slots);

  const def = DEFAULT_SYSTEM_CONFIG;

  const maxDifficulty = clampInt(d.maxDifficulty, 10, 200, def.difficulty.maxDifficulty);
  const level = clampInt(d.level, 0, maxDifficulty, def.difficulty.level);

  const autoMin = clampNum(
    c.autoGrenadeMinIntervalSec,
    1.0,
    15.0,
    def.combat.autoGrenadeMinIntervalSec,
    2
  );
  const autoBase = Math.max(
    autoMin,
    clampNum(c.autoGrenadeBaseIntervalSec, 1.5, 20.0, def.combat.autoGrenadeBaseIntervalSec, 2)
  );

  const baseMobCap = clampInt(w.baseMobCap, 4, 35, def.world.baseMobCap);
  const maxMobCap = Math.max(baseMobCap, clampInt(w.maxMobCap, 6, 45, def.world.maxMobCap));

  const toneRaw = g.announcementTone;
  const announcementTone: 'info' | 'warning' | 'event' =
    toneRaw === 'warning' || toneRaw === 'event' ? toneRaw : 'info';

  const sanitizeWeapon = (key: WeaponKey): WeaponBalanceConfig => {
    const src = asRecord(weapRoot[key]);
    const wDef = def.weapons[key];
    return {
      unlockCost: clampInt(src.unlockCost, 0, 50000, wDef.unlockCost),
      baseDamage: clampInt(src.baseDamage, 1, 500, wDef.baseDamage),
      fireInterval: clampNum(src.fireInterval, 0.04, 2.0, wDef.fireInterval, 3),
      bulletSpeed: clampInt(src.bulletSpeed, 180, 1600, wDef.bulletSpeed),
      range: clampInt(src.range, 160, 1200, wDef.range),
    };
  };

  return {
    general: {
      gameTitle: sanitizeText(g.gameTitle, def.general.gameTitle, 48) || def.general.gameTitle,
      gameSubtitle:
        sanitizeText(g.gameSubtitle, def.general.gameSubtitle, 72) || def.general.gameSubtitle,
      announcementText: sanitizeText(g.announcementText, def.general.announcementText, 240),
      announcementTone,
      maintenanceMode: Boolean(g.maintenanceMode),
      maintenanceMessage:
        sanitizeText(g.maintenanceMessage, def.general.maintenanceMessage, 240) ||
        def.general.maintenanceMessage,
      configPollIntervalSec: clampInt(
        g.configPollIntervalSec,
        10,
        300,
        def.general.configPollIntervalSec
      ),
    },
    difficulty: {
      level,
      maxDifficulty,
      baselinePlayerBonus: clampNum(
        d.baselinePlayerBonus,
        0.05,
        2.5,
        def.difficulty.baselinePlayerBonus,
        3
      ),
      baselinePlayerPower: clampNum(
        d.baselinePlayerPower,
        0.1,
        2.5,
        def.difficulty.baselinePlayerPower,
        3
      ),
      baselineResourceGain: clampNum(
        d.baselineResourceGain,
        0.1,
        3.0,
        def.difficulty.baselineResourceGain,
        3
      ),
      baselineMonsterHp: clampNum(
        d.baselineMonsterHp,
        0.25,
        8.0,
        def.difficulty.baselineMonsterHp,
        3
      ),
      baselineMonsterDamage: clampNum(
        d.baselineMonsterDamage,
        0.25,
        8.0,
        def.difficulty.baselineMonsterDamage,
        3
      ),
      baselineMonsterSpeed: clampNum(
        d.baselineMonsterSpeed,
        0.5,
        2.5,
        def.difficulty.baselineMonsterSpeed,
        3
      ),
      baselineMonsterFireRate: clampNum(
        d.baselineMonsterFireRate,
        0.5,
        3.0,
        def.difficulty.baselineMonsterFireRate,
        3
      ),
      monsterSpeedStepPerPoint: clampNum(
        d.monsterSpeedStepPerPoint,
        0,
        0.02,
        def.difficulty.monsterSpeedStepPerPoint,
        4
      ),
      monsterFireRateStepPerPoint: clampNum(
        d.monsterFireRateStepPerPoint,
        0,
        0.02,
        def.difficulty.monsterFireRateStepPerPoint,
        4
      ),
    },
    combat: {
      autoGrenadeBaseIntervalSec: autoBase,
      autoGrenadeMinIntervalSec: autoMin,
      autoGrenadePouchReductionSec: clampNum(
        c.autoGrenadePouchReductionSec,
        0,
        0.5,
        def.combat.autoGrenadePouchReductionSec,
        2
      ),
      medkitHealPct: clampNum(c.medkitHealPct, 0.1, 1.0, def.combat.medkitHealPct, 2),
      overdriveDurationSec: clampNum(
        c.overdriveDurationSec,
        3,
        20,
        def.combat.overdriveDurationSec,
        1
      ),
      overdriveMissileCount: clampInt(
        c.overdriveMissileCount,
        1,
        16,
        def.combat.overdriveMissileCount
      ),
      overdriveChargeMult: clampNum(
        c.overdriveChargeMult,
        0.2,
        5.0,
        def.combat.overdriveChargeMult,
        2
      ),
      grenadeDamageMult: clampNum(c.grenadeDamageMult, 0.25, 4.0, def.combat.grenadeDamageMult, 2),
      airstrikeDamageMult: clampNum(
        c.airstrikeDamageMult,
        0.25,
        4.0,
        def.combat.airstrikeDamageMult,
        2
      ),
      companionDamageMult: clampNum(
        c.companionDamageMult,
        0.25,
        4.0,
        def.combat.companionDamageMult,
        2
      ),
      maxDamageReductionCap: clampNum(
        c.maxDamageReductionCap,
        0.3,
        0.95,
        def.combat.maxDamageReductionCap,
        2
      ),
    },
    economy: {
      xpGainMult: clampNum(e.xpGainMult, 0.1, 10.0, def.economy.xpGainMult, 2),
      scrapGainMult: clampNum(e.scrapGainMult, 0.1, 10.0, def.economy.scrapGainMult, 2),
      upgradeCostMult: clampNum(e.upgradeCostMult, 0.2, 5.0, def.economy.upgradeCostMult, 2),
      medkitCost: clampInt(e.medkitCost, 5, 500, def.economy.medkitCost),
      grenadeCost: clampInt(e.grenadeCost, 5, 500, def.economy.grenadeCost),
      gearDropChanceNormal: clampNum(
        e.gearDropChanceNormal,
        0.05,
        1.0,
        def.economy.gearDropChanceNormal,
        2
      ),
      magnetDropChanceNormal: clampNum(
        e.magnetDropChanceNormal,
        0,
        1.0,
        def.economy.magnetDropChanceNormal,
        2
      ),
      magnetDropChanceElite: clampNum(
        e.magnetDropChanceElite,
        0,
        1.0,
        def.economy.magnetDropChanceElite,
        2
      ),
      magnetDropChanceBoss: clampNum(
        e.magnetDropChanceBoss,
        0,
        1.0,
        def.economy.magnetDropChanceBoss,
        2
      ),
      magnetSweepDurationSec: clampNum(
        e.magnetSweepDurationSec,
        0.8,
        10.0,
        def.economy.magnetSweepDurationSec,
        1
      ),
      medkitDropChance: clampNum(e.medkitDropChance, 0, 1.0, def.economy.medkitDropChance, 2),
      grenadeDropChance: clampNum(e.grenadeDropChance, 0, 1.0, def.economy.grenadeDropChance, 2),
      starterScrap: clampInt(e.starterScrap, 0, 5000, def.economy.starterScrap),
      starterMedkits: clampInt(e.starterMedkits, 0, 20, def.economy.starterMedkits),
      starterGrenades: clampInt(e.starterGrenades, 0, 20, def.economy.starterGrenades),
    },
    world: {
      maxLevel: clampInt(w.maxLevel, 20, 200, def.world.maxLevel),
      maxPouchLevel: clampInt(w.maxPouchLevel, 5, 50, def.world.maxPouchLevel),
      safeBaseRadiusTiles: clampInt(w.safeBaseRadiusTiles, 10, 60, def.world.safeBaseRadiusTiles),
      baseMobCap,
      maxMobCap,
      eliteSpawnChance: clampNum(w.eliteSpawnChance, 0, 0.8, def.world.eliteSpawnChance, 2),
      eliteHpMult: clampNum(w.eliteHpMult, 1.0, 6.0, def.world.eliteHpMult, 2),
      eliteDamageMult: clampNum(w.eliteDamageMult, 1.0, 4.0, def.world.eliteDamageMult, 2),
      bossSpawnMinLandmarkLevel: clampInt(
        w.bossSpawnMinLandmarkLevel,
        1,
        100,
        def.world.bossSpawnMinLandmarkLevel
      ),
      weaponUnlockCostMult: clampNum(
        w.weaponUnlockCostMult,
        0.2,
        5.0,
        def.world.weaponUnlockCostMult,
        2
      ),
    },
    weapons: {
      R: sanitizeWeapon('R'),
      S: sanitizeWeapon('S'),
      M: sanitizeWeapon('M'),
      L: sanitizeWeapon('L'),
    },
    dungeons: {
      overworldPatrolDensity: clampNum(
        dgRoot.overworldPatrolDensity,
        0,
        1.0,
        def.dungeons.overworldPatrolDensity,
        2
      ),
      dungeonLootMult: clampNum(dgRoot.dungeonLootMult, 1.0, 6.0, def.dungeons.dungeonLootMult, 2),
      dungeonBossHpMult: clampNum(
        dgRoot.dungeonBossHpMult,
        0.5,
        5.0,
        def.dungeons.dungeonBossHpMult,
        2
      ),
      dungeonBossDamageMult: clampNum(
        dgRoot.dungeonBossDamageMult,
        0.5,
        4.0,
        def.dungeons.dungeonBossDamageMult,
        2
      ),
      items: (() => {
        const rawItems = Array.isArray(dgRoot.items) ? dgRoot.items : def.dungeons.items;
        const validThemes: DungeonThemeId[] = [
          'stone_cave',
          'crystal_cavern',
          'crimson_bunker',
          'frost_sanctum',
          'magma_core',
        ];
        const validRarities: DungeonRewardRarity[] = ['rare', 'epic', 'legendary', 'mythic'];
        const sanitized: DungeonConfigItem[] = [];
        for (let i = 0; i < Math.min(12, rawItems.length); i++) {
          const src = asRecord(rawItems[i]);
          const fallback = def.dungeons.items[i] ?? def.dungeons.items[0];
          const id =
            sanitizeText(src.id, fallback.id, 36).replace(/[^a-zA-Z0-9_-]/g, '') ||
            `dg_custom_${i + 1}`;
          const themeRaw = src.theme as DungeonThemeId;
          const rarityRaw = src.guaranteedRarity as DungeonRewardRarity;
          sanitized.push({
            id,
            name: sanitizeText(src.name, fallback.name, 48) || fallback.name,
            subtitle: sanitizeText(src.subtitle, fallback.subtitle, 72) || fallback.subtitle,
            theme: validThemes.includes(themeRaw) ? themeRaw : fallback.theme,
            recommendedLevel: clampInt(src.recommendedLevel, 1, 200, fallback.recommendedLevel),
            rooms: clampInt(src.rooms, 1, 8, fallback.rooms),
            enemiesPerRoom: clampInt(src.enemiesPerRoom, 2, 18, fallback.enemiesPerRoom),
            difficultyBonus: clampInt(src.difficultyBonus, 0, 100, fallback.difficultyBonus),
            scrapBonusMult: clampNum(src.scrapBonusMult, 1.0, 10.0, fallback.scrapBonusMult, 2),
            guaranteedRarity: validRarities.includes(rarityRaw)
              ? rarityRaw
              : fallback.guaranteedRarity,
            portalTileX: clampInt(src.portalTileX, -1400, 1400, fallback.portalTileX),
            portalTileY: clampInt(src.portalTileY, -1400, 1400, fallback.portalTileY),
          });
        }
        return sanitized.length > 0 ? sanitized : def.dungeons.items.map((d) => ({ ...d }));
      })(),
    },
    models3d: {
      slots: (() => {
        const result = {} as Record<ModelSlotId, ModelSlotConfig>;
        for (const meta of MODEL_SLOT_CATALOG) {
          const fallback = createDefaultModelSlot(meta.id);
          const src = asRecord(m3dRoot[meta.id]);
          const modelUrl = sanitizeModelUrl(src.modelUrl);
          result[meta.id] = {
            enabled: Boolean(src.enabled) && modelUrl.length > 0,
            modelUrl,
            walkAnimUrl: sanitizeModelUrl(src.walkAnimUrl),
            runAnimUrl: sanitizeModelUrl(src.runAnimUrl),
            attackAnimUrl: sanitizeModelUrl(src.attackAnimUrl),
            targetHeight: clampNum(src.targetHeight, 0.3, 14.0, fallback.targetHeight, 2),
            scale: clampNum(src.scale, 0.2, 5.0, fallback.scale, 2),
            yOffset: clampNum(src.yOffset, -2.5, 4.0, fallback.yOffset, 2),
            rotationYDeg: clampInt(src.rotationYDeg, -180, 180, fallback.rotationYDeg),
            idleClip: sanitizeText(src.idleClip, '', 96),
            walkClip: sanitizeText(src.walkClip, '', 96),
            runClip: sanitizeText(src.runClip, '', 96),
            attackClip: sanitizeText(src.attackClip, '', 96),
            assetName: sanitizeText(src.assetName, '', 80),
            tripoTaskId: sanitizeText(src.tripoTaskId, '', 80).replace(/[^a-zA-Z0-9_-]/g, ''),
          };
        }
        return result;
      })(),
    },
    terrainTextures: {
      slots: (() => {
        const result = {} as Record<TerrainSurfaceId, TerrainTextureSlotConfig>;
        for (const meta of TERRAIN_SURFACE_CATALOG) {
          const fallback = createDefaultTerrainTextureSlot(meta.id);
          const src = asRecord(texRoot[meta.id]);
          const imageUrl = sanitizeModelUrl(src.imageUrl);
          result[meta.id] = {
            enabled: Boolean(src.enabled) && imageUrl.length > 0,
            imageUrl,
            assetName: sanitizeText(src.assetName, '', 80),
            tileRepeat: clampNum(src.tileRepeat, 0.5, 10.0, fallback.tileRepeat, 2),
            tintColor: sanitizeHexColor(src.tintColor, fallback.tintColor),
            roughness: clampNum(src.roughness, 0.08, 1.0, fallback.roughness, 2),
            metalness: clampNum(src.metalness, 0.0, 0.9, fallback.metalness, 2),
          };
        }
        return result;
      })(),
    },
  };
}

export function computeDifficultyFromConfig(
  cfg: SystemConfig,
  overrideLevel?: number
): DifficultyModifiers {
  const dc = cfg.difficulty;
  const maxDifficulty = Math.max(10, dc.maxDifficulty);
  const raw = overrideLevel ?? dc.level;
  const level = Math.max(0, Math.min(maxDifficulty, Math.round(Number.isFinite(raw) ? raw : 0)));

  const ratio = level / maxDifficulty; // 0..1
  const playerBoostPoints = Math.max(0, maxDifficulty - level);
  const monsterPowerPoints = maxDifficulty + level;

  const relativeBonusRatio = Math.max(0, 1 - ratio); // 1.00 -> 0.00
  const relativePowerRatio = 0.31 + 0.69 * relativeBonusRatio; // 1.00 -> 0.31
  const relativeResourceRatio = 0.32 + 0.68 * relativeBonusRatio; // 1.00 -> 0.32
  const relativeMonsterMult = 1 + ratio; // 1.00x -> 2.00x
  const relativeMonsterSpeedMult = 1 + level * dc.monsterSpeedStepPerPoint;
  const relativeMonsterFireRateMult = 1 + level * dc.monsterFireRateStepPerPoint;

  return {
    level,
    maxDifficulty,
    playerBoostPoints,
    monsterPowerPoints,
    playerBonusRatio: dc.baselinePlayerBonus * relativeBonusRatio,
    playerPowerMult: dc.baselinePlayerPower * relativePowerRatio,
    resourceGainMult: dc.baselineResourceGain * relativeResourceRatio,
    monsterHpMult: dc.baselineMonsterHp * relativeMonsterMult,
    monsterDamageMult: dc.baselineMonsterDamage * relativeMonsterMult,
    monsterSpeedMult: dc.baselineMonsterSpeed * relativeMonsterSpeedMult,
    monsterFireRateMult: dc.baselineMonsterFireRate * relativeMonsterFireRateMult,
    relativeBonusRatio,
    relativePowerRatio,
    relativeResourceRatio,
    relativeMonsterMult,
    relativeMonsterSpeedMult,
    relativeMonsterFireRateMult,
  };
}

export function getDifficultyTierInfo(
  level: number,
  maxDifficulty = 100
): { label: string; color: string } {
  const pct = maxDifficulty > 0 ? (level / maxDifficulty) * 100 : 0;
  if (level <= 0) return { label: 'Cơ Bản', color: '#34D399' };
  if (pct < 25) return { label: 'Thử Thách', color: '#38BDF8' };
  if (pct < 50) return { label: 'Khắc Nghiệt', color: '#FBBF24' };
  if (pct < 75) return { label: 'Ác Mộng', color: '#FB923C' };
  if (pct < 100) return { label: 'Địa Ngục', color: '#F87171' };
  return { label: `Tận Thế ${maxDifficulty}`, color: '#EF4444' };
}

export function summarizeConfigDiff(prev: SystemConfig, next: SystemConfig): string {
  const changes: string[] = [];
  if (prev.difficulty.level !== next.difficulty.level) {
    changes.push(`Độ khó: ${prev.difficulty.level} -> ${next.difficulty.level}`);
  }
  if (prev.general.maintenanceMode !== next.general.maintenanceMode) {
    changes.push(next.general.maintenanceMode ? 'Bật bảo trì' : 'Tắt bảo trì');
  }
  if (prev.general.announcementText !== next.general.announcementText) {
    changes.push(next.general.announcementText ? 'Cập nhật thông báo' : 'Xoá thông báo');
  }
  if (
    prev.difficulty.baselineMonsterHp !== next.difficulty.baselineMonsterHp ||
    prev.difficulty.baselineMonsterDamage !== next.difficulty.baselineMonsterDamage ||
    prev.difficulty.baselinePlayerPower !== next.difficulty.baselinePlayerPower ||
    prev.difficulty.baselinePlayerBonus !== next.difficulty.baselinePlayerBonus
  ) {
    changes.push('Điều chỉnh hệ số nền Độ khó');
  }
  if (JSON.stringify(prev.combat) !== JSON.stringify(next.combat)) {
    changes.push('Cập nhật thông số Chiến đấu & Auto');
  }
  if (JSON.stringify(prev.economy) !== JSON.stringify(next.economy)) {
    changes.push('Cập nhật Kinh tế & Rớt đồ');
  }
  if (JSON.stringify(prev.world) !== JSON.stringify(next.world)) {
    changes.push('Cập nhật Thế giới & Quái');
  }
  if (JSON.stringify(prev.weapons) !== JSON.stringify(next.weapons)) {
    changes.push('Cập nhật chỉ số Vũ khí');
  }
  if (JSON.stringify(prev.dungeons) !== JSON.stringify(next.dungeons)) {
    changes.push('Cập nhật Bí Cảnh (Hang Động)');
  }
  if (JSON.stringify(prev.models3d) !== JSON.stringify(next.models3d)) {
    changes.push('Cập nhật kho mô hình 3D (Tripo/GLB)');
  }
  if (JSON.stringify(prev.terrainTextures) !== JSON.stringify(next.terrainTextures)) {
    changes.push('Cập nhật ảnh bề mặt Mặt Đất / Địa Hình');
  }
  if (
    prev.general.gameTitle !== next.general.gameTitle ||
    prev.general.gameSubtitle !== next.general.gameSubtitle
  ) {
    changes.push('Cập nhật tiêu đề trò chơi');
  }
  return changes.length > 0 ? changes.join(' · ') : 'Lưu cấu hình hệ thống';
}
