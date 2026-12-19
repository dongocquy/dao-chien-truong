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

export interface ModelPreviewMetrics {
  width: number;
  height: number;
  depth: number;
  footprintClamped: boolean;
  targetHeight: number;
  targetFootprint: number;
}

interface ModelPreview3DProps {
  slotId: ModelSlotId;
  config: ModelSlotConfig;
  motion: MotionState;
  showSizeGuide?: boolean;
  onClipsDetected?: (clips: string[]) => void;
  onMetricsDetected?: (metrics: ModelPreviewMetrics | null) => void;
}

export const ModelPreview3D: React.FC<ModelPreview3DProps> = ({
  slotId,
  config,
  motion,
  showSizeGuide = true,
  onClipsDetected,
  onMetricsDetected,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const motionRef = useRef<MotionState>(motion);
  const configRef = useRef<ModelSlotConfig>(config);
  const slotIdRef = useRef<ModelSlotId>(slotId);
  const showGuideRef = useRef<boolean>(showSizeGuide);
  const onClipsRef = useRef(onClipsDetected);
  const onMetricsRef = useRef(onMetricsDetected);

  const [status, setStatus] = useState<'empty' | 'loading' | 'ready' | 'error'>('empty');

  motionRef.current = motion;
  configRef.current = config;
  slotIdRef.current = slotId;
  showGuideRef.current = showSizeGuide;
  onClipsRef.current = onClipsDetected;
  onMetricsRef.current = onMetricsDetected;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const width = Math.max(240, host.clientWidth || 340);
    const height = Math.max(220, host.clientHeight || 260);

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

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 1.8, 4.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 1.0, 0);
    controls.minDistance = 1.2;
    controls.maxDistance = 16;
    controls.update();

    const hemi = new THREE.HemisphereLight(0xcbe6ff, 0x263240, 0.9);
    const key = new THREE.DirectionalLight(0xfff1d6, 1.6);
    key.position.set(4, 7, 5);
    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.55);
    rim.position.set(-4, 4, -5);
    scene.add(hemi, key, rim);

    const grid = new THREE.GridHelper(10, 20, 0x334155, 0x1e293b);
    scene.add(grid);

    // Direction arrow pointing +Z (front of character in game)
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
    let activeKey = '';
    let rafId = 0;
    let lastTime = performance.now();
    let walkPhase = 0;
    let disposed = false;

    const updateGuideBox = () => {
      const meta = MODEL_SLOT_MAP[slotIdRef.current];
      const targetH = meta?.defaultTargetHeight ?? 1.9;
      const targetW = meta?.defaultMaxFootprint ?? 1.5;
      guideBox.visible = showGuideRef.current;
      guideBox.scale.set(targetW, targetH, targetW);
      guideBox.position.set(0, targetH / 2, 0);
    };
    updateGuideBox();

    const rebuildIfNeeded = () => {
      const cfg = configRef.current;
      const sId = slotIdRef.current;
      const meta = MODEL_SLOT_MAP[sId];
      updateGuideBox();

      if (!cfg.modelUrl) {
        if (activeInstance) {
          holder.remove(activeInstance.root);
          activeInstance.dispose();
          activeInstance = null;
        }
        activeKey = '';
        setStatus('empty');
        onClipsRef.current?.([]);
        onMetricsRef.current?.(null);
        return;
      }

      const previewCfg: ModelSlotConfig = { ...cfg, enabled: true };
      const desiredKey = [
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
        activeInstance.signature.includes(desiredKey.split('|').slice(1).join('|'))
      ) {
        return;
      }

      if (customModelRegistry.hasFailed(previewCfg.modelUrl)) {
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

      if (activeInstance) {
        holder.remove(activeInstance.root);
        activeInstance.dispose();
      }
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
      });

      // Fit camera distance nicely to model & design box
      const fitSpan = Math.max(
        0.9,
        inst.normalizedSize.height,
        inst.normalizedSize.width * 0.85,
        meta?.defaultTargetHeight ?? 1.8
      );
      controls.target.set(0, fitSpan * 0.48, 0);
      camera.position.set(fitSpan * 0.95, fitSpan * 0.85, fitSpan * 2.15);
      controls.update();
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

      rebuildIfNeeded();

      if (activeInstance) {
        if (motionRef.current === 'walk' || motionRef.current === 'run') {
          walkPhase += dt * (motionRef.current === 'run' ? 1.45 : 0.95);
        }
        activeInstance.updateMotion(motionRef.current, dt, walkPhase, 1.0);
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
      if (activeInstance) {
        holder.remove(activeInstance.root);
        activeInstance.dispose();
      }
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
        Mũi tên vàng = Mặt trước · Khung xanh = Kích thước chuẩn thiết kế game
      </div>
      {status === 'empty' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#0C121A]/85 px-4 text-center">
          <div className="text-xs font-semibold text-slate-300">Đang dùng mô hình 3D mặc định</div>
          <div className="mt-1 text-[11px] text-slate-500">
            Tải lên file .glb từ máy hoặc tạo từ Tripo API bên dưới để xem trước 3D trực tiếp
          </div>
        </div>
      )}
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
