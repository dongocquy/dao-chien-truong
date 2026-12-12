import {
  ASSETS,
  BIOME_LABELS,
  companionDamageAtLevel,
  computeDamageReduction,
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
  GRENADE_COST,
  MAX_LEVEL,
  MAX_POUCH_LEVEL,
  MEDKIT_COST,
  NPCS,
  persistSavedGame,
  pouchUpgradeCost,
  RARITY_CONFIG,
  TILE_SIZE,
  upgradeCostForLevel,
  weaponDamageAtLevel,
  weaponFireIntervalAtLevel,
  WEAPONS,
  WORLD_RADIUS_TILES,
  xpRequiredForLevel,
} from './data';
import {
  drawCommando25D,
  drawCompanionDrone25D,
  drawCrosshair,
  drawDamageTexts,
  drawEnemy25D,
  drawExtrudedWallTile,
  drawGrenade25D,
  drawGroundTile,
  drawLandmark25D,
  drawMoveTargetMarker,
  drawNpc25D,
  drawParticles,
  drawPickup25D,
  drawProjectile25D,
  drawProp25D,
  drawRobotDog25D,
  drawTargetLockReticle,
  drawTelegraph,
  RenderCompanionDrone,
  RenderDamageText,
  RenderEnemy,
  RenderGrenade,
  RenderParticle,
  RenderPickup,
  RenderPlayer,
  RenderProjectile,
  RenderRobotDog,
  RenderTelegraph,
} from './renderer25d';
import { soundEngine } from './sound';
import {
  ActiveBossHud,
  BiomeId,
  EnemyKind,
  GearItem,
  GearSlot,
  HudSnapshot,
  MinimapEntity,
  PlayerAttributes,
  SavedGameState,
  ToastMessage,
  WeaponId,
} from './types';
import { blocksBulletsTile, EarthWorld, isSolidTile, TileType, WorldProp } from './worldMap';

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
}

interface LiveProjectile extends RenderProjectile {
  damage: number;
  crit: boolean;
  life: number;
  pierce: boolean;
  hitIds: Set<string>;
  attackerLevel: number;
}

interface LiveGrenade extends RenderGrenade {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  elapsed: number;
  duration: number;
  damage: number;
}

interface LiveTelegraph extends RenderTelegraph {
  elapsed: number;
  duration: number;
  damage: number;
  attackerLevel: number;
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

interface LiveCompanionDrone extends RenderCompanionDrone {
  fireCooldown: number;
  orbitAngle: number;
  lockedEnemyId: string | null;
  lootingPickupId: string | null;
}

interface LiveRobotDog extends RenderRobotDog {
  vx: number;
  vy: number;
  fireCooldown: number;
  lockedEnemyId: string | null;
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
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  public readonly world: EarthWorld;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private paused = false;
  private destroyed = false;

  private camX = 0;
  private camY = 0;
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
  private mouseScreenX = 0;
  private mouseScreenY = 0;
  private mouseWorldX = 0;
  private mouseWorldY = 0;
  private mouseDown = false;
  private pointerInside = false;
  private isTouchInput = false;
  private activeTouchId: number | null = null;
  private joyX = 0;
  private joyY = 0;
  private moveTarget: ClickMoveTarget | null = null;
  private autoFireEnabled = true;
  private playerAttackingTimer = 0;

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

  // Companions
  private drone: LiveCompanionDrone;
  private robotDog: LiveRobotDog;

  // Progression
  private discoveredLandmarks = new Set<string>(['lm_base']);
  private defeatedRimBosses = new Set<string>();
  private totalKills = 0;
  private totalLootCollected = 0;
  private maxDistanceTiles = 0;
  private playTimeSec = 0;

  // World dynamic entities
  private enemies: LiveEnemy[] = [];
  private projectiles: LiveProjectile[] = [];
  private liveGrenades: LiveGrenade[] = [];
  private telegraphs: LiveTelegraph[] = [];
  private pickups: LivePickup[] = [];
  private particles: LiveParticle[] = [];
  private damageTexts: LiveDamageText[] = [];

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
  private boundMouseLeave: () => void;
  private boundContextMenu: (e: MouseEvent) => void;
  private boundResize: () => void;
  private boundTouchStart: (e: TouchEvent) => void;
  private boundTouchMove: (e: TouchEvent) => void;
  private boundTouchEnd: (e: TouchEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    initialSave: SavedGameState | null,
    callbacks: EngineCallbacks
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context unavailable');
    this.ctx = context;
    this.callbacks = callbacks;
    this.world = new EarthWorld();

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
    };

    this.loadFromSave(save);

    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundMouseMove = this.handleMouseMove.bind(this);
    this.boundMouseDown = this.handleMouseDown.bind(this);
    this.boundMouseUp = this.handleMouseUp.bind(this);
    this.boundMouseLeave = this.handleMouseLeave.bind(this);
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
    this.player.x = save.playerX;
    this.player.y = save.playerY;
    this.level = Math.max(1, Math.min(MAX_LEVEL, save.level));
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
    this.droneLevel = Math.max(1, Math.min(MAX_LEVEL, save.droneLevel));
    this.dogLevel = Math.max(1, Math.min(MAX_LEVEL, save.dogLevel));
    this.pouchLevel = Math.max(1, Math.min(MAX_POUCH_LEVEL, save.pouchLevel));
    this.attributes = { ...save.attributes };
    this.discoveredLandmarks = new Set(save.discoveredLandmarks.length ? save.discoveredLandmarks : ['lm_base']);
    this.defeatedRimBosses = new Set(save.defeatedRimBosses ?? []);
    this.totalKills = save.totalKills ?? 0;
    this.totalLootCollected = save.totalLootCollected ?? 0;
    this.maxDistanceTiles = save.maxDistanceTiles ?? 0;
    this.playTimeSec = save.playTimeSec ?? 0;

    this.drone.level = this.droneLevel;
    this.robotDog.level = this.dogLevel;

    this.recomputeStats(false);
    this.hp = Math.min(this.maxHp, Math.max(1, save.hp));
    this.medkits = Math.min(computeMaxMedkits(this.pouchLevel), save.medkits);
    this.grenades = Math.min(computeMaxGrenades(this.pouchLevel), save.grenades);
  }

  public getSaveState(): SavedGameState {
    return {
      version: 2,
      savedAt: Date.now(),
      playerX: Math.round(this.player.x),
      playerY: Math.round(this.player.y),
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
      totalKills: this.totalKills,
      totalLootCollected: this.totalLootCollected,
      maxDistanceTiles: Math.round(this.maxDistanceTiles),
      playTimeSec: Math.round(this.playTimeSec),
    };
  }

  public saveNow(): void {
    persistSavedGame(this.getSaveState());
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      if (this.destroyed) return;
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (!this.paused) {
        this.update(dt);
      }
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (p) {
      this.keys.clear();
      this.mouseDown = false;
      this.moveTarget = null;
      this.joyX = 0;
      this.joyY = 0;
      this.activeTouchId = null;
    }
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.detachEvents();
  }

  private attachEvents(): void {
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    this.canvas.addEventListener('mousemove', this.boundMouseMove);
    this.canvas.addEventListener('mousedown', this.boundMouseDown);
    window.addEventListener('mouseup', this.boundMouseUp);
    this.canvas.addEventListener('mouseleave', this.boundMouseLeave);
    this.canvas.addEventListener('contextmenu', this.boundContextMenu);
    this.canvas.addEventListener('touchstart', this.boundTouchStart, { passive: false });
    this.canvas.addEventListener('touchmove', this.boundTouchMove, { passive: false });
    this.canvas.addEventListener('touchend', this.boundTouchEnd);
    this.canvas.addEventListener('touchcancel', this.boundTouchEnd);
    window.addEventListener('resize', this.boundResize);
    window.addEventListener('orientationchange', this.boundResize);
  }

  private detachEvents(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    this.canvas.removeEventListener('mousemove', this.boundMouseMove);
    this.canvas.removeEventListener('mousedown', this.boundMouseDown);
    window.removeEventListener('mouseup', this.boundMouseUp);
    this.canvas.removeEventListener('mouseleave', this.boundMouseLeave);
    this.canvas.removeEventListener('contextmenu', this.boundContextMenu);
    this.canvas.removeEventListener('touchstart', this.boundTouchStart);
    this.canvas.removeEventListener('touchmove', this.boundTouchMove);
    this.canvas.removeEventListener('touchend', this.boundTouchEnd);
    this.canvas.removeEventListener('touchcancel', this.boundTouchEnd);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('orientationchange', this.boundResize);
  }

  private resizeCanvas(): void {
    const parent = this.canvas.parentElement;
    const width = parent ? parent.clientWidth : window.innerWidth;
    const height = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  private getViewportSize(): { w: number; h: number } {
    return {
      w: this.canvas.clientWidth || window.innerWidth,
      h: this.canvas.clientHeight || window.innerHeight,
    };
  }

  private snapCameraToPlayer(): void {
    const { w, h } = this.getViewportSize();
    this.camX = this.player.x - w / 2;
    this.camY = this.player.y - h / 2;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (code === 'Escape') {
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
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      this.moveTarget = null;
    }

    this.keys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleMouseMove(e: MouseEvent): void {
    this.isTouchInput = false;
    const rect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = e.clientX - rect.left;
    this.mouseScreenY = e.clientY - rect.top;
    this.pointerInside = true;

    if (this.mouseDown && !this.paused) {
      const wx = this.mouseScreenX + this.camX;
      const wy = this.mouseScreenY + this.camY;
      this.moveTarget = { x: wx, y: wy, pulse: 0.75 };
    }
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.paused) return;
    this.isTouchInput = false;
    if (e.button === 0) {
      this.mouseDown = true;
      const rect = this.canvas.getBoundingClientRect();
      this.mouseScreenX = e.clientX - rect.left;
      this.mouseScreenY = e.clientY - rect.top;
      this.pointerInside = true;
      const wx = this.mouseScreenX + this.camX;
      const wy = this.mouseScreenY + this.camY;
      this.setClickMoveTarget(wx, wy);
    } else if (e.button === 2) {
      this.tryDodgeRoll();
    }
  }

  private handleTouchStart(e: TouchEvent): void {
    if (this.paused || e.changedTouches.length === 0) return;
    e.preventDefault();
    this.isTouchInput = true;
    this.pointerInside = false;
    const touch = e.changedTouches[0];
    this.activeTouchId = touch.identifier;
    const rect = this.canvas.getBoundingClientRect();
    this.mouseScreenX = touch.clientX - rect.left;
    this.mouseScreenY = touch.clientY - rect.top;
    const wx = this.mouseScreenX + this.camX;
    const wy = this.mouseScreenY + this.camY;
    this.setClickMoveTarget(wx, wy);
  }

  private handleTouchMove(e: TouchEvent): void {
    if (this.paused || this.activeTouchId === null) return;
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === this.activeTouchId) {
        const rect = this.canvas.getBoundingClientRect();
        this.mouseScreenX = touch.clientX - rect.left;
        this.mouseScreenY = touch.clientY - rect.top;
        const wx = this.mouseScreenX + this.camX;
        const wy = this.mouseScreenY + this.camY;
        this.moveTarget = {
          x: Math.max(-MAX_WORLD_PX, Math.min(MAX_WORLD_PX, wx)),
          y: Math.max(-MAX_WORLD_PX, Math.min(MAX_WORLD_PX, wy)),
          pulse: 0.75,
        };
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

  private setClickMoveTarget(wx: number, wy: number): void {
    let interactTarget: ClickMoveTarget['interactTarget'];

    for (const npc of NPCS) {
      const nx = npc.tileX * TILE_SIZE + TILE_SIZE / 2;
      const ny = npc.tileY * TILE_SIZE + TILE_SIZE / 2;
      if (Math.hypot(wx - nx, wy - ny) < 40) {
        if (Math.hypot(this.player.x - nx, this.player.y - ny) < 88) {
          this.moveTarget = null;
          this.callbacks.onOpenNpc(npc.id);
          return;
        }
        interactTarget = { kind: 'npc', id: npc.id };
        wx = nx;
        wy = ny + 26;
        break;
      }
    }

    if (!interactTarget) {
      for (const lm of EARTH_LANDMARKS) {
        const lx = lm.tileX * TILE_SIZE + TILE_SIZE / 2;
        const ly = lm.tileY * TILE_SIZE + TILE_SIZE / 2;
        if (Math.hypot(wx - lx, wy - ly) < 42) {
          interactTarget = { kind: 'landmark', id: lm.id };
          wx = lx;
          wy = ly + 22;
          break;
        }
      }
    }

    this.moveTarget = {
      x: Math.max(-MAX_WORLD_PX, Math.min(MAX_WORLD_PX, wx)),
      y: Math.max(-MAX_WORLD_PX, Math.min(MAX_WORLD_PX, wy)),
      pulse: 0,
      interactTarget,
    };
  }

  private handleMouseUp(): void {
    this.mouseDown = false;
  }

  private handleMouseLeave(): void {
    this.pointerInside = false;
  }

  // --- PUBLIC ACTIONS FROM REACT UI ---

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
      this.autoFireEnabled ? 'Bật tự động nổ súng (ưu tiên gần chuột).' : 'Tắt tự động nổ súng.',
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
    const heal = Math.round(this.maxHp * 0.55);
    this.hp = Math.min(this.maxHp, this.hp + heal);
    soundEngine.playHeal();
    this.spawnDamageText(this.player.x, this.player.y - 34, `+${heal} HP`, '#34D399', true);
    this.spawnRingParticle(this.player.x, this.player.y - 10, '#10B981', 34);
    this.emitHud();
  }

  public throwGrenade(): void {
    if (this.grenades <= 0 || this.grenadeCooldown > 0) return;
    this.grenades -= 1;
    this.grenadeCooldown = 0.85;
    soundEngine.playGrenadeThrow();
    let tx: number;
    let ty: number;
    if (this.isTouchInput) {
      const nearest = this.findClosestEnemyToCursor(this.player.x, this.player.y, 320, false);
      if (nearest) {
        tx = nearest.x;
        ty = nearest.y;
      } else {
        tx = this.player.x + Math.cos(this.player.aimAngle) * 185;
        ty = this.player.y + Math.sin(this.player.aimAngle) * 185;
      }
    } else {
      const dx = this.mouseWorldX - this.player.x;
      const dy = this.mouseWorldY - this.player.y;
      const dist = Math.min(280, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx);
      tx = this.player.x + Math.cos(ang) * dist;
      ty = this.player.y + Math.sin(ang) * dist;
    }

    const baseWeaponDmg = weaponDamageAtLevel(this.activeWeapon, this.weaponLevels[this.activeWeapon] ?? 1);
    const dmg = Math.round(baseWeaponDmg * 5.2 * (1 + this.attributes.firepower * 0.05));

    this.liveGrenades.push({
      startX: this.player.x,
      startY: this.player.y,
      x: this.player.x,
      y: this.player.y,
      targetX: tx,
      targetY: ty,
      z: 14,
      radius: 96,
      fuseRatio: 0,
      elapsed: 0,
      duration: 0.62,
      damage: dmg,
    });
    this.emitHud();
  }

  public buyMedkit(): boolean {
    const maxM = computeMaxMedkits(this.pouchLevel);
    if (this.medkits >= maxM || this.scrap < MEDKIT_COST) return false;
    this.scrap -= MEDKIT_COST;
    this.medkits += 1;
    soundEngine.playPickup();
    this.emitHud();
    return true;
  }

  public buyGrenade(): boolean {
    const maxG = computeMaxGrenades(this.pouchLevel);
    if (this.grenades >= maxG || this.scrap < GRENADE_COST) return false;
    this.scrap -= GRENADE_COST;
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
    const def = WEAPONS[id];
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
    let upgraded = 0;
    for (let i = 0; i < steps; i++) {
      const lv = this.weaponLevels[id] ?? 1;
      if (lv >= MAX_LEVEL) break;
      const cost = upgradeCostForLevel(lv, 35);
      if (this.scrap < cost) break;
      this.scrap -= cost;
      this.weaponLevels[id] = lv + 1;
      upgraded += 1;
    }
    if (upgraded === 0) return false;
    soundEngine.playLevelUp();
    this.pushToast(`${WEAPONS[id].name} đạt Lv.${this.weaponLevels[id]}/${MAX_LEVEL}!`, 'reward');
    this.saveNow();
    this.emitHud();
    return true;
  }

  public upgradeGearSlot(slot: GearSlot, steps = 1): boolean {
    let upgraded = 0;
    for (let i = 0; i < steps; i++) {
      const lv = this.gearUpgradeLevels[slot] ?? 1;
      if (lv >= MAX_LEVEL) break;
      const cost = upgradeCostForLevel(lv, 28);
      if (this.scrap < cost) break;
      this.scrap -= cost;
      this.gearUpgradeLevels[slot] = lv + 1;
      upgraded += 1;
    }
    if (upgraded === 0) return false;
    this.recomputeStats(true);
    soundEngine.playLevelUp();
    this.pushToast(`Cường hoá ${GEAR_SLOT_LABELS[slot]} đạt Lv.${this.gearUpgradeLevels[slot]}/${MAX_LEVEL}!`, 'reward');
    this.saveNow();
    this.emitHud();
    return true;
  }

  public upgradeDrone(steps = 1): boolean {
    let upgraded = 0;
    for (let i = 0; i < steps; i++) {
      if (this.droneLevel >= MAX_LEVEL) break;
      const cost = upgradeCostForLevel(this.droneLevel, 30);
      if (this.scrap < cost) break;
      this.scrap -= cost;
      this.droneLevel += 1;
      upgraded += 1;
    }
    if (upgraded === 0) return false;
    this.drone.level = this.droneLevel;
    soundEngine.playLevelUp();
    this.pushToast(`Drone Falcon-D1 nâng cấp đạt Lv.${this.droneLevel}/${MAX_LEVEL}!`, 'reward');
    this.saveNow();
    this.emitHud();
    return true;
  }

  public upgradeDog(steps = 1): boolean {
    let upgraded = 0;
    for (let i = 0; i < steps; i++) {
      if (this.dogLevel >= MAX_LEVEL) break;
      const cost = upgradeCostForLevel(this.dogLevel, 30);
      if (this.scrap < cost) break;
      this.scrap -= cost;
      this.dogLevel += 1;
      upgraded += 1;
    }
    if (upgraded === 0) return false;
    this.robotDog.level = this.dogLevel;
    soundEngine.playLevelUp();
    this.pushToast(`Chó Robot K9-Iron nâng cấp đạt Lv.${this.dogLevel}/${MAX_LEVEL}!`, 'reward');
    this.saveNow();
    this.emitHud();
    return true;
  }

  public upgradePouch(): boolean {
    if (this.pouchLevel >= MAX_POUCH_LEVEL) return false;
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

  public respawnAtBase(): void {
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
    this.snapCameraToPlayer();
    soundEngine.playHeal();
    this.pushToast('Đã hồi sinh tại Căn Cứ Địa Cầu (giữ nguyên toàn bộ cấp & trang bị).', 'info');
    this.saveNow();
    this.emitHud();
  }

  // --- STATS & AUTO-GEAR ---

  private recomputeStats(healDelta: boolean): void {
    const prevMaxHp = this.maxHp;
    const stats = computeTotalDefenseAndHp(
      this.level,
      this.attributes,
      this.gear,
      this.gearUpgradeLevels
    );
    this.maxHp = stats.maxHp;
    this.totalDef = stats.totalDef;
    this.speedBonusPct = stats.speedBonusPct;
    this.maxStamina = 100 + this.attributes.agility * 5;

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
    const wDmg = weaponDamageAtLevel(this.activeWeapon, activeWlv) * WEAPONS[this.activeWeapon].projectileCount(activeWlv);
    const droneDmg = companionDamageAtLevel('drone', this.droneLevel);
    const dogDmg = companionDamageAtLevel('dog', this.dogLevel);
    return Math.round(
      wDmg * 2.2 +
        this.totalDef * 3.0 +
        this.maxHp * 0.45 +
        (droneDmg + dogDmg) * 1.8 +
        this.level * 25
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
    if (this.playerAttackingTimer > 0) this.playerAttackingTimer -= dt;
    if (this.player.invulnTimer > 0) this.player.invulnTimer -= dt;
    if (this.player.hitFlash > 0) this.player.hitFlash -= dt;
    if (this.player.muzzleFlash > 0) this.player.muzzleFlash -= dt;

    this.mouseWorldX = this.mouseScreenX + this.camX;
    this.mouseWorldY = this.mouseScreenY + this.camY;

    this.updatePlayerMovement(dt);
    this.updateRegionAndDiscovery(dt);
    this.updateDynamicSpawner(dt);
    this.updatePlayerCombat();
    this.updateCompanions(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateGrenades(dt);
    this.updateTelegraphs(dt);
    this.updatePickups(dt);
    this.updateParticlesAndTexts(dt);
    this.updateCamera(dt);
    this.updateInteractPrompt();

    this.autosaveTimer += dt;
    if (this.autosaveTimer >= 12) {
      this.autosaveTimer = 0;
      this.saveNow();
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.1) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updatePlayerMovement(dt: number): void {
    for (let i = this.player.afterimages.length - 1; i >= 0; i--) {
      this.player.afterimages[i].alpha -= dt * 4.5;
      if (this.player.afterimages[i].alpha <= 0) this.player.afterimages.splice(i, 1);
    }

    const baseSpeed = (182 + this.attributes.agility * 3.5) * (1 + this.speedBonusPct / 100);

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
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

    const joyMag = Math.hypot(this.joyX, this.joyY);
    if (ix === 0 && iy === 0 && joyMag > 0.08) {
      ix = this.joyX;
      iy = this.joyY;
    }

    if (ix !== 0 || iy !== 0) {
      this.moveTarget = null;
      const len = Math.hypot(ix, iy);
      const scale = len > 1 ? 1 / len : 1;
      const vx = ix * scale;
      const vy = iy * scale;
      this.moveEntityWithCollision(this.player, vx * baseSpeed * dt, vy * baseSpeed * dt, 11);
      this.player.isMoving = true;
      this.player.walkCycle += dt * (1 + this.speedBonusPct / 140);
      if (this.isTouchInput && this.playerAttackingTimer <= 0) {
        this.player.aimAngle = Math.atan2(vy, vx);
      }
    } else if (this.moveTarget) {
      this.moveTarget.pulse = Math.min(1, this.moveTarget.pulse + dt * 2.6);
      const dx = this.moveTarget.x - this.player.x;
      const dy = this.moveTarget.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      const arrivalRadius = this.moveTarget.interactTarget ? 28 : 10;

      if (dist <= arrivalRadius) {
        const pending = this.moveTarget.interactTarget;
        this.moveTarget = null;
        this.player.isMoving = false;
        if (pending) {
          if (pending.kind === 'npc') {
            this.callbacks.onOpenNpc(pending.id);
          } else {
            this.interactWithLandmark(pending.id);
          }
        }
      } else {
        const stepDist = Math.min(dist, baseSpeed * dt);
        const prevX = this.player.x;
        const prevY = this.player.y;
        this.moveEntityWithCollision(
          this.player,
          (dx / dist) * stepDist,
          (dy / dist) * stepDist,
          11
        );
        const moved = Math.hypot(this.player.x - prevX, this.player.y - prevY);
        if (moved < stepDist * 0.14 && !this.mouseDown) {
          this.moveTarget = null;
          this.player.isMoving = false;
        } else {
          this.player.isMoving = true;
          this.player.walkCycle += dt * (1 + this.speedBonusPct / 140);
        }
      }
    } else {
      this.player.isMoving = false;
    }

    // Clamp to Earth World Rim
    const distFromOrigin = Math.hypot(this.player.x, this.player.y);
    if (distFromOrigin > MAX_WORLD_PX) {
      const s = MAX_WORLD_PX / distFromOrigin;
      this.player.x *= s;
      this.player.y *= s;
    }

    this.stamina = Math.min(this.maxStamina, this.stamina + (24 + this.attributes.agility * 1.4) * dt);
  }

  private tryDodgeRoll(): void {
    if (this.player.isRolling || this.stamina < 24) return;
    this.stamina -= 24;
    this.player.isRolling = true;
    this.player.rollTimer = 0.25;
    this.player.invulnTimer = 0.34;
    this.moveTarget = null;

    let dx = 0;
    let dy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (dx === 0 && dy === 0 && Math.hypot(this.joyX, this.joyY) > 0.1) {
      dx = this.joyX;
      dy = this.joyY;
    }

    this.player.rollAngle =
      dx !== 0 || dy !== 0
        ? Math.atan2(dy, dx)
        : this.isTouchInput
        ? this.player.aimAngle
        : Math.atan2(this.mouseWorldY - this.player.y, this.mouseWorldX - this.player.x);
    soundEngine.playDash();
    this.spawnDustBurst(this.player.x, this.player.y, 6);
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

  // --- DYNAMIC STREAMING MONSTER SPAWNER ---

  private updateDynamicSpawner(dt: number): void {
    this.spawnCheckTimer -= dt;
    if (this.spawnCheckTimer > 0) return;
    this.spawnCheckTimer = 0.55;

    // Despawn regular enemies far from player so action stays dense around player
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dist = Math.hypot(e.x - this.player.x, e.y - this.player.y);
      if (dist > 1180) {
        this.enemies.splice(i, 1);
      }
    }

    const playerDistTiles = Math.hypot(this.player.x / TILE_SIZE, this.player.y / TILE_SIZE);
    if (playerDistTiles < 24) return; // Safe inside Earth Base perimeter

    // Check if near any Landmark that should spawn a Regional Boss or Rim Overlord
    for (const lm of EARTH_LANDMARKS) {
      if (lm.id === 'lm_base') continue;
      const lx = lm.tileX * TILE_SIZE + TILE_SIZE / 2;
      const ly = lm.tileY * TILE_SIZE + TILE_SIZE / 2;
      const distToLm = Math.hypot(this.player.x - lx, this.player.y - ly);

      if (distToLm < 620) {
        const alreadySpawned = this.enemies.some((e) => e.landmarkId === lm.id);
        if (!alreadySpawned && lm.recommendedLevel >= 30) {
          this.spawnLandmarkBoss(lm.id, lm.name, lm.recommendedLevel, lx, ly - 90, Boolean(lm.isRim));
        }
      }
    }

    const targetMobCount = Math.min(18, 11 + Math.floor(this.currentZoneLevel / 14));
    const currentRegulars = this.enemies.filter((e) => !e.isBoss).length;
    if (currentRegulars >= targetMobCount) return;

    const toSpawn = Math.min(3, targetMobCount - currentRegulars);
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
      const distTiles = Math.hypot(ex / TILE_SIZE, ey / TILE_SIZE);
      if (distTiles < 24 || distTiles >= WORLD_RADIUS_TILES - 8) continue;

      const tile = this.world.getTile(Math.floor(ex / TILE_SIZE), Math.floor(ey / TILE_SIZE));
      if (isSolidTile(tile)) continue;

      const biome = this.world.getBiomeAtWorld(ex, ey);
      const zoneLv = this.world.getZoneLevelAtWorld(ex, ey);
      const kind = this.pickEnemyKindForBiome(biome, zoneLv);
      const isElite = kind !== 'supply_drone' && Math.random() < 0.14;

      this.spawnEnemy(kind, zoneLv, ex, ey, isElite);
      return;
    }
  }

  private spawnEnemy(kind: EnemyKind, level: number, x: number, y: number, isElite: boolean): void {
    const hpMult = enemyHpMultiplier(level) * (isElite ? 2.4 : 1);
    const dmgMult = enemyDamageMultiplier(level) * (isElite ? 1.35 : 1);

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
      speed: base.speed,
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

  // --- PLAYER & COMPANION COMBAT + DRONE AUTO-LOOT ---

  private findClosestEnemyToCursor(
    originX: number,
    originY: number,
    maxRange: number,
    requireLineOfSight: boolean
  ): LiveEnemy | null {
    let best: LiveEnemy | null = null;
    let bestCursorDist = Infinity;

    const priorityX = this.isTouchInput && !this.moveTarget ? this.player.x : this.mouseWorldX;
    const priorityY = this.isTouchInput && !this.moveTarget ? this.player.y : this.mouseWorldY;

    for (const e of this.enemies) {
      const distFromOrigin = Math.hypot(e.x - originX, e.y - originY);
      if (distFromOrigin > maxRange) continue;
      if (requireLineOfSight && !this.hasLineOfSight(originX, originY, e.x, e.y)) continue;

      const cursorDist = Math.hypot(e.x - priorityX, e.y - priorityY);
      if (cursorDist < bestCursorDist) {
        bestCursorDist = cursorDist;
        best = e;
      }
    }
    return best;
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
      const tile = this.world.getTile(Math.floor(sx / TILE_SIZE), Math.floor(sy / TILE_SIZE));
      if (blocksBulletsTile(tile)) return false;
    }
    return true;
  }

  private updatePlayerCombat(): void {
    const wDef = WEAPONS[this.activeWeapon];
    const autoTarget = this.autoFireEnabled
      ? this.findClosestEnemyToCursor(this.player.x, this.player.y, wDef.range, true)
      : null;

    if (autoTarget) {
      this.player.aimAngle = Math.atan2(
        autoTarget.y - (this.player.y - 16),
        autoTarget.x - this.player.x
      );
      if (!this.player.isRolling && this.fireCooldown <= 0) {
        this.fireActiveWeapon();
      }
    } else if (this.pointerInside) {
      this.player.aimAngle = Math.atan2(
        this.mouseWorldY - (this.player.y - 16),
        this.mouseWorldX - this.player.x
      );
    }
  }

  private fireActiveWeapon(): void {
    const wDef = WEAPONS[this.activeWeapon];
    const wLv = this.weaponLevels[this.activeWeapon] ?? 1;
    const fireInterval = weaponFireIntervalAtLevel(this.activeWeapon, wLv);
    this.fireCooldown = fireInterval;
    this.player.muzzleFlash = 0.065;
    this.playerAttackingTimer = 0.48;
    soundEngine.playShoot(this.activeWeapon);

    const count = wDef.projectileCount(wLv);
    const baseDmg = weaponDamageAtLevel(this.activeWeapon, wLv);
    const firepowerMult = 1 + this.attributes.firepower * 0.055;
    const critChance = Math.min(0.75, 0.1 + this.attributes.crit * 0.025);

    const originX = this.player.x + Math.cos(this.player.aimAngle) * 18;
    const originY = this.player.y - 16 + Math.sin(this.player.aimAngle) * 18;

    for (let i = 0; i < count; i++) {
      const offset =
        count === 1 ? 0 : (i / (count - 1) - 0.5) * wDef.spreadAngle;
      const angle = this.player.aimAngle + offset;
      const crit = Math.random() < critChance;
      const damage = Math.round(baseDmg * firepowerMult * (crit ? 1.85 : 1));

      this.projectiles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * wDef.bulletSpeed,
        vy: Math.sin(angle) * wDef.bulletSpeed,
        radius: this.activeWeapon === 'L' ? 5 : this.activeWeapon === 'S' ? 4.5 : 3.5,
        color: wDef.color,
        glow: wDef.glowColor,
        fromPlayer: true,
        isLaser: this.activeWeapon === 'L',
        angle,
        damage,
        crit,
        life: wDef.range / wDef.bulletSpeed,
        pierce: wDef.pierce,
        hitIds: new Set(),
        attackerLevel: this.level,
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
    let bestGear: LivePickup | null = null;
    let bestGearDist = Infinity;
    let bestAny: LivePickup | null = null;
    let bestAnyDist = Infinity;

    for (const p of this.pickups) {
      const dPlayer = Math.hypot(p.x - this.player.x, p.y - this.player.y);
      if (dPlayer > scanRadius) continue;
      const dDrone = Math.hypot(p.x - this.drone.x, p.y - this.drone.y);
      if (p.kind === 'gear') {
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
    return bestGear ?? bestAny;
  }

  private updateCompanions(dt: number): void {
    // --- 1. FLYING DRONE (FALCON-D1): COMBAT + AUTO-LOOT WHEN CLEAR ---
    if (this.drone.muzzleFlash > 0) this.drone.muzzleFlash -= dt;
    if (this.drone.fireCooldown > 0) this.drone.fireCooldown -= dt;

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

        if (this.drone.fireCooldown <= 0) {
          const interval = Math.max(0.14, 0.34 - (this.droneLevel - 1) * 0.002);
          this.drone.fireCooldown = interval;
          this.drone.muzzleFlash = 0.06;
          soundEngine.playDroneShoot();

          const shots = this.droneLevel >= 80 ? 3 : this.droneLevel >= 40 ? 2 : 1;
          const dmg = Math.round(
            companionDamageAtLevel('drone', this.droneLevel) *
              (1 + this.attributes.firepower * 0.03)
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
              color: '#38BDF8',
              glow: '#0284C7',
              fromPlayer: true,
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

    // --- 2. ROBOT DOG (K9-IRON) ---
    if (this.robotDog.muzzleFlash > 0) this.robotDog.muzzleFlash -= dt;
    if (this.robotDog.fireCooldown > 0) this.robotDog.fireCooldown -= dt;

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

      if (this.robotDog.fireCooldown <= 0) {
        const interval = Math.max(0.18, 0.42 - (this.dogLevel - 1) * 0.0024);
        this.robotDog.fireCooldown = interval;
        this.robotDog.muzzleFlash = 0.07;
        soundEngine.playDogShoot();

        const shots = this.dogLevel >= 60 ? 3 : 2;
        const dmg = Math.round(
          companionDamageAtLevel('dog', this.dogLevel) *
            (1 + this.attributes.firepower * 0.03)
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
            color: '#FBBF24',
            glow: '#EA580C',
            fromPlayer: true,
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
      if (e.fireCooldown > 0) e.fireCooldown -= dt;

      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const dist = Math.hypot(dx, dy);
      const angleToPlayer = Math.atan2(dy, dx);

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
          Math.cos(angleToPlayer) * e.speed * dt,
          Math.sin(angleToPlayer) * e.speed * dt,
          e.radius
        );
        e.walkCycle += dt;
      } else if (dist < preferredDist * 0.55) {
        this.moveEntityWithCollision(
          e,
          -Math.cos(angleToPlayer) * e.speed * 0.6 * dt,
          -Math.sin(angleToPlayer) * e.speed * 0.6 * dt,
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

      const tile = this.world.getTile(Math.floor(b.x / TILE_SIZE), Math.floor(b.y / TILE_SIZE));
      if (blocksBulletsTile(tile)) {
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
            this.damageEnemy(e, b.damage, b.crit, j);
            if (!b.pierce) {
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

  private updateGrenades(dt: number): void {
    for (let i = this.liveGrenades.length - 1; i >= 0; i--) {
      const g = this.liveGrenades[i];
      g.elapsed += dt;
      const t = Math.min(1, g.elapsed / g.duration);
      g.x = g.startX + (g.targetX - g.startX) * t;
      g.y = g.startY + (g.targetY - g.startY) * t;
      g.z = Math.sin(t * Math.PI) * 58;
      g.fuseRatio = t;

      if (t >= 1) {
        this.explodeGrenade(g);
        this.liveGrenades.splice(i, 1);
      }
    }
  }

  private explodeGrenade(g: LiveGrenade): void {
    soundEngine.playExplosion(true);
    this.triggerShake(8, 0.22);
    this.spawnRingParticle(g.x, g.y, '#F59E0B', g.radius);
    this.spawnSparkBurst(g.x, g.y, '#FB923C', 16);

    for (let j = this.enemies.length - 1; j >= 0; j--) {
      const e = this.enemies[j];
      if (Math.hypot(e.x - g.x, e.y - g.y) <= g.radius + e.radius) {
        this.damageEnemy(e, g.damage, true, j);
      }
    }
  }

  private updateTelegraphs(dt: number): void {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i];
      t.elapsed += dt;
      t.progress = Math.min(1, t.elapsed / t.duration);
      if (t.elapsed >= t.duration) {
        soundEngine.playExplosion(false);
        this.spawnRingParticle(t.x, t.y, '#EF4444', t.radius);
        this.spawnSparkBurst(t.x, t.y, '#F97316', 12);
        if (Math.hypot(this.player.x - t.x, this.player.y - t.y) <= t.radius + 8) {
          this.damagePlayer(t.damage, t.attackerLevel);
        }
        this.telegraphs.splice(i, 1);
      }
    }
  }

  // --- DAMAGE, DEATH, AUTOMATIC LOOT & AUTO-EQUIP ---

  private damageEnemy(e: LiveEnemy, amount: number, crit: boolean, index: number): void {
    e.hp -= amount;
    e.hitFlash = 0.09;
    soundEngine.playHit(crit);
    this.spawnSparkBurst(e.x, e.y - 12, crit ? '#FDE047' : '#F87171', crit ? 6 : 3);
    this.spawnDamageText(
      e.x + (Math.random() - 0.5) * 14,
      e.y - e.z - 32,
      crit ? `${amount}!` : `${amount}`,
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

    soundEngine.playExplosion(Boolean(e.isBoss || e.isElite));
    this.spawnSparkBurst(e.x, e.y - 10, '#F59E0B', e.isBoss ? 26 : 12);
    this.spawnRingParticle(e.x, e.y, e.isBoss ? '#EF4444' : '#F59E0B', e.isBoss ? 72 : 34);
    if (e.isBoss) {
      this.triggerShake(11, 0.35);
      this.hitstopTimer = 0.05;
    }

    // Grant XP
    this.grantXp(e.xpReward);

    // Drop Scrap
    this.spawnPickup(e.x, e.y, 'scrap', e.scrapReward);

    // Drop consumables occasionally
    if (Math.random() < (e.isBoss ? 0.9 : 0.12)) {
      this.spawnPickup(e.x + (Math.random() - 0.5) * 28, e.y + (Math.random() - 0.5) * 24, 'medkit', 1);
    }
    if (Math.random() < (e.isBoss ? 0.9 : 0.1)) {
      this.spawnPickup(e.x + (Math.random() - 0.5) * 28, e.y + (Math.random() - 0.5) * 24, 'grenade', 1);
    }

    // Drop Clothing / Armor Gear!
    const gearDropChance = e.isBoss ? 1.0 : e.isElite || e.kind === 'supply_drone' ? 1.0 : 0.36;
    const gearRolls = e.isBoss ? (e.kind === 'rim_overlord' ? 3 : 2) : 1;
    for (let r = 0; r < gearRolls; r++) {
      if (Math.random() < gearDropChance) {
        const luck = e.kind === 'rim_overlord' ? 42 : e.isBoss ? 26 : e.isElite ? 16 : 0;
        const item = generateGearDrop(e.level, undefined, undefined, luck);
        this.spawnPickup(
          e.x + (Math.random() - 0.5) * 44,
          e.y + (Math.random() - 0.5) * 36,
          'gear',
          1,
          item
        );
      }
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
    const finalDamage = Math.max(1, Math.round(rawAmount * (1 - reduction)));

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
    if (this.level >= MAX_LEVEL) return;
    this.xp += amount;
    let leveledUp = false;
    while (this.level < MAX_LEVEL && this.xp >= xpRequiredForLevel(this.level)) {
      this.xp -= xpRequiredForLevel(this.level);
      this.level += 1;
      this.skillPoints += 2;
      leveledUp = true;
    }
    if (leveledUp) {
      this.recomputeStats(true);
      this.hp = this.maxHp;
      soundEngine.playLevelUp();
      this.spawnRingParticle(this.player.x, this.player.y, '#FBBF24', 56);
      this.spawnDamageText(this.player.x, this.player.y - 46, `LÊN CẤP ${this.level}!`, '#FBBF24', true);
      this.pushToast(`Chúc mừng! Đặc nhiệm đạt Cấp ${this.level}/${MAX_LEVEL} (+2 Điểm Kỹ Năng)!`, 'quest');
      this.saveNow();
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

      // Moderate player magnet so closer items fly to player, while farther drops get scooped by the Drone out of combat!
      if (dist < 95 && dist > 1) {
        const pull = 360 * dt;
        p.x += (dx / dist) * pull;
        p.y += (dy / dist) * pull;
      }

      if (dist < 24) {
        this.pickups.splice(i, 1);
        this.collectPickup(p, false);
      }
    }
  }

  private collectPickup(p: LivePickup, byDrone: boolean): void {
    this.totalLootCollected += 1;
    const fxX = byDrone ? this.drone.x : this.player.x;
    const fxY = byDrone ? this.drone.y - 26 : this.player.y - 34;

    if (p.kind === 'scrap') {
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
    for (const npc of NPCS) {
      const nx = npc.tileX * TILE_SIZE + TILE_SIZE / 2;
      const ny = npc.tileY * TILE_SIZE + TILE_SIZE / 2;
      if (Math.hypot(this.player.x - nx, this.player.y - ny) < 76) {
        this.interactPrompt = {
          label: `Nói chuyện với ${npc.name}`,
          sublabel: npc.roleTitle,
          kind: 'npc',
          id: npc.id,
        };
        return;
      }
    }

    for (const lm of EARTH_LANDMARKS) {
      const lx = lm.tileX * TILE_SIZE + TILE_SIZE / 2;
      const ly = lm.tileY * TILE_SIZE + TILE_SIZE / 2;
      if (Math.hypot(this.player.x - lx, this.player.y - ly) < 76) {
        this.interactPrompt = {
          label: `Trạm ${lm.name}`,
          sublabel: 'Nhấn E để mở Bản Đồ Địa Cầu & Dịch Chuyển',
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
  }

  private updateCamera(dt: number): void {
    const { w, h } = this.getViewportSize();
    const lookAheadX = this.pointerInside ? (this.mouseScreenX - w / 2) * 0.12 : 0;
    const lookAheadY = this.pointerInside ? (this.mouseScreenY - h / 2) * 0.12 : 0;
    const targetX = this.player.x - w / 2 + lookAheadX;
    const targetY = this.player.y - h / 2 + lookAheadY;
    const lerp = Math.min(1, dt * 8.5);
    this.camX += (targetX - this.camX) * lerp;
    this.camY += (targetY - this.camY) * lerp;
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
      if (pk.kind !== 'gear') continue;
      const dx = Math.floor(pk.x / TILE_SIZE) - pTileX;
      const dy = Math.floor(pk.y / TILE_SIZE) - pTileY;
      if (Math.abs(dx) <= radarRadius && Math.abs(dy) <= radarRadius) {
        minimapEntities.push({ dx, dy, kind: 'loot' });
      }
    }

    let lockedTargetName: string | null = null;
    const lockedId = this.drone.lockedEnemyId ?? this.robotDog.lockedEnemyId;
    if (lockedId) {
      const found = this.enemies.find((e) => e.id === lockedId);
      if (found) {
        lockedTargetName = found.bossName ?? `${ENEMY_DISPLAY_NAMES[found.kind]} Lv.${found.level}`;
      }
    }

    const damageReductionPct = Math.round(
      computeDamageReduction(this.totalDef, this.currentZoneLevel) * 100
    );

    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      totalDef: this.totalDef,
      damageReductionPct,
      stamina: Math.round(this.stamina),
      maxStamina: this.maxStamina,
      level: this.level,
      maxLevel: MAX_LEVEL,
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
      biome: this.currentBiome,
      landmarkName: this.currentLandmarkName,
      zoneLevel: this.currentZoneLevel,
      distanceFromBase: Math.round(Math.hypot(pTileX, pTileY)),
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
      companions: {
        droneLocked: this.drone.lockedEnemyId !== null,
        droneLooting: this.drone.lootingPickupId !== null,
        dogLocked: this.robotDog.lockedEnemyId !== null,
        lockedTargetName,
      },
      autoFireEnabled: this.autoFireEnabled,
      combatPower: this.computeCombatPower(),
    });
  }

  // --- 2.5D RENDERER ---

  private render(): void {
    const ctx = this.ctx;
    const { w, h } = this.getViewportSize();

    ctx.fillStyle = '#0f1419';
    ctx.fillRect(0, 0, w, h);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * 2;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * 2;
    }

    const viewCamX = Math.round(this.camX + shakeX);
    const viewCamY = Math.round(this.camY + shakeY);

    ctx.save();
    ctx.translate(-viewCamX, -viewCamY);

    const minC = Math.floor(viewCamX / TILE_SIZE) - 1;
    const maxC = Math.floor((viewCamX + w) / TILE_SIZE) + 1;
    const minR = Math.floor(viewCamY / TILE_SIZE) - 1;
    const maxR = Math.floor((viewCamY + h) / TILE_SIZE) + 2;

    // 1. Ground Tiles
    const extrudedTiles: { tile: TileType; c: number; r: number; px: number; py: number }[] = [];
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const tile = this.world.getTile(c, r);
        const px = c * TILE_SIZE;
        const py = r * TILE_SIZE;
        if (
          tile === TileType.JUNGLE_CLIFF ||
          tile === TileType.DESERT_MESA ||
          tile === TileType.ICE_CLIFF ||
          tile === TileType.BASALT_CLIFF ||
          tile === TileType.STEEL_WALL ||
          tile === TileType.SANDBAG ||
          tile === TileType.CRATE
        ) {
          drawGroundTile(ctx, TileType.GRASS, c, r, px, py, this.elapsedTime);
          extrudedTiles.push({ tile, c, r, px, py });
        } else {
          drawGroundTile(ctx, tile, c, r, px, py, this.elapsedTime);
        }
      }
    }

    // 2. Telegraphs & Click-to-Move ground marker
    for (const t of this.telegraphs) drawTelegraph(ctx, t);
    if (this.moveTarget) {
      drawMoveTargetMarker(ctx, this.moveTarget.x, this.moveTarget.y, this.moveTarget.pulse, this.elapsedTime);
    }

    // 3. Y-Sorted 2.5D Renderables
    type DrawItem = { sortY: number; draw: () => void };
    const drawList: DrawItem[] = [];

    for (const wt of extrudedTiles) {
      drawList.push({
        sortY: wt.py + TILE_SIZE,
        draw: () => drawExtrudedWallTile(ctx, wt.tile, wt.c, wt.r, wt.px, wt.py, this.elapsedTime),
      });
    }

    const visibleProps: WorldProp[] = this.world.getPropsInBounds(
      viewCamX - 96,
      viewCamY - 96,
      viewCamX + w + 96,
      viewCamY + h + 96
    );
    for (const prop of visibleProps) {
      drawList.push({
        sortY: prop.y,
        draw: () => drawProp25D(ctx, prop, this.elapsedTime),
      });
    }

    for (const lm of EARTH_LANDMARKS) {
      const lx = lm.tileX * TILE_SIZE + TILE_SIZE / 2;
      const ly = lm.tileY * TILE_SIZE + TILE_SIZE / 2;
      if (lx < viewCamX - 120 || lx > viewCamX + w + 120 || ly < viewCamY - 120 || ly > viewCamY + h + 120) continue;
      const unlocked = this.discoveredLandmarks.has(lm.id);
      drawList.push({
        sortY: ly,
        draw: () => drawLandmark25D(ctx, lm, unlocked, this.elapsedTime),
      });
    }

    for (const npc of NPCS) {
      const nx = npc.tileX * TILE_SIZE + TILE_SIZE / 2;
      const ny = npc.tileY * TILE_SIZE + TILE_SIZE / 2;
      if (nx < viewCamX - 80 || nx > viewCamX + w + 80 || ny < viewCamY - 80 || ny > viewCamY + h + 80) continue;
      drawList.push({
        sortY: ny,
        draw: () => drawNpc25D(ctx, npc, this.elapsedTime),
      });
    }

    for (const pk of this.pickups) {
      if (pk.x < viewCamX - 60 || pk.x > viewCamX + w + 60 || pk.y < viewCamY - 60 || pk.y > viewCamY + h + 60) continue;
      drawList.push({
        sortY: pk.y,
        draw: () => drawPickup25D(ctx, pk, this.elapsedTime),
      });
    }

    for (const e of this.enemies) {
      if (e.x < viewCamX - 120 || e.x > viewCamX + w + 120 || e.y < viewCamY - 120 || e.y > viewCamY + h + 120) continue;
      drawList.push({
        sortY: e.y,
        draw: () => drawEnemy25D(ctx, e, this.elapsedTime),
      });
    }

    drawList.push({
      sortY: this.robotDog.y,
      draw: () => drawRobotDog25D(ctx, this.robotDog, this.elapsedTime),
    });

    drawList.push({
      sortY: this.player.y,
      draw: () => drawCommando25D(ctx, this.player, this.elapsedTime),
    });

    drawList.push({
      sortY: this.drone.y + 40,
      draw: () => drawCompanionDrone25D(ctx, this.drone, this.elapsedTime),
    });

    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) item.draw();

    // 4. Target lock reticles
    const lockedId = this.drone.lockedEnemyId ?? this.robotDog.lockedEnemyId;
    if (lockedId) {
      const target = this.enemies.find((e) => e.id === lockedId);
      if (target) {
        drawTargetLockReticle(ctx, target.x, target.y - target.z - 12, target.radius, this.elapsedTime);
      }
    }

    // 5. Projectiles, Grenades, Particles & Floating Combat Texts
    for (const b of this.projectiles) drawProjectile25D(ctx, b);
    for (const g of this.liveGrenades) drawGrenade25D(ctx, g);
    drawParticles(ctx, this.particles);
    drawDamageTexts(ctx, this.damageTexts);

    ctx.restore();

    // 6. Screen-Space Crosshair (desktop mouse only)
    if (this.pointerInside && !this.isTouchInput && !this.paused) {
      drawCrosshair(ctx, this.mouseScreenX, this.mouseScreenY, this.playerAttackingTimer > 0);
    }
  }
}
