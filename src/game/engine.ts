import {
  ACHIEVEMENTS,
  ASSETS,
  BIOME_LABELS,
  biomeToGearSet,
  clampDifficulty,
  companionDamageAtLevel,
  computeAchievementBonuses,
  computeActiveSetCounts,
  computeCompanionTier,
  computeDamageReduction,
  computeDifficultyModifiers,
  computeEffectiveGearStats,
  computeMaxGrenades,
  computeMaxMedkits,
  computeSalvageValue,
  computeTotalDefenseAndHp,
  createNewSaveState,
  EARTH_LANDMARKS,
  enemyDamageMultiplier,
  enemyHpMultiplier,
  GEAR_SLOT_LABELS,
  GEAR_SLOTS,
  generateGearDrop,
  getGrenadeCost,
  getMaxLevel,
  getMaxPouchLevel,
  getMedkitCost,
  getWeaponConfig,
  loadStoredDifficulty,
  NPCS,
  PERK_ORDER,
  PERKS,
  persistSavedGame,
  pouchUpgradeCost,
  RARITY_CONFIG,
  TILE_SIZE,
  upgradeCostForLevel,
  WEAPON_EVOLUTIONS,
  WEAPON_ORDER,
  weaponDamageAtLevel,
  weaponFireIntervalAtLevel,
  WEAPONS,
  WORLD_RADIUS_TILES,
  xpRequiredForLevel,
} from './data';
import { getActiveSystemConfig } from './systemConfigStore';
import { LANDSCAPE_STAGE_RESIZE_EVENT } from './viewport';
import {
  blocksBulletsDungeonArena,
  buildDungeonArenaLayout,
  collidesDungeonArena,
  DungeonArenaLayout,
} from './dungeon';
import {
  RenderAirDrop,
  RenderCompanionDrone,
  RenderDamageText,
  RenderEnemy,
  RenderGrenade,
  RenderLightningArc,
  RenderParticle,
  RenderPickup,
  RenderPlayer,
  RenderProjectile,
  RenderRobotDog,
  RenderTelegraph,
} from './renderer25d';
import { SceneRenderer3D } from './renderer3d';
import { GraphicsQualityMode } from './vfx3d';
import { soundEngine } from './sound';
import {
  AchievementId,
  ActiveBossHud,
  ActiveDungeonHud,
  BiomeId,
  EnemyKind,
  GearItem,
  GearSlot,
  HudSnapshot,
  MinimapEntity,
  PerformanceHudStats,
  PerkDraftChoice,
  PerkId,
  PlayerAttributes,
  SavedGameState,
  ToastMessage,
  WeaponId,
  WorldEventHud,
} from './types';
import { blocksBulletsTile, EarthWorld, isSolidTile } from './worldMap';

interface LiveEnemy extends RenderEnemy {
  vx: number;
  vy: number;
  speed: number;
  damage: number;
  xpReward: number;
  scrapReward: number;
  fireCooldown: number;
  stateTimer: number;
  aiPhase: number;
  homeX: number;
  homeY: number;
  landmarkId?: string;
  bossName?: string;
  bossTitle?: string;
  portrait?: string;
  isConvoy?: boolean;
  isArena?: boolean;
}

interface LiveProjectile extends RenderProjectile {
  damage: number;
  crit: boolean;
  life: number;
  pierce: boolean;
  hitIds: Set<string>;
  attackerLevel: number;
  bouncesLeft?: number;
  explosiveRadius?: number;
  cryoLevel?: number;
  lightningChance?: number;
}

interface LiveGrenade extends RenderGrenade {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  elapsed: number;
  duration: number;
  damage: number;
  isSubCluster?: boolean;
}

interface LiveTelegraph extends RenderTelegraph {
  elapsed: number;
  duration: number;
  damage: number;
  attackerLevel: number;
  fromPlayer?: boolean;
}

interface LivePickup extends RenderPickup {
  id: string;
  vx: number;
  vy: number;
  life: number;
}

interface LiveParticle extends RenderParticle {
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  grow?: number;
}

interface LiveDamageText extends RenderDamageText {
  vy: number;
  life: number;
  maxLife: number;
}

interface LiveLightningArc extends RenderLightningArc {
  life: number;
  maxLife: number;
}

interface LiveAirDrop extends RenderAirDrop {
  timeLeft: number;
  ambushTimer: number;
  zoneLevel: number;
  biome: BiomeId;
}

interface LiveCompanionDrone extends RenderCompanionDrone {
  fireCooldown: number;
  orbitAngle: number;
  lockedEnemyId: string | null;
  lootingPickupId: string | null;
  orbitalCooldown: number;
  shieldCooldown: number;
}

interface LiveRobotDog extends RenderRobotDog {
  vx: number;
  vy: number;
  fireCooldown: number;
  lockedEnemyId: string | null;
  pounceCooldown: number;
  howlCooldown: number;
}

interface ClickMoveTarget {
  x: number;
  y: number;
  pulse: number;
  interactTarget?: { kind: 'npc' | 'landmark'; id: string };
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onToast: (toast: ToastMessage) => void;
  onOpenNpc: (npcId: string) => void;
  onOpenCharacter: () => void;
  onOpenWorldMap: () => void;
  onOpenPerkDraft: () => void;
  onPauseToggle: () => void;
  onGameOver: () => void;
  onVictory: () => void;
}

const ENEMY_DISPLAY_NAMES: Record<EnemyKind, string> = {
  soldier: 'Lính Tuần Tra',
  turret: 'Tháp Pháo Tự Hành',
  flamer: 'Lính Phun Lửa',
  sniper: 'Xạ Thủ Tỉa',
  heavy_mech: 'Cơ Giáp Hạng Nặng',
  frost_golem: 'Người Băng Cổ Đại',
  magma_tank: 'Xe Tăng Dung Nham',
  supply_drone: 'Drone Tiếp Tế',
  zone_boss: 'Thủ Lĩnh Khu Vực',
  rim_overlord: 'Chúa Tể Rìa Địa Cầu',
};

const MAX_WORLD_PX = (WORLD_RADIUS_TILES - 4) * TILE_SIZE;

export class GameEngine {
  private container: HTMLElement;
  private renderer3d: SceneRenderer3D;
  public readonly world: EarthWorld;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private softTimerId: number | null = null;
  private lastTimestamp = 0;
  private lastDt = 0.016;
  private elapsedTime = 0;
  private paused = false;
  private destroyed = false;

  // Live performance monitor (500ms rolling sampling window)
  private perfWindowStart = 0;
  private perfFrameCount = 0;
  private perfBusyMsAccum = 0;
  private perfStats: PerformanceHudStats = {
    fps: 60,
    frameMs: 0,
    cpuLoadPct: 0,
    ramUsedMb: null,
    ramTotalMb: null,
    ramLimitMb: null,
    deviceRamGb:
      typeof navigator !== 'undefined' &&
      typeof (navigator as Navigator & { deviceMemory?: number }).deviceMemory === 'number'
        ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null
        : null,
    cpuCores:
      typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
        ? navigator.hardwareConcurrency
        : null,
  };

  // TPS 3D Camera & Combat Feedback
  private cameraYaw = Math.PI * 0.72; // Facing SE from Base toward Gate & Hang Đá Đầu Làng
  private cameraPitch = 0.22;
  private recoilPitch = 0;
  private recoilSpread = 0;
  private hitMarkerAlpha = 0;
  private hitMarkerCrit = false;
  private pointerLocked = false;
  private manualFireDown = false;
  private draggingCamera = false;
  private dragButton = -1;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private lastLockedEnemyId: string | null = null;

  private shakeTimer = 0;
  private shakeIntensity = 0;
  private hitstopTimer = 0;
  private hudEmitTimer = 0;
  private autosaveTimer = 0;
  private spawnCheckTimer = 0;
  private baseRegenTimer = 0;
  private toastSeq = 1;

  // Input state
  private keys = new Set<string>();
  private isTouchInput = false;
  private activeTouchId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;
  private joyX = 0;
  private joyY = 0;
  private moveTarget: ClickMoveTarget | null = null;
  private autoFireEnabled = true;
  private playerAttackingTimer = 0;
  /** Stays above zero while there is something to shoot: the player walks instead of running */
  private combatWalkTimer = 0;

  // Player state
  private player: RenderPlayer;
  private hp = 180;
  private maxHp = 180;
  private totalDef = 20;
  private speedBonusPct = 0;
  private stamina = 100;
  private maxStamina = 100;
  private level = 1;
  private xp = 0;
  private skillPoints = 0;
  private scrap = 80;
  private medkits = 3;
  private grenades = 4;
  private activeWeapon: WeaponId = 'R';
  private unlockedWeapons: Set<WeaponId> = new Set(['R']);
  private weaponLevels: Record<WeaponId, number> = { R: 1, S: 1, M: 1, L: 1 };
  private gear: Record<GearSlot, GearItem>;
  private gearUpgradeLevels: Record<GearSlot, number> = { helmet: 1, jacket: 1, pants: 1, boots: 1 };
  private droneLevel = 1;
  private dogLevel = 1;
  private pouchLevel = 1;
  private attributes: PlayerAttributes = { vitality: 0, firepower: 0, agility: 0, crit: 0 };

  private fireCooldown = 0;
  private grenadeCooldown = 0;
  private autoGrenadeTimer = 1.8;

  // Companions
  private drone: LiveCompanionDrone;
  private robotDog: LiveRobotDog;

  // Progression
  private discoveredLandmarks = new Set<string>(['lm_base']);
  private defeatedRimBosses = new Set<string>();
  private clearedDungeons = new Set<string>();
  private totalKills = 0;
  private totalLootCollected = 0;
  private maxDistanceTiles = 0;
  private playTimeSec = 0;

  // Extended RPG systems: Perks, Evolutions, Gear Sets, Shield, Overdrive, World Events, Achievements, Endless Arena
  private perks: Partial<Record<PerkId, number>> = {};
  private evolvedWeapons = new Set<WeaponId>();
  private claimedAchievements = new Set<AchievementId>();
  private pendingPerkDrafts = 0;
  private perkDraftChoices: PerkDraftChoice[] | null = null;
  private bestArenaWave = 0;
  private difficulty = 0;

  private shieldHp = 0;
  private maxShieldHp = 0;
  private shieldRegenDelay = 0;
  private jungleRegenTimer = 0;
  private volcanicBurnTimer = 0;

  private overdriveCharge = 0;
  private overdriveActiveTimer = 0;
  private recentSkillProcs: Partial<
    Record<PerkId | 'dodge' | 'grenade' | 'medkit' | 'overdrive', number>
  > = {};
  private comboCount = 0;
  private comboTimer = 0;
  private magnetSweepTimer = 0;

  private activeAirDrop: LiveAirDrop | null = null;
  private activeConvoyEnemyId: string | null = null;
  private worldEventSpawnTimer = 42;
  private worldEventToggle = 0;

  private arenaActive = false;
  private arenaWave = 0;
  private arenaNextWaveTimer = 0;
  private arenaCenterX = 0;
  private arenaCenterY = 22 * TILE_SIZE;
  private arenaRadius = 460;
  private preArenaPos = { x: 0, y: 32 };

  // Bí Cảnh (Hang Động) Instance State
  private activeDungeon: DungeonArenaLayout | null = null;
  private preDungeonPos = { x: 0, y: 32 };
  private dungeonRoom = 0;
  private dungeonRoomCooldown = 0;
  private dungeonBossSpawned = false;
  private dungeonCleared = false;
  private dungeonChestAvailable = false;

  // World dynamic entities
  private enemies: LiveEnemy[] = [];
  private projectiles: LiveProjectile[] = [];
  private liveGrenades: LiveGrenade[] = [];
  private telegraphs: LiveTelegraph[] = [];
  private pickups: LivePickup[] = [];
  private particles: LiveParticle[] = [];
  private damageTexts: LiveDamageText[] = [];
  private lightningArcs: LiveLightningArc[] = [];

  private currentBiome: BiomeId = 'BASE';
  private currentZoneLevel = 1;
  private currentLandmarkName = 'Căn Cứ Địa Cầu';
  private activeBoss: ActiveBossHud | null = null;
  private interactPrompt: HudSnapshot['interactPrompt'] = null;
  private enemyIdCounter = 1;
  private pickupIdCounter = 1;

  // Bound listeners
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundMouseMove: (e: MouseEvent) => void;
  private boundMouseDown: (e: MouseEvent) => void;
  private boundMouseUp: () => void;
  private boundPointerLockChange: () => void;
  private boundContextMenu: (e: MouseEvent) => void;
  private boundResize: () => void;
  private boundTouchStart: (e: TouchEvent) => void;
  private boundTouchMove: (e: TouchEvent) => void;
  private boundTouchEnd: (e: TouchEvent) => void;

  constructor(
    container: HTMLElement,
    initialSave: SavedGameState | null,
    callbacks: EngineCallbacks,
    initialGraphicsQuality: GraphicsQualityMode = 'high'
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.world = new EarthWorld();
    this.renderer3d = new SceneRenderer3D(container, this.world, initialGraphicsQuality);

    const save = initialSave ?? createNewSaveState();
    this.gear = {
      helmet: { ...save.gear.helmet },
      jacket: { ...save.gear.jacket },
      pants: { ...save.gear.pants },
      boots: { ...save.gear.boots },
    };

    this.player = {
      x: save.playerX,
      y: save.playerY,
      aimAngle: 0,
      walkCycle: 0,
      isMoving: false,
      isWalking: false,
      isRolling: false,
      rollAngle: 0,
      rollTimer: 0,
      invulnTimer: 0,
      hitFlash: 0,
      muzzleFlash: 0,
      activeWeapon: save.activeWeapon,
      afterimages: [],
      gearColors: {
        helmet: '#4d7c0f',
        jacket: '#4d7c0f',
        pants: '#4d7c0f',
        boots: '#4d7c0f',
        hasMythic: false,
        hasLegendary: false,
      },
    };

    this.drone = {
      x: save.playerX - 36,
      y: save.playerY - 24,
      z: 34,
      level: save.droneLevel,
      aimAngle: 0,
      muzzleFlash: 0,
      lockedTargetX: null,
      lockedTargetY: null,
      lootTargetX: null,
      lootTargetY: null,
      fireCooldown: 0.2,
      orbitAngle: 0,
      lockedEnemyId: null,
      lootingPickupId: null,
      orbitalCooldown: 4.5,
      shieldCooldown: 6.0,
    };

    this.robotDog = {
      x: save.playerX + 36,
      y: save.playerY + 18,
      level: save.dogLevel,
      aimAngle: 0,
      moveAngle: 0,
      walkCycle: 0,
      isMoving: false,
      muzzleFlash: 0,
      lockedTargetX: null,
      lockedTargetY: null,
      vx: 0,
      vy: 0,
      fireCooldown: 0.25,
      lockedEnemyId: null,
      pounceCooldown: 3.5,
      howlCooldown: 6.5,
    };

    this.loadFromSave(save);
    this.player.aimAngle = this.cameraYaw - Math.PI / 2;

    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundMouseMove = this.handleMouseMove.bind(this);
    this.boundMouseDown = this.handleMouseDown.bind(this);
    this.boundMouseUp = this.handleMouseUp.bind(this);
    this.boundPointerLockChange = this.handlePointerLockChange.bind(this);
    this.boundContextMenu = (e) => e.preventDefault();
    this.boundResize = this.resizeCanvas.bind(this);
    this.boundTouchStart = this.handleTouchStart.bind(this);
    this.boundTouchMove = this.handleTouchMove.bind(this);
    this.boundTouchEnd = this.handleTouchEnd.bind(this);

    this.attachEvents();
    this.resizeCanvas();
    this.snapCameraToPlayer();
    this.emitHud();
  }

  private loadFromSave(save: SavedGameState): void {
    const maxLv = getMaxLevel();
    const maxPouch = getMaxPouchLevel();
    this.player.x = save.playerX;
    this.player.y = save.playerY;
    this.level = Math.max(1, Math.min(maxLv, save.level));
    this.xp = save.xp;
    this.skillPoints = save.skillPoints;
    this.scrap = save.scrap;
    this.activeWeapon = save.activeWeapon;
    this.player.activeWeapon = save.activeWeapon;
    this.unlockedWeapons = new Set(save.unlockedWeapons);
    this.weaponLevels = { ...save.weaponLevels };
    this.gear = {
      helmet: { ...save.gear.helmet },
      jacket: { ...save.gear.jacket },
      pants: { ...save.gear.pants },
      boots: { ...save.gear.boots },
    };
    this.gearUpgradeLevels = { ...save.gearUpgradeLevels };
    this.droneLevel = Math.max(1, Math.min(maxLv, save.droneLevel));
    this.dogLevel = Math.max(1, Math.min(maxLv, save.dogLevel));
    this.pouchLevel = Math.max(1, Math.min(maxPouch, save.pouchLevel));
    this.attributes = { ...save.attributes };
    this.discoveredLandmarks = new Set(save.discoveredLandmarks.length ? save.discoveredLandmarks : ['lm_base']);
    this.defeatedRimBosses = new Set(save.defeatedRimBosses ?? []);
    this.clearedDungeons = new Set(save.clearedDungeons ?? []);
    this.totalKills = save.totalKills ?? 0;
    this.totalLootCollected = save.totalLootCollected ?? 0;
    this.maxDistanceTiles = save.maxDistanceTiles ?? 0;
    this.playTimeSec = save.playTimeSec ?? 0;

    this.perks = { ...(save.perks ?? {}) };
    this.evolvedWeapons = new Set(save.evolvedWeapons ?? []);
    this.claimedAchievements = new Set(save.claimedAchievements ?? []);
    this.bestArenaWave = save.bestArenaWave ?? 0;
    this.pendingPerkDrafts = save.pendingPerkDrafts ?? 0;
    this.difficulty = loadStoredDifficulty();

    this.drone.level = this.droneLevel;
    this.robotDog.level = this.dogLevel;

    this.recomputeStats(false);
    this.hp = Math.min(this.maxHp, Math.max(1, save.hp));
    this.medkits = Math.min(computeMaxMedkits(this.pouchLevel), save.medkits);
    this.grenades = Math.min(computeMaxGrenades(this.pouchLevel), save.grenades);
  }

  public getSaveState(): SavedGameState {
    const savePos = this.activeDungeon
      ? this.preDungeonPos
      : this.arenaActive
      ? this.preArenaPos
      : { x: this.player.x, y: this.player.y };

    return {
      version: 2,
      savedAt: Date.now(),
      playerX: Math.round(savePos.x),
      playerY: Math.round(savePos.y),
      hp: Math.round(this.hp),
      level: this.level,
      xp: Math.round(this.xp),
      skillPoints: this.skillPoints,
      scrap: Math.round(this.scrap),
      medkits: this.medkits,
      grenades: this.grenades,
      activeWeapon: this.activeWeapon,
      unlockedWeapons: Array.from(this.unlockedWeapons),
      weaponLevels: { ...this.weaponLevels },
      gear: {
        helmet: { ...this.gear.helmet },
        jacket: { ...this.gear.jacket },
        pants: { ...this.gear.pants },
        boots: { ...this.gear.boots },
      },
      gearUpgradeLevels: { ...this.gearUpgradeLevels },
      droneLevel: this.droneLevel,
      dogLevel: this.dogLevel,
      pouchLevel: this.pouchLevel,
      attributes: { ...this.attributes },
      discoveredLandmarks: Array.from(this.discoveredLandmarks),
      defeatedRimBosses: Array.from(this.defeatedRimBosses),
      clearedDungeons: Array.from(this.clearedDungeons),
      totalKills: this.totalKills,
      totalLootCollected: this.totalLootCollected,
      maxDistanceTiles: Math.round(this.maxDistanceTiles),
      playTimeSec: Math.round(this.playTimeSec),
      perks: { ...this.perks },
      evolvedWeapons: Array.from(this.evolvedWeapons),
      claimedAchievements: Array.from(this.claimedAchievements),
      bestArenaWave: this.bestArenaWave,
      pendingPerkDrafts: this.pendingPerkDrafts,
      difficulty: this.difficulty,
    };
  }

  public getDifficulty(): number {
    return this.difficulty;
  }

  public syncWithSystemConfig(prevMonsterHpMult: number, prevMonsterDmgMult: number, prevMonsterSpdMult: number): void {
    const nextLevel = clampDifficulty(getActiveSystemConfig().difficulty.level);
    const nextDm = computeDifficultyModifiers(nextLevel);
    this.difficulty = nextLevel;

    // Rescale all currently active enemies live while preserving their current HP%
    const hpScale = nextDm.monsterHpMult / Math.max(0.01, prevMonsterHpMult);
    const dmgScale = nextDm.monsterDamageMult / Math.max(0.01, prevMonsterDmgMult);
    const spdScale = nextDm.monsterSpeedMult / Math.max(0.01, prevMonsterSpdMult);
    for (const e of this.enemies) {
      const hpRatio = e.hp / Math.max(1, e.maxHp);
      e.maxHp = Math.max(10, Math.round(e.maxHp * hpScale));
      e.hp = Math.max(1, Math.round(e.maxHp * hpRatio));
      e.damage = Math.max(1, Math.round(e.damage * dmgScale));
      if (e.speed > 0) e.speed = e.speed * spdScale;
    }

    this.recomputeStats(false);
    this.saveNow();
    this.emitHud();
    this.pushToast(
      `Hệ thống đã đồng bộ cấu hình mới (Độ khó: ${nextLevel}/${nextDm.maxDifficulty})`,
      nextLevel > 0 ? 'warning' : 'info'
    );
  }

  public saveNow(): void {
    persistSavedGame(this.getSaveState());
  }

  public start(): void {
    if (this.rafId !== null || this.softTimerId !== null) return;
    const initNow = performance.now();
    this.lastTimestamp = initNow;
    this.perfWindowStart = initNow;
    this.perfFrameCount = 0;
    this.perfBusyMsAccum = 0;

    const stepFrame = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.lastDt = dt;

      if (!this.paused) {
        this.update(dt);
      }
      this.render();

      const afterWork = performance.now();
      this.perfFrameCount += 1;
      this.perfBusyMsAccum += Math.max(0, afterWork - now);
      const windowElapsed = afterWork - this.perfWindowStart;
      if (windowElapsed >= 500) {
        const fps = Math.max(0, Math.round((this.perfFrameCount * 1000) / windowElapsed));
        const frameMs = Number((this.perfBusyMsAccum / Math.max(1, this.perfFrameCount)).toFixed(1));
        const cpuLoadPct = Math.max(
          0,
          Math.min(100, Math.round((this.perfBusyMsAccum / windowElapsed) * 100))
        );
        const perfMem = (
          performance as Performance & {
            memory?: {
              usedJSHeapSize: number;
              totalJSHeapSize: number;
              jsHeapSizeLimit: number;
            };
          }
        ).memory;
        const mb = 1024 * 1024;
        this.perfStats = {
          fps,
          frameMs,
          cpuLoadPct,
          ramUsedMb: perfMem ? Math.round(perfMem.usedJSHeapSize / mb) : null,
          ramTotalMb: perfMem ? Math.round(perfMem.totalJSHeapSize / mb) : null,
          ramLimitMb: perfMem ? Math.round(perfMem.jsHeapSizeLimit / mb) : null,
          deviceRamGb: this.perfStats.deviceRamGb,
          cpuCores: this.perfStats.cpuCores,
        };
        this.perfWindowStart = afterWork;
        this.perfFrameCount = 0;
        this.perfBusyMsAccum = 0;
      }

      if (this.renderer3d.isSoftwareGl) {
        this.softTimerId = this.renderer3d.afterDraw(stepFrame);
      } else {
        this.rafId = requestAnimationFrame(stepFrame);
      }
    };

    if (this.renderer3d.isSoftwareGl) {
      this.softTimerId = window.setTimeout(stepFrame, 16);
    } else {
      this.rafId = requestAnimationFrame(stepFrame);
    }
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (p) {
      this.keys.clear();
      this.manualFireDown = false;
      this.draggingCamera = false;
      this.moveTarget = null;
      this.joyX = 0;
      this.joyY = 0;
      this.activeTouchId = null;
      if (document.pointerLockElement === this.renderer3d.domElement) {
        try {
          document.exitPointerLock();
        } catch {
          // Ignore pointer lock exit errors
        }
      }
    }
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.softTimerId !== null) {
      clearTimeout(this.softTimerId);
      this.softTimerId = null;
    }
    if (document.pointerLockElement === this.renderer3d.domElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
    this.detachEvents();
    this.renderer3d.dispose();
  }

  private attachEvents(): void {
    const el = this.renderer3d.domElement;
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('mousemove', this.boundMouseMove);
    el.addEventListener('mousedown', this.boundMouseDown);
    window.addEventListener('mouseup', this.boundMouseUp);
    document.addEventListener('pointerlockchange', this.boundPointerLockChange);
    el.addEventListener('contextmenu', this.boundContextMenu);
    el.addEventListener('touchstart', this.boundTouchStart, { passive: false });
    el.addEventListener('touchmove', this.boundTouchMove, { passive: false });
    el.addEventListener('touchend', this.boundTouchEnd);
    el.addEventListener('touchcancel', this.boundTouchEnd);
    window.addEventListener('resize', this.boundResize);
    window.addEventListener('orientationchange', this.boundResize);
    window.addEventListener(LANDSCAPE_STAGE_RESIZE_EVENT, this.boundResize);
  }

  private detachEvents(): void {
    const el = this.renderer3d.domElement;
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('mousemove', this.boundMouseMove);
    el.removeEventListener('mousedown', this.boundMouseDown);
    window.removeEventListener('mouseup', this.boundMouseUp);
    document.removeEventListener('pointerlockchange', this.boundPointerLockChange);
    el.removeEventListener('contextmenu', this.boundContextMenu);
    el.removeEventListener('touchstart', this.boundTouchStart);
    el.removeEventListener('touchmove', this.boundTouchMove);
    el.removeEventListener('touchend', this.boundTouchEnd);
    el.removeEventListener('touchcancel', this.boundTouchEnd);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('orientationchange', this.boundResize);
    window.removeEventListener(LANDSCAPE_STAGE_RESIZE_EVENT, this.boundResize);
  }

  public getGraphicsQuality(): GraphicsQualityMode {
    return this.renderer3d.getGraphicsQuality();
  }

  public setGraphicsQuality(mode: GraphicsQualityMode): void {
    this.renderer3d.setGraphicsQuality(mode);
  }

  private resizeCanvas(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer3d.resize(width, height);
  }

  private snapCameraToPlayer(): void {
    this.renderer3d.snapCamera(this.player.x, this.player.y, this.cameraYaw, this.cameraPitch);
  }

  private handlePointerLockChange(): void {
    this.pointerLocked = document.pointerLockElement === this.renderer3d.domElement;
    this.emitHud();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (code === 'Escape') {
      if (this.pointerLocked) return; // Let browser release pointer lock first
      this.callbacks.onPauseToggle();
      return;
    }
    if (this.paused) return;

    if (code === 'KeyM') {
      e.preventDefault();
      this.callbacks.onOpenWorldMap();
      return;
    }
    if (code === 'Tab' || code === 'KeyC') {
      e.preventDefault();
      this.callbacks.onOpenCharacter();
      return;
    }
    if (code === 'Digit1') this.switchWeapon('R');
    if (code === 'Digit2') this.switchWeapon('S');
    if (code === 'Digit3') this.switchWeapon('M');
    if (code === 'Digit4') this.switchWeapon('L');
    if (code === 'KeyF') this.useMedkit();
    if (code === 'KeyQ') this.throwGrenade();
    if (code === 'KeyE') this.triggerInteract();
    if (code === 'KeyV') this.toggleAutoFire();
    if (code === 'KeyX') this.triggerOverdrive();
    if (code === 'Space' || code === 'ShiftLeft') {
      e.preventDefault();
      this.tryDodgeRoll();
    }

    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown'
    ) {
      this.moveTarget = null;
    }

    this.keys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.paused) return;
    this.isTouchInput = false;

    if (this.pointerLocked) {
      this.rotateCamera(e.movementX * 0.0028, e.movementY * 0.0022);
      return;
    }

    if (this.draggingCamera) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.rotateCamera(dx * 0.0046, dy * 0.0034);
    }
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.paused) return;
    this.isTouchInput = false;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;

    if (e.button === 0) {
      this.manualFireDown = true;
      this.draggingCamera = true;
      this.dragButton = 0;
      if (!this.pointerLocked && typeof this.renderer3d.domElement.requestPointerLock === 'function') {
        try {
          const p = this.renderer3d.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          // Iframe or browser declined pointer lock — drag-to-look stays active seamlessly
        }
      }
    } else if (e.button === 2) {
      if (this.pointerLocked) {
        this.tryDodgeRoll();
      } else {
        this.draggingCamera = true;
        this.dragButton = 2;
      }
    }
  }

  private handleTouchStart(e: TouchEvent): void {
    if (this.paused || e.changedTouches.length === 0) return;
    e.preventDefault();
    this.isTouchInput = true;
    const touch = e.changedTouches[0];
    this.activeTouchId = touch.identifier;
    this.lastTouchX = touch.clientX;
    this.lastTouchY = touch.clientY;
  }

  private handleTouchMove(e: TouchEvent): void {
    if (this.paused || this.activeTouchId === null) return;
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === this.activeTouchId) {
        const dx = touch.clientX - this.lastTouchX;
        const dy = touch.clientY - this.lastTouchY;
        this.lastTouchX = touch.clientX;
        this.lastTouchY = touch.clientY;
        this.rotateCamera(dx * 0.0062, dy * 0.0044);
        break;
      }
    }
  }

  private handleTouchEnd(e: TouchEvent): void {
    if (this.activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.activeTouchId) {
        this.activeTouchId = null;
        break;
      }
    }
  }

  private handleMouseUp(): void {
    if (this.dragButton === 0) {
      this.manualFireDown = false;
    }
    this.draggingCamera = false;
    this.dragButton = -1;
  }

  // --- PUBLIC ACTIONS FROM REACT UI ---

  public rotateCamera(deltaYaw: number, deltaPitch: number): void {
    this.cameraYaw += deltaYaw;
    if (this.cameraYaw > Math.PI * 2) this.cameraYaw -= Math.PI * 2;
    if (this.cameraYaw < -Math.PI * 2) this.cameraYaw += Math.PI * 2;
    this.cameraPitch = Math.max(-0.22, Math.min(0.62, this.cameraPitch + deltaPitch));
  }

  public setManualFire(down: boolean): void {
    this.manualFireDown = down;
  }

  public setVirtualJoystick(dx: number, dy: number): void {
    this.isTouchInput = true;
    this.joyX = Math.max(-1, Math.min(1, dx));
    this.joyY = Math.max(-1, Math.min(1, dy));
    if (Math.hypot(this.joyX, this.joyY) > 0.08) {
      this.moveTarget = null;
    }
  }

  public dodgeRoll(): void {
    this.tryDodgeRoll();
  }

  public interact(): void {
    this.triggerInteract();
  }

  public toggleAutoFire(): void {
    this.autoFireEnabled = !this.autoFireEnabled;
    soundEngine.playUiClick();
    this.pushToast(
      this.autoFireEnabled
        ? `Bật chế độ Auto: tự khóa mục tiêu & tự ném lựu đạn mỗi ${this.getAutoGrenadeInterval().toFixed(1)}s.`
        : 'Tắt chế độ Auto — bắn thủ công theo tâm ngắm 3D.',
      'info'
    );
    this.emitHud();
  }

  public switchWeapon(id: WeaponId): void {
    if (!this.unlockedWeapons.has(id)) return;
    if (this.activeWeapon === id) return;
    this.activeWeapon = id;
    this.player.activeWeapon = id;
    soundEngine.playUiClick();
    this.emitHud();
  }

  public useMedkit(): void {
    if (this.medkits <= 0 || this.hp >= this.maxHp) return;
    this.medkits -= 1;
    this.recentSkillProcs.medkit = 0.85;
    const healPct = getActiveSystemConfig().combat.medkitHealPct;
    const heal = Math.round(this.maxHp * healPct);
    this.hp = Math.min(this.maxHp, this.hp + heal);
    soundEngine.playHeal();
    this.spawnDamageText(this.player.x, this.player.y - 34, `+${heal} HP`, '#34D399', true);
    this.spawnRingParticle(this.player.x, this.player.y - 10, '#10B981', 34);
    this.emitHud();
  }

  private getAutoGrenadeInterval(): number {
    const c = getActiveSystemConfig().combat;
    return Math.max(
      c.autoGrenadeMinIntervalSec,
      Number((c.autoGrenadeBaseIntervalSec - (this.pouchLevel - 1) * c.autoGrenadePouchReductionSec).toFixed(2))
    );
  }

  private launchGrenadeAt(rawTx: number, rawTy: number, isSubCluster = false, customDamage?: number): void {
    if (!isSubCluster) soundEngine.playGrenadeThrow();
    const dx = rawTx - this.player.x;
    const dy = rawTy - this.player.y;
    const dist = Math.min(300, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);
    const tx = isSubCluster ? rawTx : this.player.x + Math.cos(ang) * dist;
    const ty = isSubCluster ? rawTy : this.player.y + Math.sin(ang) * dist;

    const dm = computeDifficultyModifiers(this.difficulty);
    const sets = computeActiveSetCounts(this.gear);
    const ach = computeAchievementBonuses(Array.from(this.claimedAchievements));
    const volcanicMult = (sets.volcanic ?? 0) >= 2 ? 1 + 0.2 * dm.playerBonusRatio : 1;
    const baseWeaponDmg = weaponDamageAtLevel(
      this.activeWeapon,
      this.weaponLevels[this.activeWeapon] ?? 1,
      this.difficulty
    );
    const grenadeMult = getActiveSystemConfig().combat.grenadeDamageMult;
    const dmg =
      customDamage ??
      Math.round(
        baseWeaponDmg *
          5.2 *
          grenadeMult *
          (1 + this.attributes.firepower * 0.05 * dm.playerBonusRatio) *
          volcanicMult *
          (1 + (ach.damagePct * dm.playerBonusRatio) / 100)
      );

    this.liveGrenades.push({
      startX: isSubCluster ? rawTx : this.player.x,
      startY: isSubCluster ? rawTy : this.player.y,
      x: isSubCluster ? rawTx : this.player.x,
      y: isSubCluster ? rawTy : this.player.y,
      targetX: tx,
      targetY: ty,
      z: isSubCluster ? 10 : 14,
      radius: isSubCluster ? 68 : 96,
      fuseRatio: 0,
      elapsed: 0,
      duration: isSubCluster ? 0.36 : 0.62,
      damage: dmg,
      isSubCluster,
    });
  }

  public throwGrenade(): void {
    if (this.grenades <= 0 || this.grenadeCooldown > 0) return;
    this.grenades -= 1;
    this.grenadeCooldown = 0.85;
    this.recentSkillProcs.grenade = 0.85;
    const target = this.findBestTpsTarget(this.player.x, this.player.y, 330, false, 0.7);
    let tx: number;
    let ty: number;
    if (target) {
      tx = target.x;
      ty = target.y;
    } else {
      const aimAngle = this.cameraYaw - Math.PI / 2;
      tx = this.player.x + Math.cos(aimAngle) * 210;
      ty = this.player.y + Math.sin(aimAngle) * 210;
    }

    this.launchGrenadeAt(tx, ty);
    this.emitHud();
  }

  // --- PERK DRAFT & WEAPON EVOLUTIONS ---

  public openPendingPerkDraft(): void {
    if (this.pendingPerkDrafts <= 0) return;
    if (!this.perkDraftChoices) {
      this.perkDraftChoices = this.rollPerkDraftChoices();
    }
    if (this.perkDraftChoices.length === 0) {
      this.pendingPerkDrafts = 0;
      this.perkDraftChoices = null;
      this.emitHud();
      return;
    }
    this.emitHud();
    this.callbacks.onOpenPerkDraft();
  }

  private queuePerkDraft(openImmediately = false): void {
    this.pendingPerkDrafts += 1;
    if (!this.perkDraftChoices) {
      this.perkDraftChoices = this.rollPerkDraftChoices();
    }
    if (this.perkDraftChoices.length === 0) {
      this.pendingPerkDrafts = 0;
      this.perkDraftChoices = null;
      return;
    }
    if (openImmediately) {
      this.emitHud();
      this.callbacks.onOpenPerkDraft();
    } else {
      this.pushToast('Có 3 thẻ kỹ năng mới sẵn sàng! Nhấn biểu tượng Thẻ Kỹ Năng để chọn.', 'quest');
    }
  }

  private rollPerkDraftChoices(): PerkDraftChoice[] {
    const choices: PerkDraftChoice[] = [];

    // 1. Prioritize eligible Weapon Evolutions first!
    for (const wId of WEAPON_ORDER) {
      if (!this.unlockedWeapons.has(wId) || this.evolvedWeapons.has(wId)) continue;
      const evo = WEAPON_EVOLUTIONS[wId];
      const wLv = this.weaponLevels[wId] ?? 1;
      const pLv = this.perks[evo.requiredPerk] ?? 0;
      if (wLv >= evo.requiredWeaponLevel && pLv >= evo.requiredPerkLevel) {
        choices.push({
          kind: 'evolution',
          weaponId: wId,
          title: evo.evolvedName,
          subtitle: `TIẾN HOÁ SIÊU VŨ KHÍ [${wId}★]`,
          description: evo.description,
          currentLevel: 0,
          nextLevel: 1,
          maxLevel: 1,
          accentColor: evo.color,
        });
      }
    }

    // 2. Fill remaining slots up to 3 from available non-maxed perks
    const pool = PERK_ORDER.filter((pid) => (this.perks[pid] ?? 0) < PERKS[pid].maxLevel);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    for (const pid of pool) {
      if (choices.length >= 3) break;
      const def = PERKS[pid];
      const cur = this.perks[pid] ?? 0;
      const next = cur + 1;
      choices.push({
        kind: 'perk',
        perkId: pid,
        title: def.name,
        subtitle: def.synergyWeapon
          ? `Nội tại · Kết hợp Tiến Hoá Súng [${def.synergyWeapon}]`
          : 'Kỹ năng chiến thuật vĩnh viễn',
        description: def.detailAtLevel(next),
        currentLevel: cur,
        nextLevel: next,
        maxLevel: def.maxLevel,
        accentColor: def.accentColor,
      });
    }

    return choices.slice(0, 3);
  }

  public choosePerkDraft(index: number): boolean {
    if (!this.perkDraftChoices || index < 0 || index >= this.perkDraftChoices.length) return false;
    const chosen = this.perkDraftChoices[index];
    if (chosen.kind === 'evolution' && chosen.weaponId) {
      this.evolvedWeapons.add(chosen.weaponId);
      soundEngine.playLevelUp();
      this.spawnRingParticle(this.player.x, this.player.y, chosen.accentColor, 82);
      this.pushToast(`TIẾN HOÁ THÀNH CÔNG: ${chosen.title}!`, 'quest');
    } else if (chosen.kind === 'perk' && chosen.perkId) {
      const cur = this.perks[chosen.perkId] ?? 0;
      this.perks[chosen.perkId] = Math.min(PERKS[chosen.perkId].maxLevel, cur + 1);
      soundEngine.playQuestComplete();
      this.spawnRingParticle(this.player.x, this.player.y, chosen.accentColor, 54);
      this.pushToast(`Nhận kỹ năng: ${chosen.title} (Cấp ${this.perks[chosen.perkId]})!`, 'reward');
    }

    this.pendingPerkDrafts = Math.max(0, this.pendingPerkDrafts - 1);
    this.perkDraftChoices = this.pendingPerkDrafts > 0 ? this.rollPerkDraftChoices() : null;
    if (this.perkDraftChoices && this.perkDraftChoices.length === 0) {
      this.pendingPerkDrafts = 0;
      this.perkDraftChoices = null;
    }
    this.recomputeStats(false);
    this.saveNow();
    this.emitHud();
    return this.pendingPerkDrafts > 0;
  }

  // --- OVERDRIVE & TACTICAL AIRSTRIKE ---

  public triggerOverdrive(): boolean {
    if (this.overdriveCharge < 100) return false;
    const combatCfg = getActiveSystemConfig().combat;
    this.overdriveCharge = 0;
    this.overdriveActiveTimer = combatCfg.overdriveDurationSec;
    this.recentSkillProcs.overdrive = 1.0;
    soundEngine.playOverdrive();
    this.triggerShake(10, 0.38);
    this.spawnRingParticle(this.player.x, this.player.y, '#FBBF24', 120);
    this.spawnDamageText(this.player.x, this.player.y - 48, 'QUÁ TẢI · KHÔNG KÍCH!', '#FDE047', true);
    this.pushToast(
      `KÍCH HOẠT KHÔNG KÍCH CHIẾN THUẬT & QUÁ TẢI ${combatCfg.overdriveDurationSec} GIÂY!`,
      'reward'
    );

    const dm = computeDifficultyModifiers(this.difficulty);
    const baseWeaponDmg = weaponDamageAtLevel(
      this.activeWeapon,
      this.weaponLevels[this.activeWeapon] ?? 1,
      this.difficulty
    );
    const ach = computeAchievementBonuses(Array.from(this.claimedAchievements));
    const strikeDmg = Math.round(
      baseWeaponDmg *
        9.5 *
        combatCfg.airstrikeDamageMult *
        (1 + this.attributes.firepower * 0.06 * dm.playerBonusRatio) *
        (1 + (ach.damagePct * dm.playerBonusRatio) / 100)
    );

    // Drop orbital missile strikes targeting nearby enemy clusters
    const nearby = this.enemies
      .filter((e) => Math.hypot(e.x - this.player.x, e.y - this.player.y) < 560)
      .sort((a, b) => b.maxHp - a.maxHp);

    const missileCount = combatCfg.overdriveMissileCount;
    for (let k = 0; k < missileCount; k++) {
      let sx: number;
      let sy: number;
      if (nearby.length > 0) {
        const pick = nearby[k % nearby.length];
        sx = pick.x + (Math.random() - 0.5) * 46;
        sy = pick.y + (Math.random() - 0.5) * 46;
      } else {
        const ang = (k / missileCount) * Math.PI * 2;
        sx = this.player.x + Math.cos(ang) * 160;
        sy = this.player.y + Math.sin(ang) * 160;
      }
      this.telegraphs.push({
        x: sx,
        y: sy,
        radius: 92,
        progress: 0,
        color: '#F59E0B',
        elapsed: -k * 0.14,
        duration: 0.55,
        damage: strikeDmg,
        attackerLevel: this.level,
        fromPlayer: true,
      });
    }

    this.emitHud();
    return true;
  }

  // --- ACHIEVEMENTS ---

  private getAchievementProgress(id: AchievementId): number {
    switch (id) {
      case 'kills_50':
      case 'kills_300':
        return this.totalKills;
      case 'loot_100':
        return this.totalLootCollected;
      case 'landmarks_6':
      case 'landmarks_all':
        return this.discoveredLandmarks.size;
      case 'level_50':
      case 'level_100':
        return this.level;
      case 'rim_all':
        return this.defeatedRimBosses.size;
      case 'arena_wave_5':
        return this.bestArenaWave;
    }
  }

  private getClaimableAchievements(): AchievementId[] {
    const out: AchievementId[] = [];
    for (const a of ACHIEVEMENTS) {
      if (this.claimedAchievements.has(a.id)) continue;
      if (this.getAchievementProgress(a.id) >= a.target) {
        out.push(a.id);
      }
    }
    return out;
  }

  public claimAchievement(id: AchievementId): boolean {
    if (this.claimedAchievements.has(id)) return false;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return false;
    if (this.getAchievementProgress(id) < def.target) return false;

    this.claimedAchievements.add(id);
    this.recomputeStats(true);
    soundEngine.playLevelUp();
    this.pushToast(`Nhận chiến công "${def.name}": ${def.rewardLabel}!`, 'quest');
    this.saveNow();
    this.emitHud();
    return true;
  }

  // --- ENDLESS WAVE ARENA ---

  public startEndlessArena(): void {
    if (this.arenaActive) return;
    this.preArenaPos = { x: this.player.x, y: this.player.y };
    this.arenaActive = true;
    this.arenaWave = 0;
    this.arenaNextWaveTimer = 1.6;
    this.arenaCenterX = 0;
    this.arenaCenterY = 22 * TILE_SIZE;
    this.player.x = this.arenaCenterX;
    this.player.y = this.arenaCenterY;
    this.drone.x = this.player.x - 36;
    this.drone.y = this.player.y - 24;
    this.robotDog.x = this.player.x + 36;
    this.robotDog.y = this.player.y + 18;
    this.moveTarget = null;
    this.enemies = [];
    this.projectiles = [];
    this.telegraphs = [];
    this.activeAirDrop = null;
    this.activeConvoyEnemyId = null;
    this.hp = this.maxHp;
    this.snapCameraToPlayer();
    soundEngine.playBossWarning();
    this.pushToast('VÀO ĐẤU TRƯỜNG SINH TỒN VÔ TẬN! Chuẩn bị Đợt 1...', 'warning');
    this.emitHud();
  }

  public leaveEndlessArena(): void {
    if (!this.arenaActive) return;
    this.arenaActive = false;
    this.enemies = [];
    this.projectiles = [];
    this.telegraphs = [];
    this.activeBoss = null;
    this.player.x = 0;
    this.player.y = 32;
    this.drone.x = this.player.x - 36;
    this.drone.y = this.player.y - 24;
    this.robotDog.x = this.player.x + 36;
    this.robotDog.y = this.player.y + 18;
    this.moveTarget = null;
    this.hp = this.maxHp;
    this.snapCameraToPlayer();
    soundEngine.playHeal();
    this.pushToast(`Đã rời Đấu Trường về Căn Cứ (Kỷ lục: Đợt ${this.bestArenaWave}).`, 'info');
    this.saveNow();
    this.emitHud();
  }

  public buyMedkit(): boolean {
    const maxM = computeMaxMedkits(this.pouchLevel);
    const cost = getMedkitCost();
    if (this.medkits >= maxM || this.scrap < cost) return false;
    this.scrap -= cost;
    this.medkits += 1;
    soundEngine.playPickup();
    this.emitHud();
    return true;
  }

  public buyGrenade(): boolean {
    const maxG = computeMaxGrenades(this.pouchLevel);
    const cost = getGrenadeCost();
    if (this.grenades >= maxG || this.scrap < cost) return false;
    this.scrap -= cost;
    this.grenades += 1;
    soundEngine.playPickup();
    this.emitHud();
    return true;
  }

  public fullHealAtCamp(): void {
    this.hp = this.maxHp;
    this.stamina = this.maxStamina;
    soundEngine.playHeal();
    this.pushToast('Quân Y Lan đã hồi phục đầy 100% Sinh Lực!', 'reward');
    this.emitHud();
  }

  public unlockWeapon(id: WeaponId): boolean {
    if (this.unlockedWeapons.has(id)) return false;
    const def = getWeaponConfig(id);
    if (this.scrap < def.unlockCost) return false;
    this.scrap -= def.unlockCost;
    this.unlockedWeapons.add(id);
    this.weaponLevels[id] = 1;
    this.activeWeapon = id;
    this.player.activeWeapon = id;
    soundEngine.playQuestComplete();
    this.pushToast(`Mở khoá ${def.name} (${def.code})!`, 'reward');
    this.saveNow();
    this.emitHud();
    return true;
  }

  public upgradeWeapon(id: WeaponId, steps = 1): boolean {
    if (!this.unlockedWeapons.has(id)) return false;
    const maxLv = getMaxLevel();
    const capLv = Math.min(maxLv, this.level);
    const startLv = this.weaponLevels[id] ?? 1;
    if (startLv >= capLv) {
      if (startLv < maxLv) {
        this.pushToast(`Cấp súng không thể vượt quá cấp nhân vật (Lv.${this.level})!`, 'warning');
      }
      return false;
    }
    let upgraded = 0;
    for (let i = 0; i < steps; i++) {
      const lv = this.weaponLevels[id] ?? 1;
      if (lv >= capLv) break;
      const cost = upgradeCostForLevel(lv, 35);
      if (this.scrap < cost) break;
      this.scrap -= cost;
      this.weaponLevels[id] = lv + 1;
      upgraded += 1;
    }
    if (upgraded === 0) return false;
    soundEngine.playLevelUp();
    this.pushToast(`${WEAPONS[id].name} đạt Lv.${this.weaponLevels[id]}/${maxLv}!`, 'reward');
    this.saveNow();
    this.emitHud();
    return true;
  }

  public upgradeGearSlot(slot: GearSlot, steps = 1): boolean {
    const maxLv = getMaxLevel();
    const capLv = Math.min(maxLv, this.level);
    const startLv = this.gearUpgradeLevels[slot] ?? 1;
    if (startLv >= capLv) {
      if (startLv < maxLv) {
        this.pushToast(`Cấp cường hoá không thể vượt quá cấp nhân vật (Lv.${this.level})!`, 'warning');
      }
      return false;
    }
    let upgraded = 0;
    for (let i = 0; i < steps; i++) {
      const lv = this.gearUpgradeLevels[slot] ?? 1;
      if (lv >= capLv) break;
      const cost = upgradeCostForLevel(lv, 28);
      if (this.scrap < cost) break;
      this.scrap -= cost;
      this.gearUpgradeLevels[slot] = lv + 1;
      upgraded += 1;
    }
    if (upgraded === 0) return false;
    this.recomputeStats(true);
    soundEngine.playLevelUp();
    this.pushToast(`Cường hoá ${GEAR_SLOT_LABELS[slot]} đạt Lv.${this.gearUpgradeLevels[slot]}/${maxLv}!`, 'reward');
    this.saveNow();
    this.emitHud();
    return true;
  }

  public upgradeDrone(steps = 1): boolean {
    const maxLv = getMaxLevel();
    const capLv = Math.min(maxLv, this.level);
    if (this.droneLevel >= capLv) {
      if (this.droneLevel < maxLv) {
        this.pushToast(`Cấp Drone không thể vượt quá cấp nhân vật (Lv.${this.level})!`, 'warning');
      }
      return false;
    }
    let upgraded = 0;
    for (let i = 0; i < steps; i++) {
      if (this.droneLevel >= capLv) break;
      const cost = upgradeCostForLevel(this.droneLevel, 30);
      if (this.scrap < cost) break;
      this.scrap -= cost;
      this.droneLevel += 1;
      upgraded += 1;
    }
    if (upgraded === 0) return false;
    this.drone.level = this.droneLevel;
    soundEngine.playLevelUp();
    this.pushToast(`Drone Falcon-D1 nâng cấp đạt Lv.${this.droneLevel}/${maxLv}!`, 'reward');
    this.saveNow();
    this.emitHud();
    return true;
  }

  public upgradeDog(steps = 1): boolean {
    const maxLv = getMaxLevel();
    const capLv = Math.min(maxLv, this.level);
    if (this.dogLevel >= capLv) {
      if (this.dogLevel < maxLv) {
        this.pushToast(`Cấp Chó Robot K9 không thể vượt quá cấp nhân vật (Lv.${this.level})!`, 'warning');
      }
      return false;
    }
    let upgraded = 0;
    for (let i = 0; i < steps; i++) {
      if (this.dogLevel >= capLv) break;
      const cost = upgradeCostForLevel(this.dogLevel, 30);
      if (this.scrap < cost) break;
      this.scrap -= cost;
      this.dogLevel += 1;
      upgraded += 1;
    }
    if (upgraded === 0) return false;
    this.robotDog.level = this.dogLevel;
    soundEngine.playLevelUp();
    this.pushToast(`Chó Robot K9-Iron nâng cấp đạt Lv.${this.dogLevel}/${maxLv}!`, 'reward');
    this.saveNow();
    this.emitHud();
    return true;
  }

  public upgradePouch(): boolean {
    const maxPouch = getMaxPouchLevel();
    const capLv = Math.min(maxPouch, this.level);
    if (this.pouchLevel >= capLv) {
      if (this.pouchLevel < maxPouch) {
        this.pushToast(`Cấp Balo không thể vượt quá cấp nhân vật (Lv.${this.level})!`, 'warning');
      }
      return false;
    }
    const cost = pouchUpgradeCost(this.pouchLevel);
    if (this.scrap < cost) return false;
    this.scrap -= cost;
    this.pouchLevel += 1;
    this.medkits = computeMaxMedkits(this.pouchLevel);
    this.grenades = computeMaxGrenades(this.pouchLevel);
    soundEngine.playLevelUp();
    this.pushToast(`Balo Chiến Thuật Lv.${this.pouchLevel} — đã nạp đầy vật phẩm!`, 'reward');
    this.saveNow();
    this.emitHud();
    return true;
  }

  public spendSkillPoint(attr: keyof PlayerAttributes, steps = 1): boolean {
    const actual = Math.min(steps, this.skillPoints);
    if (actual <= 0) return false;
    this.skillPoints -= actual;
    this.attributes[attr] += actual;
    this.recomputeStats(true);
    soundEngine.playUiClick();
    this.saveNow();
    this.emitHud();
    return true;
  }

  public fastTravel(landmarkId: string): boolean {
    const lm = EARTH_LANDMARKS.find((l) => l.id === landmarkId);
    if (!lm) return false;
    if (lm.id !== 'lm_base' && !this.discoveredLandmarks.has(lm.id)) return false;

    this.activeDungeon = null;
    this.dungeonChestAvailable = false;
    this.arenaActive = false;

    this.player.x = lm.tileX * TILE_SIZE + TILE_SIZE / 2;
    this.player.y = (lm.tileY + 1) * TILE_SIZE + TILE_SIZE / 2;
    this.drone.x = this.player.x - 36;
    this.drone.y = this.player.y - 24;
    this.drone.lootingPickupId = null;
    this.drone.lootTargetX = null;
    this.drone.lootTargetY = null;
    this.robotDog.x = this.player.x + 36;
    this.robotDog.y = this.player.y + 18;
    this.moveTarget = null;
    this.enemies = [];
    this.projectiles = [];
    this.telegraphs = [];
    this.activeBoss = null;
    if (lm.id === 'lm_base') {
      this.hp = this.maxHp;
      this.stamina = this.maxStamina;
    }
    this.snapCameraToPlayer();
    soundEngine.playHeal();
    this.pushToast(`Dịch chuyển nhanh đến ${lm.name}!`, 'info');
    this.spawnRingParticle(this.player.x, this.player.y, '#38BDF8', 46);
    this.saveNow();
    this.emitHud();
    return true;
  }

  public enterDungeon(dungeonId: string): boolean {
    const dCfg = getActiveSystemConfig().dungeons.items.find((d) => d.id === dungeonId);
    if (!dCfg) return false;

    if (this.arenaActive) {
      this.arenaActive = false;
    }

    if (!this.activeDungeon) {
      this.preDungeonPos = {
        x: (dCfg.portalTileX + 0.5) * TILE_SIZE,
        y: (dCfg.portalTileY + 3.2) * TILE_SIZE,
      };
    }

    const layout = buildDungeonArenaLayout(dCfg);
    this.activeDungeon = layout;
    this.dungeonRoom = 0;
    this.dungeonRoomCooldown = 1.1;
    this.dungeonBossSpawned = false;
    this.dungeonCleared = false;
    this.dungeonChestAvailable = false;

    this.player.x = layout.spawnX;
    this.player.y = layout.spawnY;
    this.drone.x = this.player.x - 34;
    this.drone.y = this.player.y - 20;
    this.drone.lootingPickupId = null;
    this.drone.lootTargetX = null;
    this.drone.lootTargetY = null;
    this.robotDog.x = this.player.x + 34;
    this.robotDog.y = this.player.y + 16;

    this.cameraYaw = 0; // Face North down the cavern corridor
    this.cameraPitch = 0.2;
    this.player.aimAngle = -Math.PI / 2;

    this.moveTarget = null;
    this.enemies = [];
    this.projectiles = [];
    this.liveGrenades = [];
    this.telegraphs = [];
    this.pickups = [];
    this.activeBoss = null;
    this.activeAirDrop = null;
    this.activeConvoyEnemyId = null;

    this.snapCameraToPlayer();
    soundEngine.playBossWarning();
    this.pushToast(
      `BƯỚC VÀO BÍ CẢNH: ${dCfg.name} (Lv.${dCfg.recommendedLevel} · ${dCfg.rooms} phòng + Boss)!`,
      'warning'
    );
    this.emitHud();
    return true;
  }

  public leaveDungeon(): void {
    if (!this.activeDungeon) return;
    const caveName = this.activeDungeon.config.name;
    this.activeDungeon = null;
    this.dungeonRoom = 0;
    this.dungeonBossSpawned = false;
    this.dungeonCleared = false;
    this.dungeonChestAvailable = false;

    this.player.x = this.preDungeonPos.x;
    this.player.y = this.preDungeonPos.y;
    this.drone.x = this.player.x - 36;
    this.drone.y = this.player.y - 24;
    this.drone.lootingPickupId = null;
    this.robotDog.x = this.player.x + 36;
    this.robotDog.y = this.player.y + 18;
    this.moveTarget = null;
    this.enemies = [];
    this.projectiles = [];
    this.liveGrenades = [];
    this.telegraphs = [];
    this.activeBoss = null;
    this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.25));
    this.stamina = this.maxStamina;
    this.snapCameraToPlayer();
    soundEngine.playHeal();
    this.pushToast(`Đã rời khỏi ${caveName} về Địa Cầu.`, 'info');
    this.saveNow();
    this.emitHud();
  }

  public openDungeonChest(): boolean {
    if (!this.activeDungeon || !this.dungeonChestAvailable) return false;
    const dCfg = this.activeDungeon.config;
    const globalD = getActiveSystemConfig().dungeons;
    this.dungeonChestAvailable = false;

    const cx = this.activeDungeon.chestX;
    const cy = this.activeDungeon.chestY;
    soundEngine.playLevelUp();
    this.spawnRingParticle(cx, cy, '#FBBF24', 120);
    this.spawnSparkBurst(cx, cy, '#FDE047', 30);

    const rewardLv = Math.max(this.level, dCfg.recommendedLevel);
    const scrapAmt = Math.round(
      135 * Math.pow(1.062, rewardLv - 1) * dCfg.scrapBonusMult * globalD.dungeonLootMult
    );
    this.spawnPickup(cx, cy, 'scrap', scrapAmt);
    this.spawnPickup(cx - 24, cy + 12, 'magnet', 1);

    const themeBiome: BiomeId =
      dCfg.theme === 'frost_sanctum'
        ? 'SIBERIA'
        : dCfg.theme === 'magma_core'
        ? 'ANDES_VOLCANO'
        : dCfg.theme === 'crimson_bunker'
        ? 'TOKYO_RUINS'
        : dCfg.theme === 'crystal_cavern'
        ? 'SAHARA'
        : 'AMAZON';

    const item1 = generateGearDrop(rewardLv, undefined, dCfg.guaranteedRarity, 38, themeBiome);
    const item2 = generateGearDrop(rewardLv + 2, undefined, undefined, 45, themeBiome);
    this.spawnPickup(cx + 22, cy - 12, 'gear', 1, item1);
    this.spawnPickup(cx - 18, cy - 16, 'gear', 1, item2);

    this.pushToast(
      `MỞ RƯƠNG BÍ CẢNH ${dCfg.name.toUpperCase()}! Nhận +${scrapAmt.toLocaleString()} Scrap, Trang bị ${RARITY_CONFIG[dCfg.guaranteedRarity].label} & Thẻ Kỹ Năng!`,
      'quest'
    );
    this.saveNow();
    this.queuePerkDraft(true);
    this.emitHud();
    return true;
  }

  public respawnAtBase(): void {
    this.arenaActive = false;
    this.activeDungeon = null;
    this.dungeonChestAvailable = false;
    const base = EARTH_LANDMARKS[0];
    this.player.x = base.tileX * TILE_SIZE;
    this.player.y = base.tileY * TILE_SIZE + 32;
    this.drone.x = this.player.x - 36;
    this.drone.y = this.player.y - 24;
    this.drone.lootingPickupId = null;
    this.drone.lootTargetX = null;
    this.drone.lootTargetY = null;
    this.robotDog.x = this.player.x + 36;
    this.robotDog.y = this.player.y + 18;
    this.moveTarget = null;
    this.hp = this.maxHp;
    this.stamina = this.maxStamina;
    this.player.invulnTimer = 2.0;
    this.enemies = [];
    this.projectiles = [];
    this.telegraphs = [];
    this.activeBoss = null;
    this.cameraYaw = Math.PI * 0.72;
    this.cameraPitch = 0.22;
    this.snapCameraToPlayer();
    soundEngine.playHeal();
    this.pushToast('Đã hồi sinh tại Căn Cứ Địa Cầu (giữ nguyên toàn bộ cấp & trang bị).', 'info');
    this.saveNow();
    this.emitHud();
  }

  // --- STATS & AUTO-GEAR ---

  private recomputeStats(healDelta: boolean): void {
    const prevMaxHp = this.maxHp;
    const dm = computeDifficultyModifiers(this.difficulty);
    const stats = computeTotalDefenseAndHp(
      this.level,
      this.attributes,
      this.gear,
      this.gearUpgradeLevels,
      Array.from(this.claimedAchievements),
      this.difficulty
    );
    this.maxHp = stats.maxHp;
    this.totalDef = stats.totalDef;
    this.speedBonusPct = stats.speedBonusPct;
    this.maxStamina = Math.round(100 + this.attributes.agility * 5 * dm.playerBonusRatio);

    const sets = computeActiveSetCounts(this.gear);
    const arcticShieldMax = (sets.arctic ?? 0) >= 4 ? Math.round(this.maxHp * 0.25 * dm.playerBonusRatio) : 0;
    const droneTierShield = this.droneLevel >= 50 ? Math.round(this.maxHp * 0.16 * dm.playerPowerMult) : 0;
    this.maxShieldHp = Math.max(arcticShieldMax, droneTierShield);
    this.shieldHp = Math.min(this.shieldHp, this.maxShieldHp);

    if (healDelta && this.maxHp > prevMaxHp) {
      this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMaxHp));
    } else {
      this.hp = Math.min(this.maxHp, this.hp);
    }

    // Sync visible clothing rarity colors onto Commando 2.5D sprite
    const hasMythic = GEAR_SLOTS.some((s) => this.gear[s].rarity === 'mythic');
    const hasLegendary = GEAR_SLOTS.some((s) => this.gear[s].rarity === 'legendary');
    this.player.gearColors = {
      helmet: RARITY_CONFIG[this.gear.helmet.rarity].outfitTint,
      jacket: RARITY_CONFIG[this.gear.jacket.rarity].outfitTint,
      pants: RARITY_CONFIG[this.gear.pants.rarity].outfitTint,
      boots: RARITY_CONFIG[this.gear.boots.rarity].outfitTint,
      hasMythic,
      hasLegendary,
    };
  }

  private computeCombatPower(): number {
    const activeWlv = this.weaponLevels[this.activeWeapon] ?? 1;
    const wDmg =
      weaponDamageAtLevel(this.activeWeapon, activeWlv, this.difficulty) *
      WEAPONS[this.activeWeapon].projectileCount(activeWlv);
    const droneDmg = companionDamageAtLevel('drone', this.droneLevel, this.difficulty);
    const dogDmg = companionDamageAtLevel('dog', this.dogLevel, this.difficulty);
    const dm = computeDifficultyModifiers(this.difficulty);
    return Math.round(
      wDmg * 2.2 +
        this.totalDef * 3.0 +
        this.maxHp * 0.45 +
        (droneDmg + dogDmg) * 1.8 +
        this.level * 25 * dm.playerPowerMult
    );
  }

  // --- MAIN UPDATE LOOP ---

  private update(dt: number): void {
    this.elapsedTime += dt;
    this.playTimeSec += dt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.shakeTimer > 0) this.shakeTimer -= dt;
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.grenadeCooldown > 0) this.grenadeCooldown -= dt;
    if (this.autoFireEnabled && this.autoGrenadeTimer > 0) {
      this.autoGrenadeTimer = Math.max(0, this.autoGrenadeTimer - dt);
    }
    if (this.magnetSweepTimer > 0) {
      this.magnetSweepTimer = Math.max(0, this.magnetSweepTimer - dt);
    }
    if (this.playerAttackingTimer > 0) this.playerAttackingTimer -= dt;
    if (this.player.invulnTimer > 0) this.player.invulnTimer -= dt;
    if (this.player.hitFlash > 0) this.player.hitFlash -= dt;
    if (this.player.muzzleFlash > 0) this.player.muzzleFlash -= dt;

    // Decay TPS recoil & hit-marker cleanly
    this.recoilPitch = Math.max(0, this.recoilPitch - dt * 0.42);
    this.recoilSpread = Math.max(0, this.recoilSpread - dt * 3.4);
    this.hitMarkerAlpha = Math.max(0, this.hitMarkerAlpha - dt * 4.5);

    // Keyboard camera turn support (ArrowLeft / ArrowRight)
    const keyTurnSpeed = 2.15;
    if (this.keys.has('ArrowLeft')) this.rotateCamera(-keyTurnSpeed * dt, 0);
    if (this.keys.has('ArrowRight')) this.rotateCamera(keyTurnSpeed * dt, 0);

    this.updatePlayerMovement(dt);
    this.updateGearSetPassives(dt);
    this.updateOverdriveAndCombo(dt);
    if (this.activeDungeon) {
      this.updateActiveDungeon(dt);
    } else {
      this.updateRegionAndDiscovery(dt);
      if (this.arenaActive) {
        this.updateEndlessArena(dt);
      } else {
        this.updateDynamicSpawner(dt);
        this.updateWorldEvents(dt);
      }
    }
    this.updatePlayerCombat();
    this.updateCompanions(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateGrenades(dt);
    this.updateTelegraphs(dt);
    this.updatePickups(dt);
    this.updateParticlesAndTexts(dt);
    this.updateInteractPrompt();

    this.autosaveTimer += dt;
    if (this.autosaveTimer >= 12) {
      this.autosaveTimer = 0;
      this.saveNow();
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.09) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updatePlayerMovement(dt: number): void {
    for (let i = this.player.afterimages.length - 1; i >= 0; i--) {
      this.player.afterimages[i].alpha -= dt * 4.5;
      if (this.player.afterimages[i].alpha <= 0) this.player.afterimages.splice(i, 1);
    }

    const baseSpeed = (186 + this.attributes.agility * 3.5) * (1 + this.speedBonusPct / 100);

    if (this.player.isRolling) {
      this.player.rollTimer -= dt;
      const rollSpeed = baseSpeed * 2.15;
      this.moveEntityWithCollision(
        this.player,
        Math.cos(this.player.rollAngle) * rollSpeed * dt,
        Math.sin(this.player.rollAngle) * rollSpeed * dt,
        11
      );
      if (Math.random() < 0.65) {
        this.player.afterimages.push({ x: this.player.x, y: this.player.y, alpha: 0.7 });
      }
      if (this.player.rollTimer <= 0) {
        this.player.isRolling = false;
      }
      return;
    }

    let ix = 0;
    let iy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (this.keys.has('KeyA')) ix -= 1;
    if (this.keys.has('KeyD')) ix += 1;

    const joyMag = Math.hypot(this.joyX, this.joyY);
    if (ix === 0 && iy === 0 && joyMag > 0.08) {
      ix = this.joyX;
      iy = this.joyY;
    }

    if (ix !== 0 || iy !== 0) {
      this.moveTarget = null;
      const len = Math.hypot(ix, iy);
      const scale = len > 1 ? 1 / len : 1;
      const rightInput = ix * scale;
      const forwardInput = -iy * scale; // W / joystick-up is forward!

      // Camera-relative TPS movement vectors in simulation (x, y)
      const fwdX = Math.sin(this.cameraYaw);
      const fwdY = -Math.cos(this.cameraYaw);
      const rightX = Math.cos(this.cameraYaw);
      const rightY = Math.sin(this.cameraYaw);

      const moveX = fwdX * forwardInput + rightX * rightInput;
      const moveY = fwdY * forwardInput + rightY * rightInput;

      // Auto-fire is only for standing and walking: with a target around, drop to a walk
      const hasShootingTarget =
        this.manualFireDown || (this.autoFireEnabled && this.lastLockedEnemyId !== null);
      // Short hold so a target flickering behind cover does not toggle walk/run every frame
      this.combatWalkTimer = hasShootingTarget ? 0.4 : Math.max(0, this.combatWalkTimer - dt);
      this.player.isWalking = this.combatWalkTimer > 0;
      const pace = this.player.isWalking ? 0.5 : 1;

      this.moveEntityWithCollision(this.player, moveX * baseSpeed * pace * dt, moveY * baseSpeed * pace * dt, 11);
      this.player.isMoving = true;
      this.player.walkCycle += dt * pace * (1 + this.speedBonusPct / 140);
    } else {
      this.player.isMoving = false;
    }

    // Clamp to Active Bí Cảnh, Arena boundary, or Earth World Rim
    if (this.activeDungeon) {
      const margin = 20;
      this.player.x = Math.max(
        -this.activeDungeon.halfWidth + margin,
        Math.min(this.activeDungeon.halfWidth - margin, this.player.x)
      );
      this.player.y = Math.max(
        -this.activeDungeon.halfLength + margin,
        Math.min(this.activeDungeon.halfLength - margin, this.player.y)
      );
    } else if (this.arenaActive) {
      const adx = this.player.x - this.arenaCenterX;
      const ady = this.player.y - this.arenaCenterY;
      const adist = Math.hypot(adx, ady);
      if (adist > this.arenaRadius - 14) {
        const s = (this.arenaRadius - 14) / adist;
        this.player.x = this.arenaCenterX + adx * s;
        this.player.y = this.arenaCenterY + ady * s;
      }
    } else {
      const distFromOrigin = Math.hypot(this.player.x, this.player.y);
      if (distFromOrigin > MAX_WORLD_PX) {
        const s = MAX_WORLD_PX / distFromOrigin;
        this.player.x *= s;
        this.player.y *= s;
      }
    }

    const sets = computeActiveSetCounts(this.gear);
    const jungleStaminaMult = (sets.jungle ?? 0) >= 2 ? 1.35 : 1.0;
    this.stamina = Math.min(
      this.maxStamina,
      this.stamina + (24 + this.attributes.agility * 1.4) * jungleStaminaMult * dt
    );
  }

  private tryDodgeRoll(): void {
    if (this.player.isRolling || this.stamina < 24) return;
    this.stamina -= 24;
    const prevX = this.player.x;
    const prevY = this.player.y;
    this.player.isRolling = true;
    this.player.rollTimer = 0.25;
    this.player.invulnTimer = 0.34;
    this.recentSkillProcs.dodge = 0.75;
    this.moveTarget = null;

    let ix = 0;
    let iy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (this.keys.has('KeyA')) ix -= 1;
    if (this.keys.has('KeyD')) ix += 1;
    if (ix === 0 && iy === 0 && Math.hypot(this.joyX, this.joyY) > 0.1) {
      ix = this.joyX;
      iy = this.joyY;
    }

    if (ix !== 0 || iy !== 0) {
      const fwdX = Math.sin(this.cameraYaw);
      const fwdY = -Math.cos(this.cameraYaw);
      const rightX = Math.cos(this.cameraYaw);
      const rightY = Math.sin(this.cameraYaw);
      const mx = fwdX * -iy + rightX * ix;
      const my = fwdY * -iy + rightY * ix;
      this.player.rollAngle = Math.atan2(my, mx);
    } else {
      this.player.rollAngle = this.cameraYaw - Math.PI / 2;
    }
    soundEngine.playDash();
    this.spawnDustBurst(prevX, prevY, 6);

    // Desert 4-piece Set Bonus: Drop an explosive Fire Mine on Dodge Roll!
    const dm = computeDifficultyModifiers(this.difficulty);
    const sets = computeActiveSetCounts(this.gear);
    if ((sets.desert ?? 0) >= 4) {
      const baseDmg = weaponDamageAtLevel(
        this.activeWeapon,
        this.weaponLevels[this.activeWeapon] ?? 1,
        this.difficulty
      );
      const mineDmg = Math.round(baseDmg * 4.5 * (1 + this.attributes.firepower * 0.05 * dm.playerBonusRatio));
      this.telegraphs.push({
        x: prevX,
        y: prevY,
        radius: 78,
        progress: 0,
        color: '#F97316',
        elapsed: 0,
        duration: 0.38,
        damage: mineDmg,
        attackerLevel: this.level,
        fromPlayer: true,
      });
    }
  }

  private updateGearSetPassives(dt: number): void {
    const dm = computeDifficultyModifiers(this.difficulty);
    const sets = computeActiveSetCounts(this.gear);
    const hasArctic4 = (sets.arctic ?? 0) >= 4;
    const hasVolcanic4 = (sets.volcanic ?? 0) >= 4;
    const hasJungle4 = (sets.jungle ?? 0) >= 4;

    // Arctic 4-piece Energy Shield Auto-Recharge
    if (this.shieldRegenDelay > 0) this.shieldRegenDelay -= dt;
    if (hasArctic4 && this.maxShieldHp > 0 && this.shieldHp < this.maxShieldHp && this.shieldRegenDelay <= 0) {
      this.shieldHp = this.maxShieldHp;
      soundEngine.playShieldPulse();
      this.spawnRingParticle(this.player.x, this.player.y - 10, '#38BDF8', 40);
    }

    // Jungle 4-piece Combat Regen (+3% HP every 3s, scaled by difficulty boost ratio)
    if (hasJungle4 && this.hp > 0 && this.hp < this.maxHp && dm.playerBonusRatio > 0) {
      this.jungleRegenTimer += dt;
      if (this.jungleRegenTimer >= 3.0) {
        this.jungleRegenTimer = 0;
        const heal = Math.max(1, Math.round(this.maxHp * 0.03 * dm.playerBonusRatio));
        this.hp = Math.min(this.maxHp, this.hp + heal);
        this.spawnDamageText(this.player.x, this.player.y - 34, `+${heal}`, '#4ADE80', false);
      }
    }

    // Volcanic 4-piece Lava Burn Aura (burns enemies within 96px every 0.85s)
    if (hasVolcanic4 && dm.playerBonusRatio > 0) {
      this.volcanicBurnTimer += dt;
      if (this.volcanicBurnTimer >= 0.85) {
        this.volcanicBurnTimer = 0;
        const wDmg = weaponDamageAtLevel(
          this.activeWeapon,
          this.weaponLevels[this.activeWeapon] ?? 1,
          this.difficulty
        );
        const burnDmg = Math.max(4, Math.round(wDmg * 1.15 * dm.playerBonusRatio));
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 98 + e.radius) {
            this.damageEnemy(e, burnDmg, false, j);
            this.spawnSparkBurst(e.x, e.y - 8, '#F97316', 3);
          }
        }
      }
    }

    // Sync visual player aura flags
    this.player.shieldRatio = this.maxShieldHp > 0 ? this.shieldHp / this.maxShieldHp : 0;
    this.player.volcanicAura = hasVolcanic4;
    this.player.overdriveActive = this.overdriveActiveTimer > 0;
    this.player.weaponEvolved = this.evolvedWeapons.has(this.activeWeapon);
  }

  private updateOverdriveAndCombo(dt: number): void {
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
      }
    }
    if (this.overdriveActiveTimer > 0) {
      this.overdriveActiveTimer = Math.max(0, this.overdriveActiveTimer - dt);
    }
    for (const k of Object.keys(this.recentSkillProcs) as (keyof typeof this.recentSkillProcs)[]) {
      const val = this.recentSkillProcs[k];
      if (val !== undefined) {
        const next = val - dt;
        if (next <= 0) {
          delete this.recentSkillProcs[k];
        } else {
          this.recentSkillProcs[k] = next;
        }
      }
    }

    // In Auto mode, automatically unleash Tactical Airstrike once Overdrive hits 100% and enemies are nearby!
    if (this.autoFireEnabled && this.overdriveCharge >= 100 && this.hasEnemiesAroundPlayer(500)) {
      this.triggerOverdrive();
    }
  }

  // --- WORLD EVENTS: AIR-DROP CRATES & ARMORED TREASURE CONVOY ---

  private updateWorldEvents(dt: number): void {
    // 1. Update Active Air-Drop Crate
    if (this.activeAirDrop) {
      const drop = this.activeAirDrop;
      drop.timeLeft -= dt;
      if (drop.z > 0) {
        drop.z = Math.max(0, drop.z - 110 * dt);
      }

      const dist = Math.hypot(this.player.x - drop.x, this.player.y - drop.y);
      drop.inRange = drop.z <= 2 && dist <= drop.captureRadius;

      if (drop.inRange) {
        drop.captureProgress = Math.min(1, drop.captureProgress + dt / 8.0);
        drop.ambushTimer -= dt;
        if (drop.ambushTimer <= 0 && this.enemies.length < 22) {
          drop.ambushTimer = 2.6;
          for (let k = 0; k < 2; k++) {
            const ang = Math.random() * Math.PI * 2;
            const sx = drop.x + Math.cos(ang) * 320;
            const sy = drop.y + Math.sin(ang) * 320;
            const tile = this.world.getTile(Math.floor(sx / TILE_SIZE), Math.floor(sy / TILE_SIZE));
            if (!isSolidTile(tile)) {
              const kind = this.pickEnemyKindForBiome(drop.biome, drop.zoneLevel);
              this.spawnEnemy(kind === 'supply_drone' ? 'soldier' : kind, drop.zoneLevel, sx, sy, k === 0);
            }
          }
        }

        if (drop.captureProgress >= 1) {
          // Air-Drop Unlocked! Shower Legendary/Mythic Loot + Scrap + Perk Draft!
          soundEngine.playLevelUp();
          this.spawnRingParticle(drop.x, drop.y, '#FBBF24', 110);
          this.spawnSparkBurst(drop.x, drop.y, '#FDE047', 28);
          const scrapAmt = Math.round(140 * Math.pow(1.06, drop.zoneLevel - 1));
          this.spawnPickup(drop.x, drop.y, 'scrap', scrapAmt);
          this.spawnPickup(drop.x - 24, drop.y + 12, 'magnet', 1);

          const rarityRoll = Math.random() < 0.28 + drop.zoneLevel * 0.004 ? 'mythic' : 'legendary';
          const item1 = generateGearDrop(drop.zoneLevel, undefined, rarityRoll, 35, drop.biome);
          const item2 = generateGearDrop(drop.zoneLevel, undefined, 'epic', 25, drop.biome, 'cyber');
          this.spawnPickup(drop.x + 22, drop.y - 10, 'gear', 1, item1);
          this.spawnPickup(drop.x - 18, drop.y - 16, 'gear', 1, item2);

          this.pushToast('MỞ HÒM TIẾP TẾ THÀNH CÔNG! Rơi Đồ Huyền Thoại/Thần Thoại + Thẻ Kỹ Năng!', 'quest');
          this.activeAirDrop = null;
          this.worldEventSpawnTimer = 68;
          this.queuePerkDraft(true);
          return;
        }
      }

      if (drop.timeLeft <= 0) {
        this.pushToast('Hòm Tiếp Tế đã hết thời gian thu giữ.', 'info');
        this.activeAirDrop = null;
        this.worldEventSpawnTimer = 55;
      }
      return;
    }

    // 2. Check Active Treasure Convoy
    if (this.activeConvoyEnemyId) {
      const exists = this.enemies.some((e) => e.id === this.activeConvoyEnemyId);
      if (!exists) {
        this.activeConvoyEnemyId = null;
        this.worldEventSpawnTimer = 65;
      }
      return;
    }

    // 3. Spawn a new World Event periodically outside Base
    const distTiles = Math.hypot(this.player.x / TILE_SIZE, this.player.y / TILE_SIZE);
    if (distTiles < 28) return;

    this.worldEventSpawnTimer -= dt;
    if (this.worldEventSpawnTimer > 0) return;

    for (let attempt = 0; attempt < 12; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 360 + Math.random() * 220;
      const ex = this.player.x + Math.cos(ang) * dist;
      const ey = this.player.y + Math.sin(ang) * dist;
      const tile = this.world.getTile(Math.floor(ex / TILE_SIZE), Math.floor(ey / TILE_SIZE));
      if (isSolidTile(tile)) continue;

      const biome = this.world.getBiomeAtWorld(ex, ey);
      const zoneLv = this.world.getZoneLevelAtWorld(ex, ey);
      this.worldEventToggle += 1;

      if (this.worldEventToggle % 2 === 1) {
        this.activeAirDrop = {
          x: ex,
          y: ey,
          z: 240,
          captureRadius: 96,
          captureProgress: 0,
          inRange: false,
          timeLeft: 75,
          ambushTimer: 1.5,
          zoneLevel: zoneLv,
          biome,
        };
        soundEngine.playAirdrop();
        this.pushToast('SỰ KIỆN: Hòm Tiếp Tế vừa rơi gần đây! Hãy đến giữ vòng 8s để nhận đồ hiếm!', 'quest');
      } else {
        this.spawnEnemy('supply_drone', zoneLv, ex, ey, true);
        const convoy = this.enemies[this.enemies.length - 1];
        if (convoy) {
          convoy.isConvoy = true;
          convoy.maxHp = Math.round(convoy.maxHp * 2.1);
          convoy.hp = convoy.maxHp;
          convoy.scrapReward = Math.round(convoy.scrapReward * 3.5);
          this.activeConvoyEnemyId = convoy.id;
          soundEngine.playAirdrop();
          this.pushToast('SỰ KIỆN: Drone Chở Kho Báu Hoàng Kim xuất hiện! Bắn hạ ngay để hốt đồ xịn!', 'reward');
        }
      }
      return;
    }
    this.worldEventSpawnTimer = 12;
  }

  // --- ENDLESS WAVE ARENA ---

  private updateEndlessArena(dt: number): void {
    const alive = this.enemies.length;
    if (alive > 0) return;

    if (this.arenaWave > 0 && this.arenaNextWaveTimer <= 0) {
      // Just finished a wave!
      if (this.arenaWave > this.bestArenaWave) {
        this.bestArenaWave = this.arenaWave;
      }
      const rewardScrap = Math.round(55 * Math.pow(1.07, this.level - 1) * (1 + this.arenaWave * 0.25));
      this.scrap += rewardScrap;
      soundEngine.playQuestComplete();
      this.pushToast(`Vượt Đợt ${this.arenaWave}! Thưởng +${rewardScrap.toLocaleString()} Scrap!`, 'reward');

      // Every 3 waves, drop a magnet + guaranteed Perk Draft!
      if (this.arenaWave % 3 === 0) {
        this.spawnPickup(this.player.x + 28, this.player.y, 'magnet', 1);
        this.queuePerkDraft(true);
      }
      this.saveNow();
      this.arenaNextWaveTimer = 3.2;
      return;
    }

    this.arenaNextWaveTimer -= dt;
    if (this.arenaNextWaveTimer <= 0) {
      this.arenaWave += 1;
      const waveLevel = Math.min(getMaxLevel(), Math.max(this.level, this.level + Math.floor((this.arenaWave - 1) * 1.6)));
      const count = Math.min(22, 6 + this.arenaWave * 2);
      const kinds: EnemyKind[] = ['soldier', 'flamer', 'sniper', 'frost_golem', 'heavy_mech', 'magma_tank'];

      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + Math.random() * 0.25;
        const r = this.arenaRadius - 42;
        const sx = this.arenaCenterX + Math.cos(ang) * r;
        const sy = this.arenaCenterY + Math.sin(ang) * r;
        const kind = kinds[Math.floor(Math.random() * Math.min(kinds.length, 2 + Math.floor(this.arenaWave / 2)))];
        const isElite = i % 4 === 0 && this.arenaWave >= 2;
        this.spawnEnemy(kind, waveLevel, sx, sy, isElite);
        const last = this.enemies[this.enemies.length - 1];
        if (last) last.isArena = true;
      }

      if (this.arenaWave % 5 === 0) {
        this.spawnLandmarkBoss(
          `arena_boss_${this.arenaWave}`,
          `CHÚA TỂ ĐẤU TRƯỜNG ĐỢT ${this.arenaWave}`,
          waveLevel,
          this.arenaCenterX,
          this.arenaCenterY - 260,
          this.arenaWave >= 15
        );
      }

      soundEngine.playBossWarning();
      this.pushToast(
        `ĐẤU TRƯỜNG — ĐỢT ${this.arenaWave} (Quái Lv.${waveLevel}${this.arenaWave % 5 === 0 ? ' + BOSS!' : ''})`,
        'warning'
      );
      this.emitHud();
    }
  }

  private updateRegionAndDiscovery(dt: number): void {
    const tileX = this.player.x / TILE_SIZE;
    const tileY = this.player.y / TILE_SIZE;
    const distTiles = Math.hypot(tileX, tileY);
    if (distTiles > this.maxDistanceTiles) {
      this.maxDistanceTiles = distTiles;
    }

    this.currentBiome = this.world.getBiomeAtWorld(this.player.x, this.player.y);
    this.currentZoneLevel = this.world.getZoneLevelAtWorld(this.player.x, this.player.y);

    // Find closest landmark name or biome name
    let nearestName = BIOME_LABELS[this.currentBiome].name;
    for (const lm of EARTH_LANDMARKS) {
      const lx = lm.tileX * TILE_SIZE + TILE_SIZE / 2;
      const ly = lm.tileY * TILE_SIZE + TILE_SIZE / 2;
      const d = Math.hypot(this.player.x - lx, this.player.y - ly);
      if (d < 260) {
        nearestName = lm.name;
      }
      if (d < 150 && !this.discoveredLandmarks.has(lm.id)) {
        this.discoveredLandmarks.add(lm.id);
        soundEngine.playQuestComplete();
        this.pushToast(`Khám phá địa danh mới: ${lm.name} (Đã mở Dịch Chuyển Nhanh)!`, 'quest');
        this.spawnRingParticle(lx, ly, '#10B981', 54);
        this.saveNow();
      }
    }
    this.currentLandmarkName = nearestName;

    // Gentle HP regen inside Base (fast) and outside Base (light tactical regen)
    this.baseRegenTimer += dt;
    if (this.baseRegenTimer >= 0.45 && this.hp < this.maxHp && this.hp > 0) {
      this.baseRegenTimer = 0;
      const rate = this.currentBiome === 'BASE' ? 0.14 : 0.008;
      this.hp = Math.min(this.maxHp, this.hp + Math.max(1, Math.round(this.maxHp * rate)));
    }
  }

  // --- BÍ CẢNH (HANG ĐỘNG) INSTANCE LOOP ---

  private updateActiveDungeon(dt: number): void {
    const layout = this.activeDungeon;
    if (!layout) return;
    const dCfg = layout.config;
    const globalD = getActiveSystemConfig().dungeons;

    this.currentZoneLevel = Math.max(1, dCfg.recommendedLevel + Math.floor(dCfg.difficultyBonus / 5));

    // Gentle tactical regen inside cleared cave
    this.baseRegenTimer += dt;
    if (this.baseRegenTimer >= 0.6 && this.hp < this.maxHp && this.hp > 0) {
      this.baseRegenTimer = 0;
      const rate = this.dungeonCleared ? 0.08 : 0.008;
      this.hp = Math.min(this.maxHp, this.hp + Math.max(1, Math.round(this.maxHp * rate)));
    }

    if (this.enemies.length > 0) return;

    if (this.dungeonBossSpawned) {
      if (!this.dungeonCleared) {
        this.dungeonCleared = true;
        this.dungeonChestAvailable = true;
        this.clearedDungeons.add(dCfg.id);
        this.spawnPickup(layout.chestX, layout.chestY + 28, 'magnet', 1);
        soundEngine.playLevelUp();
        this.spawnRingParticle(layout.chestX, layout.chestY, '#FBBF24', 110);
        this.pushToast(
          `CHINH PHỤC BÍ CẢNH ${dCfg.name.toUpperCase()}! Hãy tiến tới Rương Kho Báu Hoàng Kim [E]!`,
          'quest'
        );
        this.saveNow();
        this.emitHud();
      }
      return;
    }

    this.dungeonRoomCooldown -= dt;
    if (this.dungeonRoomCooldown > 0) return;

    if (this.dungeonRoom < dCfg.rooms) {
      this.dungeonRoom += 1;
      this.spawnDungeonRoomWave(layout, this.dungeonRoom);
      this.dungeonRoomCooldown = 1.6;
      this.emitHud();
    } else {
      // Final Chamber Boss!
      this.dungeonBossSpawned = true;
      const bossLv = Math.min(getMaxLevel(), Math.max(1, dCfg.recommendedLevel + dCfg.rooms));
      const isOverlord = dCfg.theme === 'magma_core' || dCfg.recommendedLevel >= 55;
      this.spawnEnemy(isOverlord ? 'rim_overlord' : 'zone_boss', bossLv, layout.bossX, layout.bossY, true);
      const boss = this.enemies[this.enemies.length - 1];
      if (boss) {
        boss.isBoss = true;
        boss.bossPhase = 1;
        boss.maxHp = Math.round(boss.maxHp * globalD.dungeonBossHpMult);
        boss.hp = boss.maxHp;
        boss.damage = Math.round(boss.damage * globalD.dungeonBossDamageMult);
        boss.scrapReward = Math.round(boss.scrapReward * dCfg.scrapBonusMult * globalD.dungeonLootMult);
        boss.bossName = `THỦ LĨNH ${dCfg.name}`.toUpperCase();
        boss.bossTitle = `Thủ Lĩnh ${dCfg.name} · Lv.${bossLv}`;
        boss.portrait = ASSETS.portraitBossFalcon;
      }
      soundEngine.playBossWarning();
      this.pushToast(`CẢNH BÁO BOSS BÍ CẢNH: Thủ Lĩnh ${dCfg.name} (Lv.${bossLv}) xuất hiện!`, 'warning');
      this.emitHud();
    }
  }

  private spawnDungeonRoomWave(layout: DungeonArenaLayout, roomIdx: number): void {
    const dCfg = layout.config;
    const globalD = getActiveSystemConfig().dungeons;
    const waveLv = Math.min(getMaxLevel(), Math.max(1, dCfg.recommendedLevel + roomIdx - 1));
    const themePool: Record<typeof dCfg.theme, EnemyKind[]> = {
      stone_cave: ['soldier', 'flamer', 'sniper', 'heavy_mech'],
      crystal_cavern: ['sniper', 'frost_golem', 'flamer', 'turret'],
      crimson_bunker: ['turret', 'heavy_mech', 'sniper', 'soldier'],
      frost_sanctum: ['frost_golem', 'sniper', 'heavy_mech', 'turret'],
      magma_core: ['magma_tank', 'flamer', 'heavy_mech', 'sniper'],
    };
    const pool = themePool[dCfg.theme];
    const count = dCfg.enemiesPerRoom;

    // Progress deeper toward the boss chamber with each room
    const progress = roomIdx / Math.max(1, dCfg.rooms);
    const centerY = layout.spawnY - progress * (layout.halfLength * 1.42);

    for (let i = 0; i < count; i++) {
      let sx = 0;
      let sy = centerY;
      for (let attempt = 0; attempt < 12; attempt++) {
        const rx = (Math.random() - 0.5) * (layout.halfWidth * 1.5);
        const ry = centerY + (Math.random() - 0.5) * 210;
        const clampedY = Math.max(-layout.halfLength + 55, Math.min(layout.halfLength - 90, ry));
        if (!collidesDungeonArena(layout, rx, clampedY, 22)) {
          sx = rx;
          sy = clampedY;
          break;
        }
      }
      const kind = pool[Math.floor(Math.random() * pool.length)];
      const isElite = i === 0 || (roomIdx >= 2 && i % 4 === 0);
      this.spawnEnemy(kind, waveLv, sx, sy, isElite);
      const mob = this.enemies[this.enemies.length - 1];
      if (mob) {
        mob.scrapReward = Math.round(mob.scrapReward * dCfg.scrapBonusMult * globalD.dungeonLootMult * 0.75);
      }
    }

    soundEngine.playAirdrop();
    this.pushToast(`Bí Cảnh — Phòng ${roomIdx}/${dCfg.rooms}: ${count} kẻ địch xuất hiện!`, 'warning');
  }

  // --- DYNAMIC STREAMING MONSTER SPAWNER (20% OVERWORLD PATROL DENSITY) ---

  private updateDynamicSpawner(dt: number): void {
    this.spawnCheckTimer -= dt;
    if (this.spawnCheckTimer > 0) return;
    this.spawnCheckTimer = 0.65;

    // Despawn regular enemies far from player
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dist = Math.hypot(e.x - this.player.x, e.y - this.player.y);
      if (dist > 1180) {
        this.enemies.splice(i, 1);
      }
    }

    const sysCfg = getActiveSystemConfig();
    const worldCfg = sysCfg.world;
    const patrolDensity = sysCfg.dungeons.overworldPatrolDensity;
    const playerDistTiles = Math.hypot(this.player.x / TILE_SIZE, this.player.y / TILE_SIZE);
    if (playerDistTiles < worldCfg.safeBaseRadiusTiles) return; // Safe inside Earth Base perimeter

    // Check if near any Landmark that should spawn a Regional Boss or Rim Overlord
    for (const lm of EARTH_LANDMARKS) {
      if (lm.id === 'lm_base') continue;
      const lx = lm.tileX * TILE_SIZE + TILE_SIZE / 2;
      const ly = lm.tileY * TILE_SIZE + TILE_SIZE / 2;
      const distToLm = Math.hypot(this.player.x - lx, this.player.y - ly);

      if (distToLm < 620) {
        const alreadySpawned = this.enemies.some((e) => e.landmarkId === lm.id);
        if (!alreadySpawned && lm.recommendedLevel >= worldCfg.bossSpawnMinLandmarkLevel) {
          this.spawnLandmarkBoss(lm.id, lm.name, lm.recommendedLevel, lx, ly - 90, Boolean(lm.isRim));
        }
      }
    }

    if (patrolDensity <= 0) return;
    const rawCap = Math.min(worldCfg.maxMobCap, worldCfg.baseMobCap + Math.floor(this.currentZoneLevel / 14));
    const targetMobCount = Math.max(1, Math.round(rawCap * patrolDensity));
    const currentRegulars = this.enemies.filter((e) => !e.isBoss).length;
    if (currentRegulars >= targetMobCount) return;

    const toSpawn = Math.min(2, targetMobCount - currentRegulars);
    for (let k = 0; k < toSpawn; k++) {
      this.trySpawnBiomeEnemy();
    }
  }

  private pickEnemyKindForBiome(biome: BiomeId, zoneLv: number): EnemyKind {
    const r = Math.random();
    if (r < 0.04) return 'supply_drone';

    switch (biome) {
      case 'SIBERIA':
      case 'HIMALAYA':
      case 'ARCTIC_RIM':
      case 'ANTARCTICA_RIM':
        if (r < 0.36) return 'frost_golem';
        if (r < 0.62) return 'sniper';
        if (r < 0.84) return 'heavy_mech';
        return 'turret';
      case 'ANDES_VOLCANO':
      case 'PACIFIC_RIM':
        if (r < 0.38) return 'magma_tank';
        if (r < 0.68) return 'flamer';
        if (r < 0.88) return 'heavy_mech';
        return 'sniper';
      case 'SAHARA':
      case 'GRAND_CANYON':
      case 'SAVANNAH':
        if (r < 0.34) return 'flamer';
        if (r < 0.62) return 'sniper';
        if (r < 0.84) return 'soldier';
        return 'turret';
      case 'TOKYO_RUINS':
      case 'MARIANA_RIM':
        if (r < 0.4) return 'heavy_mech';
        if (r < 0.66) return 'turret';
        if (r < 0.85) return 'sniper';
        return 'magma_tank';
      default:
        // Inner Earth continents (Lv.1-25)
        if (zoneLv >= 14 && r < 0.22) return 'flamer';
        if (zoneLv >= 10 && r < 0.42) return 'sniper';
        if (zoneLv >= 18 && r < 0.56) return 'turret';
        return 'soldier';
    }
  }

  private trySpawnBiomeEnemy(): void {
    for (let attempt = 0; attempt < 8; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 410 + Math.random() * 340;
      const ex = this.player.x + Math.cos(ang) * dist;
      const ey = this.player.y + Math.sin(ang) * dist;
      const worldCfg = getActiveSystemConfig().world;
      const distTiles = Math.hypot(ex / TILE_SIZE, ey / TILE_SIZE);
      if (distTiles < worldCfg.safeBaseRadiusTiles || distTiles >= WORLD_RADIUS_TILES - 8) continue;

      const tile = this.world.getTile(Math.floor(ex / TILE_SIZE), Math.floor(ey / TILE_SIZE));
      if (isSolidTile(tile)) continue;

      const biome = this.world.getBiomeAtWorld(ex, ey);
      const zoneLv = this.world.getZoneLevelAtWorld(ex, ey);
      const kind = this.pickEnemyKindForBiome(biome, zoneLv);
      const isElite = kind !== 'supply_drone' && Math.random() < worldCfg.eliteSpawnChance;

      this.spawnEnemy(kind, zoneLv, ex, ey, isElite);
      return;
    }
  }

  private spawnEnemy(kind: EnemyKind, level: number, x: number, y: number, isElite: boolean): void {
    const worldCfg = getActiveSystemConfig().world;
    const dm = computeDifficultyModifiers(this.difficulty);
    const hpMult = enemyHpMultiplier(level, this.difficulty) * (isElite ? worldCfg.eliteHpMult : 1);
    const dmgMult = enemyDamageMultiplier(level, this.difficulty) * (isElite ? worldCfg.eliteDamageMult : 1);

    const baseTable: Record<EnemyKind, { hp: number; dmg: number; speed: number; radius: number; z: number; xp: number; scrap: number }> = {
      soldier: { hp: 52, dmg: 11, speed: 84, radius: 13, z: 0, xp: 24, scrap: 14 },
      flamer: { hp: 74, dmg: 13, speed: 78, radius: 14, z: 0, xp: 32, scrap: 18 },
      sniper: { hp: 46, dmg: 18, speed: 68, radius: 13, z: 0, xp: 30, scrap: 18 },
      turret: { hp: 92, dmg: 14, speed: 0, radius: 16, z: 0, xp: 36, scrap: 22 },
      frost_golem: { hp: 135, dmg: 17, speed: 62, radius: 18, z: 0, xp: 48, scrap: 28 },
      magma_tank: { hp: 150, dmg: 19, speed: 58, radius: 19, z: 0, xp: 52, scrap: 32 },
      heavy_mech: { hp: 165, dmg: 20, speed: 64, radius: 19, z: 0, xp: 56, scrap: 35 },
      supply_drone: { hp: 62, dmg: 6, speed: 115, radius: 14, z: 24, xp: 45, scrap: 48 },
      zone_boss: { hp: 680, dmg: 26, speed: 72, radius: 28, z: 0, xp: 260, scrap: 180 },
      rim_overlord: { hp: 1350, dmg: 38, speed: 82, radius: 34, z: 20, xp: 600, scrap: 480 },
    };

    const base = baseTable[kind];
    const maxHp = Math.round(base.hp * hpMult);
    const damage = Math.round(base.dmg * dmgMult);
    const xpReward = Math.round(base.xp * Math.pow(1.066, level - 1) * (isElite ? 2.2 : 1));
    const scrapReward = Math.round(base.scrap * Math.pow(1.058, level - 1) * (isElite ? 2.4 : 1));

    this.enemies.push({
      id: `enemy_${this.enemyIdCounter++}`,
      kind,
      level,
      isElite,
      x,
      y,
      z: base.z,
      vx: 0,
      vy: 0,
      radius: isElite ? base.radius + 3 : base.radius,
      hp: maxHp,
      maxHp,
      speed: base.speed * dm.monsterSpeedMult,
      damage,
      xpReward,
      scrapReward,
      aimAngle: Math.random() * Math.PI * 2,
      walkCycle: 0,
      hitFlash: 0,
      fireCooldown: 0.7 + Math.random() * 0.9,
      stateTimer: 1.5,
      aiPhase: 0,
      homeX: x,
      homeY: y,
    });
  }

  private spawnLandmarkBoss(
    landmarkId: string,
    landmarkName: string,
    level: number,
    x: number,
    y: number,
    isRim: boolean
  ): void {
    const kind: EnemyKind = isRim ? 'rim_overlord' : 'zone_boss';
    this.spawnEnemy(kind, level, x, y, true);
    const boss = this.enemies[this.enemies.length - 1];
    boss.isBoss = true;
    boss.bossPhase = 1;
    boss.landmarkId = landmarkId;
    boss.bossName = isRim ? `CHÚA TỂ ${landmarkName.toUpperCase()}` : `THỦ LĨNH ${landmarkName.toUpperCase()}`;
    boss.bossTitle = isRim ? `Boss Rìa Địa Cầu · Lv.${level}` : `Boss Vùng Đất · Lv.${level}`;
    boss.portrait = ASSETS.portraitBossFalcon;
    soundEngine.playBossWarning();
    this.pushToast(`CẢNH BÁO: ${boss.bossName} (Lv.${level}) xuất hiện!`, 'warning');
  }

  // --- PLAYER & COMPANION COMBAT (3D TPS) + DRONE AUTO-LOOT ---

  private findBestTpsTarget(
    originX: number,
    originY: number,
    maxRange: number,
    requireLineOfSight: boolean,
    maxConeRad = Math.PI
  ): LiveEnemy | null {
    let best: LiveEnemy | null = null;
    let bestScore = Infinity;
    const camAim = this.cameraYaw - Math.PI / 2;

    for (const e of this.enemies) {
      const dx = e.x - originX;
      const dy = e.y - originY;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRange) continue;
      if (requireLineOfSight && !this.hasLineOfSight(originX, originY, e.x, e.y)) continue;

      const angToEnemy = Math.atan2(dy, dx);
      let diff = angToEnemy - camAim;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const absDiff = Math.abs(diff);
      if (absDiff > maxConeRad) continue;

      // Strongly favor enemies aligned with TPS crosshair, with mild distance preference
      const score = absDiff * 340 + dist * 0.55;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  private findClosestEnemyToCursor(
    originX: number,
    originY: number,
    maxRange: number,
    requireLineOfSight: boolean
  ): LiveEnemy | null {
    return this.findBestTpsTarget(originX, originY, maxRange, requireLineOfSight, Math.PI);
  }

  private hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.floor(dist / 22));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = x1 + dx * t;
      const sy = y1 + dy * t;
      if (this.activeDungeon) {
        if (blocksBulletsDungeonArena(this.activeDungeon, sx, sy)) return false;
      } else {
        const tile = this.world.getTile(Math.floor(sx / TILE_SIZE), Math.floor(sy / TILE_SIZE));
        if (blocksBulletsTile(tile)) return false;
      }
    }
    return true;
  }

  private updatePlayerCombat(): void {
    const wDef = getWeaponConfig(this.activeWeapon);
    const camAim = this.cameraYaw - Math.PI / 2;

    // Crosshair aim-assist cone for manual firing, wider lock cone when Auto-Fire is ON
    const crosshairTarget = this.findBestTpsTarget(this.player.x, this.player.y, wDef.range, true, 0.34);
    const autoTarget = this.autoFireEnabled
      ? crosshairTarget ?? this.findBestTpsTarget(this.player.x, this.player.y, wDef.range, true, Math.PI)
      : crosshairTarget;

    this.lastLockedEnemyId = autoTarget ? autoTarget.id : null;

    if (this.manualFireDown) {
      if (crosshairTarget) {
        this.player.aimAngle = Math.atan2(crosshairTarget.y - this.player.y, crosshairTarget.x - this.player.x);
      } else {
        this.player.aimAngle = camAim;
      }
      if (!this.player.isRolling && this.fireCooldown <= 0) {
        this.fireActiveWeapon();
      }
    } else if (this.autoFireEnabled && autoTarget) {
      this.player.aimAngle = Math.atan2(autoTarget.y - this.player.y, autoTarget.x - this.player.x);
      if (!this.player.isRolling && this.fireCooldown <= 0) {
        this.fireActiveWeapon();
      }
    } else {
      // Smoothly orient commando forward along TPS camera look direction
      this.player.aimAngle = camAim;
    }

    if (this.autoFireEnabled && !this.player.isRolling && this.autoGrenadeTimer <= 0) {
      const grenadeTarget = this.findBestTpsTarget(this.player.x, this.player.y, 320, false, Math.PI);
      if (grenadeTarget) {
        this.launchGrenadeAt(grenadeTarget.x, grenadeTarget.y);
        this.autoGrenadeTimer = this.getAutoGrenadeInterval();
        this.playerAttackingTimer = Math.max(this.playerAttackingTimer, 0.5);
      }
    }
  }

  private fireActiveWeapon(): void {
    const dm = computeDifficultyModifiers(this.difficulty);
    const wDef = getWeaponConfig(this.activeWeapon);
    const wLv = this.weaponLevels[this.activeWeapon] ?? 1;
    const isEvolved = this.evolvedWeapons.has(this.activeWeapon);
    const sets = computeActiveSetCounts(this.gear);
    const ach = computeAchievementBonuses(Array.from(this.claimedAchievements));

    const rapidLv = this.perks.rapid_reload ?? 0;
    const comboRateBonus = Math.min(0.2, this.comboCount * 0.008) * dm.playerBonusRatio;
    const overdriveRateBonus = this.overdriveActiveTimer > 0 ? 0.3 * dm.playerPowerMult : 0;
    const evoRateBonus = isEvolved && this.activeWeapon === 'M' ? 0.22 * dm.playerBonusRatio : 0;
    const totalRateMult =
      1 +
      (rapidLv * 0.09 + ach.fireRatePct / 100) * dm.playerBonusRatio +
      comboRateBonus +
      overdriveRateBonus +
      evoRateBonus;

    const fireInterval = Math.max(
      0.036,
      weaponFireIntervalAtLevel(this.activeWeapon, wLv, this.difficulty) / totalRateMult
    );
    this.fireCooldown = fireInterval;
    this.player.muzzleFlash = 0.065;
    this.playerAttackingTimer = 0.48;
    // Crisp TPS recoil punch & reticle expansion
    this.recoilPitch = Math.min(0.08, this.recoilPitch + (this.activeWeapon === 'S' ? 0.045 : this.activeWeapon === 'L' ? 0.035 : 0.018));
    this.recoilSpread = Math.min(1, this.recoilSpread + (this.activeWeapon === 'S' ? 0.48 : 0.22));
    soundEngine.playShoot(this.activeWeapon);

    const extraBarrels = isEvolved && (this.activeWeapon === 'R' || this.activeWeapon === 'L') ? 1 : 0;
    const count = wDef.projectileCount(wLv) + extraBarrels;
    const baseDmg = weaponDamageAtLevel(this.activeWeapon, wLv, this.difficulty);
    const evoDmgMult = isEvolved
      ? 1 + (this.activeWeapon === 'L' ? 0.45 : this.activeWeapon === 'R' ? 0.4 : 0.35) * dm.playerPowerMult
      : 1;
    const volcanicDmgMult = (sets.volcanic ?? 0) >= 2 ? 1 + 0.2 * dm.playerBonusRatio : 1;
    const overdriveDmgMult = this.overdriveActiveTimer > 0 ? 1 + 0.25 * dm.playerPowerMult : 1;
    const firepowerMult =
      (1 + this.attributes.firepower * 0.055 * dm.playerBonusRatio) *
      evoDmgMult *
      volcanicDmgMult *
      overdriveDmgMult *
      (1 + (ach.damagePct * dm.playerBonusRatio) / 100);

    const desertCritChance = (sets.desert ?? 0) >= 2 ? 0.12 * dm.playerBonusRatio : 0;
    const desertCritDmg = (sets.desert ?? 0) >= 2 ? 0.25 * dm.playerBonusRatio : 0;
    const critChance = Math.min(0.85, 0.1 + this.attributes.crit * 0.025 * dm.playerBonusRatio + desertCritChance);
    const critMult = 1.85 + desertCritDmg;

    const ricochetLv = this.perks.ricochet ?? 0;
    const cryoLv = this.perks.cryo_rounds ?? 0;
    const lightningLv = this.perks.chain_lightning ?? 0;

    const bounces = ricochetLv > 0 ? 1 + Math.floor(ricochetLv / 2) : isEvolved && this.activeWeapon === 'R' ? 2 : 0;
    const lightningChance =
      isEvolved && this.activeWeapon === 'M'
        ? 0.55
        : lightningLv > 0
        ? 0.16 + lightningLv * 0.1
        : 0;
    const cryoLevel = isEvolved && this.activeWeapon === 'L' ? Math.max(3, cryoLv) : cryoLv;
    const explosiveRadius = isEvolved && this.activeWeapon === 'S' ? 54 : 0;

    // Spawn at the barrel tip of the custom model when there is one
    const muzzle = this.renderer3d.playerMuzzleOffset;
    const originX = this.player.x + (muzzle ? muzzle.x : Math.cos(this.player.aimAngle) * 18);
    const originY = this.player.y + (muzzle ? muzzle.y : -16 + Math.sin(this.player.aimAngle) * 18);

    const bulletColor = isEvolved ? WEAPON_EVOLUTIONS[this.activeWeapon].color : wDef.color;

    for (let i = 0; i < count; i++) {
      const offset =
        count === 1 ? 0 : (i / (count - 1) - 0.5) * wDef.spreadAngle;
      const angle = this.player.aimAngle + offset;
      const crit = Math.random() < critChance;
      const damage = Math.round(baseDmg * firepowerMult * (crit ? critMult : 1));

      this.projectiles.push({
        height: muzzle?.height,
        x: originX,
        y: originY,
        vx: Math.cos(angle) * wDef.bulletSpeed,
        vy: Math.sin(angle) * wDef.bulletSpeed,
        radius:
          this.activeWeapon === 'L'
            ? isEvolved
              ? 7.5
              : 5
            : this.activeWeapon === 'S'
            ? isEvolved
              ? 5.5
              : 4.5
            : 3.5,
        color: bulletColor,
        glow: wDef.glowColor,
        fromPlayer: true,
        isLaser: this.activeWeapon === 'L',
        angle,
        damage,
        crit,
        life: wDef.range / wDef.bulletSpeed,
        pierce: wDef.pierce || (isEvolved && this.activeWeapon === 'R'),
        hitIds: new Set(),
        attackerLevel: this.level,
        bouncesLeft: bounces,
        explosiveRadius,
        cryoLevel,
        lightningChance,
      });
    }
  }

  private hasEnemiesAroundPlayer(radius: number): boolean {
    for (const e of this.enemies) {
      if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= radius) {
        return true;
      }
    }
    return false;
  }

  private findPickupForDrone(scanRadius: number): LivePickup | null {
    let bestMagnet: LivePickup | null = null;
    let bestMagnetDist = Infinity;
    let bestGear: LivePickup | null = null;
    let bestGearDist = Infinity;
    let bestAny: LivePickup | null = null;
    let bestAnyDist = Infinity;

    for (const p of this.pickups) {
      const dPlayer = Math.hypot(p.x - this.player.x, p.y - this.player.y);
      if (dPlayer > scanRadius) continue;
      const dDrone = Math.hypot(p.x - this.drone.x, p.y - this.drone.y);
      if (p.kind === 'magnet') {
        if (dDrone < bestMagnetDist) {
          bestMagnetDist = dDrone;
          bestMagnet = p;
        }
      } else if (p.kind === 'gear') {
        if (dDrone < bestGearDist) {
          bestGearDist = dDrone;
          bestGear = p;
        }
      }
      if (dDrone < bestAnyDist) {
        bestAnyDist = dDrone;
        bestAny = p;
      }
    }
    return bestMagnet ?? bestGear ?? bestAny;
  }

  private updateCompanions(dt: number): void {
    // --- 1. FLYING DRONE (FALCON-D1): COMBAT + EVOLUTION SKILLS + AUTO-LOOT WHEN CLEAR ---
    if (this.drone.muzzleFlash > 0) this.drone.muzzleFlash -= dt;
    if (this.drone.fireCooldown > 0) this.drone.fireCooldown -= dt;
    if (this.drone.orbitalCooldown > 0) this.drone.orbitalCooldown -= dt;
    if (this.drone.shieldCooldown > 0) this.drone.shieldCooldown -= dt;

    const dm = computeDifficultyModifiers(this.difficulty);
    const sets = computeActiveSetCounts(this.gear);
    const cyberCompanionMult = (sets.cyber ?? 0) >= 2 ? 1 + 0.28 * dm.playerBonusRatio : 1.0;
    const overclockLv = this.perks.drone_overclock ?? 0;
    const rapidLv = this.perks.rapid_reload ?? 0;
    const companionDmgMult = cyberCompanionMult * (1 + overclockLv * 0.18 * dm.playerBonusRatio);
    const companionCdMult = Math.max(0.55, 1 - overclockLv * 0.08 * dm.playerBonusRatio);
    const companionRateMult =
      1 +
      rapidLv * 0.09 * dm.playerBonusRatio +
      (this.overdriveActiveTimer > 0 ? 0.25 * dm.playerPowerMult : 0);

    // Drone Active Skill 2 (Lv.50+): Photon Aegis Shield every 14s
    if (this.droneLevel >= 50 && this.drone.shieldCooldown <= 0 && this.maxShieldHp > 0 && this.shieldHp < this.maxShieldHp) {
      this.drone.shieldCooldown = 14 * companionCdMult;
      this.shieldHp = Math.min(this.maxShieldHp, this.shieldHp + Math.round(this.maxHp * 0.16));
      soundEngine.playShieldPulse();
      this.spawnRingParticle(this.player.x, this.player.y - 12, '#38BDF8', 46);
      this.spawnDamageText(this.player.x, this.player.y - 42, 'DRONE: KHIÊN PHOTON!', '#38BDF8', false);
    }

    this.drone.orbitAngle += dt * 1.4;
    const combatThreatNearby = this.hasEnemiesAroundPlayer(470);
    const playerNotAttacking = !combatThreatNearby && this.playerAttackingTimer <= 0;

    // Drone enters Auto-Loot mode whenever no enemies are around player & player is not attacking!
    const lootTarget = playerNotAttacking ? this.findPickupForDrone(720) : null;

    if (lootTarget) {
      this.drone.lootingPickupId = lootTarget.id;
      this.drone.lockedEnemyId = null;
      this.drone.lockedTargetX = null;
      this.drone.lockedTargetY = null;
      this.drone.lootTargetX = lootTarget.x;
      this.drone.lootTargetY = lootTarget.y;

      const dx = lootTarget.x - this.drone.x;
      const dy = lootTarget.y - this.drone.y;
      const dist = Math.hypot(dx, dy);
      this.drone.aimAngle = Math.atan2(dy, dx);

      const lootFlySpeed = 460 + this.droneLevel * 2.2;
      if (dist > 6) {
        const step = Math.min(dist, lootFlySpeed * dt);
        this.drone.x += (dx / dist) * step;
        this.drone.y += (dy / dist) * step;
      }

      // Collect pickup directly when Drone arrives over it!
      if (dist <= 38) {
        const idx = this.pickups.findIndex((item) => item.id === lootTarget.id);
        if (idx !== -1) {
          const collected = this.pickups[idx];
          this.pickups.splice(idx, 1);
          this.collectPickup(collected, true);
        }
        this.drone.lootingPickupId = null;
        this.drone.lootTargetX = null;
        this.drone.lootTargetY = null;
      }
    } else {
      // Combat / Escort Mode
      this.drone.lootingPickupId = null;
      this.drone.lootTargetX = null;
      this.drone.lootTargetY = null;

      const anchorX = this.player.x + Math.cos(this.drone.orbitAngle) * 44;
      const anchorY = this.player.y - 26 + Math.sin(this.drone.orbitAngle) * 28;
      const followRate = Math.min(1, dt * 6.5);
      this.drone.x += (anchorX - this.drone.x) * followRate;
      this.drone.y += (anchorY - this.drone.y) * followRate;

      const droneTarget = this.findClosestEnemyToCursor(this.player.x, this.player.y, 500, false);
      if (droneTarget) {
        this.drone.lockedEnemyId = droneTarget.id;
        this.drone.lockedTargetX = droneTarget.x;
        this.drone.lockedTargetY = droneTarget.y - 12;
        this.drone.aimAngle = Math.atan2(
          droneTarget.y - (this.drone.y - this.drone.z),
          droneTarget.x - this.drone.x
        );

        // Drone Active Skill 1 (Lv.25+): Orbital Laser Sweep — clears enemy bullets & zaps nearby foes!
        if (this.droneLevel >= 25 && this.drone.orbitalCooldown <= 0 && this.hasEnemiesAroundPlayer(220)) {
          this.drone.orbitalCooldown = 9.0 * companionCdMult;
          soundEngine.playLightning();
          this.spawnRingParticle(this.player.x, this.player.y - 10, '#34D399', 180);
          const sweepDmg = Math.round(
            companionDamageAtLevel('drone', this.droneLevel, this.difficulty) * 2.8 * companionDmgMult
          );
          for (let pIdx = this.projectiles.length - 1; pIdx >= 0; pIdx--) {
            const b = this.projectiles[pIdx];
            if (!b.fromPlayer && Math.hypot(b.x - this.player.x, b.y - this.player.y) <= 185) {
              this.spawnSparkBurst(b.x, b.y, '#34D399', 2);
              this.projectiles.splice(pIdx, 1);
            }
          }
          for (let j = this.enemies.length - 1; j >= 0; j--) {
            const e = this.enemies[j];
            if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 185 + e.radius) {
              this.damageEnemy(e, sweepDmg, true, j);
            }
          }
        }

        if (this.drone.fireCooldown <= 0) {
          const interval = Math.max(0.11, (0.34 - (this.droneLevel - 1) * 0.002) / companionRateMult);
          this.drone.fireCooldown = interval;
          this.drone.muzzleFlash = 0.06;
          soundEngine.playDroneShoot();

          const shots = this.droneLevel >= 80 ? 3 : this.droneLevel >= 40 ? 2 : 1;
          const dmg = Math.round(
            companionDamageAtLevel('drone', this.droneLevel, this.difficulty) *
              (1 + this.attributes.firepower * 0.03 * dm.playerBonusRatio) *
              companionDmgMult
          );
          for (let i = 0; i < shots; i++) {
            const spread = shots === 1 ? 0 : (i / (shots - 1) - 0.5) * 0.14;
            const ang = this.drone.aimAngle + spread;
            this.projectiles.push({
              x: this.drone.x + Math.cos(ang) * 12,
              y: this.drone.y - this.drone.z + 4 + Math.sin(ang) * 12,
              vx: Math.cos(ang) * 700,
              vy: Math.sin(ang) * 700,
              radius: 3.5,
              color: '#34D399',
              glow: '#059669',
              fromPlayer: true,
              source: 'drone',
              angle: ang,
              damage: dmg,
              crit: Math.random() < 0.12 + this.attributes.crit * 0.015,
              life: 0.78,
              pierce: false,
              hitIds: new Set(),
              attackerLevel: this.droneLevel,
            });
          }
        }
      } else {
        this.drone.lockedEnemyId = null;
        this.drone.lockedTargetX = null;
        this.drone.lockedTargetY = null;
        this.drone.aimAngle = this.player.aimAngle;
      }
    }

    // --- 2. ROBOT DOG (K9-IRON) + EVOLUTION SKILLS ---
    if (this.robotDog.muzzleFlash > 0) this.robotDog.muzzleFlash -= dt;
    if (this.robotDog.fireCooldown > 0) this.robotDog.fireCooldown -= dt;
    if (this.robotDog.pounceCooldown > 0) this.robotDog.pounceCooldown -= dt;
    if (this.robotDog.howlCooldown > 0) this.robotDog.howlCooldown -= dt;

    const dogTarget = this.findClosestEnemyToCursor(this.player.x, this.player.y, 440, true);
    let desiredX = this.player.x + Math.cos(this.player.aimAngle + 2.3) * 44;
    let desiredY = this.player.y + Math.sin(this.player.aimAngle + 2.3) * 36;

    if (dogTarget) {
      const angToEnemy = Math.atan2(dogTarget.y - this.player.y, dogTarget.x - this.player.x);
      desiredX = this.player.x + Math.cos(angToEnemy + 0.55) * 62;
      desiredY = this.player.y + Math.sin(angToEnemy + 0.55) * 52;
    }

    const ddx = desiredX - this.robotDog.x;
    const ddy = desiredY - this.robotDog.y;
    const dDist = Math.hypot(ddx, ddy);

    if (dDist > 340) {
      this.robotDog.x = this.player.x + 28;
      this.robotDog.y = this.player.y + 18;
    } else if (dDist > 10) {
      const dogSpeed = Math.min(340, 210 + this.attributes.agility * 3 + this.dogLevel * 1.1);
      const step = Math.min(dDist, dogSpeed * dt);
      this.moveEntityWithCollision(
        this.robotDog,
        (ddx / dDist) * step,
        (ddy / dDist) * step,
        9
      );
      this.robotDog.isMoving = true;
      this.robotDog.walkCycle += dt * 1.25;
      this.robotDog.moveAngle = Math.atan2(ddy, ddx);
    } else {
      this.robotDog.isMoving = false;
    }

    if (dogTarget) {
      this.robotDog.lockedEnemyId = dogTarget.id;
      this.robotDog.lockedTargetX = dogTarget.x;
      this.robotDog.lockedTargetY = dogTarget.y - 12;
      this.robotDog.aimAngle = Math.atan2(
        dogTarget.y - (this.robotDog.y - 16),
        dogTarget.x - this.robotDog.x
      );

      // K9 Active Skill 1 (Lv.25+): Cyber Pounce — lunges & stuns target for 1.6s!
      if (this.dogLevel >= 25 && this.robotDog.pounceCooldown <= 0) {
        const tIdx = this.enemies.findIndex((item) => item.id === dogTarget.id);
        if (tIdx !== -1) {
          this.robotDog.pounceCooldown = 7.5 * companionCdMult;
          soundEngine.playDogPounce();
          this.spawnSparkBurst(dogTarget.x, dogTarget.y - 10, '#E879F9', 12);
          this.spawnRingParticle(dogTarget.x, dogTarget.y, '#C026D3', 42);
          dogTarget.stunTimer = Math.max(dogTarget.stunTimer ?? 0, dogTarget.isBoss ? 0.9 : 1.6);
          const pounceDmg = Math.round(
            companionDamageAtLevel('dog', this.dogLevel, this.difficulty) * 3.5 * companionDmgMult
          );
          this.damageEnemy(dogTarget, pounceDmg, true, tIdx);
        }
      }

      // K9 Active Skill 2 (Lv.50+): Alpha Howl — marks enemies in 260px (+30% damage taken for 5s)!
      if (this.dogLevel >= 50 && this.robotDog.howlCooldown <= 0) {
        this.robotDog.howlCooldown = 13.0 * companionCdMult;
        soundEngine.playDogPounce();
        this.spawnRingParticle(this.robotDog.x, this.robotDog.y, '#E879F9', 240);
        this.spawnDamageText(this.robotDog.x, this.robotDog.y - 34, 'K9: HÚ ĐÁNH DẤU (+30% ST)!', '#E879F9', false);
        for (const e of this.enemies) {
          if (Math.hypot(e.x - this.robotDog.x, e.y - this.robotDog.y) <= 260) {
            e.markedTimer = 5.0;
          }
        }
      }

      if (this.robotDog.fireCooldown <= 0) {
        const interval = Math.max(0.14, (0.42 - (this.dogLevel - 1) * 0.0024) / companionRateMult);
        this.robotDog.fireCooldown = interval;
        this.robotDog.muzzleFlash = 0.07;
        soundEngine.playDogShoot();

        const shots = this.dogLevel >= 60 ? 3 : 2;
        const dmg = Math.round(
          companionDamageAtLevel('dog', this.dogLevel, this.difficulty) *
            (1 + this.attributes.firepower * 0.03 * dm.playerBonusRatio) *
            companionDmgMult
        );
        for (let i = 0; i < shots; i++) {
          const spread = (i / (shots - 1) - 0.5) * 0.14;
          const ang = this.robotDog.aimAngle + spread;
          this.projectiles.push({
            x: this.robotDog.x + Math.cos(ang) * 14,
            y: this.robotDog.y - 16 + Math.sin(ang) * 14,
            vx: Math.cos(ang) * 630,
            vy: Math.sin(ang) * 630,
            radius: 3.5,
            color: '#E879F9',
            glow: '#A21CAF',
            fromPlayer: true,
            source: 'dog',
            angle: ang,
            damage: dmg,
            crit: Math.random() < 0.14 + this.attributes.crit * 0.015,
            life: 0.72,
            pierce: false,
            hitIds: new Set(),
            attackerLevel: this.dogLevel,
          });
        }
      }
    } else {
      this.robotDog.lockedEnemyId = null;
      this.robotDog.lockedTargetX = null;
      this.robotDog.lockedTargetY = null;
      this.robotDog.aimAngle = this.player.aimAngle;
    }
  }

  // --- ENEMY AI ---

  private updateEnemies(dt: number): void {
    let foundBoss: ActiveBossHud | null = null;

    for (const e of this.enemies) {
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.chillTimer && e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);
      if (e.markedTimer && e.markedTimer > 0) e.markedTimer = Math.max(0, e.markedTimer - dt);
      if (e.stunTimer && e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
        continue; // Stunned enemies cannot move or fire!
      }
      const enemyFireRate = computeDifficultyModifiers(this.difficulty).monsterFireRateMult;
      if (e.fireCooldown > 0) {
        e.fireCooldown -= dt * enemyFireRate * (e.chillTimer && e.chillTimer > 0 ? 0.65 : 1);
      }

      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const dist = Math.hypot(dx, dy);
      const angleToPlayer = Math.atan2(dy, dx);
      const cryoLv = this.perks.cryo_rounds ?? 0;
      const slowFactor =
        e.chillTimer && e.chillTimer > 0 ? Math.max(0.35, 1 - (0.24 + cryoLv * 0.08)) : 1;
      const effSpeed = e.speed * slowFactor;

      if (e.isBoss && dist < 760) {
        const phase = e.hp < e.maxHp * 0.35 ? 3 : e.hp < e.maxHp * 0.7 ? 2 : 1;
        e.bossPhase = phase;
        foundBoss = {
          id: e.id,
          name: e.bossName ?? 'BOSS',
          title: e.bossTitle ?? `Lv.${e.level}`,
          level: e.level,
          hp: Math.max(0, Math.round(e.hp)),
          maxHp: e.maxHp,
          phase,
          portrait: e.portrait,
        };
      }

      if (dist > 640 && !e.isBoss) continue;

      e.aimAngle = angleToPlayer;

      if (e.kind === 'turret') {
        if (dist < 420 && e.fireCooldown <= 0) {
          e.fireCooldown = 1.25;
          this.fireEnemyBullet(e, angleToPlayer - 0.08, 340, e.damage, '#F87171', '#DC2626');
          this.fireEnemyBullet(e, angleToPlayer + 0.08, 340, e.damage, '#F87171', '#DC2626');
        }
        continue;
      }

      if (e.kind === 'sniper') {
        if (dist < 200) {
          this.moveEntityWithCollision(e, -Math.cos(angleToPlayer) * e.speed * dt, -Math.sin(angleToPlayer) * e.speed * dt, e.radius);
          e.walkCycle += dt;
        }
        if (e.telegraphTimer && e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (e.telegraphTimer <= 0 && e.telegraphAngle !== undefined) {
            this.fireEnemyBullet(e, e.telegraphAngle, 560, Math.round(e.damage * 1.35), '#38BDF8', '#0284C7', 4.5);
          }
        } else if (dist < 460 && e.fireCooldown <= 0) {
          e.fireCooldown = 2.4;
          e.telegraphTimer = 0.65;
          e.telegraphAngle = angleToPlayer;
        }
        continue;
      }

      if (e.kind === 'supply_drone') {
        const orbit = this.elapsedTime * 1.6 + e.homeX * 0.01;
        e.x += Math.cos(orbit) * e.speed * dt;
        e.y += Math.sin(orbit) * e.speed * dt;
        continue;
      }

      if (e.kind === 'zone_boss' || e.kind === 'rim_overlord') {
        const phase = e.bossPhase ?? 1;
        if (dist > 190) {
          this.moveEntityWithCollision(
            e,
            Math.cos(angleToPlayer) * e.speed * dt,
            Math.sin(angleToPlayer) * e.speed * dt,
            e.radius
          );
          e.walkCycle += dt;
        }
        if (e.fireCooldown <= 0) {
          e.aiPhase = (e.aiPhase + 1) % 3;
          e.fireCooldown = Math.max(0.75, 1.55 - phase * 0.25);

          if (e.aiPhase === 0) {
            const count = e.kind === 'rim_overlord' ? 7 + phase * 2 : 5 + phase;
            for (let i = 0; i < count; i++) {
              const a = angleToPlayer + ((i / (count - 1)) - 0.5) * 1.3;
              this.fireEnemyBullet(e, a, 320 + phase * 30, e.damage, '#F87171', '#DC2626', 5);
            }
          } else if (e.aiPhase === 1) {
            const rings = e.kind === 'rim_overlord' ? 3 : 2;
            for (let k = 0; k < rings; k++) {
              this.telegraphs.push({
                x: this.player.x + (Math.random() - 0.5) * 140,
                y: this.player.y + (Math.random() - 0.5) * 140,
                radius: 56,
                progress: 0,
                color: '#EF4444',
                elapsed: 0,
                duration: 0.9,
                damage: Math.round(e.damage * 1.45),
                attackerLevel: e.level,
              });
            }
          } else {
            const count = e.kind === 'rim_overlord' ? 14 : 10;
            for (let i = 0; i < count; i++) {
              const a = (i / count) * Math.PI * 2 + this.elapsedTime;
              this.fireEnemyBullet(e, a, 270, e.damage, '#FBBF24', '#EA580C', 4.5);
            }
          }
        }
        continue;
      }

      // Standard mobile ground enemies (soldier, flamer, frost_golem, magma_tank, heavy_mech)
      const preferredDist = e.kind === 'flamer' ? 115 : e.kind === 'frost_golem' ? 145 : 185;
      if (dist > preferredDist) {
        this.moveEntityWithCollision(
          e,
          Math.cos(angleToPlayer) * effSpeed * dt,
          Math.sin(angleToPlayer) * effSpeed * dt,
          e.radius
        );
        e.walkCycle += dt;
      } else if (dist < preferredDist * 0.55) {
        this.moveEntityWithCollision(
          e,
          -Math.cos(angleToPlayer) * effSpeed * 0.6 * dt,
          -Math.sin(angleToPlayer) * effSpeed * 0.6 * dt,
          e.radius
        );
        e.walkCycle += dt;
      }

      if (dist < 400 && e.fireCooldown <= 0) {
        if (e.kind === 'flamer') {
          e.fireCooldown = 1.05;
          for (const off of [-0.18, 0, 0.18]) {
            this.fireEnemyBullet(e, angleToPlayer + off, 270, e.damage, '#FB923C', '#EA580C', 4.5);
          }
        } else if (e.kind === 'frost_golem') {
          e.fireCooldown = 1.45;
          for (const off of [-0.22, 0, 0.22]) {
            this.fireEnemyBullet(e, angleToPlayer + off, 290, e.damage, '#7DD3FC', '#0284C7', 5);
          }
        } else if (e.kind === 'magma_tank' || e.kind === 'heavy_mech') {
          e.fireCooldown = 1.5;
          for (const off of [-0.16, 0, 0.16]) {
            this.fireEnemyBullet(e, angleToPlayer + off, 330, e.damage, '#FBBF24', '#DC2626', 5);
          }
        } else {
          e.fireCooldown = 1.35 + Math.random() * 0.4;
          this.fireEnemyBullet(e, angleToPlayer, 310, e.damage, '#F87171', '#DC2626', 3.5);
        }
      }
    }

    this.activeBoss = foundBoss;
  }

  private fireEnemyBullet(
    e: LiveEnemy,
    angle: number,
    speed: number,
    damage: number,
    color: string,
    glow: string,
    radius = 4
  ): void {
    this.projectiles.push({
      x: e.x + Math.cos(angle) * (e.radius + 4),
      y: e.y - 12 + Math.sin(angle) * (e.radius + 4),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      color,
      glow,
      fromPlayer: false,
      angle,
      damage,
      crit: false,
      life: 1.8,
      pierce: false,
      hitIds: new Set(),
      attackerLevel: e.level,
    });
  }

  // --- PROJECTILES, GRENADES, TELEGRAPHS ---

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const b = this.projectiles[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (b.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const blocked = this.activeDungeon
        ? blocksBulletsDungeonArena(this.activeDungeon, b.x, b.y)
        : blocksBulletsTile(this.world.getTile(Math.floor(b.x / TILE_SIZE), Math.floor(b.y / TILE_SIZE)));
      if (blocked) {
        this.spawnSparkBurst(b.x, b.y, b.color, 4);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (b.fromPlayer) {
        let consumed = false;
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (b.hitIds.has(e.id)) continue;
          const dist = Math.hypot(b.x - e.x, b.y - (e.y - e.z - 10));
          if (dist <= e.radius + b.radius + 4) {
            b.hitIds.add(e.id);
            const hitX = e.x;
            const hitY = e.y - e.z - 10;

            if (b.cryoLevel && b.cryoLevel > 0) {
              e.chillTimer = 2.5;
              this.recentSkillProcs.cryo_rounds = 0.7;
            }

            this.damageEnemy(e, b.damage, b.crit, j);

            // Evolved Spread Fire Explosion AoE
            if (b.explosiveRadius && b.explosiveRadius > 0) {
              this.spawnRingParticle(hitX, hitY, '#F97316', b.explosiveRadius);
              const splashDmg = Math.round(b.damage * 0.55);
              for (let s = this.enemies.length - 1; s >= 0; s--) {
                const other = this.enemies[s];
                if (other.id === e.id) continue;
                if (Math.hypot(other.x - hitX, other.y - hitY) <= b.explosiveRadius + other.radius) {
                  this.damageEnemy(other, splashDmg, false, s);
                }
              }
            }

            // Chain Lightning Perk / Evolved M Gatling
            if (b.lightningChance && b.lightningChance > 0 && Math.random() < b.lightningChance) {
              this.triggerChainLightning(hitX, hitY, e.id, Math.round(b.damage * 0.65));
            }

            // Ricochet Perk / Evolved R Nova
            if (!b.pierce) {
              if (b.bouncesLeft && b.bouncesLeft > 0) {
                const nextTarget = this.findNearestEnemyExcluding(hitX, hitY, 260, b.hitIds);
                if (nextTarget) {
                  this.recentSkillProcs.ricochet = 0.7;
                  b.bouncesLeft -= 1;
                  const speed = Math.hypot(b.vx, b.vy);
                  const nang = Math.atan2(nextTarget.y - hitY, nextTarget.x - hitX);
                  b.vx = Math.cos(nang) * speed;
                  b.vy = Math.sin(nang) * speed;
                  b.angle = nang;
                  b.damage = Math.round(b.damage * 0.78);
                  b.life = Math.max(b.life, 0.4);
                  break;
                }
              }
              consumed = true;
              break;
            }
          }
        }
        if (consumed) {
          this.projectiles.splice(i, 1);
        }
      } else {
        const dist = Math.hypot(b.x - this.player.x, b.y - (this.player.y - 12));
        if (dist <= 13 + b.radius) {
          this.damagePlayer(b.damage, b.attackerLevel);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private findNearestEnemyExcluding(
    x: number,
    y: number,
    radius: number,
    excludeIds: Set<string>
  ): LiveEnemy | null {
    let best: LiveEnemy | null = null;
    let bestDist = radius;
    for (const e of this.enemies) {
      if (excludeIds.has(e.id)) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  private triggerChainLightning(startX: number, startY: number, originEnemyId: string, damage: number): void {
    const chainLv = Math.max(1, this.perks.chain_lightning ?? 1);
    const maxJumps = 2 + Math.floor(chainLv / 2);
    const hitSet = new Set<string>([originEnemyId]);
    let cx = startX;
    let cy = startY;
    let jumped = false;

    for (let k = 0; k < maxJumps; k++) {
      const next = this.findNearestEnemyExcluding(cx, cy, 220, hitSet);
      if (!next) break;
      hitSet.add(next.id);
      jumped = true;
      const nx = next.x;
      const ny = next.y - next.z - 12;
      this.lightningArcs.push({
        x1: cx,
        y1: cy,
        x2: nx,
        y2: ny,
        color: '#38BDF8',
        alpha: 1,
        life: 0.16,
        maxLife: 0.16,
      });
      const idx = this.enemies.findIndex((item) => item.id === next.id);
      if (idx !== -1) {
        this.damageEnemy(next, damage, false, idx);
      }
      cx = nx;
      cy = ny;
    }
    if (jumped) {
      this.recentSkillProcs.chain_lightning = 0.75;
      soundEngine.playLightning();
    }
  }

  private updateGrenades(dt: number): void {
    for (let i = this.liveGrenades.length - 1; i >= 0; i--) {
      const g = this.liveGrenades[i];
      g.elapsed += dt;
      const t = Math.min(1, g.elapsed / g.duration);
      g.x = g.startX + (g.targetX - g.startX) * t;
      g.y = g.startY + (g.targetY - g.startY) * t;
      g.z = Math.sin(t * Math.PI) * (g.isSubCluster ? 36 : 58);
      g.fuseRatio = t;

      if (t >= 1) {
        this.explodeGrenade(g);
        this.liveGrenades.splice(i, 1);
      }
    }
  }

  private explodeGrenade(g: LiveGrenade): void {
    soundEngine.playExplosion(!g.isSubCluster);
    this.triggerShake(g.isSubCluster ? 4 : 8, g.isSubCluster ? 0.12 : 0.22);
    this.spawnRingParticle(g.x, g.y, g.isSubCluster ? '#FB923C' : '#F59E0B', g.radius);
    this.spawnSparkBurst(g.x, g.y, '#FB923C', g.isSubCluster ? 8 : 16);

    for (let j = this.enemies.length - 1; j >= 0; j--) {
      const e = this.enemies[j];
      if (Math.hypot(e.x - g.x, e.y - g.y) <= g.radius + e.radius) {
        this.damageEnemy(e, g.damage, true, j);
      }
    }

    // Cluster Grenade Perk: split into mini sub-bombs on impact!
    const clusterLv = this.perks.cluster_grenade ?? 0;
    if (!g.isSubCluster && clusterLv > 0) {
      this.recentSkillProcs.cluster_grenade = 0.85;
      const subCount = 1 + clusterLv;
      const subDmg = Math.round(g.damage * 0.55);
      for (let k = 0; k < subCount; k++) {
        const ang = (k / subCount) * Math.PI * 2 + Math.random() * 0.4;
        const dist = 54 + Math.random() * 32;
        this.liveGrenades.push({
          startX: g.x,
          startY: g.y,
          x: g.x,
          y: g.y,
          targetX: g.x + Math.cos(ang) * dist,
          targetY: g.y + Math.sin(ang) * dist,
          z: 10,
          radius: 64,
          fuseRatio: 0,
          elapsed: 0,
          duration: 0.34,
          damage: subDmg,
          isSubCluster: true,
        });
      }
    }
  }

  private updateTelegraphs(dt: number): void {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i];
      t.elapsed += dt;
      if (t.elapsed < 0) continue; // Staggered airstrike missile delay
      t.progress = Math.min(1, t.elapsed / t.duration);
      if (t.elapsed >= t.duration) {
        soundEngine.playExplosion(Boolean(t.fromPlayer));
        if (t.fromPlayer) {
          this.triggerShake(9, 0.2);
          this.spawnRingParticle(t.x, t.y, '#F59E0B', t.radius);
          this.spawnSparkBurst(t.x, t.y, '#FDE047', 18);
          for (let j = this.enemies.length - 1; j >= 0; j--) {
            const e = this.enemies[j];
            if (Math.hypot(e.x - t.x, e.y - t.y) <= t.radius + e.radius) {
              this.damageEnemy(e, t.damage, true, j);
            }
          }
        } else {
          this.spawnRingParticle(t.x, t.y, '#EF4444', t.radius);
          this.spawnSparkBurst(t.x, t.y, '#F97316', 12);
          if (Math.hypot(this.player.x - t.x, this.player.y - t.y) <= t.radius + 8) {
            this.damagePlayer(t.damage, t.attackerLevel);
          }
        }
        this.telegraphs.splice(i, 1);
      }
    }
  }

  // --- DAMAGE, DEATH, AUTOMATIC LOOT & AUTO-EQUIP ---

  private damageEnemy(e: LiveEnemy, amount: number, crit: boolean, index: number): void {
    let finalAmt = amount;
    if (e.markedTimer && e.markedTimer > 0) {
      finalAmt = Math.round(finalAmt * 1.3);
    }
    const cryoLv = this.perks.cryo_rounds ?? 0;
    if (cryoLv > 0 && e.chillTimer && e.chillTimer > 0) {
      finalAmt = Math.round(finalAmt * (1 + cryoLv * 0.06));
    }

    e.hp -= finalAmt;
    e.hitFlash = 0.09;
    this.hitMarkerAlpha = 1;
    this.hitMarkerCrit = crit;
    soundEngine.playHit(crit);
    this.spawnSparkBurst(e.x, e.y - 12, crit ? '#FDE047' : '#F87171', crit ? 6 : 3);
    this.spawnDamageText(
      e.x + (Math.random() - 0.5) * 14,
      e.y - e.z - 32,
      crit ? `${finalAmt}!` : `${finalAmt}`,
      crit ? '#FDE047' : '#F8FAFC',
      crit
    );

    if (e.hp <= 0) {
      this.handleEnemyKilled(e, index);
    }
  }

  private handleEnemyKilled(e: LiveEnemy, index: number): void {
    this.enemies.splice(index, 1);
    this.totalKills += 1;

    // Combo Streak & Overdrive Charge
    this.comboCount += 1;
    this.comboTimer = 5.0;
    const sysCfg = getActiveSystemConfig();
    const sets = computeActiveSetCounts(this.gear);
    const cyberOverdriveMult = (sets.cyber ?? 0) >= 4 ? 2.0 : 1.0;
    const baseCharge = e.isBoss ? 36 : e.isElite ? 16 : 6.5;
    this.overdriveCharge = Math.min(
      100,
      this.overdriveCharge + baseCharge * cyberOverdriveMult * sysCfg.combat.overdriveChargeMult
    );

    // Vampiric Perk Lifesteal on kill (scaled by difficulty boost ratio)
    const dm = computeDifficultyModifiers(this.difficulty);
    const vampLv = this.perks.vampiric ?? 0;
    if (vampLv > 0 && this.hp > 0 && this.hp < this.maxHp && dm.playerBonusRatio > 0) {
      const healPct = ((2 + vampLv * 1.5) * dm.playerBonusRatio) / 100;
      const heal = Math.max(1, Math.round(this.maxHp * healPct));
      this.hp = Math.min(this.maxHp, this.hp + heal);
      this.recentSkillProcs.vampiric = 0.75;
      this.spawnDamageText(this.player.x + 12, this.player.y - 38, `+${heal}`, '#FB7185', false);
    }

    soundEngine.playExplosion(Boolean(e.isBoss || e.isElite));
    this.spawnSparkBurst(e.x, e.y - 10, '#F59E0B', e.isBoss ? 26 : 12);
    this.spawnRingParticle(e.x, e.y, e.isBoss ? '#EF4444' : '#F59E0B', e.isBoss ? 72 : 34);
    if (e.isBoss) {
      this.triggerShake(11, 0.35);
      this.hitstopTimer = 0.05;
    }

    const luckyLv = this.perks.lucky_scavenger ?? 0;
    const ach = computeAchievementBonuses(Array.from(this.claimedAchievements));
    const lootMult =
      (1 + (luckyLv * 0.16 + ach.lootPct / 100) * dm.playerBonusRatio) * dm.resourceGainMult;
    const luckBonus = luckyLv * 6 * dm.playerBonusRatio;

    // Grant XP
    this.grantXp(Math.max(1, Math.round(e.xpReward * lootMult * sysCfg.economy.xpGainMult)));

    // Drop Scrap
    this.spawnPickup(
      e.x,
      e.y,
      'scrap',
      Math.max(1, Math.round(e.scrapReward * lootMult * sysCfg.economy.scrapGainMult))
    );

    // Drop consumables occasionally
    if (Math.random() < (e.isBoss ? 0.9 : sysCfg.economy.medkitDropChance)) {
      this.spawnPickup(e.x + (Math.random() - 0.5) * 28, e.y + (Math.random() - 0.5) * 24, 'medkit', 1);
    }
    if (Math.random() < (e.isBoss ? 0.9 : sysCfg.economy.grenadeDropChance)) {
      this.spawnPickup(e.x + (Math.random() - 0.5) * 28, e.y + (Math.random() - 0.5) * 24, 'grenade', 1);
    }

    // Medium drop rate for Global Vacuum Magnet item (pulls ALL drops on the entire map!)
    const magnetChance =
      e.isBoss || e.isConvoy
        ? sysCfg.economy.magnetDropChanceBoss
        : e.isElite
        ? sysCfg.economy.magnetDropChanceElite
        : sysCfg.economy.magnetDropChanceNormal;
    if (Math.random() < magnetChance) {
      this.spawnPickup(e.x + (Math.random() - 0.5) * 34, e.y + (Math.random() - 0.5) * 28, 'magnet', 1);
    }

    // Drop Biome-Themed Clothing / Armor Gear!
    const dropBiome = this.world.getBiomeAtWorld(e.x, e.y);
    const gearDropChance =
      e.isBoss || e.isConvoy
        ? 1.0
        : e.isElite || e.kind === 'supply_drone'
        ? 1.0
        : sysCfg.economy.gearDropChanceNormal;
    const gearRolls = e.kind === 'rim_overlord' ? 3 : e.isBoss || e.isConvoy ? 2 : 1;
    for (let r = 0; r < gearRolls; r++) {
      if (Math.random() < gearDropChance) {
        const luck =
          luckBonus +
          (e.kind === 'rim_overlord' ? 42 : e.isBoss || e.isConvoy ? 28 : e.isElite ? 16 : 0);
        const item = generateGearDrop(e.level, undefined, undefined, luck, dropBiome);
        this.spawnPickup(
          e.x + (Math.random() - 0.5) * 44,
          e.y + (Math.random() - 0.5) * 36,
          'gear',
          1,
          item
        );
      }
    }

    // Convoy kill celebration
    if (e.isConvoy) {
      this.activeConvoyEnemyId = null;
      this.worldEventSpawnTimer = 65;
      this.pushToast('Hạ gục Drone Kho Báu Hoàng Kim! Rơi trang bị quý & Nam Châm Hút Đồ!', 'reward');
    }

    // Zone Boss / Rim Boss reward: queue a 3-Card Perk Draft!
    if (e.isBoss && !e.isArena) {
      this.queuePerkDraft(false);
    }

    // Rim Boss Victory Tracking
    if (e.kind === 'rim_overlord' && e.landmarkId) {
      const firstClear = !this.defeatedRimBosses.has(e.landmarkId);
      this.defeatedRimBosses.add(e.landmarkId);
      this.pushToast(
        `CHIẾN THẮNG! Đã hạ gục Chúa Tể Rìa Địa Cầu Lv.${e.level} (${this.defeatedRimBosses.size}/4)!`,
        'quest'
      );
      this.saveNow();
      if (firstClear && this.defeatedRimBosses.size >= 4) {
        this.callbacks.onVictory();
      }
    }
  }

  private damagePlayer(rawAmount: number, attackerLevel: number): void {
    if (this.player.invulnTimer > 0 || this.hp <= 0) return;

    const reduction = computeDamageReduction(this.totalDef, attackerLevel);
    let finalDamage = Math.max(1, Math.round(rawAmount * (1 - reduction)));
    this.shieldRegenDelay = 8.0;

    // Energy Shield absorbs damage first!
    if (this.shieldHp > 0) {
      const absorbed = Math.min(this.shieldHp, finalDamage);
      this.shieldHp -= absorbed;
      finalDamage -= absorbed;
      this.spawnSparkBurst(this.player.x, this.player.y - 14, '#38BDF8', 7);
      if (finalDamage <= 0) {
        this.player.invulnTimer = 0.28;
        this.spawnDamageText(this.player.x, this.player.y - 40, `KHIÊN -${absorbed}`, '#38BDF8', false);
        return;
      }
    }

    this.hp = Math.max(0, this.hp - finalDamage);
    this.player.hitFlash = 0.14;
    this.player.invulnTimer = 0.42;
    soundEngine.playPlayerHurt();
    this.triggerShake(6, 0.16);
    this.spawnDamageText(this.player.x, this.player.y - 38, `-${finalDamage}`, '#F87171', false);

    if (this.hp <= 0) {
      this.saveNow();
      this.callbacks.onGameOver();
    }
  }

  private grantXp(amount: number): void {
    const maxLv = getMaxLevel();
    if (this.level >= maxLv) return;
    this.xp += amount;
    let leveledUp = false;
    let shouldOfferDraft = false;
    while (this.level < maxLv && this.xp >= xpRequiredForLevel(this.level)) {
      this.xp -= xpRequiredForLevel(this.level);
      this.level += 1;
      this.skillPoints += 2;
      leveledUp = true;
      if (this.level === 2 || this.level % 3 === 2) {
        shouldOfferDraft = true;
      }
    }
    if (leveledUp) {
      this.recomputeStats(true);
      this.hp = this.maxHp;
      soundEngine.playLevelUp();
      this.spawnRingParticle(this.player.x, this.player.y, '#FBBF24', 56);
      this.spawnDamageText(this.player.x, this.player.y - 46, `LÊN CẤP ${this.level}!`, '#FBBF24', true);
      this.pushToast(`Chúc mừng! Đặc nhiệm đạt Cấp ${this.level}/${maxLv} (+2 Điểm Kỹ Năng)!`, 'quest');
      this.saveNow();
      if (shouldOfferDraft) {
        this.queuePerkDraft(true);
      }
    }
  }

  private spawnPickup(
    x: number,
    y: number,
    kind: LivePickup['kind'],
    amount: number,
    gearItem?: GearItem
  ): void {
    const ang = Math.random() * Math.PI * 2;
    this.pickups.push({
      id: `pk_${this.pickupIdCounter++}`,
      x,
      y,
      kind,
      amount,
      bobPhase: Math.random() * Math.PI * 2,
      gearItem,
      rarity: gearItem?.rarity,
      vx: Math.cos(ang) * 75,
      vy: Math.sin(ang) * 75,
      life: 45,
    });
  }

  private updatePickups(dt: number): void {
    const globalVacuum = this.magnetSweepTimer > 0;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.88;
      p.vy *= 0.88;

      const dx = this.player.x - p.x;
      const dy = this.player.y - p.y;
      const dist = Math.hypot(dx, dy);

      if (globalVacuum && dist > 1) {
        // Global Vacuum Magnet sweeps EVERY dropped item across the entire map straight to player!
        const pull = Math.min(dist, 980 * dt);
        p.x += (dx / dist) * pull;
        p.y += (dy / dist) * pull;
      } else if (dist < 105 && dist > 1) {
        const pull = 360 * dt;
        p.x += (dx / dist) * pull;
        p.y += (dy / dist) * pull;
      }

      if (dist < (globalVacuum ? 34 : 24)) {
        this.pickups.splice(i, 1);
        this.collectPickup(p, false);
      }
    }
  }

  private collectPickup(p: LivePickup, byDrone: boolean): void {
    this.totalLootCollected += 1;
    const fxX = byDrone ? this.drone.x : this.player.x;
    const fxY = byDrone ? this.drone.y - 26 : this.player.y - 34;

    if (p.kind === 'magnet') {
      this.magnetSweepTimer = getActiveSystemConfig().economy.magnetSweepDurationSec;
      soundEngine.playShieldPulse();
      this.spawnRingParticle(this.player.x, this.player.y, '#38BDF8', 165);
      this.spawnSparkBurst(this.player.x, this.player.y - 10, '#38BDF8', 16);
      this.spawnDamageText(fxX, fxY, 'NAM CHÂM HÚT TOÀN BẢN ĐỒ!', '#38BDF8', true);
      return;
    } else if (p.kind === 'scrap') {
      this.scrap += p.amount;
      soundEngine.playPickup();
      this.spawnDamageText(fxX, fxY, `+${p.amount} Scrap`, '#FBBF24', false);
    } else if (p.kind === 'medkit') {
      const maxM = computeMaxMedkits(this.pouchLevel);
      if (this.medkits < maxM) {
        this.medkits += p.amount;
        soundEngine.playPickup();
        this.spawnDamageText(fxX, fxY, '+1 Túi Y Tế', '#34D399', false);
      } else {
        this.scrap += 25;
        soundEngine.playPickup();
        this.spawnDamageText(fxX, fxY, '+25 Scrap', '#FBBF24', false);
      }
    } else if (p.kind === 'grenade') {
      const maxG = computeMaxGrenades(this.pouchLevel);
      if (this.grenades < maxG) {
        this.grenades += p.amount;
        soundEngine.playPickup();
        this.spawnDamageText(fxX, fxY, '+1 Lựu Đạn', '#FB923C', false);
      } else {
        this.scrap += 20;
        soundEngine.playPickup();
        this.spawnDamageText(fxX, fxY, '+20 Scrap', '#FBBF24', false);
      }
    } else if (p.kind === 'gear' && p.gearItem) {
      const dropped = p.gearItem;
      const current = this.gear[dropped.slot];
      const rConf = RARITY_CONFIG[dropped.rarity];

      if (dropped.powerScore > current.powerScore) {
        // Auto-Equip better gear while keeping slot Upgrade Level!
        const salvage = computeSalvageValue(current);
        this.gear[dropped.slot] = dropped;
        this.scrap += salvage;
        this.recomputeStats(true);
        soundEngine.playQuestComplete();
        this.spawnRingParticle(this.player.x, this.player.y, rConf.color, 44);
        this.spawnDamageText(
          fxX,
          fxY,
          `TỰ MẶC: ${dropped.name} Lv.${dropped.itemLevel}!`,
          rConf.color,
          true
        );
        this.pushToast(
          `${byDrone ? 'Drone nhặt & tự mặc' : 'Tự mặc đồ xịn hơn'}: ${dropped.name} [${rConf.label} · Lv.${dropped.itemLevel}] (+${salvage} Scrap tách đồ cũ)`,
          'reward'
        );
      } else {
        // Auto-salvage weaker item directly into Scrap
        const salvage = computeSalvageValue(dropped);
        this.scrap += salvage;
        soundEngine.playPickup();
        this.spawnDamageText(fxX, fxY, `Tách đồ +${salvage} Scrap`, '#CBD5E1', false);
      }
    }
  }

  // --- INTERACTION & PARTICLES ---

  private updateInteractPrompt(): void {
    if (this.activeDungeon) {
      if (this.dungeonChestAvailable) {
        const dChest = Math.hypot(
          this.player.x - this.activeDungeon.chestX,
          this.player.y - this.activeDungeon.chestY
        );
        if (dChest < 92) {
          this.interactPrompt = {
            label: 'Mở Rương Kho Báu Bí Cảnh',
            sublabel: `Nhấn E để nhận Trang Bị ${RARITY_CONFIG[this.activeDungeon.config.guaranteedRarity].label} & Thẻ Kỹ Năng`,
            kind: 'dungeon_chest',
            id: this.activeDungeon.config.id,
          };
          return;
        }
      }

      const dExit = Math.hypot(
        this.player.x - this.activeDungeon.exitX,
        this.player.y - this.activeDungeon.exitY
      );
      if (dExit < 96) {
        this.interactPrompt = {
          label: 'Cổng Rời Bí Cảnh',
          sublabel: `Nhấn E để quay lại Địa Cầu (${this.activeDungeon.config.name})`,
          kind: 'dungeon_exit',
          id: this.activeDungeon.config.id,
        };
        return;
      }

      this.interactPrompt = null;
      return;
    }

    for (const npc of NPCS) {
      const nx = npc.tileX * TILE_SIZE + TILE_SIZE / 2;
      const ny = npc.tileY * TILE_SIZE + TILE_SIZE / 2;
      if (Math.hypot(this.player.x - nx, this.player.y - ny) < 82) {
        this.interactPrompt = {
          label: `Nói chuyện với ${npc.name}`,
          sublabel: npc.roleTitle,
          kind: 'npc',
          id: npc.id,
        };
        return;
      }
    }

    const caves = getActiveSystemConfig().dungeons.items;
    for (const dg of caves) {
      const px = (dg.portalTileX + 0.5) * TILE_SIZE;
      const py = (dg.portalTileY + 0.5) * TILE_SIZE;
      if (Math.hypot(this.player.x - px, this.player.y - py) < 104) {
        this.interactPrompt = {
          label: `Vào Bí Cảnh: ${dg.name}`,
          sublabel: `Lv.${dg.recommendedLevel} · ${dg.rooms} phòng + Boss (Nhấn E)`,
          kind: 'dungeon_portal',
          id: dg.id,
        };
        return;
      }
    }

    for (const lm of EARTH_LANDMARKS) {
      const lx = lm.tileX * TILE_SIZE + TILE_SIZE / 2;
      const ly = lm.tileY * TILE_SIZE + TILE_SIZE / 2;
      if (Math.hypot(this.player.x - lx, this.player.y - ly) < 82) {
        this.interactPrompt = {
          label: `Trạm ${lm.name}`,
          sublabel: 'Nhấn E để mở Bản Đồ Địa Cầu & Bí Cảnh',
          kind: 'landmark',
          id: lm.id,
        };
        return;
      }
    }

    this.interactPrompt = null;
  }

  private triggerInteract(): void {
    if (!this.interactPrompt) return;
    if (this.interactPrompt.kind === 'npc') {
      this.callbacks.onOpenNpc(this.interactPrompt.id);
    } else if (this.interactPrompt.kind === 'dungeon_portal') {
      this.enterDungeon(this.interactPrompt.id);
    } else if (this.interactPrompt.kind === 'dungeon_chest') {
      this.openDungeonChest();
    } else if (this.interactPrompt.kind === 'dungeon_exit') {
      this.leaveDungeon();
    } else {
      this.interactWithLandmark(this.interactPrompt.id);
    }
  }

  private interactWithLandmark(landmarkId: string): void {
    this.discoveredLandmarks.add(landmarkId);
    this.callbacks.onOpenWorldMap();
  }

  private updateParticlesAndTexts(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
      if (p.grow) p.size += p.grow * dt;
      p.alpha = p.life / p.maxLife;
    }

    for (let i = this.damageTexts.length - 1; i >= 0; i--) {
      const t = this.damageTexts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.damageTexts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
      t.alpha = Math.min(1, (t.life / t.maxLife) * 1.4);
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      const arc = this.lightningArcs[i];
      arc.life -= dt;
      if (arc.life <= 0) {
        this.lightningArcs.splice(i, 1);
        continue;
      }
      arc.alpha = Math.max(0, arc.life / Math.max(0.01, arc.maxLife));
    }
  }

  // --- COLLISION ---

  private moveEntityWithCollision(
    ent: { x: number; y: number },
    dx: number,
    dy: number,
    radius: number
  ): void {
    if (dx !== 0 && !this.collidesWorld(ent.x + dx, ent.y, radius)) {
      ent.x += dx;
    }
    if (dy !== 0 && !this.collidesWorld(ent.x, ent.y + dy, radius)) {
      ent.y += dy;
    }
  }

  private collidesWorld(x: number, y: number, radius: number): boolean {
    if (this.activeDungeon) {
      return collidesDungeonArena(this.activeDungeon, x, y, radius);
    }
    const offsets = [
      [-radius, -radius],
      [radius, -radius],
      [-radius, radius],
      [radius, radius],
    ];
    for (const [ox, oy] of offsets) {
      const c = Math.floor((x + ox) / TILE_SIZE);
      const r = Math.floor((y + oy) / TILE_SIZE);
      if (isSolidTile(this.world.getTile(c, r))) return true;
    }
    const nearbyProps = this.world.getPropsInBounds(x - 42, y - 42, x + 42, y + 42);
    for (const p of nearbyProps) {
      if (!p.solid) continue;
      if (Math.hypot(x - p.x, y - p.y) < radius + p.radius) return true;
    }
    return false;
  }

  // --- FX HELPERS ---

  private triggerShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private spawnSparkBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 50 + Math.random() * 140;
      const life = 0.22 + Math.random() * 0.24;
      this.particles.push({
        x,
        y,
        z: 6 + Math.random() * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 30,
        size: 3 + Math.random() * 3,
        color,
        alpha: 1,
        life,
        maxLife: life,
      });
    }
  }

  private spawnDustBurst(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 25 + Math.random() * 55;
      const life = 0.28 + Math.random() * 0.2;
      this.particles.push({
        x,
        y,
        z: 2,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        vz: 12,
        size: 4 + Math.random() * 3,
        color: '#CBD5E1',
        alpha: 0.7,
        life,
        maxLife: life,
      });
    }
  }

  private spawnRingParticle(x: number, y: number, color: string, endRadius: number): void {
    this.particles.push({
      x,
      y,
      z: 4,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 10,
      color,
      alpha: 0.9,
      shape: 'ring',
      life: 0.34,
      maxLife: 0.34,
      grow: (endRadius - 10) / 0.34,
    });
  }

  private spawnDamageText(x: number, y: number, text: string, color: string, crit: boolean): void {
    this.damageTexts.push({
      x,
      y,
      text,
      color,
      crit,
      alpha: 1,
      vy: crit ? -38 : -28,
      life: crit ? 0.95 : 0.72,
      maxLife: crit ? 0.95 : 0.72,
    });
  }

  private pushToast(text: string, tone: ToastMessage['tone']): void {
    this.callbacks.onToast({
      id: this.toastSeq++,
      text,
      tone,
    });
  }

  // --- HUD SNAPSHOT ---

  private emitHud(): void {
    const pTileX = Math.floor(this.player.x / TILE_SIZE);
    const pTileY = Math.floor(this.player.y / TILE_SIZE);
    const radarRadius = 36;
    const minimapEntities: MinimapEntity[] = [];

    if (this.activeDungeon) {
      // Inside Bí Cảnh: show Exit Portal, Boss Chest, and Enemies relative to player
      const exDx = Math.floor(this.activeDungeon.exitX / TILE_SIZE) - pTileX;
      const exDy = Math.floor(this.activeDungeon.exitY / TILE_SIZE) - pTileY;
      if (Math.abs(exDx) <= radarRadius && Math.abs(exDy) <= radarRadius) {
        minimapEntities.push({ dx: exDx, dy: exDy, kind: 'dungeon' });
      }
      if (this.dungeonChestAvailable) {
        const chDx = Math.floor(this.activeDungeon.chestX / TILE_SIZE) - pTileX;
        const chDy = Math.floor(this.activeDungeon.chestY / TILE_SIZE) - pTileY;
        if (Math.abs(chDx) <= radarRadius && Math.abs(chDy) <= radarRadius) {
          minimapEntities.push({ dx: chDx, dy: chDy, kind: 'event' });
        }
      }
    } else {
      for (const npc of NPCS) {
        const dx = npc.tileX - pTileX;
        const dy = npc.tileY - pTileY;
        if (Math.abs(dx) <= radarRadius && Math.abs(dy) <= radarRadius) {
          minimapEntities.push({ dx, dy, kind: 'npc' });
        }
      }

      for (const lm of EARTH_LANDMARKS) {
        const dx = lm.tileX - pTileX;
        const dy = lm.tileY - pTileY;
        if (Math.abs(dx) <= radarRadius && Math.abs(dy) <= radarRadius) {
          minimapEntities.push({
            dx,
            dy,
            kind: 'landmark',
            unlocked: this.discoveredLandmarks.has(lm.id),
          });
        }
      }

      for (const dg of getActiveSystemConfig().dungeons.items) {
        const dx = dg.portalTileX - pTileX;
        const dy = dg.portalTileY - pTileY;
        if (Math.abs(dx) <= radarRadius && Math.abs(dy) <= radarRadius) {
          minimapEntities.push({
            dx,
            dy,
            kind: 'dungeon',
            unlocked: this.clearedDungeons.has(dg.id),
          });
        }
      }
    }

    for (const e of this.enemies) {
      const dx = Math.floor(e.x / TILE_SIZE) - pTileX;
      const dy = Math.floor(e.y / TILE_SIZE) - pTileY;
      if (Math.abs(dx) <= radarRadius && Math.abs(dy) <= radarRadius) {
        minimapEntities.push({
          dx,
          dy,
          kind: e.isBoss ? 'boss' : e.isElite ? 'elite' : 'enemy',
        });
      }
    }

    for (const pk of this.pickups) {
      if (pk.kind !== 'gear' && pk.kind !== 'magnet') continue;
      const dx = Math.floor(pk.x / TILE_SIZE) - pTileX;
      const dy = Math.floor(pk.y / TILE_SIZE) - pTileY;
      if (Math.abs(dx) <= radarRadius && Math.abs(dy) <= radarRadius) {
        minimapEntities.push({ dx, dy, kind: pk.kind === 'magnet' ? 'event' : 'loot' });
      }
    }

    // Active World Event (Air-Drop or Golden Convoy)
    let worldEvent: WorldEventHud | null = null;
    if (!this.activeDungeon) {
      if (this.activeAirDrop) {
        const drop = this.activeAirDrop;
        const dx = Math.floor(drop.x / TILE_SIZE) - pTileX;
        const dy = Math.floor(drop.y / TILE_SIZE) - pTileY;
        if (Math.abs(dx) <= radarRadius && Math.abs(dy) <= radarRadius) {
          minimapEntities.push({ dx, dy, kind: 'event' });
        }
        worldEvent = {
          kind: 'airdrop',
          label: drop.z > 4 ? 'Hòm Tiếp Tế đang rơi' : 'Chiếm Hòm Tiếp Tế',
          distanceMeters: Math.round(Math.hypot(drop.x - this.player.x, drop.y - this.player.y) / TILE_SIZE),
          progressPct: Math.round(drop.captureProgress * 100),
          timeLeftSec: Math.max(0, Math.ceil(drop.timeLeft)),
        };
      } else if (this.activeConvoyEnemyId) {
        const convoy = this.enemies.find((e) => e.id === this.activeConvoyEnemyId);
        if (convoy) {
          const dx = Math.floor(convoy.x / TILE_SIZE) - pTileX;
          const dy = Math.floor(convoy.y / TILE_SIZE) - pTileY;
          if (Math.abs(dx) <= radarRadius && Math.abs(dy) <= radarRadius) {
            minimapEntities.push({ dx, dy, kind: 'event' });
          }
          worldEvent = {
            kind: 'convoy',
            label: 'Drone Kho Báu Hoàng Kim',
            distanceMeters: Math.round(Math.hypot(convoy.x - this.player.x, convoy.y - this.player.y) / TILE_SIZE),
            progressPct: Math.round((convoy.hp / Math.max(1, convoy.maxHp)) * 100),
            timeLeftSec: 0,
          };
        }
      }
    }

    let lockedTargetName: string | null = null;
    const lockedId = this.lastLockedEnemyId ?? this.drone.lockedEnemyId ?? this.robotDog.lockedEnemyId;
    if (lockedId) {
      const found = this.enemies.find((e) => e.id === lockedId);
      if (found) {
        lockedTargetName = found.bossName ?? `${ENEMY_DISPLAY_NAMES[found.kind]} Lv.${found.level}`;
      }
    }

    const damageReductionPct = Math.round(
      computeDamageReduction(this.totalDef, this.currentZoneLevel) * 100
    );
    const activeSetCounts = computeActiveSetCounts(this.gear);
    const arenaRemaining = this.arenaActive ? this.enemies.filter((e) => e.isArena).length : 0;

    const dungeonHud: ActiveDungeonHud | null = this.activeDungeon
      ? {
          id: this.activeDungeon.config.id,
          name: this.activeDungeon.config.name,
          theme: this.activeDungeon.config.theme,
          recommendedLevel: this.activeDungeon.config.recommendedLevel,
          currentRoom: Math.max(1, this.dungeonRoom),
          totalRooms: this.activeDungeon.config.rooms,
          enemiesRemaining: this.enemies.length,
          roomCleared: this.enemies.length === 0 && !this.dungeonCleared,
          bossSpawned: this.dungeonBossSpawned,
          cleared: this.dungeonCleared,
          chestAvailable: this.dungeonChestAvailable,
        }
      : null;

    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      shieldHp: Math.round(this.shieldHp),
      maxShieldHp: Math.round(this.maxShieldHp),
      totalDef: this.totalDef,
      damageReductionPct,
      stamina: Math.round(this.stamina),
      maxStamina: this.maxStamina,
      level: this.level,
      maxLevel: getMaxLevel(),
      xp: Math.round(this.xp),
      xpToNext: xpRequiredForLevel(this.level),
      skillPoints: this.skillPoints,
      scrap: Math.round(this.scrap),
      medkits: this.medkits,
      maxMedkits: computeMaxMedkits(this.pouchLevel),
      grenades: this.grenades,
      maxGrenades: computeMaxGrenades(this.pouchLevel),
      activeWeapon: this.activeWeapon,
      unlockedWeapons: Array.from(this.unlockedWeapons),
      weaponLevels: { ...this.weaponLevels },
      evolvedWeapons: Array.from(this.evolvedWeapons),
      gear: {
        helmet: { ...this.gear.helmet },
        jacket: { ...this.gear.jacket },
        pants: { ...this.gear.pants },
        boots: { ...this.gear.boots },
      },
      gearUpgradeLevels: { ...this.gearUpgradeLevels },
      activeSetCounts,
      droneLevel: this.droneLevel,
      dogLevel: this.dogLevel,
      pouchLevel: this.pouchLevel,
      attributes: { ...this.attributes },
      perks: { ...this.perks },
      pendingPerkDrafts: this.pendingPerkDrafts,
      perkDraftChoices: this.perkDraftChoices ? [...this.perkDraftChoices] : null,
      claimedAchievements: Array.from(this.claimedAchievements),
      claimableAchievements: this.getClaimableAchievements(),
      overdriveCharge: Math.round(this.overdriveCharge),
      overdriveActiveTimer: this.overdriveActiveTimer,
      comboCount: this.comboCount,
      comboTimer: this.comboTimer,
      worldEvent,
      arena: {
        active: this.arenaActive,
        wave: this.arenaWave,
        bestWave: this.bestArenaWave,
        enemiesRemaining: arenaRemaining,
        nextWaveCountdown: Math.max(0, this.arenaNextWaveTimer),
      },
      dungeon: dungeonHud,
      clearedDungeons: Array.from(this.clearedDungeons),
      tps: {
        cameraYaw: this.cameraYaw,
        pointerLocked: this.pointerLocked,
        targetLocked: this.lastLockedEnemyId !== null,
        hitMarkerAlpha: this.hitMarkerAlpha,
        hitMarkerCrit: this.hitMarkerCrit,
        recoilSpread: this.recoilSpread,
      },
      skillState: {
        overdriveDurationSec: getActiveSystemConfig().combat.overdriveDurationSec,
        dodgeActiveTimer: Math.max(0, this.player.rollTimer),
        recentProcs: { ...this.recentSkillProcs },
      },
      biome: this.currentBiome,
      landmarkName: this.activeDungeon
        ? `Bí Cảnh · ${this.activeDungeon.config.name}`
        : this.arenaActive
        ? `Đấu Trường — Đợt ${this.arenaWave}`
        : this.currentLandmarkName,
      zoneLevel: this.currentZoneLevel,
      distanceFromBase: this.activeDungeon ? 0 : Math.round(Math.hypot(pTileX, pTileY)),
      worldRadiusTiles: WORLD_RADIUS_TILES,
      playerTileX: pTileX,
      playerTileY: pTileY,
      activeBoss: this.activeBoss,
      interactPrompt: this.interactPrompt,
      discoveredLandmarks: Array.from(this.discoveredLandmarks),
      defeatedRimBosses: Array.from(this.defeatedRimBosses),
      totalKills: this.totalKills,
      totalLootCollected: this.totalLootCollected,
      maxDistanceTiles: Math.round(this.maxDistanceTiles),
      playTimeSec: Math.round(this.playTimeSec),
      minimapEntities,
      grenadeCooldown: this.grenadeCooldown,
      autoGrenadeCooldown: this.autoGrenadeTimer,
      autoGrenadeInterval: this.getAutoGrenadeInterval(),
      companions: {
        droneLocked: this.drone.lockedEnemyId !== null,
        droneLooting: this.drone.lootingPickupId !== null,
        droneTier: computeCompanionTier(this.droneLevel),
        dogLocked: this.robotDog.lockedEnemyId !== null,
        dogTier: computeCompanionTier(this.dogLevel),
        lockedTargetName,
      },
      autoFireEnabled: this.autoFireEnabled,
      combatPower: this.computeCombatPower(),
      difficulty: this.difficulty,
      perf: this.perfStats,
    });
  }

  // --- THREE.JS 3D TPS RENDERER ---

  private render(): void {
    const lockedId = this.lastLockedEnemyId ?? this.drone.lockedEnemyId ?? this.robotDog.lockedEnemyId;
    this.renderer3d.render({
      elapsedTime: this.elapsedTime,
      dt: this.lastDt,
      biome: this.currentBiome,
      cameraYaw: this.cameraYaw,
      cameraPitch: this.cameraPitch,
      shakeIntensity: this.shakeIntensity,
      shakeTimer: this.shakeTimer,
      recoilPitch: this.recoilPitch,
      player: this.player,
      drone: this.drone,
      robotDog: this.robotDog,
      enemies: this.enemies,
      projectiles: this.projectiles,
      grenades: this.liveGrenades,
      telegraphs: this.telegraphs,
      pickups: this.pickups,
      particles: this.particles,
      damageTexts: this.damageTexts,
      lightningArcs: this.lightningArcs,
      activeAirDrop: this.activeAirDrop,
      arenaActive: this.arenaActive,
      arenaCenterX: this.arenaCenterX,
      arenaCenterY: this.arenaCenterY,
      arenaRadius: this.arenaRadius,
      dungeons: getActiveSystemConfig().dungeons.items,
      activeDungeon: this.activeDungeon,
      dungeonChestAvailable: this.dungeonChestAvailable,
      lockedEnemyId: lockedId,
    });
  }
}
