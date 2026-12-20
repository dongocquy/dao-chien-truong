import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MODEL_SLOT_MAP, ModelSlotConfig, ModelSlotId } from '../../shared/systemConfig';
import {
  CustomModelInstance,
  customModelRegistry,
  isLikelyWebPageUrl,
  MotionState,
} from '../game/customModels';
import {
  buildCavePortalModel,
  buildCommandoModel,
  buildDroneModel,
  buildEnemyModel,
  buildNpcModel,
  buildRobotDogModel,
  buildTreasureChestModel,
  buildWorldPropModel,
  createProceduralTextures,
} from '../game/models3d';

export interface ModelPreviewMetrics {
  width: number;
  height: number;
  depth: number;
  footprintClamped: boolean;
  targetHeight: number;
  targetFootprint: number;
  isDefaultPreview?: boolean;
}

interface ModelPreview3DProps {
  slotId: ModelSlotId;
  config: ModelSlotConfig;
  motion: MotionState;
  showSizeGuide?: boolean;
  previewDefault?: boolean;
  onClipsDetected?: (clips: string[]) => void;
  onMetricsDetected?: (metrics: ModelPreviewMetrics | null) => void;
}

interface DefaultPreviewRig {
  root: THREE.Group;
  update: (elapsed: number, dt: number, motion: MotionState) => void;
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    if (Array.isArray(mesh.material)) {
      for (const m of mesh.material) m.dispose();
    } else if (mesh.material) {
      mesh.material.dispose();
    }
  });
}

function measureObjectBounds(obj: THREE.Object3D): { width: number; height: number; depth: number } {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const temp = new THREE.Box3();
  let hasMesh = false;
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    // Skip flat ground contact shadow disc from height/width measurements
    if (mesh.geometry instanceof THREE.CircleGeometry && mesh.rotation.x < -1) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    if (!mesh.geometry.boundingBox || mesh.geometry.boundingBox.isEmpty()) return;
    temp.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    if (!temp.isEmpty()) {
      box.union(temp);
      hasMesh = true;
    }
  });
  if (!hasMesh) box.setFromObject(obj);
  const size = new THREE.Vector3();
  box.getSize(size);
  return {
    width: Number((Number.isFinite(size.x) ? size.x : 1).toFixed(2)),
    height: Number((Number.isFinite(size.y) ? size.y : 1).toFixed(2)),
    depth: Number((Number.isFinite(size.z) ? size.z : 1).toFixed(2)),
  };
}

function buildDefaultPreviewRig(slotId: ModelSlotId, shadowTex: THREE.Texture): DefaultPreviewRig {
  switch (slotId) {
    case 'player': {
      const rig = buildCommandoModel(shadowTex);
      return {
        root: rig.root,
        update(elapsed, _dt, motion) {
          const moving = motion === 'walk' || motion === 'run';
          const freq = motion === 'run' ? 11 : 7;
          const swing = moving ? Math.sin(elapsed * freq) * 0.6 : 0;
          rig.leftLeg.rotation.x = swing;
          rig.rightLeg.rotation.x = -swing;
          rig.bodyPivot.position.y = moving ? Math.abs(Math.sin(elapsed * freq)) * 0.06 : 0;
          rig.muzzleFlash.visible = motion === 'attack' && Math.sin(elapsed * 28) > 0;
        },
      };
    }
    case 'drone': {
      const rig = buildDroneModel(shadowTex);
      rig.body.position.y = 1.25;
      return {
        root: rig.root,
        update(elapsed, dt, motion) {
          rig.body.position.y = 1.2 + Math.sin(elapsed * 3.8) * 0.1;
          for (const r of rig.rotors) r.rotation.y += dt * 24;
          rig.muzzleFlash.visible = motion === 'attack' && Math.sin(elapsed * 24) > 0;
        },
      };
    }
    case 'robot_dog': {
      const rig = buildRobotDogModel(shadowTex);
      return {
        root: rig.root,
        update(elapsed, _dt, motion) {
          const moving = motion === 'walk' || motion === 'run';
          const freq = motion === 'run' ? 13 : 8;
          const swing = moving ? Math.sin(elapsed * freq) * 0.55 : 0;
          rig.legs[0].rotation.x = swing;
          rig.legs[1].rotation.x = -swing;
          rig.legs[2].rotation.x = -swing;
          rig.legs[3].rotation.x = swing;
          rig.muzzleFlash.visible = motion === 'attack' && Math.sin(elapsed * 22) > 0;
        },
      };
    }
    case 'npc_commander':
      return { root: buildNpcModel('#DC2626', shadowTex), update: () => {} };
    case 'npc_armorer':
      return { root: buildNpcModel('#F59E0B', shadowTex), update: () => {} };
    case 'npc_medic':
      return { root: buildNpcModel('#10B981', shadowTex), update: () => {} };
    case 'enemy_soldier':
    case 'enemy_sniper':
    case 'enemy_flamer':
    case 'enemy_turret':
    case 'enemy_heavy_mech':
    case 'enemy_frost_golem':
    case 'enemy_magma_tank':
    case 'enemy_convoy_truck':
    case 'enemy_zone_boss':
    case 'enemy_rim_overlord': {
      const kindMap = {
        enemy_soldier: 'soldier',
        enemy_sniper: 'sniper',
        enemy_flamer: 'flamer',
        enemy_turret: 'turret',
        enemy_heavy_mech: 'heavy_mech',
        enemy_frost_golem: 'frost_golem',
        enemy_magma_tank: 'magma_tank',
        enemy_convoy_truck: 'supply_drone',
        enemy_zone_boss: 'zone_boss',
        enemy_rim_overlord: 'rim_overlord',
      } as const;
      const rig = buildEnemyModel(kindMap[slotId], false, shadowTex);
      rig.hpBarBg.visible = false;
      rig.hpBarFill.visible = false;
      return {
        root: rig.root,
        update(elapsed, _dt, motion) {
          if (motion === 'walk' || motion === 'run') {
            const amp = motion === 'run' ? 0.08 : 0.04;
            rig.body.position.y = Math.abs(Math.sin(elapsed * (motion === 'run' ? 11 : 7))) * amp;
          } else {
            rig.body.position.y = 0;
          }
        },
      };
    }
    case 'prop_tree': {
      const g = buildWorldPropModel('oak', 1, shadowTex);
      g.rotation.y = 0;
      g.scale.setScalar(1);
      return { root: g, update: () => {} };
    }
    case 'prop_rock': {
      const g = buildWorldPropModel('rock_moss', 1, shadowTex);
      g.rotation.y = 0;
      g.scale.setScalar(1);
      return { root: g, update: () => {} };
    }
    case 'prop_building': {
      const g = buildWorldPropModel('tent_cmd', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_pillar': {
      const g = buildWorldPropModel('ruin_pillar', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_crate': {
      const g = new THREE.Group();
      const crateMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        roughness: 0.48,
        metalness: 0.55,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.42,
        metalness: 0.35,
      });
      const main = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 1.2), crateMat);
      main.position.y = 0.55;
      main.castShadow = true;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.14, 1.28), crateMat);
      lid.position.y = 1.14;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.15, 0.16), trimMat);
      stripe.position.set(0, 0.6, 0.56);
      const stripeB = stripe.clone();
      stripeB.position.z = -0.56;
      g.add(main, lid, stripe, stripeB);
      return { root: g, update: () => {} };
    }
    case 'prop_barricade': {
      const g = new THREE.Group();
      const concreteMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.85,
        metalness: 0.15,
      });
      const steelMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.45,
        metalness: 0.65,
      });
      const hazardMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.45,
        metalness: 0.25,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.36, 0.9), concreteMat);
      base.position.y = 0.18;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.92, 0.54), concreteMat);
      wall.position.y = 0.8;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.14, 0.58), hazardMat);
      topBar.position.y = 1.26;
      const braceL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.78), steelMat);
      braceL.position.set(-0.72, 0.5, 0);
      const braceR = braceL.clone();
      braceR.position.x = 0.72;
      g.add(base, wall, topBar, braceL, braceR);
      return { root: g, update: () => {} };
    }
    case 'prop_tree_palm': {
      const g = buildWorldPropModel('palm', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_tree_sakura': {
      const g = buildWorldPropModel('sakura', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_tree_pine': {
      const g = buildWorldPropModel('pine', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_tree_snow_pine': {
      const g = buildWorldPropModel('snow_pine', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_cactus': {
      const g = buildWorldPropModel('cactus', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_rock_desert': {
      const g = buildWorldPropModel('rock_desert', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_rock_ice': {
      const g = buildWorldPropModel('rock_ice', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_rock_volcanic': {
      const g = buildWorldPropModel('rock_volcanic', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_crystal': {
      const g = new THREE.Group();
      const cryMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.25,
      });
      const main = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), cryMat);
      main.scale.set(0.65, 1.9, 0.65);
      main.position.y = 1.15;
      main.castShadow = true;
      const sideL = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), cryMat);
      sideL.scale.set(0.6, 1.5, 0.6);
      sideL.position.set(-0.48, 0.72, 0.2);
      sideL.rotation.z = 0.32;
      const sideR = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), cryMat);
      sideR.scale.set(0.55, 1.4, 0.55);
      sideR.position.set(0.46, 0.65, -0.18);
      sideR.rotation.z = -0.35;
      g.add(main, sideL, sideR);
      return { root: g, update: () => {} };
    }
    case 'prop_tent_forge': {
      const g = buildWorldPropModel('tent_forge', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_tent_med': {
      const g = buildWorldPropModel('tent_med', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_steel_pylon': {
      const g = buildWorldPropModel('steel_pylon', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_campfire': {
      const g = buildWorldPropModel('campfire', 1, shadowTex);
      const flame = g.getObjectByName('campfire_flame');
      return {
        root: g,
        update(elapsed) {
          if (flame) {
            flame.scale.setScalar(0.92 + Math.sin(elapsed * 8) * 0.12);
          }
        },
      };
    }
    case 'prop_lamp': {
      const g = buildWorldPropModel('lamp', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_bush': {
      const g = buildWorldPropModel('bush', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_flower': {
      const g = buildWorldPropModel('flower_patch', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_airdrop': {
      const g = new THREE.Group();
      const boxMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.42,
        metalness: 0.58,
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.4,
        roughness: 0.35,
        metalness: 0.65,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.15, 1.4), boxMat);
      body.position.y = 0.58;
      body.castShadow = true;
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.18, 1.46), goldMat);
      band.position.y = 0.6;
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.22, 10),
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xf59e0b,
          emissiveIntensity: 2.0,
        })
      );
      beacon.position.y = 1.24;
      g.add(body, band, beacon);
      return { root: g, update: () => {} };
    }
    case 'prop_wreck': {
      const g = buildWorldPropModel('wreck', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'prop_stump': {
      const g = buildWorldPropModel('stump', 1, shadowTex);
      g.rotation.y = 0;
      return { root: g, update: () => {} };
    }
    case 'dungeon_portal': {
      const rig = buildCavePortalModel('crystal_cavern', shadowTex);
      return {
        root: rig.root,
        update(elapsed) {
          rig.outerRing.rotation.z = elapsed * 0.9;
          rig.vortex.rotation.z = -elapsed * 1.3;
        },
      };
    }
    case 'dungeon_chest': {
      const g = buildTreasureChestModel('#FBBF24', shadowTex);
      return { root: g, update: () => {} };
    }
  }
}

export const ModelPreview3D: React.FC<ModelPreview3DProps> = ({
  slotId,
  config,
  motion,
  showSizeGuide = true,
  previewDefault = false,
  onClipsDetected,
  onMetricsDetected,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const motionRef = useRef<MotionState>(motion);
  const configRef = useRef<ModelSlotConfig>(config);
  const slotIdRef = useRef<ModelSlotId>(slotId);
  const showGuideRef = useRef<boolean>(showSizeGuide);
  const previewDefaultRef = useRef<boolean>(previewDefault);
  const onClipsRef = useRef(onClipsDetected);
  const onMetricsRef = useRef(onMetricsDetected);

  const [status, setStatus] = useState<'default' | 'loading' | 'ready' | 'error'>('default');

  motionRef.current = motion;
  configRef.current = config;
  slotIdRef.current = slotId;
  showGuideRef.current = showSizeGuide;
  previewDefaultRef.current = previewDefault;
  onClipsRef.current = onClipsDetected;
  onMetricsRef.current = onMetricsDetected;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const width = Math.max(240, host.clientWidth || 340);
    const height = Math.max(220, host.clientHeight || 268);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c121a);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 1.8, 4.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 1.0, 0);
    controls.minDistance = 1.2;
    controls.maxDistance = 18;
    controls.update();

    const hemi = new THREE.HemisphereLight(0xcbe6ff, 0x263240, 0.95);
    const key = new THREE.DirectionalLight(0xfff1d6, 1.65);
    key.position.set(4, 7, 5);
    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.55);
    rim.position.set(-4, 4, -5);
    scene.add(hemi, key, rim);

    const grid = new THREE.GridHelper(10, 20, 0x334155, 0x1e293b);
    scene.add(grid);

    // Direction arrow pointing +Z (front of character/building in game)
    const dirArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0.03, 0),
      1.35,
      0xf59e0b,
      0.26,
      0.16
    );
    scene.add(dirArrow);

    // Design target envelope wireframe box (shows ideal game height x footprint)
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const guideEdges = new THREE.EdgesGeometry(unitBox);
    unitBox.dispose();
    const guideMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
    });
    const guideBox = new THREE.LineSegments(guideEdges, guideMat);
    scene.add(guideBox);

    const holder = new THREE.Group();
    scene.add(holder);

    let activeInstance: CustomModelInstance | null = null;
    let activeDefaultRig: DefaultPreviewRig | null = null;
    let activeKey = '';
    let lastCameraFitKey = '';
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let walkPhase = 0;
    let disposed = false;

    const clearHolder = () => {
      if (activeInstance) {
        holder.remove(activeInstance.root);
        activeInstance.dispose();
        activeInstance = null;
      }
      if (activeDefaultRig) {
        holder.remove(activeDefaultRig.root);
        disposeObject3D(activeDefaultRig.root);
        activeDefaultRig = null;
      }
    };

    const updateGuideBox = () => {
      const meta = MODEL_SLOT_MAP[slotIdRef.current];
      const targetH = meta?.defaultTargetHeight ?? 1.9;
      const targetW = meta?.defaultMaxFootprint ?? 1.5;
      guideBox.visible = showGuideRef.current;
      guideBox.scale.set(targetW, targetH, targetW);
      guideBox.position.set(0, targetH / 2, 0);
    };
    updateGuideBox();

    const fitCameraToSpan = (h: number, w: number) => {
      const fitSpan = Math.max(1.0, h, w * 0.9);
      controls.target.set(0, fitSpan * 0.46, 0);
      camera.position.set(fitSpan * 1.0, fitSpan * 0.86, fitSpan * 2.15);
      controls.update();
    };

    const rebuildIfNeeded = () => {
      const cfg = configRef.current;
      const sId = slotIdRef.current;
      const meta = MODEL_SLOT_MAP[sId];
      const wantDefault = previewDefaultRef.current || !cfg.modelUrl;
      updateGuideBox();

      if (wantDefault) {
        const defaultKey = `default|${sId}`;
        if (activeDefaultRig && activeKey === defaultKey) {
          return;
        }
        clearHolder();
        const rig = buildDefaultPreviewRig(sId, textures.contactShadow);
        activeDefaultRig = rig;
        activeKey = defaultKey;
        holder.add(rig.root);
        setStatus('default');
        onClipsRef.current?.([]);

        const dims = measureObjectBounds(rig.root);
        onMetricsRef.current?.({
          width: dims.width,
          height: dims.height,
          depth: dims.depth,
          footprintClamped: false,
          targetHeight: meta?.defaultTargetHeight ?? dims.height,
          targetFootprint: meta?.defaultMaxFootprint ?? Math.max(dims.width, dims.depth),
          isDefaultPreview: true,
        });
        const camFitKey = `default|${sId}`;
        if (lastCameraFitKey !== camFitKey) {
          lastCameraFitKey = camFitKey;
          fitCameraToSpan(
            Math.max(dims.height, meta?.defaultTargetHeight ?? 1.8),
            Math.max(dims.width, meta?.defaultMaxFootprint ?? 1.5)
          );
        }
        return;
      }

      const previewCfg: ModelSlotConfig = { ...cfg, enabled: true };
      const desiredKey = [
        'glb',
        sId,
        previewCfg.modelUrl,
        previewCfg.walkAnimUrl,
        previewCfg.runAnimUrl,
        previewCfg.attackAnimUrl,
        previewCfg.targetHeight,
        previewCfg.scale,
        previewCfg.yOffset,
        previewCfg.rotationYDeg,
        previewCfg.idleClip,
        previewCfg.walkClip,
        previewCfg.runClip,
        previewCfg.attackClip,
      ].join('|');

      if (
        activeInstance &&
        activeKey === desiredKey &&
        activeInstance.signature.includes(desiredKey.split('|').slice(2).join('|'))
      ) {
        return;
      }

      if (customModelRegistry.hasFailed(previewCfg.modelUrl)) {
        clearHolder();
        activeKey = '';
        setStatus('error');
        onMetricsRef.current?.(null);
        return;
      }

      const inst = customModelRegistry.tryCreateInstance(sId, previewCfg);
      if (!inst) {
        setStatus('loading');
        customModelRegistry.preloadSlot(previewCfg);
        return;
      }

      if (activeInstance && activeInstance.signature === inst.signature && activeKey === desiredKey) {
        inst.dispose();
        return;
      }

      clearHolder();
      activeInstance = inst;
      activeKey = desiredKey;
      holder.add(inst.root);
      setStatus('ready');
      onClipsRef.current?.(inst.clipNames);
      onMetricsRef.current?.({
        width: inst.normalizedSize.width,
        height: inst.normalizedSize.height,
        depth: inst.normalizedSize.depth,
        footprintClamped: inst.footprintClamped,
        targetHeight: meta?.defaultTargetHeight ?? previewCfg.targetHeight,
        targetFootprint: meta?.defaultMaxFootprint ?? 1.5,
        isDefaultPreview: false,
      });

      const camFitKey = `glb|${sId}|${previewCfg.modelUrl}`;
      if (lastCameraFitKey !== camFitKey) {
        lastCameraFitKey = camFitKey;
        fitCameraToSpan(
          Math.max(inst.normalizedSize.height, meta?.defaultTargetHeight ?? 1.8),
          Math.max(inst.normalizedSize.width, meta?.defaultMaxFootprint ?? 1.5)
        );
      }
    };

    const unsubLoaded = customModelRegistry.onAssetLoaded(() => {
      if (!disposed) rebuildIfNeeded();
    });

    const onResize = () => {
      if (!host || disposed) return;
      const w = Math.max(240, host.clientWidth);
      const h = Math.max(220, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(host);

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      rebuildIfNeeded();

      if (activeInstance) {
        if (motionRef.current === 'walk' || motionRef.current === 'run') {
          walkPhase += dt * (motionRef.current === 'run' ? 1.45 : 0.95);
        }
        activeInstance.updateMotion(motionRef.current, dt, walkPhase, 1.0);
      } else if (activeDefaultRig) {
        activeDefaultRig.update(elapsed, dt, motionRef.current);
      }

      controls.update();
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      unsubLoaded();
      ro.disconnect();
      controls.dispose();
      guideEdges.dispose();
      guideMat.dispose();
      clearHolder();
      textures.terrain.dispose();
      textures.caveFloor.dispose();
      textures.bunkerFloor.dispose();
      textures.rockWall.dispose();
      textures.contactShadow.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Re-trigger load if user clears failed state on URL change
  useEffect(() => {
    if (config.modelUrl) {
      customModelRegistry.clearFailed(config.modelUrl);
      customModelRegistry.preloadSlot({ ...config, enabled: true });
    }
  }, [config.modelUrl, config.walkAnimUrl, config.runAnimUrl, config.attackAnimUrl]);

  return (
    <div className="relative h-[268px] w-full overflow-hidden border border-slate-800 bg-[#0C121A]">
      <div ref={hostRef} className="h-full w-full" />
      <div className="pointer-events-none absolute top-2 left-2 bg-[#0B1117]/88 px-2 py-1 font-mono text-[10px] text-slate-300">
        Mũi tên vàng = Mặt trước · Khung xanh = Kích thước chuẩn game
      </div>
      <div
        className={`pointer-events-none absolute top-2 right-2 border px-2 py-0.5 font-mono text-[10px] font-bold ${
          status === 'ready'
            ? 'border-emerald-500/60 bg-emerald-950/85 text-emerald-200'
            : 'border-sky-500/50 bg-[#0B1117]/88 text-sky-300'
        }`}
      >
        {status === 'ready' ? 'Mô hình GLB tùy chỉnh' : 'Mô hình 3D gốc (Kéo xoay 360°)'}
      </div>
      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0C121A]/75 text-xs font-semibold text-amber-300">
          Đang tải mô hình GLB...
        </div>
      )}
      {status === 'error' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-red-950/85 px-4 text-center text-xs leading-relaxed text-red-100">
          {isLikelyWebPageUrl(config.modelUrl)
            ? 'Đây là link trang web Tripo Studio, không phải file .glb. Hãy mở link đó -> Export GLB về máy rồi bấm "Upload Model chính (.glb)".'
            : 'Không thể tải file .glb từ đường dẫn này. Hãy kiểm tra URL hoặc upload lại file .glb.'}
        </div>
      )}
    </div>
  );
};
