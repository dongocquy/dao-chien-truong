import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { MODEL_SLOT_MAP, ModelSlotConfig, ModelSlotId } from '../../shared/systemConfig';
import { getActiveSystemConfig } from './systemConfigStore';

export type MotionState = 'idle' | 'walk' | 'run' | 'attack';

export interface LoadedGlbTemplate {
  url: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  rawWidth: number;
  rawHeight: number;
  rawDepth: number;
  bottomY: number;
  centerX: number;
  centerZ: number;
}

export interface CustomModelInstance {
  slotId: ModelSlotId;
  signature: string;
  root: THREE.Group;
  modelHolder: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  actions: Partial<Record<MotionState, THREE.AnimationAction>>;
  clipNames: string[];
  currentMotion: MotionState | null;
  hasAnimations: boolean;
  normalizedSize: { width: number; height: number; depth: number };
  footprintClamped: boolean;
  flashMaterials: THREE.MeshStandardMaterial[];
  baseEmissiveColors: number[];
  baseEmissiveIntensity: number[];
  updateMotion: (state: MotionState, dt: number, walkPhase?: number, moveSpeedRatio?: number) => void;
  setFlash: (flashOn: boolean) => void;
  dispose: () => void;
}

function getSlotSignature(cfg: ModelSlotConfig): string {
  if (!cfg.enabled || !cfg.modelUrl) return 'off';
  return [
    cfg.modelUrl,
    cfg.walkAnimUrl,
    cfg.runAnimUrl,
    cfg.attackAnimUrl,
    cfg.targetHeight,
    cfg.scale,
    cfg.yOffset,
    cfg.rotationYDeg,
    cfg.idleClip,
    cfg.walkClip,
    cfg.runClip,
    cfg.attackClip,
  ].join('|');
}

function findClipByPreference(
  clips: THREE.AnimationClip[],
  explicitName: string,
  pattern: RegExp
): THREE.AnimationClip | null {
  if (explicitName.trim()) {
    const exact = clips.find((c) => c.name.toLowerCase() === explicitName.trim().toLowerCase());
    if (exact) return exact;
  }
  const matched = clips.find((c) => pattern.test(c.name));
  return matched ?? null;
}

function computeTightMeshBounds(scene: THREE.Group): THREE.Box3 {
  scene.updateMatrixWorld(true);
  const meshBox = new THREE.Box3();
  const tempBox = new THREE.Box3();
  let foundMesh = false;

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if (!mesh.geometry.boundingBox) {
      mesh.geometry.computeBoundingBox();
    }
    if (!mesh.geometry.boundingBox || mesh.geometry.boundingBox.isEmpty()) return;
    tempBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    if (!tempBox.isEmpty() && Number.isFinite(tempBox.min.y) && Number.isFinite(tempBox.max.y)) {
      meshBox.union(tempBox);
      foundMesh = true;
    }
  });

  if (foundMesh && !meshBox.isEmpty()) {
    return meshBox;
  }
  return new THREE.Box3().setFromObject(scene);
}

function prepareLoadedScene(scene: THREE.Group): LoadedGlbTemplate {
  const box = computeTightMeshBounds(scene);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const rawWidth = Number.isFinite(size.x) && size.x > 0.02 ? size.x : 1.0;
  const rawHeight = Number.isFinite(size.y) && size.y > 0.02 ? size.y : 1.8;
  const rawDepth = Number.isFinite(size.z) && size.z > 0.02 ? size.z : 1.0;
  const bottomY = Number.isFinite(box.min.y) ? box.min.y : 0;
  const centerX = Number.isFinite(center.x) ? center.x : 0;
  const centerZ = Number.isFinite(center.z) ? center.z : 0;

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        mesh.frustumCulled = false;
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (std && std.map) {
          std.map.colorSpace = THREE.SRGBColorSpace;
        }
        if (std && std.emissiveMap) {
          std.emissiveMap.colorSpace = THREE.SRGBColorSpace;
        }
      }
    }
  });

  return {
    url: '',
    scene,
    animations: [],
    rawWidth,
    rawHeight,
    rawDepth,
    bottomY,
    centerX,
    centerZ,
  };
}

export function isLikelyWebPageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/api/assets/')) return false;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    if (
      (host.includes('tripo3d.ai') || host.includes('tripo3d.com')) &&
      (path.includes('/3d-model/') || path.includes('/app/') || !path.endsWith('.glb'))
    ) {
      return true;
    }
    if (host.includes('sketchfab.com') && path.includes('/3d-models/')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

class GlbAssetRegistry {
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<string, LoadedGlbTemplate>();
  private readonly pending = new Map<string, Promise<LoadedGlbTemplate | null>>();
  private readonly failed = new Set<string>();
  private readonly listeners = new Set<() => void>();

  constructor() {
    this.loader.setCrossOrigin('anonymous');
    this.loader.setMeshoptDecoder(MeshoptDecoder);
  }

  public onAssetLoaded(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getCached(url: string): LoadedGlbTemplate | null {
    if (!url) return null;
    return this.cache.get(url) ?? null;
  }

  public hasFailed(url: string): boolean {
    return this.failed.has(url);
  }

  public clearFailed(url?: string): void {
    if (url) {
      this.failed.delete(url);
    } else {
      this.failed.clear();
    }
  }

  public evictUrl(url: string): void {
    if (!url) return;
    this.cache.delete(url);
    this.pending.delete(url);
    this.failed.delete(url);
  }

  public ensureLoaded(url: string): Promise<LoadedGlbTemplate | null> {
    if (!url) return Promise.resolve(null);
    if (isLikelyWebPageUrl(url)) {
      this.failed.add(url);
      return Promise.resolve(null);
    }
    const cached = this.cache.get(url);
    if (cached) return Promise.resolve(cached);
    if (this.failed.has(url)) return Promise.resolve(null);

    const existing = this.pending.get(url);
    if (existing) return existing;

    const promise = (async (): Promise<LoadedGlbTemplate | null> => {
      try {
        const res = await fetch(url, {
          method: 'GET',
          credentials: url.startsWith('/') ? 'same-origin' : 'omit',
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const buffer = await res.arrayBuffer();
        const head = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
        const isGlb =
          buffer.byteLength >= 12 &&
          head[0] === 0x67 &&
          head[1] === 0x6c &&
          head[2] === 0x54 &&
          head[3] === 0x46;
        const isGltfJson = buffer.byteLength >= 2 && head[0] === 0x7b; // '{'
        if (!isGlb && !isGltfJson) {
          throw new Error('Response is not a valid GLB/glTF binary');
        }

        const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
          (resolve, reject) => {
            this.loader.parse(buffer, '', resolve, reject);
          }
        );

        const tpl = prepareLoadedScene(gltf.scene);
        tpl.url = url;
        tpl.animations = gltf.animations ?? [];
        this.cache.set(url, tpl);
        this.pending.delete(url);
        for (const listener of this.listeners) {
          try {
            listener();
          } catch {
            // ignore listener errors
          }
        }
        return tpl;
      } catch (err) {
        console.warn(`[CustomModels] Failed to load GLB "${url}":`, err);
        this.failed.add(url);
        this.pending.delete(url);
        return null;
      }
    })();

    this.pending.set(url, promise);
    return promise;
  }

  public preloadSlot(cfg: ModelSlotConfig): void {
    if (!cfg.enabled || !cfg.modelUrl) return;
    void this.ensureLoaded(cfg.modelUrl);
    if (cfg.walkAnimUrl) void this.ensureLoaded(cfg.walkAnimUrl);
    if (cfg.runAnimUrl) void this.ensureLoaded(cfg.runAnimUrl);
    if (cfg.attackAnimUrl) void this.ensureLoaded(cfg.attackAnimUrl);
  }

  public preloadAllActiveSlots(): void {
    const slots = getActiveSystemConfig().models3d?.slots;
    if (!slots) return;
    for (const cfg of Object.values(slots)) {
      this.preloadSlot(cfg);
    }
  }

  public getSlotConfig(slotId: ModelSlotId): ModelSlotConfig | null {
    const cfg = getActiveSystemConfig().models3d?.slots?.[slotId];
    if (!cfg || !cfg.enabled || !cfg.modelUrl) return null;
    return cfg;
  }

  public getSlotSignature(slotId: ModelSlotId): string {
    const cfg = this.getSlotConfig(slotId);
    if (!cfg) return 'off';
    return getSlotSignature(cfg);
  }

  public tryCreateInstance(
    slotId: ModelSlotId,
    explicitConfig?: ModelSlotConfig
  ): CustomModelInstance | null {
    const cfg = explicitConfig ?? this.getSlotConfig(slotId);
    if (!cfg || !cfg.enabled || !cfg.modelUrl) return null;

    const baseTemplate = this.cache.get(cfg.modelUrl);
    if (!baseTemplate) {
      this.preloadSlot(cfg);
      return null;
    }

    // Trigger loading of optional separate Tripo animation GLBs in background
    if (cfg.walkAnimUrl && !this.cache.has(cfg.walkAnimUrl)) {
      void this.ensureLoaded(cfg.walkAnimUrl);
    }
    if (cfg.runAnimUrl && !this.cache.has(cfg.runAnimUrl)) {
      void this.ensureLoaded(cfg.runAnimUrl);
    }
    if (cfg.attackAnimUrl && !this.cache.has(cfg.attackAnimUrl)) {
      void this.ensureLoaded(cfg.attackAnimUrl);
    }

    // Wait until separate anim URLs finish if they haven't failed, so signature includes them cleanly
    const walkTpl = cfg.walkAnimUrl ? this.cache.get(cfg.walkAnimUrl) ?? null : null;
    const runTpl = cfg.runAnimUrl ? this.cache.get(cfg.runAnimUrl) ?? null : null;
    const attackTpl = cfg.attackAnimUrl ? this.cache.get(cfg.attackAnimUrl) ?? null : null;

    const animReadyTag = [
      walkTpl ? 'w1' : 'w0',
      runTpl ? 'r1' : 'r0',
      attackTpl ? 'a1' : 'a0',
    ].join('');
    const signature = `${getSlotSignature(cfg)}#${animReadyTag}`;

    const clonedObj = cloneSkeleton(baseTemplate.scene);
    const root = new THREE.Group();
    const modelHolder = new THREE.Group();

    const heightScale = cfg.targetHeight / Math.max(0.05, baseTemplate.rawHeight);
    const slotMeta = MODEL_SLOT_MAP[slotId];
    const maxHorizRaw = Math.max(baseTemplate.rawWidth, baseTemplate.rawDepth);
    const allowedFootprint = slotMeta ? slotMeta.defaultMaxFootprint * 1.18 : 0;

    // Fit height first, then softly clamp overly wide models (tanks, trees, winged bosses, T-pose spreads)
    // so every 3D object fits its game design envelope and collision radius.
    let baseNormScale = heightScale;
    let footprintClamped = false;
    if (allowedFootprint > 0 && maxHorizRaw * heightScale > allowedFootprint) {
      baseNormScale = allowedFootprint / Math.max(0.05, maxHorizRaw);
      footprintClamped = true;
    }

    const normScale = baseNormScale * cfg.scale;
    const normalizedSize = {
      width: Number((baseTemplate.rawWidth * normScale).toFixed(2)),
      height: Number((baseTemplate.rawHeight * normScale).toFixed(2)),
      depth: Number((baseTemplate.rawDepth * normScale).toFixed(2)),
    };

    clonedObj.scale.setScalar(normScale);
    clonedObj.position.set(
      -baseTemplate.centerX * normScale,
      -baseTemplate.bottomY * normScale + cfg.yOffset,
      -baseTemplate.centerZ * normScale
    );
    clonedObj.rotation.y = THREE.MathUtils.degToRad(cfg.rotationYDeg);
    modelHolder.add(clonedObj);
    root.add(modelHolder);

    // Clone materials per-instance ONLY for hit-flash support on dynamic actors,
    // while keeping texture references shared (zero GPU texture duplication)
    const flashMaterials: THREE.MeshStandardMaterial[] = [];
    const baseEmissiveColors: number[] = [];
    const baseEmissiveIntensity: number[] = [];
    const isDynamicActor = !slotId.startsWith('prop_') && slotId !== 'dungeon_portal' && slotId !== 'dungeon_chest';

    clonedObj.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        mesh.frustumCulled = false;
      }
      if (isDynamicActor && mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => {
            const c = m.clone();
            if ((c as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
              const std = c as THREE.MeshStandardMaterial;
              flashMaterials.push(std);
              baseEmissiveColors.push(std.emissive.getHex());
              baseEmissiveIntensity.push(std.emissiveIntensity);
            }
            return c;
          });
        } else {
          const c = mesh.material.clone();
          mesh.material = c;
          if ((c as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const std = c as THREE.MeshStandardMaterial;
            flashMaterials.push(std);
            baseEmissiveColors.push(std.emissive.getHex());
            baseEmissiveIntensity.push(std.emissiveIntensity);
          }
        }
      }
    });

    // Assemble skeletal animation clips from primary GLB + separate Tripo motion GLBs
    const baseClips = baseTemplate.animations;
    const allClipNames: string[] = [];
    for (const c of baseClips) allClipNames.push(c.name || 'clip');
    if (walkTpl?.animations[0]) allClipNames.push(`walk:${walkTpl.animations[0].name || 'walk'}`);
    if (runTpl?.animations[0]) allClipNames.push(`run:${runTpl.animations[0].name || 'run'}`);
    if (attackTpl?.animations[0]) {
      allClipNames.push(`attack:${attackTpl.animations[0].name || 'attack'}`);
    }

    let idleClip = findClipByPreference(baseClips, cfg.idleClip, /idle|stand|breath|rest|wait/i);
    let walkClip =
      walkTpl?.animations[0] ??
      findClipByPreference(baseClips, cfg.walkClip, /walk|stroll|march|patrol/i);
    let runClip =
      runTpl?.animations[0] ??
      findClipByPreference(baseClips, cfg.runClip, /run|sprint|dash|jog|charge/i);
    let attackClip =
      attackTpl?.animations[0] ??
      findClipByPreference(baseClips, cfg.attackClip, /attack|shoot|fire|slash|punch|aim/i);

    // Smart fallbacks if Tripo GLB only contains a single unnamed clip (e.g. "Armature|mixamo.com|Layer0")
    if (!idleClip && !walkClip && !runClip && baseClips.length === 1) {
      const single = baseClips[0];
      // Treat single clip as walk/run locomotion if it's a character or enemy, and play gently on idle
      walkClip = single;
      runClip = single;
      idleClip = single;
    } else if (!idleClip && baseClips.length > 0 && baseClips[0] !== walkClip && baseClips[0] !== runClip) {
      idleClip = baseClips[0];
    }

    const hasAnyClip = Boolean(idleClip || walkClip || runClip || attackClip);
    const mixer = hasAnyClip ? new THREE.AnimationMixer(clonedObj) : null;
    const actions: Partial<Record<MotionState, THREE.AnimationAction>> = {};

    if (mixer) {
      if (idleClip) {
        const act = mixer.clipAction(idleClip);
        act.setLoop(THREE.LoopRepeat, Infinity);
        actions.idle = act;
      }
      if (walkClip) {
        const act = mixer.clipAction(walkClip);
        act.setLoop(THREE.LoopRepeat, Infinity);
        actions.walk = act;
      }
      if (runClip) {
        const act = mixer.clipAction(runClip);
        act.setLoop(THREE.LoopRepeat, Infinity);
        actions.run = act;
      }
      if (attackClip) {
        const act = mixer.clipAction(attackClip);
        act.setLoop(THREE.LoopRepeat, Infinity);
        actions.attack = act;
      }
    }

    const instance: CustomModelInstance = {
      slotId,
      signature,
      root,
      modelHolder,
      mixer,
      actions,
      clipNames: allClipNames,
      currentMotion: null,
      hasAnimations: hasAnyClip,
      normalizedSize,
      footprintClamped,
      flashMaterials,
      baseEmissiveColors,
      baseEmissiveIntensity,
      updateMotion(state: MotionState, dt: number, walkPhase = 0, moveSpeedRatio = 1) {
        if (mixer && hasAnyClip) {
          let desiredState: MotionState = state;
          let timeScale = 1.0;

          if (state === 'run' && !actions.run && actions.walk) {
            desiredState = 'walk';
            timeScale = 1.38;
          } else if (state === 'walk' && !actions.walk && actions.run) {
            desiredState = 'run';
            timeScale = 0.72;
          } else if (state === 'attack' && !actions.attack) {
            desiredState = actions.idle ? 'idle' : actions.walk ? 'walk' : 'run';
          }

          const nextAction = actions[desiredState];
          if (nextAction) {
            if (desiredState === 'idle' && idleClip === walkClip && state === 'idle') {
              // Single-clip locomotion GLB paused gracefully in idle pose
              nextAction.paused = true;
              nextAction.time = 0;
            } else {
              nextAction.paused = false;
              nextAction.timeScale =
                desiredState === 'walk' || desiredState === 'run'
                  ? timeScale * Math.max(0.65, Math.min(1.6, moveSpeedRatio))
                  : timeScale;
            }

            if (instance.currentMotion !== desiredState) {
              const prevAction = instance.currentMotion
                ? actions[instance.currentMotion]
                : undefined;
              nextAction.reset();
              nextAction.enabled = true;
              nextAction.play();
              if (prevAction && prevAction !== nextAction) {
                prevAction.crossFadeTo(nextAction, 0.16, false);
              }
              instance.currentMotion = desiredState;
            }
          } else if (state === 'idle' && instance.currentMotion) {
            // Stop locomotion cleanly if no idle clip exists
            const prevAction = actions[instance.currentMotion];
            if (prevAction) {
              prevAction.fadeOut(0.14);
            }
            instance.currentMotion = null;
          }

          mixer.update(Math.min(0.08, Math.max(0, dt)));
        } else {
          // Static / unrigged GLB fallback: tactile procedural stride bob & lean
          if (state === 'walk' || state === 'run') {
            const amp = state === 'run' ? 0.085 : 0.045;
            const tilt = state === 'run' ? 0.075 : 0.035;
            modelHolder.position.y = Math.abs(Math.sin(walkPhase * 11)) * amp;
            modelHolder.rotation.z = Math.sin(walkPhase * 11) * tilt;
            modelHolder.rotation.x = state === 'run' ? 0.08 : 0.03;
          } else {
            modelHolder.position.y *= 0.82;
            modelHolder.rotation.z *= 0.82;
            modelHolder.rotation.x *= 0.82;
          }
        }
      },
      setFlash(flashOn: boolean) {
        for (let i = 0; i < flashMaterials.length; i++) {
          const mat = flashMaterials[i];
          if (flashOn) {
            mat.emissive.setHex(0xffffff);
            mat.emissiveIntensity = 0.85;
          } else {
            mat.emissive.setHex(baseEmissiveColors[i]);
            mat.emissiveIntensity = baseEmissiveIntensity[i];
          }
        }
      },
      dispose() {
        if (mixer) {
          mixer.stopAllAction();
          mixer.uncacheRoot(clonedObj);
        }
        for (const mat of flashMaterials) {
          mat.dispose();
        }
      },
    };

    return instance;
  }
}

export const customModelRegistry = new GlbAssetRegistry();
