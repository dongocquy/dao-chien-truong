import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { DungeonConfigItem, ModelSlotId, TerrainSurfaceId } from '../../shared/systemConfig';
import { CustomModelInstance, customModelRegistry, MotionState } from './customModels';
import { attachMuzzleFlash, type MuzzleFlash } from './muzzleFlash';
import {
  CombatLightPool,
  createEnergyRingMaterial,
  createFresnelBeaconMaterial,
  GraphicsQualityMode,
  LightningRibbonPool,
  ParticleVfxSystem,
  ProjectileVfxSystem,
} from './vfx3d';
import { EARTH_LANDMARKS, NPCS, RARITY_CONFIG, TILE_SIZE } from './data';
import { DungeonArenaLayout } from './dungeon';
import {
  buildCavePortalModel,
  buildCommandoModel,
  buildDroneModel,
  buildEnemyModel,
  buildNpcModel,
  buildRobotDogModel,
  buildTreasureChestModel,
  buildWorldPropModel,
  CavePortalRig,
  CommandoRig,
  CompanionDroneRig,
  createProceduralTextures,
  EnemyRig,
  ProceduralTextureSet,
  RobotDogRig,
} from './models3d';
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
import { subscribeSystemConfig } from './systemConfigStore';
import { TerrainMaterialRegistry } from './terrainTextures';
import { BiomeId, EnemyKind } from './types';
import { CHUNK_SIZE, EarthWorld, TileType, WorldProp } from './worldMap';

export const WORLD_TO_3D = 0.05; // 1 tile (32px) = 1.6m in 3D

function enemyKindToSlotId(kind: EnemyKind): ModelSlotId {
  switch (kind) {
    case 'sniper':
      return 'enemy_sniper';
    case 'flamer':
      return 'enemy_flamer';
    case 'turret':
      return 'enemy_turret';
    case 'heavy_mech':
      return 'enemy_heavy_mech';
    case 'frost_golem':
      return 'enemy_frost_golem';
    case 'magma_tank':
      return 'enemy_magma_tank';
    case 'supply_drone':
      return 'enemy_convoy_truck';
    case 'zone_boss':
      return 'enemy_zone_boss';
    case 'rim_overlord':
      return 'enemy_rim_overlord';
    default:
      return 'enemy_soldier';
  }
}

function npcIdToSlotId(npcId: string, role?: string): ModelSlotId {
  const key = `${npcId} ${role ?? ''}`.toLowerCase();
  if (
    key.includes('armorer') ||
    key.includes('weaponsmith') ||
    key.includes('forge') ||
    key.includes('smith')
  ) {
    return 'npc_armorer';
  }
  if (key.includes('medic')) return 'npc_medic';
  return 'npc_commander';
}

/** Ordered list of candidate ModelSlotIds (specific first, generic fallback second) */
function propKindToSlotIds(kind: WorldProp['kind']): ModelSlotId[] {
  switch (kind) {
    case 'palm':
      return ['prop_tree_palm', 'prop_tree'];
    case 'sakura':
      return ['prop_tree_sakura', 'prop_tree'];
    case 'pine':
      return ['prop_tree_pine', 'prop_tree'];
    case 'snow_pine':
      return ['prop_tree_snow_pine', 'prop_tree'];
    case 'cactus':
      return ['prop_cactus', 'prop_tree'];
    case 'oak':
      return ['prop_tree'];
    case 'rock_desert':
      return ['prop_rock_desert', 'prop_rock'];
    case 'rock_ice':
      return ['prop_rock_ice', 'prop_rock'];
    case 'rock_volcanic':
    case 'lava_vent':
      return ['prop_rock_volcanic', 'prop_rock'];
    case 'rock_moss':
      return ['prop_rock'];
    case 'tent_forge':
      return ['prop_tent_forge', 'prop_building'];
    case 'tent_med':
      return ['prop_tent_med', 'prop_building'];
    case 'tent_cmd':
      return ['prop_building'];
    case 'steel_pylon':
      return ['prop_steel_pylon', 'prop_pillar'];
    case 'ruin_pillar':
      return ['prop_pillar'];
    case 'wreck':
      return ['prop_wreck'];
    case 'stump':
      return ['prop_stump'];
    case 'campfire':
      return ['prop_campfire'];
    case 'lamp':
      return ['prop_lamp'];
    case 'bush':
      return ['prop_bush'];
    case 'flower_patch':
      return ['prop_flower'];
    default:
      return [];
  }
}

function tileTypeToGroundSurface(t: TileType): TerrainSurfaceId {
  switch (t) {
    case TileType.WATER:
      return 'water';
    case TileType.SAKURA_GRASS:
      return 'sakura_grass';
    case TileType.SNOW:
    case TileType.ICE_CLIFF:
      return 'snow';
    case TileType.SAND:
      return 'sand';
    case TileType.CANYON_FLOOR:
    case TileType.DESERT_MESA:
      return 'canyon';
    case TileType.VOLCANIC:
    case TileType.BASALT_CLIFF:
      return 'volcanic';
    case TileType.DIRT_ROAD:
    case TileType.DESERT_ROAD:
      return 'dirt_road';
    case TileType.BRIDGE:
      return 'bridge';
    case TileType.CAMP_FLOOR:
    case TileType.SANDBAG:
      return 'camp_floor';
    case TileType.STEEL_FLOOR:
    case TileType.HAZARD_FLOOR:
    case TileType.STEEL_WALL:
    case TileType.CRATE:
      return 'steel_floor';
    default:
      return 'grass';
  }
}

function tileTypeToWallSurface(t: TileType): TerrainSurfaceId {
  if (t === TileType.ICE_CLIFF) return 'cliff_ice';
  if (t === TileType.STEEL_WALL || t === TileType.SANDBAG || t === TileType.CRATE) {
    return 'wall_military';
  }
  return 'cliff_rock';
}

function scalePlaneUvs(geo: THREE.PlaneGeometry, repeatU: number, repeatV: number): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repeatU, uv.getY(i) * repeatV);
  }
  uv.needsUpdate = true;
}

function scaleBoxUvs(geo: THREE.BoxGeometry, repeatU: number, repeatV: number): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * repeatU, uv.getY(i) * repeatV);
  }
  uv.needsUpdate = true;
}

export interface Frame3DState {
  elapsedTime: number;
  dt: number;
  biome: BiomeId;
  cameraYaw: number;
  cameraPitch: number;
  shakeIntensity: number;
  shakeTimer: number;
  recoilPitch: number;
  player: RenderPlayer;
  drone: RenderCompanionDrone;
  robotDog: RenderRobotDog;
  enemies: RenderEnemy[];
  projectiles: RenderProjectile[];
  grenades: RenderGrenade[];
  telegraphs: RenderTelegraph[];
  pickups: RenderPickup[];
  particles: RenderParticle[];
  damageTexts: RenderDamageText[];
  lightningArcs: RenderLightningArc[];
  activeAirDrop: RenderAirDrop | null;
  arenaActive: boolean;
  arenaCenterX: number;
  arenaCenterY: number;
  arenaRadius: number;
  dungeons: DungeonConfigItem[];
  activeDungeon: DungeonArenaLayout | null;
  dungeonChestAvailable: boolean;
  lockedEnemyId: string | null;
}

// Reusable math temporaries (Zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

const TILE_3D_COLORS: Record<number, number> = {
  [TileType.WATER]: 0x1a5b85,
  [TileType.GRASS]: 0x3f7340,
  [TileType.DIRT_ROAD]: 0x917452,
  [TileType.BRIDGE]: 0x8f6239,
  [TileType.SAND]: 0xc99c61,
  [TileType.DESERT_ROAD]: 0xa87c4f,
  [TileType.STEEL_FLOOR]: 0x45505e,
  [TileType.HAZARD_FLOOR]: 0x52575e,
  [TileType.CAMP_FLOOR]: 0x4c634f,
  [TileType.SNOW]: 0xcbe0ec,
  [TileType.VOLCANIC]: 0x3b2c2a,
  [TileType.CANYON_FLOOR]: 0x9c5a3b,
  [TileType.SAKURA_GRASS]: 0x5d7858,
  [TileType.JUNGLE_CLIFF]: 0x3f4e3d,
  [TileType.DESERT_MESA]: 0x9e5e39,
  [TileType.STEEL_WALL]: 0x364152,
  [TileType.SANDBAG]: 0x94805f,
  [TileType.CRATE]: 0x7c5938,
  [TileType.ICE_CLIFF]: 0x88bdd6,
  [TileType.BASALT_CLIFF]: 0x2c2424,
};

const BIOME_SKY_COLORS: Record<BiomeId, { sky: number; fog: number; sun: number; ground: number }> = {
  BASE: { sky: 0x7ab4d8, fog: 0x8bc1de, sun: 0xfff1d6, ground: 0x38523b },
  AMAZON: { sky: 0x6ca9c4, fog: 0x7cb5c9, sun: 0xfff0cc, ground: 0x274d2c },
  RED_RIVER: { sky: 0x82b8d6, fog: 0x92c4de, sun: 0xfff3d4, ground: 0x325c35 },
  EUROPE_PLAINS: { sky: 0x88bee0, fog: 0x9acae6, sun: 0xfff5dc, ground: 0x3b633c },
  SAKURA_VALLEY: { sky: 0xb7b8d9, fog: 0xc9c3dc, sun: 0xffe6eb, ground: 0x4d614e },
  SAHARA: { sky: 0xd9b382, fog: 0xdfc194, sun: 0xffe3b3, ground: 0xb5864c },
  GRAND_CANYON: { sky: 0xcf9b74, fog: 0xd4a682, sun: 0xffd7a8, ground: 0x8f5032 },
  SIBERIA: { sky: 0x9eb8cc, fog: 0xb0c8d9, sun: 0xeaf6ff, ground: 0x7691a6 },
  SAVANNAH: { sky: 0xd1b379, fog: 0xdac28d, sun: 0xffe5b0, ground: 0x8c773e },
  HIMALAYA: { sky: 0xa6c4db, fog: 0xbad5e8, sun: 0xf0f8ff, ground: 0x99b3c4 },
  ANDES_VOLCANO: { sky: 0x4f302c, fog: 0x5c3630, sun: 0xff9e66, ground: 0x332422 },
  TOKYO_RUINS: { sky: 0x3d4d61, fog: 0x48596e, sun: 0xd4e2f0, ground: 0x333c48 },
  ARCTIC_RIM: { sky: 0x527494, fog: 0x6084a3, sun: 0xd8f0ff, ground: 0x47647d },
  ANTARCTICA_RIM: { sky: 0x446282, fog: 0x527191, sun: 0xd0eaff, ground: 0x3d556e },
  MARIANA_RIM: { sky: 0x262d3d, fog: 0x30384a, sun: 0xc9d7f0, ground: 0x262d3a },
  PACIFIC_RIM: { sky: 0x47262a, fog: 0x542c30, sun: 0xff8966, ground: 0x302022 },
};

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface BuiltChunk3D {
  key: string;
  cx: number;
  cy: number;
  group: THREE.Group;
  disposableGeos: THREE.BufferGeometry[];
  lastUsed: number;
}

export class SceneRenderer3D {
  public readonly isSoftwareGl: boolean;
  public readonly domElement: HTMLCanvasElement;
  public readonly overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private graphicsQuality: GraphicsQualityMode = 'high';
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private terrainMaterials: TerrainMaterialRegistry;

  // Lighting
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private combatLights!: CombatLightPool;
  private fog: THREE.FogExp2;
  private skyColor = new THREE.Color(0x7ab4d8);
  private fogColor = new THREE.Color(0x8bc1de);

  // Scene hierarchy
  private overworldGroup = new THREE.Group();
  private horizonSkirt: THREE.Mesh;
  private dungeonGroup = new THREE.Group();
  private dynamicGroup = new THREE.Group();
  private builtChunks = new Map<string, BuiltChunk3D>();
  private currentDungeonId: string | null = null;
  private dungeonChestMesh: THREE.Group | null = null;
  private dungeonExitRig: CavePortalRig | null = null;

  // Static overworld actors
  private npcModels = new Map<string, THREE.Group>();
  private customNpcModels = new Map<string, CustomModelInstance>();
  private basePropsGroup = new THREE.Group();
  private cavePortalRigs = new Map<
    string,
    { rig: CavePortalRig; cfg: DungeonConfigItem; customModel: CustomModelInstance | null }
  >();
  private arenaBoundaryMesh: THREE.Mesh;
  private arenaRingMat: THREE.ShaderMaterial;
  private airDropGroup: THREE.Group;
  private airDropBeaconMat: THREE.ShaderMaterial | null = null;
  private airDropRingMat: THREE.ShaderMaterial | null = null;

  // Player & Companions (with live Tripo/GLB custom model overrides)
  private commando: CommandoRig;
  private droneRig: CompanionDroneRig;
  private dogRig: RobotDogRig;
  private customPlayerModel: CustomModelInstance | null = null;
  private playerMuzzleFlash: MuzzleFlash | null = null;
  /** Barrel tip relative to the player in game units; null when the default commando is shown */
  public playerMuzzleOffset: { x: number; y: number; height: number } | null = null;
  private customDroneModel: CustomModelInstance | null = null;
  private customDogModel: CustomModelInstance | null = null;
  private customChestModel: CustomModelInstance | null = null;
  private customAirDropModel: CustomModelInstance | null = null;
  private playerMovingDuration = 0;

  // Dynamic Enemies Map
  private enemyRigs = new Map<
    string,
    { rig: EnemyRig; kind: EnemyKind; isElite: boolean; customModel: CustomModelInstance | null }
  >();

  // Upgraded HDR / Shader Combat VFX Systems
  private projectileVfx: ProjectileVfxSystem;
  private particleVfx: ParticleVfxSystem;
  private lightningVfx: LightningRibbonPool;
  private grenadePool: THREE.Mesh[] = [];
  private telegraphPool: THREE.Mesh[] = [];
  private telegraphMats: THREE.ShaderMaterial[] = [];
  private pickupPool: THREE.Group[] = [];
  private pickupRingMats: THREE.ShaderMaterial[] = [];
  private prevShotFlash = 0;
  private lastBlastLightAt = 0;

  // Camera smoothing state
  private camPos = new THREE.Vector3(0, 4, 8);
  private camLook = new THREE.Vector3(0, 1.3, 0);
  private camInitialized = false;
  private width = 1280;
  private height = 720;
  private contextLost = false;
  private world: EarthWorld;
  private worldModelsDirty = false;
  private lastPropSignature = '';
  private unsubConfig: (() => void) | null = null;
  private unsubModels: (() => void) | null = null;

  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(container: HTMLElement, world: EarthWorld, initialQuality: GraphicsQualityMode = 'high') {
    this.world = world;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.graphicsQuality = this.isSoftwareGl ? 'smooth' : initialQuality;

    this.width = container.clientWidth || window.innerWidth;
    this.height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.domElement = this.renderer.domElement;
    this.domElement.className = 'block h-full w-full touch-none';
    this.domElement.style.position = 'absolute';
    this.domElement.style.inset = '0';
    container.appendChild(this.domElement);

    // Transparent 2D overlay canvas for crisp Vietnamese damage numbers & 3D labels
    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.className = 'pointer-events-none block h-full w-full';
    this.overlayCanvas.style.position = 'absolute';
    this.overlayCanvas.style.inset = '0';
    this.overlayCanvas.style.zIndex = '5';
    container.appendChild(this.overlayCanvas);
    this.overlayCtx = this.overlayCanvas.getContext('2d')!;
    this.resizeOverlay();

    this.scene = new THREE.Scene();
    this.scene.background = this.skyColor;
    this.fog = new THREE.FogExp2(this.fogColor.getHex(), 0.0115);
    this.scene.fog = this.fog;

    // Mandatory Studio Environment Reflection for metallic PBR weapons/armor (Tripo 3D models)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.88;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(58, this.width / Math.max(1, this.height), 0.2, 220);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(Math.min(8, maxAniso));
    this.terrainMaterials = new TerrainMaterialRegistry(Math.min(8, maxAniso));

    // Warm/Cool 3-Point Outdoor Lighting Rig tuned for PBR Tripo 3D models
    this.hemiLight = new THREE.HemisphereLight(0xaad6f5, 0x3b4d38, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.65);
    this.sunLight.position.set(22, 38, 18);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const isMobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
    const shadowRes = !this.isSoftwareGl && this.graphicsQuality === 'high' && !isMobile ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 95;
    const d = 26;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.024;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Cool rim backlight separates dark metallic Tripo armor silhouettes from terrain
    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.62);
    this.rimLight.position.set(-24, 18, -22);
    this.scene.add(this.rimLight);

    // Dynamic pooled combat PointLights (cast real explosion & weapon light onto PBR models)
    this.combatLights = new CombatLightPool(this.scene, 4);

    // Selective HDR Bloom Post-Processing Pipeline (GPU only; skipped on software WebGL)
    if (!this.isSoftwareGl) {
      const target = new THREE.WebGLRenderTarget(this.width, this.height, {
        type: THREE.HalfFloatType,
        samples: isMobile ? 0 : 4,
      });
      this.composerTarget = target;
      const composer = new EffectComposer(this.renderer, target);
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      composer.setSize(this.width, this.height);
      composer.addPass(new RenderPass(this.scene, this.camera));

      // Half-resolution Bloom with threshold 1.05 -> only HDR VFX (>1.0) glow softly!
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(this.width / 2)), Math.max(1, Math.floor(this.height / 2))),
        0.52, // strength
        0.42, // radius
        1.05  // selective HDR threshold
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloomPass;
    }

    // Extended outdoor horizon ground skirt (no void cliff edge!)
    this.horizonSkirt = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420),
      new THREE.MeshStandardMaterial({
        color: 0x38523b,
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    this.horizonSkirt.rotation.x = -Math.PI / 2;
    this.horizonSkirt.position.y = -0.14;
    this.horizonSkirt.receiveShadow = true;
    this.overworldGroup.add(this.horizonSkirt);

    // Soft GLSL Energy Arena Boundary Ring
    this.arenaRingMat = createEnergyRingMaterial({
      color: 0xf59e0b,
      opacity: 0.85,
      ringRadius: 0.94,
      ringWidth: 0.025,
      fillAlpha: 0.03,
      scanSpeed: 1.6,
      segments: 16,
      hdrBoost: 1.6,
    });
    this.arenaBoundaryMesh = new THREE.Mesh(new THREE.PlaneGeometry(48.5, 48.5), this.arenaRingMat);
    this.arenaBoundaryMesh.rotation.x = -Math.PI / 2;
    this.arenaBoundaryMesh.position.y = 0.11;
    this.arenaBoundaryMesh.visible = false;
    this.overworldGroup.add(this.arenaBoundaryMesh);

    // Air-Drop 3D Crate
    this.airDropGroup = this.buildAirDropMesh();
    this.airDropGroup.visible = false;
    this.overworldGroup.add(this.airDropGroup);

    // Build Base NPCs in Overworld
    for (const npc of NPCS) {
      const m = buildNpcModel(npc.accentColor, this.textures.contactShadow);
      m.position.set(
        (npc.tileX + 0.5) * TILE_SIZE * WORLD_TO_3D,
        0,
        (npc.tileY + 0.5) * TILE_SIZE * WORLD_TO_3D
      );
      this.overworldGroup.add(m);
      this.npcModels.set(npc.id, m);
    }

    // Build Base Props statically at origin in overworldGroup (rebuildable on custom GLB update)
    this.overworldGroup.add(this.basePropsGroup);
    this.rebuildBaseProps();

    // Build Hero & Companions
    this.commando = buildCommandoModel(this.textures.contactShadow);
    this.droneRig = buildDroneModel(this.textures.contactShadow);
    this.dogRig = buildRobotDogModel(this.textures.contactShadow);
    this.dynamicGroup.add(this.commando.root, this.droneRig.root, this.dogRig.root);

    // Upgraded HDR Tapered 3D Projectiles (Outer Plasma Streak + White-Hot Core)
    this.projectileVfx = new ProjectileVfxSystem(240);
    this.dynamicGroup.add(this.projectileVfx.group);

    // Upgraded 3-Layer Soft Particles (Additive Sparks + Expanding Shockwaves + Soft Smoke)
    this.particleVfx = new ParticleVfxSystem();
    this.dynamicGroup.add(this.particleVfx.group);

    // Grenade pool
    const grenGeo = new THREE.SphereGeometry(0.22, 10, 10);
    const grenMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xff6b00,
      emissiveIntensity: 2.2,
      roughness: 0.28,
      metalness: 0.65,
    });
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(grenGeo, grenMat);
      m.visible = false;
      this.dynamicGroup.add(m);
      this.grenadePool.push(m);
    }

    // Soft GLSL Telegraph Danger Ground Rings (smooth Gaussian edge + radial charge wave)
    const teleGeo = new THREE.PlaneGeometry(2.15, 2.15);
    for (let i = 0; i < 20; i++) {
      const mat = createEnergyRingMaterial({
        color: 0xef4444,
        opacity: 0.88,
        ringRadius: 0.86,
        ringWidth: 0.085,
        fillAlpha: 0.2,
        scanSpeed: 2.8,
        segments: 8,
        hdrBoost: 1.7,
      });
      const m = new THREE.Mesh(teleGeo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.09;
      m.visible = false;
      m.renderOrder = 7;
      this.dynamicGroup.add(m);
      this.telegraphPool.push(m);
      this.telegraphMats.push(mat);
    }

    // Pickup pool with soft rarity energy aura rings
    const pickupRingGeo = new THREE.PlaneGeometry(1.35, 1.35);
    for (let i = 0; i < 48; i++) {
      const g = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.3, 0),
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xf59e0b,
          emissiveIntensity: 1.65,
          roughness: 0.2,
          metalness: 0.78,
        })
      );
      box.position.y = 0.55;
      box.name = 'pk_core';
      const ringMat = createEnergyRingMaterial({
        color: 0xfbbf24,
        opacity: 0.85,
        ringRadius: 0.72,
        ringWidth: 0.16,
        fillAlpha: 0.22,
        scanSpeed: 2.0,
        segments: 0,
        hdrBoost: 1.55,
      });
      const ring = new THREE.Mesh(pickupRingGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.07;
      ring.name = 'pk_ring';
      ring.renderOrder = 6;
      g.add(box, ring);
      g.visible = false;
      this.dynamicGroup.add(g);
      this.pickupPool.push(g);
      this.pickupRingMats.push(ringMat);
    }

    // Volumetric Electric Lightning Ribbon Pool
    this.lightningVfx = new LightningRibbonPool(16);
    this.dynamicGroup.add(this.lightningVfx.group);

    this.applyQualitySettings();

    this.scene.add(this.overworldGroup, this.dungeonGroup, this.dynamicGroup);
    this.dungeonGroup.visible = false;

    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this.boundContextRestored = () => {
      this.contextLost = false;
    };
    this.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.domElement.addEventListener('webglcontextrestored', this.boundContextRestored);

    // Preload any custom Tripo / uploaded GLB models configured in SystemConfig
    customModelRegistry.preloadAllActiveSlots();
    this.lastPropSignature = this.computeStaticPropsSignature();
    this.unsubConfig = subscribeSystemConfig(() => {
      customModelRegistry.preloadAllActiveSlots();
      this.terrainMaterials.syncFromConfig();
      this.worldModelsDirty = true;
    });
    this.unsubModels = customModelRegistry.onAssetLoaded(() => {
      this.worldModelsDirty = true;
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private computeStaticPropsSignature(): string {
    return [
      customModelRegistry.getSlotSignature('prop_tree'),
      customModelRegistry.getSlotSignature('prop_tree_palm'),
      customModelRegistry.getSlotSignature('prop_tree_sakura'),
      customModelRegistry.getSlotSignature('prop_tree_pine'),
      customModelRegistry.getSlotSignature('prop_tree_snow_pine'),
      customModelRegistry.getSlotSignature('prop_cactus'),
      customModelRegistry.getSlotSignature('prop_rock'),
      customModelRegistry.getSlotSignature('prop_rock_desert'),
      customModelRegistry.getSlotSignature('prop_rock_ice'),
      customModelRegistry.getSlotSignature('prop_rock_volcanic'),
      customModelRegistry.getSlotSignature('prop_crystal'),
      customModelRegistry.getSlotSignature('prop_building'),
      customModelRegistry.getSlotSignature('prop_tent_forge'),
      customModelRegistry.getSlotSignature('prop_tent_med'),
      customModelRegistry.getSlotSignature('prop_pillar'),
      customModelRegistry.getSlotSignature('prop_steel_pylon'),
      customModelRegistry.getSlotSignature('prop_crate'),
      customModelRegistry.getSlotSignature('prop_barricade'),
      customModelRegistry.getSlotSignature('prop_wreck'),
      customModelRegistry.getSlotSignature('prop_stump'),
      customModelRegistry.getSlotSignature('prop_campfire'),
      customModelRegistry.getSlotSignature('prop_lamp'),
      customModelRegistry.getSlotSignature('prop_bush'),
      customModelRegistry.getSlotSignature('prop_flower'),
      customModelRegistry.getSlotSignature('prop_airdrop'),
      customModelRegistry.getSlotSignature('dungeon_portal'),
      customModelRegistry.getSlotSignature('dungeon_chest'),
      this.terrainMaterials.getUvSignature(),
    ].join('||');
  }

  private createPropObject(kind: WorldProp['kind'], seed: number): THREE.Object3D {
    const slotIds = propKindToSlotIds(kind);
    let custom: CustomModelInstance | null = null;
    for (const slotId of slotIds) {
      if (customModelRegistry.getSlotSignature(slotId) === 'off') continue;
      custom = customModelRegistry.tryCreateInstance(slotId);
      if (custom) break;
    }
    if (custom) {
      if (kind === 'tent_cmd' || kind === 'tent_forge' || kind === 'tent_med') {
        custom.root.rotation.y = 0;
      } else {
        // Deterministic yaw variation so forests/rocks look natural
        custom.root.rotation.y = ((seed * 137.5) % 360) * (Math.PI / 180);
      }
      return custom.root;
    }
    return buildWorldPropModel(kind, seed, this.textures.contactShadow);
  }

  private disposeBuiltChunk(ch: BuiltChunk3D): void {
    this.overworldGroup.remove(ch.group);
    for (const geo of ch.disposableGeos) {
      geo.dispose();
    }
    ch.disposableGeos.length = 0;
  }

  private rebuildBaseProps(): void {
    while (this.basePropsGroup.children.length > 0) {
      this.basePropsGroup.remove(this.basePropsGroup.children[0]);
    }
    for (const bp of this.world.baseProps) {
      const m = this.createPropObject(bp.kind, bp.seed);
      m.position.set(bp.x * WORLD_TO_3D, 0, bp.y * WORLD_TO_3D);
      this.basePropsGroup.add(m);
    }
  }

  private invalidateWorldPropsIfNeeded(): void {
    if (!this.worldModelsDirty) return;
    this.worldModelsDirty = false;

    this.terrainMaterials.syncFromConfig();
    const sig = this.computeStaticPropsSignature();
    const forceRebuild =
      sig !== this.lastPropSignature || sig.includes('/api/assets/') || sig.includes('https://');
    this.lastPropSignature = sig;
    if (!forceRebuild) return;

    this.rebuildBaseProps();
    for (const ch of this.builtChunks.values()) {
      this.disposeBuiltChunk(ch);
    }
    this.builtChunks.clear();
    // Force active dungeon & chest rebuild if inside a Bí Cảnh
    this.currentDungeonId = null;
  }

  private syncCustomPlayerModel(): void {
    const desiredSig = customModelRegistry.getSlotSignature('player');
    if (desiredSig === 'off') {
      if (this.customPlayerModel) {
        this.commando.bodyPivot.remove(this.customPlayerModel.root);
        this.customPlayerModel.dispose();
        this.customPlayerModel = null;
        this.playerMuzzleFlash?.dispose();
        this.playerMuzzleFlash = null;
      }
      this.commando.leftLeg.visible = true;
      this.commando.rightLeg.visible = true;
      this.commando.upperBody.visible = true;
      return;
    }

    const needCreate =
      !this.customPlayerModel || !this.customPlayerModel.signature.startsWith(`${desiredSig}#`);
    if (needCreate) {
      const next = customModelRegistry.tryCreateInstance('player');
      if (next && (!this.customPlayerModel || next.signature !== this.customPlayerModel.signature)) {
        if (this.customPlayerModel) {
          this.commando.bodyPivot.remove(this.customPlayerModel.root);
          this.customPlayerModel.dispose();
        }
        this.customPlayerModel = next;
        this.commando.bodyPivot.add(next.root);
        this.playerMuzzleFlash?.dispose();
        this.playerMuzzleFlash = attachMuzzleFlash(next.root);
      }
    }

    const active = Boolean(this.customPlayerModel);
    this.commando.leftLeg.visible = !active;
    this.commando.rightLeg.visible = !active;
    this.commando.upperBody.visible = !active;
  }

  private syncCustomDroneModel(): void {
    const desiredSig = customModelRegistry.getSlotSignature('drone');
    if (desiredSig === 'off') {
      if (this.customDroneModel) {
        this.droneRig.body.remove(this.customDroneModel.root);
        this.customDroneModel.dispose();
        this.customDroneModel = null;
      }
      for (const ch of this.droneRig.body.children) ch.visible = true;
      return;
    }

    if (!this.customDroneModel || !this.customDroneModel.signature.startsWith(`${desiredSig}#`)) {
      const next = customModelRegistry.tryCreateInstance('drone');
      if (next && (!this.customDroneModel || next.signature !== this.customDroneModel.signature)) {
        if (this.customDroneModel) {
          this.droneRig.body.remove(this.customDroneModel.root);
          this.customDroneModel.dispose();
        }
        this.customDroneModel = next;
        this.droneRig.body.add(next.root);
      }
    }

    if (this.customDroneModel) {
      for (const ch of this.droneRig.body.children) {
        ch.visible = ch === this.customDroneModel.root || ch === this.droneRig.muzzleFlash;
      }
    }
  }

  private syncCustomDogModel(): void {
    const desiredSig = customModelRegistry.getSlotSignature('robot_dog');
    if (desiredSig === 'off') {
      if (this.customDogModel) {
        this.dogRig.body.remove(this.customDogModel.root);
        this.customDogModel.dispose();
        this.customDogModel = null;
      }
      for (const ch of this.dogRig.body.children) ch.visible = true;
      return;
    }

    if (!this.customDogModel || !this.customDogModel.signature.startsWith(`${desiredSig}#`)) {
      const next = customModelRegistry.tryCreateInstance('robot_dog');
      if (next && (!this.customDogModel || next.signature !== this.customDogModel.signature)) {
        if (this.customDogModel) {
          this.dogRig.body.remove(this.customDogModel.root);
          this.customDogModel.dispose();
        }
        this.customDogModel = next;
        this.dogRig.body.add(next.root);
      }
    }

    if (this.customDogModel) {
      for (const ch of this.dogRig.body.children) {
        ch.visible = ch === this.customDogModel.root || ch === this.dogRig.muzzleFlash;
      }
    }
  }

  private syncCustomNpcs(dt: number): void {
    for (const npc of NPCS) {
      const container = this.npcModels.get(npc.id);
      if (!container) continue;
      const slotId = npcIdToSlotId(npc.id, npc.role);
      const desiredSig = customModelRegistry.getSlotSignature(slotId);
      const existing = this.customNpcModels.get(npc.id) ?? null;

      if (desiredSig === 'off') {
        if (existing) {
          container.remove(existing.root);
          existing.dispose();
          this.customNpcModels.delete(npc.id);
        }
        for (const ch of container.children) ch.visible = true;
        continue;
      }

      if (!existing || !existing.signature.startsWith(`${desiredSig}#`)) {
        const next = customModelRegistry.tryCreateInstance(slotId);
        if (next && (!existing || next.signature !== existing.signature)) {
          if (existing) {
            container.remove(existing.root);
            existing.dispose();
          }
          this.customNpcModels.set(npc.id, next);
          container.add(next.root);
        }
      }

      const active = this.customNpcModels.get(npc.id) ?? null;
      if (active) {
        for (const ch of container.children) {
          ch.visible = ch === active.root || ch.name === 'npc_marker';
        }
        active.updateMotion('idle', dt);
      }
    }
  }

  private buildAirDropMesh(): THREE.Group {
    const g = new THREE.Group();
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.1, 1.4),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.65 })
    );
    crate.name = 'airdrop_default_crate';
    crate.position.y = 0.55;
    crate.castShadow = true;

    this.airDropBeaconMat = createFresnelBeaconMaterial(0xfbbf24, 0.55);
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.85, 18, 18, 1, true),
      this.airDropBeaconMat
    );
    beacon.name = 'airdrop_beacon';
    beacon.position.y = 9.0;

    this.airDropRingMat = createEnergyRingMaterial({
      color: 0x34d399,
      opacity: 0.9,
      ringRadius: 0.86,
      ringWidth: 0.075,
      fillAlpha: 0.14,
      scanSpeed: 2.0,
      segments: 12,
      hdrBoost: 1.65,
    });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 11.2), this.airDropRingMat);
    ring.name = 'airdrop_ring';
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.09;
    ring.renderOrder = 6;
    g.add(crate, beacon, ring);
    return g;
  }

  private syncCustomAirDropModel(): void {
    const desiredSig = customModelRegistry.getSlotSignature('prop_airdrop');
    const defaultCrate = this.airDropGroup.getObjectByName('airdrop_default_crate');

    if (desiredSig === 'off') {
      if (this.customAirDropModel) {
        this.airDropGroup.remove(this.customAirDropModel.root);
        this.customAirDropModel.dispose();
        this.customAirDropModel = null;
      }
      if (defaultCrate) defaultCrate.visible = true;
      return;
    }

    if (!this.customAirDropModel || !this.customAirDropModel.signature.startsWith(`${desiredSig}#`)) {
      const next = customModelRegistry.tryCreateInstance('prop_airdrop');
      if (next && (!this.customAirDropModel || next.signature !== this.customAirDropModel.signature)) {
        if (this.customAirDropModel) {
          this.airDropGroup.remove(this.customAirDropModel.root);
          this.customAirDropModel.dispose();
        }
        this.customAirDropModel = next;
        this.airDropGroup.add(next.root);
      }
    }

    if (defaultCrate) {
      defaultCrate.visible = !this.customAirDropModel;
    }
  }

  public getGraphicsQuality(): GraphicsQualityMode {
    return this.graphicsQuality;
  }

  public setGraphicsQuality(mode: GraphicsQualityMode): void {
    this.graphicsQuality = this.isSoftwareGl ? 'smooth' : mode;
    this.applyQualitySettings();
  }

  private applyQualitySettings(): void {
    const highBloom = !this.isSoftwareGl && this.graphicsQuality === 'high' && Boolean(this.composer);
    const maxPr = this.isSoftwareGl
      ? 1
      : this.graphicsQuality === 'high'
      ? Math.min(window.devicePixelRatio || 1, 2)
      : Math.min(window.devicePixelRatio || 1, 1.25);

    this.renderer.setPixelRatio(maxPr);
    this.renderer.setSize(this.width, this.height);
    if (this.composer) {
      this.composer.setPixelRatio(maxPr);
      this.composer.setSize(this.width, this.height);
    }
    if (this.bloomPass) {
      this.bloomPass.enabled = highBloom;
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(this.width / 2)),
        Math.max(1, Math.floor(this.height / 2))
      );
    }
    this.combatLights.setEnabled(!this.isSoftwareGl);
    this.projectileVfx.setBloomActive(highBloom);
    this.particleVfx.setBloomActive(highBloom);
    this.lightningVfx.setBloomActive(highBloom);
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.camera.aspect = this.width / this.height;
    // Shift the framing so the player sits higher, clear of the bottom HUD (angle and FOV unchanged)
    const lift = this.height * 0.11;
    this.camera.setViewOffset(this.width, this.height, 0, lift, this.width, this.height);
    this.renderer.setSize(this.width, this.height);
    if (this.composer) {
      this.composer.setSize(this.width, this.height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(this.width / 2)),
        Math.max(1, Math.floor(this.height / 2))
      );
    }
    this.resizeOverlay();
  }

  private resizeOverlay(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.overlayCanvas.width = Math.floor(this.width * dpr);
    this.overlayCanvas.height = Math.floor(this.height * dpr);
    this.overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public snapCamera(playerX: number, playerY: number, yaw: number, pitch: number): void {
    const px = playerX * WORLD_TO_3D;
    const pz = playerY * WORLD_TO_3D;
    const dist = 6.4;
    const shoulder = 0.85;
    const forwardX = Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = Math.sin(yaw);

    this.camPos.set(
      px - forwardX * dist * Math.cos(pitch) + rightX * shoulder,
      2.75 + Math.sin(pitch) * dist * 0.65,
      pz - forwardZ * dist * Math.cos(pitch) + rightZ * shoulder
    );
    this.camLook.set(px + forwardX * 6 + rightX * 0.4, 1.55 - Math.sin(pitch) * 3.5, pz + forwardZ * 6 + rightZ * 0.4);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.camInitialized = true;
  }

  /** Software-WebGL GPU fence pacing from Three.js skill */
  public afterDraw(cb: () => void): number {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      return window.setTimeout(cb, 80);
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        window.setTimeout(cb, 75);
      }
    };
    return window.setTimeout(poll, 5);
  }

  private syncCavePortals(dungeons: DungeonConfigItem[], elapsedTime: number): void {
    const activeIds = new Set<string>();
    const portalSlotSig = customModelRegistry.getSlotSignature('dungeon_portal');

    for (const dg of dungeons) {
      activeIds.add(dg.id);
      let entry = this.cavePortalRigs.get(dg.id);
      if (!entry || entry.cfg.theme !== dg.theme) {
        if (entry) {
          entry.customModel?.dispose();
          this.overworldGroup.remove(entry.rig.root);
        }
        const rig = buildCavePortalModel(dg.theme, this.textures.contactShadow);
        this.overworldGroup.add(rig.root);
        entry = { rig, cfg: dg, customModel: null };
        this.cavePortalRigs.set(dg.id, entry);
      }

      // Sync optional custom GLB cave portal model
      if (portalSlotSig === 'off') {
        if (entry.customModel) {
          entry.rig.root.remove(entry.customModel.root);
          entry.customModel.dispose();
          entry.customModel = null;
        }
        for (const ch of entry.rig.root.children) ch.visible = true;
      } else if (!entry.customModel || !entry.customModel.signature.startsWith(`${portalSlotSig}#`)) {
        const next = customModelRegistry.tryCreateInstance('dungeon_portal');
        if (next && (!entry.customModel || next.signature !== entry.customModel.signature)) {
          if (entry.customModel) {
            entry.rig.root.remove(entry.customModel.root);
            entry.customModel.dispose();
          }
          entry.customModel = next;
          entry.rig.root.add(next.root);
        }
      }
      if (entry.customModel) {
        for (const ch of entry.rig.root.children) {
          ch.visible = ch === entry.customModel.root || ch === entry.rig.beacon || ch === entry.rig.vortex;
        }
      }

      entry.cfg = dg;
      const px = (dg.portalTileX + 0.5) * TILE_SIZE * WORLD_TO_3D;
      const pz = (dg.portalTileY + 0.5) * TILE_SIZE * WORLD_TO_3D;
      entry.rig.root.position.set(px, 0, pz);
      entry.rig.root.rotation.y = Math.atan2(-px, -pz);
      entry.rig.vortex.rotation.z = elapsedTime * 1.4;
      entry.rig.outerRing.rotation.z = -elapsedTime * 0.65;
      const pulse = 0.92 + Math.sin(elapsedTime * 3.2) * 0.08;
      entry.rig.vortex.scale.setScalar(pulse);
    }

    for (const [id, entry] of this.cavePortalRigs.entries()) {
      if (!activeIds.has(id)) {
        entry.customModel?.dispose();
        this.overworldGroup.remove(entry.rig.root);
        this.cavePortalRigs.delete(id);
      }
    }
  }

  private ensureDungeonBuilt(layout: DungeonArenaLayout | null): void {
    if (!layout) {
      this.dungeonGroup.visible = false;
      this.overworldGroup.visible = true;
      return;
    }

    this.overworldGroup.visible = false;
    this.dungeonGroup.visible = true;

    if (this.currentDungeonId === layout.config.id) return;
    this.currentDungeonId = layout.config.id;

    // Clear previous cave geometry
    while (this.dungeonGroup.children.length > 0) {
      this.dungeonGroup.remove(this.dungeonGroup.children[0]);
    }
    this.dungeonChestMesh = null;
    this.dungeonExitRig = null;

    const pal = layout.palette;
    const w3d = layout.halfWidth * 2 * WORLD_TO_3D;
    const l3d = layout.halfLength * 2 * WORLD_TO_3D;
    const isBunker = layout.config.theme === 'crimson_bunker';

    // Cavern Floor (uses customizable cave_floor / bunker_floor texture with world-scale UVs)
    const tileW = TILE_SIZE * WORLD_TO_3D;
    const floorSurfaceId: TerrainSurfaceId = isBunker ? 'bunker_floor' : 'cave_floor';
    const floorRepeat = Math.max(0.5, this.terrainMaterials.getTilesPerRepeat(floorSurfaceId));
    const floorGeo = new THREE.PlaneGeometry(w3d + 4, l3d + 4);
    scalePlaneUvs(floorGeo, (w3d + 4) / (tileW * floorRepeat), (l3d + 4) / (tileW * floorRepeat));
    const floor = new THREE.Mesh(floorGeo, this.terrainMaterials.getMaterial(floorSurfaceId));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.dungeonGroup.add(floor);

    // Tall Cave Perimeter Walls
    const wallH = 11.5;
    const wallSurfaceId: TerrainSurfaceId =
      layout.config.theme === 'frost_sanctum' ? 'cliff_ice' : 'cliff_rock';
    const wallRepeat = Math.max(0.5, this.terrainMaterials.getTilesPerRepeat(wallSurfaceId));
    const wallMat = this.terrainMaterials.getMaterial(wallSurfaceId);

    const nsGeo = new THREE.BoxGeometry(w3d + 4, wallH, 2.2);
    scaleBoxUvs(nsGeo, (w3d + 4) / (tileW * wallRepeat), wallH / (tileW * wallRepeat));
    const northWall = new THREE.Mesh(nsGeo, wallMat);
    northWall.position.set(0, wallH / 2, -l3d / 2 - 1);
    const southWall = new THREE.Mesh(nsGeo, wallMat);
    southWall.position.set(0, wallH / 2, l3d / 2 + 1);

    const ewGeo = new THREE.BoxGeometry(2.2, wallH, l3d + 4);
    scaleBoxUvs(ewGeo, (l3d + 4) / (tileW * wallRepeat), wallH / (tileW * wallRepeat));
    const westWall = new THREE.Mesh(ewGeo, wallMat);
    westWall.position.set(-w3d / 2 - 1, wallH / 2, 0);
    const eastWall = new THREE.Mesh(ewGeo, wallMat);
    eastWall.position.set(w3d / 2 + 1, wallH / 2, 0);
    this.dungeonGroup.add(northWall, southWall, westWall, eastWall);

    // Vaulted Cave Ceiling Ribs / Rock Arches (creates true underground claustrophobic atmosphere without blocking TPS camera)
    const archMat = new THREE.MeshStandardMaterial({
      color: pal.ceilingColor,
      roughness: 0.95,
      metalness: 0.05,
    });
    for (let az = -l3d * 0.44; az <= l3d * 0.44; az += 10.5) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w3d + 2, 1.4, 2.4), archMat);
      beam.position.set(0, wallH - 0.5, az);
      this.dungeonGroup.add(beam);
    }

    // Tactical Cover & Cavern Pillars
    const pillarMat = new THREE.MeshStandardMaterial({
      color: pal.wallColor,
      roughness: 0.84,
      metalness: isBunker ? 0.45 : 0.1,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: pal.accentColor,
      emissive: pal.accentColor,
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.45,
    });
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0x6b4f35,
      roughness: 0.65,
      metalness: 0.3,
    });

    for (const ob of layout.obstacles) {
      const ox = ob.x * WORLD_TO_3D;
      const oz = ob.y * WORLD_TO_3D;
      const ow = ob.width * WORLD_TO_3D;
      const od = ob.depth * WORLD_TO_3D;
      const oh = ob.height * WORLD_TO_3D;

      const coverCandidates: ModelSlotId[] =
        ob.kind === 'crate'
          ? ['prop_crate']
          : ob.kind === 'bunker_wall'
          ? ['prop_barricade']
          : ob.kind === 'pillar'
          ? ['prop_pillar']
          : ob.kind === 'crystal'
          ? ['prop_crystal', 'prop_rock']
          : ['prop_rock'];
      let customCover: CustomModelInstance | null = null;
      for (const candidate of coverCandidates) {
        if (customModelRegistry.getSlotSignature(candidate) === 'off') continue;
        customCover = customModelRegistry.tryCreateInstance(candidate);
        if (customCover) break;
      }
      if (customCover) {
        customCover.root.position.set(ox, 0, oz);
        this.dungeonGroup.add(customCover.root);
      } else if (ob.kind === 'pillar') {
        const grp = new THREE.Group();
        const col = new THREE.Mesh(new THREE.CylinderGeometry(ow * 0.44, ow * 0.54, oh, 7), pillarMat);
        col.position.y = oh / 2;
        col.castShadow = true;
        col.receiveShadow = true;
        const base = new THREE.Mesh(new THREE.CylinderGeometry(ow * 0.58, ow * 0.64, 0.7, 7), pillarMat);
        base.position.y = 0.35;
        const trim = new THREE.Mesh(new THREE.TorusGeometry(ow * 0.48, 0.09, 6, 14), accentMat);
        trim.rotation.x = Math.PI / 2;
        trim.position.y = 2.4;
        grp.add(col, base, trim);
        grp.position.set(ox, 0, oz);
        this.dungeonGroup.add(grp);
      } else if (ob.kind === 'crystal') {
        const grp = new THREE.Group();
        const main = new THREE.Mesh(new THREE.OctahedronGeometry(ow * 0.44, 0), accentMat);
        main.scale.set(0.9, oh * 0.75, 0.85);
        main.position.y = oh * 0.55;
        const sub = new THREE.Mesh(new THREE.OctahedronGeometry(ow * 0.28, 0), accentMat);
        sub.position.set(ow * 0.32, oh * 0.35, 0.15);
        sub.rotation.z = -0.35;
        grp.add(main, sub);
        grp.position.set(ox, 0, oz);
        this.dungeonGroup.add(grp);
      } else if (ob.kind === 'crate' || ob.kind === 'bunker_wall') {
        const grp = new THREE.Group();
        const block = new THREE.Mesh(new THREE.BoxGeometry(ow, oh, od), crateMat);
        block.position.y = oh / 2;
        block.castShadow = true;
        block.receiveShadow = true;
        const strip = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.04, 0.16, od + 0.04), accentMat);
        strip.position.y = oh - 0.18;
        grp.add(block, strip);
        grp.position.set(ox, 0, oz);
        this.dungeonGroup.add(grp);
      } else {
        // Stalagmite / rock cover
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(Math.max(ow, od) * 0.55, 0), pillarMat);
        rock.scale.set(ow / Math.max(ow, od), oh * 0.68, od / Math.max(ow, od));
        rock.position.set(ox, oh * 0.48, oz);
        rock.castShadow = true;
        rock.receiveShadow = true;
        this.dungeonGroup.add(rock);
      }
    }

    // Glowing Sconce / Crystal Point Lights along cavern walls (capped to 4 key lights for smooth mobile FPS)
    const keyLights = layout.lights.filter((_, idx) => idx % 2 === 0).slice(0, 4);
    for (const l of keyLights) {
      const lx = l.x * WORLD_TO_3D;
      const lz = l.y * WORLD_TO_3D;
      const ly = l.height * WORLD_TO_3D;
      const pt = new THREE.PointLight(l.color, l.intensity, l.distance, 1.5);
      pt.position.set(lx, ly, lz);
      this.dungeonGroup.add(pt);
    }
    // Visual glowing crystals/torches at all anchor spots (cheap emissive meshes)
    for (const l of layout.lights) {
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshBasicMaterial({ color: l.color })
      );
      orb.position.set(l.x * WORLD_TO_3D, l.height * WORLD_TO_3D, l.y * WORLD_TO_3D);
      this.dungeonGroup.add(orb);
    }

    // Boss Altar Circle at Northern Chamber
    const altar = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.9, 32),
      new THREE.MeshBasicMaterial({
        color: pal.accentColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    altar.rotation.x = -Math.PI / 2;
    altar.position.set(layout.bossX * WORLD_TO_3D, 0.08, layout.bossY * WORLD_TO_3D);
    this.dungeonGroup.add(altar);

    // Exit Portal Arch at Southern Entrance
    this.dungeonExitRig = buildCavePortalModel('crystal_cavern', this.textures.contactShadow);
    this.dungeonExitRig.root.position.set(layout.exitX * WORLD_TO_3D, 0, layout.exitY * WORLD_TO_3D);
    this.dungeonExitRig.root.scale.setScalar(0.82);
    this.dungeonExitRig.beacon.visible = false;
    this.dungeonGroup.add(this.dungeonExitRig.root);

    // Boss Victory Treasure Chest (uses custom GLB if configured, else procedural chest)
    if (this.customChestModel) {
      this.customChestModel.dispose();
      this.customChestModel = null;
    }
    const customChest = customModelRegistry.tryCreateInstance('dungeon_chest');
    if (customChest) {
      this.customChestModel = customChest;
      this.dungeonChestMesh = customChest.root;
    } else {
      this.dungeonChestMesh = buildTreasureChestModel(pal.accentHex, this.textures.contactShadow);
    }
    this.dungeonChestMesh.position.set(layout.chestX * WORLD_TO_3D, 0, layout.chestY * WORLD_TO_3D);
    this.dungeonChestMesh.visible = false;
    this.dungeonGroup.add(this.dungeonChestMesh);
  }

  private streamOverworldChunks(playerX: number, playerY: number, elapsedTime: number): void {
    const tileC = Math.floor(playerX / TILE_SIZE);
    const tileR = Math.floor(playerY / TILE_SIZE);
    const pCx = Math.floor(tileC / CHUNK_SIZE);
    const pCy = Math.floor(tileR / CHUNK_SIZE);
    const radius = 2; // 5x5 chunks = 80x80 tiles = 128m x 128m live 3D world

    for (let cy = pCy - radius; cy <= pCy + radius; cy++) {
      for (let cx = pCx - radius; cx <= pCx + radius; cx++) {
        const key = `${cx},${cy}`;
        const existing = this.builtChunks.get(key);
        if (existing) {
          existing.lastUsed = elapsedTime;
          existing.group.visible = true;
          continue;
        }
        const built = this.buildChunk3D(cx, cy, elapsedTime);
        this.builtChunks.set(key, built);
        this.overworldGroup.add(built.group);
      }
    }

    // Hide/evict distant chunks
    for (const [key, ch] of this.builtChunks.entries()) {
      if (Math.abs(ch.cx - pCx) > radius + 1 || Math.abs(ch.cy - pCy) > radius + 1) {
        ch.group.visible = false;
        if (this.builtChunks.size > 40) {
          this.disposeBuiltChunk(ch);
          this.builtChunks.delete(key);
        }
      }
    }
  }

  private buildChunk3D(cx: number, cy: number, now: number): BuiltChunk3D {
    const chunk = this.world.getChunk(cx, cy);
    const group = new THREE.Group();
    const disposableGeos: THREE.BufferGeometry[] = [];
    const tileW = TILE_SIZE * WORLD_TO_3D;
    const baseC = cx * CHUNK_SIZE;
    const baseR = cy * CHUNK_SIZE;

    // 1. Group ground tiles by TerrainSurfaceId for seamless world-space UV merged BufferGeometries
    // (Typically 1–3 draw calls per chunk, zero grid seams across tiles or chunk borders!)
    const groundBuckets = new Map<
      TerrainSurfaceId,
      Array<{ c: number; r: number; yOff: number }>
    >();
    const wallBuckets = new Map<
      TerrainSurfaceId,
      Array<{ x: number; z: number; h: number; shade: number }>
    >();

    for (let lr = 0; lr < CHUNK_SIZE; lr++) {
      for (let lc = 0; lc < CHUNK_SIZE; lc++) {
        const t = chunk.tiles[lr * CHUNK_SIZE + lc] as TileType;
        const gc = baseC + lc;
        const gr = baseR + lr;
        const wx = (gc + 0.5) * tileW;
        const wz = (gr + 0.5) * tileW;
        const isWall =
          t === TileType.JUNGLE_CLIFF ||
          t === TileType.DESERT_MESA ||
          t === TileType.ICE_CLIFF ||
          t === TileType.BASALT_CLIFF ||
          t === TileType.STEEL_WALL ||
          t === TileType.SANDBAG ||
          t === TileType.CRATE;

        const yOff = t === TileType.WATER ? -0.12 : 0;
        const surfaceId = tileTypeToGroundSurface(t);
        let bucket = groundBuckets.get(surfaceId);
        if (!bucket) {
          bucket = [];
          groundBuckets.set(surfaceId, bucket);
        }
        bucket.push({ c: gc, r: gr, yOff });

        if (isWall) {
          const h =
            t === TileType.SANDBAG
              ? 0.9
              : t === TileType.CRATE
              ? 1.45
              : 3.2 + ((lc * 7 + lr * 13) % 4) * 0.45;
          const wallSurface = tileTypeToWallSurface(t);
          let wb = wallBuckets.get(wallSurface);
          if (!wb) {
            wb = [];
            wallBuckets.set(wallSurface, wb);
          }
          const shade = ((lc + lr) & 1) === 0 ? 1.0 : 0.94;
          wb.push({ x: wx, z: wz, h, shade });
        }
      }
    }

    const pad = 0.008;
    for (const [surfaceId, cells] of groundBuckets.entries()) {
      const count = cells.length;
      if (count === 0) continue;
      const positions = new Float32Array(count * 4 * 3);
      const normals = new Float32Array(count * 4 * 3);
      const uvs = new Float32Array(count * 4 * 2);
      const indices = new Uint16Array(count * 6);
      const invRepeat = 1 / Math.max(0.5, this.terrainMaterials.getTilesPerRepeat(surfaceId));

      for (let i = 0; i < count; i++) {
        const cell = cells[i];
        const x0 = cell.c * tileW - pad;
        const x1 = (cell.c + 1) * tileW + pad;
        const z0 = cell.r * tileW - pad;
        const z1 = (cell.r + 1) * tileW + pad;
        const y = cell.yOff;

        const u0 = cell.c * invRepeat;
        const u1 = (cell.c + 1) * invRepeat;
        const v0 = cell.r * invRepeat;
        const v1 = (cell.r + 1) * invRepeat;

        const vBase = i * 4;
        const pOff = vBase * 3;
        positions[pOff] = x0;
        positions[pOff + 1] = y;
        positions[pOff + 2] = z0;

        positions[pOff + 3] = x0;
        positions[pOff + 4] = y;
        positions[pOff + 5] = z1;

        positions[pOff + 6] = x1;
        positions[pOff + 7] = y;
        positions[pOff + 8] = z1;

        positions[pOff + 9] = x1;
        positions[pOff + 10] = y;
        positions[pOff + 11] = z0;

        for (let k = 0; k < 4; k++) {
          normals[pOff + k * 3] = 0;
          normals[pOff + k * 3 + 1] = 1;
          normals[pOff + k * 3 + 2] = 0;
        }

        const uvOff = vBase * 2;
        uvs[uvOff] = u0;
        uvs[uvOff + 1] = v0;
        uvs[uvOff + 2] = u0;
        uvs[uvOff + 3] = v1;
        uvs[uvOff + 4] = u1;
        uvs[uvOff + 5] = v1;
        uvs[uvOff + 6] = u1;
        uvs[uvOff + 7] = v0;

        const idxOff = i * 6;
        indices[idxOff] = vBase;
        indices[idxOff + 1] = vBase + 1;
        indices[idxOff + 2] = vBase + 2;
        indices[idxOff + 3] = vBase;
        indices[idxOff + 4] = vBase + 2;
        indices[idxOff + 5] = vBase + 3;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(new THREE.BufferAttribute(indices, 1));
      geo.computeBoundingSphere();
      disposableGeos.push(geo);

      const mesh = new THREE.Mesh(geo, this.terrainMaterials.getMaterial(surfaceId));
      mesh.receiveShadow = true;
      group.add(mesh);
    }

    // 2. Extruded 3D Walls / Cliffs / Sandbags grouped by wall surface material
    for (const [wallSurface, walls] of wallBuckets.entries()) {
      if (walls.length === 0) continue;
      const boxGeo = new THREE.BoxGeometry(tileW, 1, tileW);
      const wallRepeat = Math.max(0.5, this.terrainMaterials.getTilesPerRepeat(wallSurface));
      scaleBoxUvs(boxGeo, 1 / wallRepeat, 1 / wallRepeat);
      disposableGeos.push(boxGeo);

      const wallInst = new THREE.InstancedMesh(
        boxGeo,
        this.terrainMaterials.getMaterial(wallSurface),
        walls.length
      );
      wallInst.castShadow = !this.isSoftwareGl;
      wallInst.receiveShadow = true;
      for (let i = 0; i < walls.length; i++) {
        const wp = walls[i];
        _v1.set(wp.x, wp.h * 0.5, wp.z);
        _scale.set(1, wp.h, 1);
        _mat4.compose(_v1, _quat.identity(), _scale);
        wallInst.setMatrixAt(i, _mat4);
        _color.setRGB(wp.shade, wp.shade, wp.shade);
        wallInst.setColorAt(i, _color);
      }
      wallInst.instanceMatrix.needsUpdate = true;
      if (wallInst.instanceColor) wallInst.instanceColor.needsUpdate = true;
      wallInst.computeBoundingSphere();
      group.add(wallInst);
    }

    // 3. Natural Composite 3D Props (Trees, Rocks, Buildings, Crates, Campfires, Bushes — custom GLB if configured)
    for (const p of chunk.props) {
      const pm = this.createPropObject(p.kind, p.seed);
      pm.position.set(p.x * WORLD_TO_3D, 0, p.y * WORLD_TO_3D);
      group.add(pm);
    }

    return { key: `${cx},${cy}`, cx, cy, group, disposableGeos, lastUsed: now };
  }

  public render(state: Frame3DState): void {
    if (this.contextLost) return;
    const { dt, elapsedTime, player } = state;

    // Hot-swap static props/portals/dungeon & animate water UVs
    this.invalidateWorldPropsIfNeeded();
    this.terrainMaterials.update(dt);

    // 1. Switch Overworld vs Cave Dungeon Scene & Atmosphere
    this.ensureDungeonBuilt(state.activeDungeon);
    if (state.activeDungeon) {
      const pal = state.activeDungeon.palette;
      this.skyColor.setHex(pal.fogColor);
      this.fogColor.setHex(pal.fogColor);
      this.fog.color.copy(this.fogColor);
      this.fog.density = pal.fogDensity;
      this.hemiLight.color.setHex(pal.ambientSky);
      this.hemiLight.groundColor.setHex(pal.ambientGround);
      this.hemiLight.intensity = 0.72;
      this.sunLight.intensity = 0.65;
      this.sunLight.color.setHex(pal.torchColor);

      if (this.dungeonExitRig) {
        this.dungeonExitRig.vortex.rotation.z = elapsedTime * 1.5;
        this.dungeonExitRig.outerRing.rotation.z = -elapsedTime * 0.8;
      }
      if (this.dungeonChestMesh) {
        this.dungeonChestMesh.visible = state.dungeonChestAvailable;
        if (state.dungeonChestAvailable) {
          this.dungeonChestMesh.rotation.y = Math.sin(elapsedTime * 1.2) * 0.15;
        }
      }
    } else {
      const sky = BIOME_SKY_COLORS[state.biome] ?? BIOME_SKY_COLORS.BASE;
      _color.setHex(sky.sky);
      this.skyColor.lerp(_color, Math.min(1, dt * 2.5));
      _color.setHex(sky.fog);
      this.fogColor.lerp(_color, Math.min(1, dt * 2.5));
      this.fog.color.copy(this.fogColor);
      this.fog.density = 0.0115;
      this.hemiLight.color.setHex(0xbbe0fa);
      this.hemiLight.groundColor.setHex(sky.ground);
      this.hemiLight.intensity = 0.88;
      this.sunLight.color.setHex(sky.sun);
      this.sunLight.intensity = 1.55;
      (this.horizonSkirt.material as THREE.MeshStandardMaterial).color.setHex(sky.ground);
      this.horizonSkirt.position.set(player.x * WORLD_TO_3D, -0.14, player.y * WORLD_TO_3D);

      this.streamOverworldChunks(player.x, player.y, elapsedTime);
      this.syncCavePortals(state.dungeons, elapsedTime);

      // Sync custom GLB NPCs & animate floating diamond markers
      this.syncCustomNpcs(dt);
      for (const npc of this.npcModels.values()) {
        const marker = npc.getObjectByName('npc_marker');
        if (marker) {
          marker.rotation.y = elapsedTime * 2.2;
          marker.position.y = 2.45 + Math.sin(elapsedTime * 3.5) * 0.12;
        }
      }

      // Arena ring (animated GLSL energy perimeter)
      this.arenaBoundaryMesh.visible = state.arenaActive;
      if (state.arenaActive) {
        this.arenaBoundaryMesh.position.set(
          state.arenaCenterX * WORLD_TO_3D,
          0.11,
          state.arenaCenterY * WORLD_TO_3D
        );
        this.arenaRingMat.uniforms.uTime.value = elapsedTime;
      }

      // AirDrop (supports custom prop_airdrop model + animated Fresnel beacon & energy ring)
      this.syncCustomAirDropModel();
      if (state.activeAirDrop) {
        this.airDropGroup.visible = true;
        this.airDropGroup.position.set(
          state.activeAirDrop.x * WORLD_TO_3D,
          state.activeAirDrop.z * WORLD_TO_3D,
          state.activeAirDrop.y * WORLD_TO_3D
        );
        if (this.airDropBeaconMat) this.airDropBeaconMat.uniforms.uTime.value = elapsedTime;
        if (this.airDropRingMat) this.airDropRingMat.uniforms.uTime.value = elapsedTime;
      } else {
        this.airDropGroup.visible = false;
      }
    }

    // 2. Update Hero Commando Rig (with custom Tripo/GLB skeletal Idle/Walk/Run/Attack)
    this.syncCustomPlayerModel();
    const px = player.x * WORLD_TO_3D;
    const pz = player.y * WORLD_TO_3D;
    this.commando.root.position.set(px, 0, pz);

    // Move directional shadow frustum smoothly with player
    this.sunLight.position.set(px + 20, 36, pz + 16);
    this.sunLight.target.position.set(px, 0, pz);

    // Three.js facing: local +Z aligns with simulation aimAngle (cos = +X, sin = +Z)
    const threeFacingYaw = Math.atan2(Math.cos(player.aimAngle), Math.sin(player.aimAngle));
    this.commando.bodyPivot.rotation.y = threeFacingYaw;

    // Track continuous movement duration for smooth Walk -> Run transition
    if (player.isMoving) {
      this.playerMovingDuration = Math.min(2, this.playerMovingDuration + dt);
    } else {
      this.playerMovingDuration = 0;
    }

    // Gear rarity colors (for procedural fallback)
    this.commando.helmetMat.color.set(player.gearColors.helmet);
    this.commando.jacketMat.color.set(player.gearColors.jacket);
    this.commando.pantsMat.color.set(player.gearColors.pants);
    this.commando.bootsMat.color.set(player.gearColors.boots);

    // Hit flash on player
    const pFlash = player.hitFlash > 0 ? 0.55 : 0;
    this.commando.jacketMat.emissive.setHex(pFlash > 0 ? 0xdc2626 : 0x000000);
    this.commando.jacketMat.emissiveIntensity = pFlash;

    // Walk stride & Dodge-Roll flip animation
    if (player.isRolling) {
      const rollPhase = 1 - Math.max(0, player.rollTimer / 0.25);
      this.commando.bodyPivot.rotation.x = rollPhase * Math.PI * 2;
      this.commando.bodyPivot.position.y = Math.sin(rollPhase * Math.PI) * 0.75;
    } else {
      this.commando.bodyPivot.rotation.x = 0;
      this.commando.bodyPivot.position.y =
        !this.customPlayerModel && player.isMoving
          ? Math.abs(Math.sin(player.walkCycle * 11)) * 0.08
          : 0;
      const swing = player.isMoving ? Math.sin(player.walkCycle * 11) * 0.65 : 0;
      this.commando.leftLeg.rotation.x = swing;
      this.commando.rightLeg.rotation.x = -swing;
    }

    if (this.customPlayerModel) {
      let playerMotion: MotionState = 'idle';
      if (player.isMoving) {
        playerMotion =
          !player.isWalking && (player.overdriveActive || this.playerMovingDuration > 0.35)
            ? 'run'
            : 'walk';
      } else if (player.muzzleFlash > 0) {
        playerMotion = 'attack';
      }
      this.playerMuzzleFlash?.restorePose();
      this.customPlayerModel.updateMotion(
        playerMotion,
        dt,
        player.walkCycle,
        // Combat walk covers ground fast, so step twice as quickly to reduce foot sliding
        player.isWalking ? 2 : player.overdriveActive ? 1.25 : 1.0
      );
      this.customPlayerModel.setFlash(player.hitFlash > 0);

      // Recoil punch per shot. Done in code: the shot window (muzzleFlash, 65ms) is too short
      // for an animation clip, and walk/run clips override 'attack' while moving.
      if (this.customPlayerModel.hasAnimations) {
        const kick = Math.min(1, Math.max(0, player.muzzleFlash) / 0.065);
        this.customPlayerModel.modelHolder.position.z = -0.12 * kick;
        this.customPlayerModel.modelHolder.rotation.x = -0.09 * kick;
      }
      this.playerMuzzleFlash?.update(Math.min(1, Math.max(0, player.muzzleFlash) / 0.065));

      // Keep the barrel on the aim direction and remember where its tip is for the next shot
      this.playerMuzzleOffset = null;
      if (this.playerMuzzleFlash && !player.isRolling) {
        this.playerMuzzleFlash.aimAlong(
          _v1.set(Math.cos(player.aimAngle), 0, Math.sin(player.aimAngle))
        );
        this.playerMuzzleFlash.getMuzzlePosition(_v1).sub(this.commando.root.position);
        this.playerMuzzleOffset = { x: _v1.x / WORLD_TO_3D, y: _v1.z / WORLD_TO_3D, height: _v1.y };
      }
    }

    // Active 3D firearm visibility & recoil
    this.commando.weapons.R.visible = player.activeWeapon === 'R';
    this.commando.weapons.S.visible = player.activeWeapon === 'S';
    this.commando.weapons.M.visible = player.activeWeapon === 'M';
    this.commando.weapons.L.visible = player.activeWeapon === 'L';
    if (player.activeWeapon === 'M' && player.muzzleFlash > 0) {
      this.commando.minigunBarrel.rotation.z += dt * 32;
    }
    const muzzleActive = player.muzzleFlash > 0;
    this.commando.muzzleFlash.visible = muzzleActive;
    if (muzzleActive) {
      this.commando.muzzleFlash.rotation.z = elapsedTime * 28;
      this.commando.muzzleFlash.scale.setScalar(0.85 + Math.random() * 0.5);
    }
    this.commando.weaponPivot.position.z = muzzleActive ? 0.06 : 0.16;

    // Active Gear Set / Overdrive visual auras
    this.commando.shieldSphere.visible = (player.shieldRatio ?? 0) > 0.01;
    if (this.commando.shieldSphere.visible) {
      this.commando.shieldSphere.rotation.y = elapsedTime * 0.9;
    }
    this.commando.volcanicRing.visible = Boolean(player.volcanicAura);
    if (this.commando.volcanicRing.visible) {
      this.commando.volcanicRing.rotation.z = elapsedTime * 1.4;
    }
    this.commando.overdriveRing.visible = Boolean(player.overdriveActive);
    if (this.commando.overdriveRing.visible) {
      this.commando.overdriveRing.scale.setScalar(1 + Math.sin(elapsedTime * 10) * 0.1);
    }

    // 3. Update Companions (Drone & Robot Dog)
    this.syncCustomDroneModel();
    this.droneRig.root.position.set(state.drone.x * WORLD_TO_3D, 0, state.drone.y * WORLD_TO_3D);
    this.droneRig.body.position.y = state.drone.z * WORLD_TO_3D + Math.sin(elapsedTime * 4.5) * 0.14;
    this.droneRig.body.rotation.y = Math.atan2(Math.cos(state.drone.aimAngle), Math.sin(state.drone.aimAngle));
    for (const r of this.droneRig.rotors) r.rotation.y += dt * 26;
    this.droneRig.muzzleFlash.visible = state.drone.muzzleFlash > 0;
    this.customDroneModel?.updateMotion('idle', dt);

    this.syncCustomDogModel();
    this.dogRig.root.position.set(state.robotDog.x * WORLD_TO_3D, 0, state.robotDog.y * WORLD_TO_3D);
    this.dogRig.body.rotation.y = Math.atan2(
      Math.cos(state.robotDog.moveAngle),
      Math.sin(state.robotDog.moveAngle)
    );
    this.dogRig.turret.rotation.y =
      Math.atan2(Math.cos(state.robotDog.aimAngle), Math.sin(state.robotDog.aimAngle)) -
      this.dogRig.body.rotation.y;
    const dogSwing = state.robotDog.isMoving ? Math.sin(state.robotDog.walkCycle * 14) * 0.65 : 0;
    this.dogRig.legs[0].rotation.x = dogSwing;
    this.dogRig.legs[1].rotation.x = -dogSwing;
    this.dogRig.legs[2].rotation.x = -dogSwing;
    this.dogRig.legs[3].rotation.x = dogSwing;
    this.dogRig.muzzleFlash.visible = state.robotDog.muzzleFlash > 0;
    this.customDogModel?.updateMotion(
      state.robotDog.isMoving ? 'run' : 'idle',
      dt,
      state.robotDog.walkCycle
    );

    // 4. Sync Enemies & Bosses (with custom GLB slot support + skeletal animation + hit flash)
    const seenEnemyIds = new Set<string>();
    for (const e of state.enemies) {
      seenEnemyIds.add(e.id);
      const isElite = Boolean(e.isElite);
      let entry = this.enemyRigs.get(e.id);
      if (!entry) {
        const rig = buildEnemyModel(e.kind, isElite, this.textures.contactShadow);
        this.dynamicGroup.add(rig.root);
        entry = { rig, kind: e.kind, isElite, customModel: null };
        this.enemyRigs.set(e.id, entry);
      }

      // Sync optional custom GLB model for this enemy archetype
      const enemySlotId = enemyKindToSlotId(e.kind);
      const desiredSig = customModelRegistry.getSlotSignature(enemySlotId);
      if (desiredSig === 'off') {
        if (entry.customModel) {
          entry.rig.body.remove(entry.customModel.root);
          entry.customModel.dispose();
          entry.customModel = null;
        }
        for (const ch of entry.rig.body.children) ch.visible = true;
      } else if (!entry.customModel || !entry.customModel.signature.startsWith(`${desiredSig}#`)) {
        const next = customModelRegistry.tryCreateInstance(enemySlotId);
        if (next && (!entry.customModel || next.signature !== entry.customModel.signature)) {
          if (entry.customModel) {
            entry.rig.body.remove(entry.customModel.root);
            entry.customModel.dispose();
          }
          if (isElite && !e.isBoss) {
            next.root.scale.setScalar(1.22);
          }
          entry.customModel = next;
          entry.rig.body.add(next.root);
        }
      }
      if (entry.customModel) {
        for (const ch of entry.rig.body.children) {
          ch.visible = ch === entry.customModel.root;
        }
      }

      const rig = entry.rig;
      rig.root.position.set(e.x * WORLD_TO_3D, 0, e.y * WORLD_TO_3D);
      rig.body.position.y = e.z * WORLD_TO_3D;
      const yaw = Math.atan2(Math.cos(e.aimAngle), Math.sin(e.aimAngle));
      if (entry.customModel) {
        rig.body.rotation.y = yaw;
        const moving = e.kind !== 'turret' && e.walkCycle > 0.01;
        entry.customModel.updateMotion(moving ? 'walk' : 'idle', dt, e.walkCycle);
        entry.customModel.setFlash(e.hitFlash > 0);
      } else {
        if (rig.turret) {
          rig.turret.rotation.y = yaw;
        } else {
          rig.body.rotation.y = yaw;
        }
        if (rig.leftLeg && rig.rightLeg) {
          const sw = Math.sin(e.walkCycle * 9) * 0.55;
          rig.leftLeg.rotation.x = sw;
          rig.rightLeg.rotation.x = -sw;
        }
        if (rig.coreMesh) {
          rig.coreMesh.rotation.y = elapsedTime * 2.4;
        }
        // Hit flash tint on procedural mats
        const flashOn = e.hitFlash > 0;
        for (let i = 0; i < rig.flashMats.length; i++) {
          const m = rig.flashMats[i];
          if (flashOn) {
            m.emissive.setHex(0xffffff);
            m.emissiveIntensity = 1.1;
          } else {
            m.emissive.setHex(rig.baseEmissive[i]);
            m.emissiveIntensity = rig.baseEmissive[i] > 0 ? 1.2 : 0;
          }
        }
      }

      // Floating HP Bar facing camera
      const hpRatio = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
      rig.hpBarBg.visible = hpRatio < 0.999 || Boolean(e.isBoss) || isElite;
      if (rig.hpBarBg.visible) {
        rig.hpBarBg.lookAt(this.camera.position);
        rig.hpBarFill.scale.x = Math.max(0.001, hpRatio);
        const fullW = e.kind === 'zone_boss' || e.kind === 'rim_overlord' ? 2.34 : 1.19;
        rig.hpBarFill.position.x = -(1 - hpRatio) * (fullW * 0.5);
      }
    }

    for (const [id, entry] of this.enemyRigs.entries()) {
      if (!seenEnemyIds.has(id)) {
        entry.customModel?.dispose();
        this.dynamicGroup.remove(entry.rig.root);
        this.enemyRigs.delete(id);
      }
    }

    // 5. Upgraded Tapered HDR Projectiles (distinct silhouettes for Player, Laser, Drone, K9 & Enemies)
    this.projectileVfx.beginFrame();
    const projCount = Math.min(240, state.projectiles.length);
    for (let i = 0; i < projCount; i++) {
      const b = state.projectiles[i];
      const yHeight = b.source === 'drone' ? 1.72 : b.source === 'dog' ? 0.82 : b.height ?? 1.12;
      const wx = b.x * WORLD_TO_3D;
      const wz = b.y * WORLD_TO_3D;
      const ang = Math.atan2(b.vx, b.vy);
      const isLaser = Boolean(b.isLaser);
      const isEnemy = !b.fromPlayer;
      const isDrone = b.source === 'drone';
      const isDog = b.source === 'dog';

      const widthScale = isLaser ? 1.55 : isEnemy ? 1.15 : isDrone ? 1.05 : isDog ? 0.98 : 0.85;
      const lengthScale = isLaser ? 3.5 : isDrone ? 1.55 : isDog ? 1.38 : isEnemy ? 1.1 : 1.48;

      this.projectileVfx.push(wx, yHeight, wz, ang, b.color, widthScale, lengthScale);

      // Subtle dynamic bounce light on heavy laser shots
      if (isLaser && i === 0 && elapsedTime - this.lastBlastLightAt > 0.08) {
        this.combatLights.pulse(wx, yHeight + 0.3, wz, b.color, 3.2, 8.5, 0.12);
        this.lastBlastLightAt = elapsedTime;
      }
    }
    this.projectileVfx.commit();

    // 6. Upgraded 3-Layer Soft Particles (Sparks + Shockwave Rings + Soft Smoke) + Explosion Bounce Lights
    this.particleVfx.update(state.particles, WORLD_TO_3D, this.camera);
    if (elapsedTime - this.lastBlastLightAt > 0.09) {
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const p = state.particles[i];
        if (p.shape === 'ring' && p.alpha > 0.65) {
          this.combatLights.pulse(
            p.x * WORLD_TO_3D,
            Math.max(0.7, p.z * WORLD_TO_3D + 0.7),
            p.y * WORLD_TO_3D,
            p.color,
            6.5,
            13.5,
            0.28
          );
          this.lastBlastLightAt = elapsedTime;
          break;
        }
      }
    }

    // Subtle warm gunfire light bounce on hero PBR armor (when no attached GLB muzzle PointLight)
    if (!this.playerMuzzleFlash && player.muzzleFlash > 0.03 && this.prevShotFlash <= 0.03) {
      this.combatLights.pulse(px, 1.35, pz, 0xffae42, 3.0, 6.5, 0.09);
    }
    this.prevShotFlash = player.muzzleFlash;
    this.combatLights.update(dt);

    // 7. Grenades, GLSL Telegraphs, Pickups, Volumetric Lightning Ribbons
    for (let i = 0; i < this.grenadePool.length; i++) {
      const m = this.grenadePool[i];
      const g = state.grenades[i];
      if (g) {
        m.visible = true;
        m.position.set(g.x * WORLD_TO_3D, Math.max(0.25, g.z * WORLD_TO_3D + 0.25), g.y * WORLD_TO_3D);
        m.rotation.x += dt * 10;
      } else {
        m.visible = false;
      }
    }

    for (let i = 0; i < this.telegraphPool.length; i++) {
      const m = this.telegraphPool[i];
      const mat = this.telegraphMats[i];
      const t = state.telegraphs[i];
      if (t && t.progress >= 0) {
        m.visible = true;
        m.position.set(t.x * WORLD_TO_3D, 0.09, t.y * WORLD_TO_3D);
        const r = Math.max(0.45, t.radius * WORLD_TO_3D);
        m.scale.setScalar(r);
        mat.uniforms.uColor.value.set(t.color);
        mat.uniforms.uProgress.value = Math.max(0, Math.min(1, t.progress));
        mat.uniforms.uTime.value = elapsedTime;
      } else {
        m.visible = false;
      }
    }

    for (let i = 0; i < this.pickupPool.length; i++) {
      const g = this.pickupPool[i];
      const ringMat = this.pickupRingMats[i];
      const pk = state.pickups[i];
      if (pk) {
        g.visible = true;
        g.position.set(pk.x * WORLD_TO_3D, 0, pk.y * WORLD_TO_3D);
        const core = g.getObjectByName('pk_core') as THREE.Mesh;
        if (core) {
          core.position.y = 0.52 + Math.sin(elapsedTime * 5 + i) * 0.14;
          core.rotation.y = elapsedTime * 2.6;
          const pkColor =
            pk.kind === 'gear' && pk.gearItem
              ? RARITY_CONFIG[pk.gearItem.rarity].color
              : pk.kind === 'medkit'
              ? '#10B981'
              : pk.kind === 'grenade'
              ? '#F97316'
              : pk.kind === 'magnet'
              ? '#38BDF8'
              : '#FBBF24';
          const mat = core.material as THREE.MeshStandardMaterial;
          mat.color.set(pkColor);
          mat.emissive.set(pkColor);
          ringMat.uniforms.uColor.value.set(pkColor);
          ringMat.uniforms.uTime.value = elapsedTime + i * 0.7;
        }
      } else {
        g.visible = false;
      }
    }

    this.lightningVfx.update(state.lightningArcs, WORLD_TO_3D, this.camera.position);

    // Animate Fresnel beacons on cave portals and dungeon treasure chest
    for (const entry of this.cavePortalRigs.values()) {
      const bMat = entry.rig.beacon.material as THREE.ShaderMaterial;
      if (bMat.uniforms?.uTime) bMat.uniforms.uTime.value = elapsedTime;
      const vMat = entry.rig.vortex.material as THREE.ShaderMaterial;
      if (vMat.uniforms?.uTime) vMat.uniforms.uTime.value = elapsedTime;
    }
    if (this.dungeonChestMesh) {
      const chBeacon = this.dungeonChestMesh.getObjectByName('chest_beacon') as THREE.Mesh | undefined;
      const bMat = chBeacon?.material as THREE.ShaderMaterial | undefined;
      if (bMat?.uniforms?.uTime) bMat.uniforms.uTime.value = elapsedTime;
    }

    // 8. Over-the-Shoulder 3D TPS Camera (smooth damping + cave wall clamp + recoil/shake + FOV punch)
    const yaw = state.cameraYaw;
    const pitch = state.cameraPitch + state.recoilPitch;
    const forwardX = Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = Math.sin(yaw);

    const camDist = state.activeDungeon ? 5.8 : 6.5;
    const shoulderRight = 0.85;
    const camHeight = 2.65 + Math.sin(pitch) * camDist * 0.7;

    let desiredX = px - forwardX * camDist * Math.cos(pitch) + rightX * shoulderRight;
    let desiredY = Math.max(1.25, Math.min(7.5, camHeight));
    let desiredZ = pz - forwardZ * camDist * Math.cos(pitch) + rightZ * shoulderRight;

    // Prevent camera from clipping outside cave walls inside Bí Cảnh
    if (state.activeDungeon) {
      const limX = state.activeDungeon.halfWidth * WORLD_TO_3D - 1.2;
      const limZ = state.activeDungeon.halfLength * WORLD_TO_3D - 1.2;
      desiredX = Math.max(-limX, Math.min(limX, desiredX));
      desiredZ = Math.max(-limZ, Math.min(limZ, desiredZ));
      desiredY = Math.min(8.2, desiredY);
    }

    const lookDist = 11;
    const desiredLookX = px + forwardX * lookDist + rightX * 0.35;
    const desiredLookY = Math.max(0.4, 1.55 - Math.sin(pitch) * 6.5);
    const desiredLookZ = pz + forwardZ * lookDist + rightZ * 0.35;

    if (!this.camInitialized) {
      this.camPos.set(desiredX, desiredY, desiredZ);
      this.camLook.set(desiredLookX, desiredLookY, desiredLookZ);
      this.camInitialized = true;
    } else {
      const damp = 1 - Math.exp(-14 * dt);
      this.camPos.x += (desiredX - this.camPos.x) * damp;
      this.camPos.y += (desiredY - this.camPos.y) * damp;
      this.camPos.z += (desiredZ - this.camPos.z) * damp;
      this.camLook.x += (desiredLookX - this.camLook.x) * damp;
      this.camLook.y += (desiredLookY - this.camLook.y) * damp;
      this.camLook.z += (desiredLookZ - this.camLook.z) * damp;
    }

    let shakeX = 0;
    let shakeY = 0;
    if (state.shakeTimer > 0) {
      const s = state.shakeIntensity * 0.022;
      shakeX = (Math.random() - 0.5) * s;
      shakeY = (Math.random() - 0.5) * s;
    }

    const targetFov = player.isRolling ? 65 : player.overdriveActive ? 63 : 58;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, dt);
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camera.lookAt(this.camLook);

    // 9. WebGL Render (Selective HDR Bloom on High GPU mode; Direct Render on Smooth/Software WebGL)
    if (this.composer && this.graphicsQuality === 'high' && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // 10. Crisp 2D Screen-Space Projection Overlay (Floating Damage Numbers, Cave Labels, Target Lock)
    this.renderScreenOverlay(state);
  }

  private projectToScreen(wx: number, wy: number, wz: number): { x: number; y: number; visible: boolean } {
    _proj.set(wx, wy, wz);
    _proj.project(this.camera);
    const visible = _proj.z >= -1 && _proj.z <= 1;
    return {
      x: (_proj.x * 0.5 + 0.5) * this.width,
      y: (-_proj.y * 0.5 + 0.5) * this.height,
      visible,
    };
  }

  private renderScreenOverlay(state: Frame3DState): void {
    const ctx = this.overlayCtx;
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Overworld Cave Portal & NPC Nameplates
    if (!state.activeDungeon) {
      for (const dg of state.dungeons) {
        const px = (dg.portalTileX + 0.5) * TILE_SIZE * WORLD_TO_3D;
        const pz = (dg.portalTileY + 0.5) * TILE_SIZE * WORLD_TO_3D;
        const distM = Math.round(
          Math.hypot(px - state.player.x * WORLD_TO_3D, pz - state.player.y * WORLD_TO_3D)
        );
        if (distM > 68) continue;
        const pt = this.projectToScreen(px, 5.2, pz);
        if (!pt.visible) continue;
        ctx.save();
        ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        const label = `${dg.name} · Lv.${dg.recommendedLevel} (${distM}m)`;
        const tw = ctx.measureText(label).width + 14;
        ctx.fillStyle = 'rgba(15, 20, 25, 0.84)';
        ctx.fillRect(pt.x - tw / 2, pt.y - 11, tw, 18);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
        ctx.lineWidth = 1;
        ctx.strokeRect(pt.x - tw / 2, pt.y - 11, tw, 18);
        ctx.fillStyle = '#FDE68A';
        ctx.fillText(label, pt.x, pt.y + 2);
        ctx.restore();
      }

      for (const npc of NPCS) {
        const nx = (npc.tileX + 0.5) * TILE_SIZE * WORLD_TO_3D;
        const nz = (npc.tileY + 0.5) * TILE_SIZE * WORLD_TO_3D;
        const distM = Math.hypot(nx - state.player.x * WORLD_TO_3D, nz - state.player.y * WORLD_TO_3D);
        if (distM > 22) continue;
        const pt = this.projectToScreen(nx, 2.9, nz);
        if (!pt.visible) continue;
        ctx.save();
        ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        const tw = ctx.measureText(npc.name).width + 12;
        ctx.fillStyle = 'rgba(15, 20, 25, 0.8)';
        ctx.fillRect(pt.x - tw / 2, pt.y - 10, tw, 16);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillText(npc.name, pt.x, pt.y + 2);
        ctx.restore();
      }

      // Nearby Landmark beacon labels
      for (const lm of EARTH_LANDMARKS) {
        if (lm.id === 'lm_base') continue;
        const lx = (lm.tileX + 0.5) * TILE_SIZE * WORLD_TO_3D;
        const lz = (lm.tileY + 0.5) * TILE_SIZE * WORLD_TO_3D;
        const distM = Math.hypot(lx - state.player.x * WORLD_TO_3D, lz - state.player.y * WORLD_TO_3D);
        if (distM > 38) continue;
        const pt = this.projectToScreen(lx, 3.6, lz);
        if (!pt.visible) continue;
        ctx.save();
        ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(15,20,25,0.75)';
        const text = `${lm.name} (Lv.${lm.recommendedLevel})`;
        const tw = ctx.measureText(text).width + 10;
        ctx.fillRect(pt.x - tw / 2, pt.y - 9, tw, 15);
        ctx.fillStyle = '#38BDF8';
        ctx.fillText(text, pt.x, pt.y + 2);
        ctx.restore();
      }
    } else if (state.dungeonChestAvailable) {
      const cx = state.activeDungeon.chestX * WORLD_TO_3D;
      const cz = state.activeDungeon.chestY * WORLD_TO_3D;
      const pt = this.projectToScreen(cx, 2.3, cz);
      if (pt.visible) {
        ctx.save();
        ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        const text = 'Rương Kho Báu Bí Cảnh [E]';
        const tw = ctx.measureText(text).width + 16;
        ctx.fillStyle = 'rgba(15, 20, 25, 0.88)';
        ctx.fillRect(pt.x - tw / 2, pt.y - 12, tw, 20);
        ctx.strokeStyle = '#FBBF24';
        ctx.strokeRect(pt.x - tw / 2, pt.y - 12, tw, 20);
        ctx.fillStyle = '#FDE047';
        ctx.fillText(text, pt.x, pt.y + 2);
        ctx.restore();
      }
    }

    // 2. Target Lock Bracket on active locked enemy
    if (state.lockedEnemyId) {
      const target = state.enemies.find((e) => e.id === state.lockedEnemyId);
      if (target) {
        const pt = this.projectToScreen(
          target.x * WORLD_TO_3D,
          target.z * WORLD_TO_3D + 1.35,
          target.y * WORLD_TO_3D
        );
        if (pt.visible) {
          const r = target.isBoss ? 26 : 16;
          ctx.save();
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.88)';
          ctx.lineWidth = 2;
          const b = 6;
          ctx.beginPath();
          ctx.moveTo(pt.x - r, pt.y - r + b);
          ctx.lineTo(pt.x - r, pt.y - r);
          ctx.lineTo(pt.x - r + b, pt.y - r);
          ctx.moveTo(pt.x + r - b, pt.y - r);
          ctx.lineTo(pt.x + r, pt.y - r);
          ctx.lineTo(pt.x + r, pt.y - r + b);
          ctx.moveTo(pt.x - r, pt.y + r - b);
          ctx.lineTo(pt.x - r, pt.y + r);
          ctx.lineTo(pt.x - r + b, pt.y + r);
          ctx.moveTo(pt.x + r - b, pt.y + r);
          ctx.lineTo(pt.x + r, pt.y + r);
          ctx.lineTo(pt.x + r, pt.y + r - b);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 3. Floating Damage Numbers projected from 3D world to screen
    for (const d of state.damageTexts) {
      const rise = (1 - d.alpha) * 1.4;
      const pt = this.projectToScreen(d.x * WORLD_TO_3D, 1.9 + rise, d.y * WORLD_TO_3D);
      if (!pt.visible) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, d.alpha));
      ctx.font = d.crit ? '800 15px "JetBrains Mono", monospace' : '700 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(10, 14, 20, 0.9)';
      ctx.strokeText(d.text, pt.x, pt.y);
      ctx.fillStyle = d.color;
      ctx.fillText(d.text, pt.x, pt.y);
      ctx.restore();
    }
  }

  public dispose(): void {
    this.unsubConfig?.();
    this.unsubModels?.();
    this.customPlayerModel?.dispose();
    this.customDroneModel?.dispose();
    this.customDogModel?.dispose();
    this.customChestModel?.dispose();
    this.customAirDropModel?.dispose();
    for (const ch of this.builtChunks.values()) {
      this.disposeBuiltChunk(ch);
    }
    this.builtChunks.clear();
    for (const m of this.customNpcModels.values()) m.dispose();
    for (const e of this.enemyRigs.values()) e.customModel?.dispose();
    for (const c of this.cavePortalRigs.values()) c.customModel?.dispose();
    this.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);
    this.projectileVfx.dispose();
    this.particleVfx.dispose();
    this.lightningVfx.dispose();
    this.combatLights.dispose(this.scene);
    this.arenaRingMat.dispose();
    this.airDropBeaconMat?.dispose();
    this.airDropRingMat?.dispose();
    for (const m of this.telegraphMats) m.dispose();
    for (const m of this.pickupRingMats) m.dispose();
    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.composerTarget?.dispose();
    this.terrainMaterials.dispose();
    this.textures.terrain.dispose();
    this.textures.caveFloor.dispose();
    this.textures.bunkerFloor.dispose();
    this.textures.rockWall.dispose();
    this.textures.contactShadow.dispose();
    this.renderer.dispose();
    if (this.domElement.parentElement) {
      this.domElement.parentElement.removeChild(this.domElement);
    }
    if (this.overlayCanvas.parentElement) {
      this.overlayCanvas.parentElement.removeChild(this.overlayCanvas);
    }
  }
}
