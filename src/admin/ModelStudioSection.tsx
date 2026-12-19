import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  Footprints,
  Link2,
  Minimize2,
  Pencil,
  Play,
  RotateCcw,
  Ruler,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  createDefaultModelSlot,
  MODEL_SLOT_CATALOG,
  MODEL_SLOT_MAP,
  ModelSlotCategory,
  ModelSlotConfig,
  ModelSlotId,
  StoredModelAssetSummary,
  SystemConfig,
  SystemConfigEnvelope,
} from '../../shared/systemConfig';
import { customModelRegistry, isLikelyWebPageUrl, MotionState } from '../game/customModels';
import {
  deleteModelAssetApi,
  fetchModelAssets,
  fetchTripoStatus,
  importTripoTaskToLibrary,
  pollTripoTask,
  renameModelAssetApi,
  replaceModelAssetApi,
  startTripoGenerate,
  startTripoRetarget,
  startTripoRig,
  TripoTaskStatus,
  uploadLocalModelAsset,
} from './adminApi';
import {
  GlbCompressionPreset,
  GlbOptimizeResult,
  optimizeGlbArrayBuffer,
  optimizeGlbFile,
} from './glbOptimizer';
import { ModelPreview3D, ModelPreviewMetrics } from './ModelPreview3D';

interface ModelStudioSectionProps {
  token: string;
  draft: SystemConfig;
  setDraft: React.Dispatch<React.SetStateAction<SystemConfig>>;
  onFeedback: (msg: { kind: 'success' | 'error'; text: string }) => void;
  onEnvelopeSynced?: (env: SystemConfigEnvelope) => void;
}

const CATEGORY_TABS: { id: 'all' | ModelSlotCategory; label: string }[] = [
  { id: 'all', label: `Tất cả (${MODEL_SLOT_CATALOG.length})` },
  { id: 'character', label: 'Nhân vật & Đồng hành' },
  { id: 'npc', label: 'NPC Căn Cứ' },
  { id: 'enemy', label: 'Quái & Boss' },
  { id: 'prop', label: 'Cây, Đá & Vật thể' },
];

const SLOT_GROUPS_FOR_SELECT: { label: string; items: typeof MODEL_SLOT_CATALOG }[] = [
  {
    label: 'Nhân vật & Đồng hành',
    items: MODEL_SLOT_CATALOG.filter((m) => m.category === 'character'),
  },
  {
    label: 'NPC Căn Cứ',
    items: MODEL_SLOT_CATALOG.filter((m) => m.category === 'npc'),
  },
  {
    label: 'Quái & Boss',
    items: MODEL_SLOT_CATALOG.filter((m) => m.category === 'enemy'),
  },
  {
    label: 'Cây, Đá & Vật thể',
    items: MODEL_SLOT_CATALOG.filter((m) => m.category === 'prop'),
  },
];

const MOTION_BUTTONS: { id: MotionState; label: string }[] = [
  { id: 'idle', label: 'Đứng yên (Idle)' },
  { id: 'walk', label: 'Đi bộ (Walk)' },
  { id: 'run', label: 'Chạy (Run)' },
  { id: 'attack', label: 'Tấn công (Attack)' },
];

const TRIPO_PRESET_OPTIONS = [
  { id: 'preset:idle', label: 'Đứng yên (preset:idle)' },
  { id: 'preset:walk', label: 'Đi bộ (preset:walk)' },
  { id: 'preset:run', label: 'Chạy (preset:run)' },
  { id: 'preset:shoot', label: 'Bắn súng (preset:shoot)' },
];

const COMPRESSION_PRESETS: { id: GlbCompressionPreset; label: string; hint: string }[] = [
  { id: 'auto', label: 'Tự động (Khuyên dùng)', hint: 'Nén lưới Meshopt + giảm đa giác + texture 512–1024px' },
  { id: 'mobile_512', label: 'Siêu nhẹ 512px', hint: 'Giảm 90–97% dung lượng (5k–12k mặt + 512px), siêu mượt mobile' },
  { id: 'balanced_1024', label: 'Cân bằng 1024px', hint: 'Giảm 85–95% dung lượng (12k–28k mặt + 1024px), sắc nét' },
  { id: 'high_2048', label: 'Nét cao 2048px', hint: 'Giữ chi tiết cao (22k–55k mặt + 2048px) + nén Meshopt' },
  { id: 'original', label: 'Giữ gốc', hint: 'Không nén trước khi tải lên' },
];

const HEAVY_ASSET_THRESHOLD_BYTES = 3 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ModelStudioSection: React.FC<ModelStudioSectionProps> = ({
  token,
  draft,
  setDraft,
  onFeedback,
  onEnvelopeSynced,
}) => {
  const [category, setCategory] = useState<'all' | ModelSlotCategory>('all');
  const [selectedSlotId, setSelectedSlotId] = useState<ModelSlotId>('player');
  const [previewMotion, setPreviewMotion] = useState<MotionState>('idle');
  const [detectedClips, setDetectedClips] = useState<string[]>([]);
  const [previewMetrics, setPreviewMetrics] = useState<ModelPreviewMetrics | null>(null);
  const [showSizeGuide, setShowSizeGuide] = useState<boolean>(true);
  const [previewDefault, setPreviewDefault] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(true);

  // Asset library & browser-side GLB optimizer state
  const [assets, setAssets] = useState<StoredModelAssetSummary[]>([]);
  const [loadingAssets, setLoadingAssets] = useState<boolean>(false);
  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [compressionPreset, setCompressionPreset] = useState<GlbCompressionPreset>('auto');
  const [compressStage, setCompressStage] = useState<string | null>(null);
  const [lastCompressResult, setLastCompressResult] = useState<GlbOptimizeResult | null>(null);
  const [optimizingAssetId, setOptimizingAssetId] = useState<string | null>(null);
  const [optimizingAssetStage, setOptimizingAssetStage] = useState<string>('');
  const [batchOptimizing, setBatchOptimizing] = useState<boolean>(false);
  const [batchStatusText, setBatchStatusText] = useState<string>('');
  const [renamingAssetId, setRenamingAssetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [renamingBusy, setRenamingBusy] = useState<boolean>(false);
  const [assetAssignTarget, setAssetAssignTarget] = useState<Record<string, ModelSlotId>>({});
  const editorTopRef = useRef<HTMLDivElement | null>(null);

  // Tripo API state
  const [tripoConfigured, setTripoConfigured] = useState<boolean | null>(null);
  const [tripoPrompt, setTripoPrompt] = useState<string>(MODEL_SLOT_MAP.player.suggestedPrompt);
  const [tripoTaskIdInput, setTripoTaskIdInput] = useState<string>('');
  const [tripoSelectedPresets, setTripoSelectedPresets] = useState<string[]>([
    'preset:idle',
    'preset:walk',
    'preset:run',
  ]);
  const [activeTask, setActiveTask] = useState<TripoTaskStatus | null>(null);
  const [tripoBusy, setTripoBusy] = useState<boolean>(false);
  const pollTimerRef = useRef<number | null>(null);

  const selectedMeta = MODEL_SLOT_MAP[selectedSlotId];
  const slotConfig: ModelSlotConfig =
    draft.models3d?.slots?.[selectedSlotId] ?? createDefaultModelSlot(selectedSlotId);

  const updateSlot = useCallback(
    (patch: Partial<ModelSlotConfig>) => {
      setDraft((prev) => ({
        ...prev,
        models3d: {
          slots: {
            ...prev.models3d.slots,
            [selectedSlotId]: {
              ...prev.models3d.slots[selectedSlotId],
              ...patch,
            },
          },
        },
      }));
    },
    [selectedSlotId, setDraft]
  );

  // Refresh library + Tripo API status on mount
  const loadLibrary = useCallback(async () => {
    setLoadingAssets(true);
    try {
      const [list, status] = await Promise.all([
        fetchModelAssets(token),
        fetchTripoStatus(token),
      ]);
      setAssets(list);
      setTripoConfigured(status.configured);
    } catch (err) {
      onFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không tải được thư viện mô hình 3D.',
      });
    } finally {
      setLoadingAssets(false);
    }
  }, [token, onFeedback]);

  useEffect(() => {
    void loadLibrary();
    return () => {
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
    };
  }, [loadLibrary]);

  // Update suggested prompt when switching slots
  useEffect(() => {
    setTripoPrompt(selectedMeta.suggestedPrompt);
    setDetectedClips([]);
    setPreviewMetrics(null);
    setPreviewDefault(false);
    setPreviewMotion('idle');
    if (slotConfig.tripoTaskId) {
      setTripoTaskIdInput(slotConfig.tripoTaskId);
    }
  }, [selectedSlotId, selectedMeta.suggestedPrompt]);

  const filteredSlots = useMemo(
    () =>
      category === 'all'
        ? MODEL_SLOT_CATALOG
        : MODEL_SLOT_CATALOG.filter((m) => m.category === category),
    [category]
  );

  const activeCustomCount = useMemo(
    () =>
      Object.values(draft.models3d?.slots ?? {}).filter((s) => s.enabled && s.modelUrl).length,
    [draft.models3d]
  );

  const handleLocalUpload = async (
    file: File | null,
    targetField: 'modelUrl' | 'walkAnimUrl' | 'runAnimUrl' | 'attackAnimUrl'
  ) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.glb')) {
      onFeedback({
        kind: 'error',
        text: 'Vui lòng chọn file định dạng .glb (xuất từ Tripo Studio hoặc Blender).',
      });
      return;
    }
    setUploadingTarget(targetField);
    setUploadProgress(0);
    setCompressStage(null);
    try {
      const optimized = await optimizeGlbFile(file, {
        preset: compressionPreset,
        category: selectedMeta.category,
        onStage: (stage) => setCompressStage(stage),
      });
      setLastCompressResult(optimized);
      setCompressStage(null);

      const saved = await uploadLocalModelAsset(
        token,
        optimized.file,
        optimized.file.name,
        (pct) => {
          setUploadProgress(pct);
        }
      );
      setAssets((prev) => [saved, ...prev]);
      if (targetField === 'modelUrl') {
        updateSlot({
          enabled: true,
          modelUrl: saved.url,
          assetName: saved.name,
          // Auto-align fresh model to the game's design target height & clean scale
          targetHeight: selectedMeta.defaultTargetHeight,
          scale: 1.0,
          yOffset: 0,
        });
      } else {
        updateSlot({ [targetField]: saved.url });
      }
      const polyNote =
        optimized.trianglesBefore > 0 && optimized.trianglesAfter < optimized.trianglesBefore
          ? ` (${optimized.trianglesBefore.toLocaleString('en-US')} → ${optimized.trianglesAfter.toLocaleString('en-US')} mặt)`
          : '';
      const savingsSummary =
        optimized.savedPct > 0
          ? `Đã nén ${formatBytes(optimized.originalBytes)} → ${formatBytes(optimized.optimizedBytes)} (-${optimized.savedPct}%)${polyNote} và tải lên thành công!`
          : `Đã tải lên "${saved.name}" (${formatBytes(saved.byteSize)}).`;
      onFeedback({
        kind: 'success',
        text: `${savingsSummary} Đã tự căn chuẩn kích thước game — nhấn "Lưu & Áp dụng" để đồng bộ.`,
      });
    } catch (err) {
      onFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Tải file .glb thất bại.',
      });
    } finally {
      setUploadingTarget(null);
      setCompressStage(null);
      setUploadProgress(0);
    }
  };

  const inferCategoryForAsset = useCallback(
    (assetUrl: string): ModelSlotCategory => {
      const slots = draft.models3d?.slots ?? {};
      for (const [id, cfg] of Object.entries(slots)) {
        if (!cfg) continue;
        if (
          cfg.modelUrl === assetUrl ||
          cfg.walkAnimUrl === assetUrl ||
          cfg.runAnimUrl === assetUrl ||
          cfg.attackAnimUrl === assetUrl
        ) {
          const meta = MODEL_SLOT_MAP[id as ModelSlotId];
          if (meta) return meta.category;
        }
      }
      return selectedMeta.category;
    },
    [draft.models3d, selectedMeta.category]
  );

  const rebindDraftAssetUrl = useCallback(
    (oldUrl: string, newUrl: string) => {
      setDraft((prev) => {
        const nextSlots = { ...prev.models3d.slots };
        let changed = false;
        for (const key of Object.keys(nextSlots) as ModelSlotId[]) {
          const s = nextSlots[key];
          if (!s) continue;
          if (
            s.modelUrl === oldUrl ||
            s.walkAnimUrl === oldUrl ||
            s.runAnimUrl === oldUrl ||
            s.attackAnimUrl === oldUrl
          ) {
            nextSlots[key] = {
              ...s,
              modelUrl: s.modelUrl === oldUrl ? newUrl : s.modelUrl,
              walkAnimUrl: s.walkAnimUrl === oldUrl ? newUrl : s.walkAnimUrl,
              runAnimUrl: s.runAnimUrl === oldUrl ? newUrl : s.runAnimUrl,
              attackAnimUrl: s.attackAnimUrl === oldUrl ? newUrl : s.attackAnimUrl,
            };
            changed = true;
          }
        }
        return changed ? { ...prev, models3d: { slots: nextSlots } } : prev;
      });
    },
    [setDraft]
  );

  const optimizeExistingAsset = useCallback(
    async (
      asset: StoredModelAssetSummary,
      silent = false
    ): Promise<{ saved: boolean; originalBytes: number; newBytes: number; savedPct: number }> => {
      const effectivePreset: GlbCompressionPreset =
        compressionPreset === 'original' ? 'auto' : compressionPreset;
      const targetCategory = inferCategoryForAsset(asset.url);

      setOptimizingAssetId(asset.id);
      setOptimizingAssetStage(`Đang tải ${formatBytes(asset.byteSize)} từ D1...`);

      try {
        const res = await fetch(`${asset.url}?opt=${Date.now()}`, {
          method: 'GET',
          cache: 'no-store',
        });
        if (!res.ok) {
          throw new Error(`Không tải được file "${asset.name}" từ máy chủ (HTTP ${res.status}).`);
        }
        const rawBuf = await res.arrayBuffer();

        const optimized = await optimizeGlbArrayBuffer(rawBuf, asset.name, {
          preset: effectivePreset,
          category: targetCategory,
          onStage: (st) => setOptimizingAssetStage(st),
        });
        setLastCompressResult(optimized);

        if (optimized.savedBytes <= 0) {
          if (!silent) {
            onFeedback({
              kind: 'success',
              text: `"${asset.name}" (${formatBytes(asset.byteSize)}) đã ở mức gọn nhất cho chế độ nén đang chọn. Thử chọn "Siêu nhẹ 512px" để giảm thêm.`,
            });
          }
          return {
            saved: false,
            originalBytes: asset.byteSize,
            newBytes: asset.byteSize,
            savedPct: 0,
          };
        }

        setOptimizingAssetStage(
          `Đang lưu bản nhẹ ${formatBytes(optimized.optimizedBytes)} lên D1...`
        );
        const uploaded = await uploadLocalModelAsset(
          token,
          optimized.file,
          asset.name,
          (pct) => {
            setOptimizingAssetStage(
              `Đang lưu bản nhẹ ${formatBytes(optimized.optimizedBytes)} (${pct}%)...`
            );
          }
        );

        setOptimizingAssetStage('Đang cập nhật slot & dọn file cũ...');
        const replaced = await replaceModelAssetApi(token, asset.id, uploaded.id);

        customModelRegistry.evictUrl(asset.url);
        rebindDraftAssetUrl(asset.url, uploaded.url);
        if (replaced.updatedSlots > 0) {
          onEnvelopeSynced?.(replaced.envelope);
        }

        setAssets((prev) => [
          uploaded,
          ...prev.filter((a) => a.id !== asset.id && a.id !== uploaded.id),
        ]);

        if (!silent) {
          const polyNote =
            optimized.trianglesBefore > 0 && optimized.trianglesAfter < optimized.trianglesBefore
              ? ` · Đa giác ${optimized.trianglesBefore.toLocaleString('en-US')} → ${optimized.trianglesAfter.toLocaleString('en-US')}`
              : '';
          const slotNote =
            replaced.updatedSlots > 0
              ? ` · Tự động cập nhật ${replaced.updatedSlots} slot trong game`
              : '';
          onFeedback({
            kind: 'success',
            text: `Đã làm nhẹ "${asset.name}": ${formatBytes(optimized.originalBytes)} → ${formatBytes(optimized.optimizedBytes)} (-${optimized.savedPct}%)${polyNote}${slotNote}!`,
          });
        }

        return {
          saved: true,
          originalBytes: optimized.originalBytes,
          newBytes: optimized.optimizedBytes,
          savedPct: optimized.savedPct,
        };
      } catch (err) {
        if (!silent) {
          onFeedback({
            kind: 'error',
            text: err instanceof Error ? err.message : `Lỗi khi làm nhẹ "${asset.name}".`,
          });
        }
        throw err;
      } finally {
        setOptimizingAssetId(null);
        setOptimizingAssetStage('');
      }
    },
    [
      compressionPreset,
      inferCategoryForAsset,
      onEnvelopeSynced,
      onFeedback,
      rebindDraftAssetUrl,
      token,
    ]
  );

  const heavyAssets = useMemo(
    () => assets.filter((a) => a.byteSize >= HEAVY_ASSET_THRESHOLD_BYTES),
    [assets]
  );

  const activeSlotStoredAsset = useMemo(
    () => assets.find((a) => a.url === slotConfig.modelUrl) ?? null,
    [assets, slotConfig.modelUrl]
  );

  const handleBatchOptimizeHeavy = async () => {
    const targets = [...heavyAssets];
    if (targets.length === 0) return;
    setBatchOptimizing(true);
    let totalBefore = 0;
    let totalAfter = 0;
    let optimizedCount = 0;
    let failedCount = 0;

    try {
      for (let i = 0; i < targets.length; i++) {
        const asset = targets[i];
        setBatchStatusText(
          `Đang nén ${i + 1}/${targets.length}: ${asset.name} (${formatBytes(asset.byteSize)})`
        );
        try {
          const res = await optimizeExistingAsset(asset, true);
          totalBefore += res.originalBytes;
          totalAfter += res.newBytes;
          if (res.saved) optimizedCount += 1;
        } catch {
          failedCount += 1;
        }
      }
      const savedBytes = Math.max(0, totalBefore - totalAfter);
      const savedPct = totalBefore > 0 ? Math.round((savedBytes / totalBefore) * 100) : 0;
      onFeedback({
        kind: failedCount > 0 && optimizedCount === 0 ? 'error' : 'success',
        text:
          optimizedCount > 0
            ? `Hoàn tất làm nhẹ ${optimizedCount}/${targets.length} file nặng: ${formatBytes(totalBefore)} → ${formatBytes(totalAfter)} (-${savedPct}%)${failedCount > 0 ? ` (${failedCount} lỗi)` : ''}!`
            : `Không có file nào giảm thêm được ở mức nén hiện tại. Hãy thử chọn "Siêu nhẹ 512px".`,
      });
    } finally {
      setBatchOptimizing(false);
      setBatchStatusText('');
    }
  };

  const assignedSlotsByUrl = useMemo(() => {
    const map = new Map<string, ModelSlotId[]>();
    const slots = draft.models3d?.slots ?? {};
    for (const meta of MODEL_SLOT_CATALOG) {
      const cfg = slots[meta.id];
      if (!cfg?.enabled || !cfg.modelUrl) continue;
      const list = map.get(cfg.modelUrl) ?? [];
      list.push(meta.id);
      map.set(cfg.modelUrl, list);
    }
    return map;
  }, [draft.models3d]);

  const handleAssignAssetToSpecificSlot = (
    asset: StoredModelAssetSummary,
    targetSlotId: ModelSlotId
  ) => {
    const targetMeta = MODEL_SLOT_MAP[targetSlotId];
    if (!targetMeta) return;
    setDraft((prev) => {
      const existing = prev.models3d.slots[targetSlotId] ?? createDefaultModelSlot(targetSlotId);
      const isSameUrl = existing.modelUrl === asset.url;
      return {
        ...prev,
        models3d: {
          slots: {
            ...prev.models3d.slots,
            [targetSlotId]: {
              ...existing,
              enabled: true,
              modelUrl: asset.url,
              assetName: asset.name,
              tripoTaskId: asset.tripoTaskId ?? existing.tripoTaskId,
              targetHeight: isSameUrl ? existing.targetHeight : targetMeta.defaultTargetHeight,
              scale: isSameUrl ? existing.scale : 1.0,
              yOffset: isSameUrl ? existing.yOffset : 0,
            },
          },
        },
      };
    });
    setCategory('all');
    setSelectedSlotId(targetSlotId);
    setPreviewDefault(false);
    editorTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    onFeedback({
      kind: 'success',
      text: `Đã gắn "${asset.name}" cho "${targetMeta.label}". Anh có thể kéo thanh kích thước phía trên rồi bấm "Lưu & Áp dụng"!`,
    });
  };

  const handleStartRename = (asset: StoredModelAssetSummary) => {
    setRenamingAssetId(asset.id);
    setRenameDraft(asset.name);
  };

  const handleCommitRename = async (asset: StoredModelAssetSummary) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      onFeedback({ kind: 'error', text: 'Tên mô hình không được để trống.' });
      return;
    }
    if (trimmed === asset.name) {
      setRenamingAssetId(null);
      return;
    }
    setRenamingBusy(true);
    try {
      const res = await renameModelAssetApi(token, asset.id, trimmed);
      setAssets((prev) => prev.map((a) => (a.id === asset.id ? res.asset : a)));
      setDraft((prev) => {
        const nextSlots = { ...prev.models3d.slots };
        let changed = false;
        for (const key of Object.keys(nextSlots) as ModelSlotId[]) {
          const s = nextSlots[key];
          if (s && s.modelUrl === asset.url) {
            nextSlots[key] = { ...s, assetName: res.asset.name };
            changed = true;
          }
        }
        return changed ? { ...prev, models3d: { slots: nextSlots } } : prev;
      });
      if (res.updatedSlots > 0) {
        onEnvelopeSynced?.(res.envelope);
      }
      setRenamingAssetId(null);
      onFeedback({
        kind: 'success',
        text: `Đã đổi tên mô hình thành "${res.asset.name}".`,
      });
    } catch (err) {
      onFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Đổi tên mô hình thất bại.',
      });
    } finally {
      setRenamingBusy(false);
    }
  };

  const handleDeleteAsset = async (asset: StoredModelAssetSummary) => {
    try {
      await deleteModelAssetApi(token, asset.id);
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
      onFeedback({ kind: 'success', text: `Đã xoá "${asset.name}" khỏi thư viện D1.` });
    } catch (err) {
      onFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Xoá file thất bại.',
      });
    }
  };

  const startPollingTask = useCallback(
    (taskId: string) => {
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
      const pollOnce = async () => {
        try {
          const st = await pollTripoTask(token, taskId);
          setActiveTask(st);
          if (st.status === 'success' || st.status === 'failed') {
            if (pollTimerRef.current) {
              window.clearInterval(pollTimerRef.current);
              pollTimerRef.current = null;
            }
            if (st.status === 'success') {
              setTripoTaskIdInput(taskId);
              onFeedback({
                kind: 'success',
                text: `Tripo Task ${taskId.slice(0, 10)} hoàn tất! Anh có thể Auto-Rig, gán hành động hoặc Nhập GLB vào game.`,
              });
            } else {
              onFeedback({
                kind: 'error',
                text: st.error || 'Tác vụ Tripo thất bại.',
              });
            }
          }
        } catch (err) {
          if (pollTimerRef.current) {
            window.clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          onFeedback({
            kind: 'error',
            text: err instanceof Error ? err.message : 'Lỗi kiểm tra tiến độ Tripo.',
          });
        }
      };
      void pollOnce();
      pollTimerRef.current = window.setInterval(() => {
        void pollOnce();
      }, 2800);
    },
    [token, onFeedback]
  );

  const handleTripoGenerate = async () => {
    if (!tripoPrompt.trim()) return;
    setTripoBusy(true);
    try {
      const { taskId } = await startTripoGenerate(token, tripoPrompt);
      setTripoTaskIdInput(taskId);
      setActiveTask({
        taskId,
        status: 'queued',
        progress: 5,
        type: 'text_to_model',
        hasModel: false,
      });
      startPollingTask(taskId);
    } catch (err) {
      onFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không gọi được Tripo API.',
      });
    } finally {
      setTripoBusy(false);
    }
  };

  const handleTripoRig = async () => {
    const id = tripoTaskIdInput.trim();
    if (!id) {
      onFeedback({ kind: 'error', text: 'Nhập Tripo Task ID của mô hình cần gắn xương trước.' });
      return;
    }
    setTripoBusy(true);
    try {
      const { taskId } = await startTripoRig(token, id, selectedMeta.defaultRigType);
      setTripoTaskIdInput(taskId);
      setActiveTask({
        taskId,
        status: 'queued',
        progress: 5,
        type: 'animate_rig',
        hasModel: false,
      });
      startPollingTask(taskId);
    } catch (err) {
      onFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Lỗi Auto-Rig trên Tripo.',
      });
    } finally {
      setTripoBusy(false);
    }
  };

  const handleTripoRetarget = async () => {
    const id = tripoTaskIdInput.trim();
    if (!id) {
      onFeedback({ kind: 'error', text: 'Nhập Rig Task ID (sau bước Auto-Rig) để gán hành động.' });
      return;
    }
    setTripoBusy(true);
    try {
      const { taskId } = await startTripoRetarget(token, id, tripoSelectedPresets);
      setTripoTaskIdInput(taskId);
      setActiveTask({
        taskId,
        status: 'queued',
        progress: 5,
        type: 'animate_retarget',
        hasModel: false,
      });
      startPollingTask(taskId);
    } catch (err) {
      onFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Lỗi gán hành động trên Tripo.',
      });
    } finally {
      setTripoBusy(false);
    }
  };

  const handleTripoImport = async (targetField: 'modelUrl' | 'walkAnimUrl' | 'runAnimUrl') => {
    const id = tripoTaskIdInput.trim();
    if (!id) {
      onFeedback({ kind: 'error', text: 'Chưa có Tripo Task ID để nhập về máy chủ.' });
      return;
    }
    setTripoBusy(true);
    try {
      const suffix =
        targetField === 'walkAnimUrl' ? 'walk' : targetField === 'runAnimUrl' ? 'run' : 'main';
      const asset = await importTripoTaskToLibrary(
        token,
        id,
        `${selectedSlotId}-${suffix}-${id.slice(0, 6)}.glb`
      );
      setAssets((prev) => [asset, ...prev]);
      if (targetField === 'modelUrl') {
        updateSlot({
          enabled: true,
          modelUrl: asset.url,
          assetName: asset.name,
          tripoTaskId: id,
        });
      } else {
        updateSlot({ [targetField]: asset.url });
      }
      onFeedback({
        kind: 'success',
        text: `Đã tải mô hình Tripo vào D1 (${formatBytes(asset.byteSize)}) và gắn cho "${selectedMeta.label}". Nhấn "Lưu & Áp dụng"!`,
      });
    } catch (err) {
      onFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không nhập được GLB từ Tripo.',
      });
    } finally {
      setTripoBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner + Quick Guide */}
      <section className="border border-slate-800 bg-[#111822] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Box className="h-4 w-4 text-amber-400" />
              Kho Mô Hình 3D (Tripo3D API &amp; Upload GLB)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Thay thế toàn bộ {MODEL_SLOT_CATALOG.length} nhân vật, đồng hành, NPC, quái vật, Boss và từng loại cây/đá/lều/thùng/vật cản/xác xe/gốc cây bằng file{' '}
              <span className="font-mono text-slate-200">.glb</span> từ máy tính hoặc sinh trực tiếp qua Tripo3D API v3.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="border border-slate-700 bg-[#0B1117] px-2.5 py-1 font-mono text-slate-300 tabular-nums">
              Đang tuỳ chỉnh: <strong className="text-amber-300">{activeCustomCount}/{MODEL_SLOT_CATALOG.length}</strong>
            </span>
            <button
              type="button"
              onClick={() => setGuideOpen((v) => !v)}
              className="flex items-center gap-1.5 border border-sky-500/50 bg-sky-950/40 px-2.5 py-1 font-semibold text-sky-200 hover:bg-sky-900/50 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Hướng dẫn tạo Đi / Chạy từ Tripo
              {guideOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {guideOpen && (
          <div className="mt-4 grid gap-3 border-t border-slate-800 pt-4 text-xs text-slate-300 md:grid-cols-4">
            <div className="border border-slate-800 bg-[#0B1117] p-3">
              <div className="font-bold text-amber-300">Bước 1 · Gắn xương (Auto-Rig)</div>
              <p className="mt-1 leading-relaxed text-slate-400">
                Mở mô hình nhân vật trên <span className="text-slate-200">Tripo Studio</span> → chọn tab{' '}
                <strong className="text-white">Rig</strong> → chọn kiểu <strong className="text-white">Humanoid (Mixamo)</strong> → bấm{' '}
                <strong className="text-white">Auto Rig</strong> để tự gắn xương &amp; trọng số khớp.
              </p>
            </div>
            <div className="border border-slate-800 bg-[#0B1117] p-3">
              <div className="font-bold text-amber-300">Bước 2 · Tạo Đứng / Đi / Chạy</div>
              <p className="mt-1 leading-relaxed text-slate-400">
                Chuyển sang tab <strong className="text-white">Animate</strong> → chọn Motion Library (hoặc Text-to-Motion) lần lượt cho{' '}
                <strong className="text-white">Idle (Đứng)</strong>, <strong className="text-white">Walk (Đi)</strong> và{' '}
                <strong className="text-white">Run (Chạy)</strong>.
              </p>
            </div>
            <div className="border border-slate-800 bg-[#0B1117] p-3">
              <div className="font-bold text-amber-300">Bước 3 · Xuất file .GLB</div>
              <p className="mt-1 leading-relaxed text-slate-400">
                Bấm <strong className="text-white">Export → GLB</strong> và nhớ bật{' '}
                <strong className="text-emerald-300">Include Animation</strong>. Nếu Tripo xuất mỗi hành động 1 file riêng (
                <span className="font-mono">idle.glb, walk.glb, run.glb</span>), game hỗ trợ ghép cả 3 file tự động!
              </p>
            </div>
            <div className="border border-slate-800 bg-[#0B1117] p-3">
              <div className="font-bold text-amber-300">Bước 4 · Upload &amp; Chỉnh hướng</div>
              <p className="mt-1 leading-relaxed text-slate-400">
                Upload vào đúng slot bên dưới, bấm thử <strong className="text-white">Đứng / Đi / Chạy</strong> ngay trên khung xem trước 3D, xoay góc mặt trùng mũi tên vàng rồi nhấn{' '}
                <strong className="text-amber-300">Lưu &amp; Áp dụng</strong>.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORY_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCategory(tab.id)}
            className={`border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              category === tab.id
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-slate-800 bg-[#111822] text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Split Workspace: Left 22 Slots · Right Live 3D Editor + Tripo API */}
      <div className="grid gap-5 lg:grid-cols-[310px_1fr]">
        {/* Left: Entity & Object Slots List */}
        <div className="flex max-h-[820px] flex-col border border-slate-800 bg-[#111822]">
          <div className="border-b border-slate-800 px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            Danh sách đối tượng 3D ({filteredSlots.length})
          </div>
          <div className="flex-1 divide-y divide-slate-800/80 overflow-y-auto">
            {filteredSlots.map((meta) => {
              const cfg = draft.models3d?.slots?.[meta.id];
              const isCustom = Boolean(cfg?.enabled && cfg?.modelUrl);
              const isSelected = meta.id === selectedSlotId;
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => setSelectedSlotId(meta.id)}
                  className={`flex w-full items-start justify-between gap-2 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-500/12 border-l-2 border-l-amber-400'
                      : 'hover:bg-slate-800/40'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{meta.label}</div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-400">
                      {isCustom ? cfg.assetName || cfg.modelUrl : 'Mặc định 3D'}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      isCustom
                        ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40'
                        : 'bg-slate-900 text-slate-500 border border-slate-800'
                    }`}
                  >
                    {isCustom ? 'GLB' : 'Gốc'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Active Slot Inspector, Live 3D Turntable, Local Upload & Tripo API */}
        <div ref={editorTopRef} className="space-y-5">
          {/* Slot Header + 3D Turntable Preview */}
          <section className="border border-slate-800 bg-[#111822] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">{selectedMeta.label}</h3>
                <p className="mt-0.5 text-xs text-slate-400">{selectedMeta.description}</p>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-2 border border-slate-700 bg-[#0B1117] px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={slotConfig.enabled}
                    disabled={!slotConfig.modelUrl}
                    onChange={(e) => updateSlot({ enabled: e.target.checked })}
                    className="h-3.5 w-3.5 accent-amber-400"
                  />
                  Kích hoạt GLB trong game
                </label>
                <button
                  type="button"
                  onClick={() => updateSlot(createDefaultModelSlot(selectedSlotId))}
                  className="flex items-center gap-1 border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                  title="Trả slot này về mô hình 3D gốc"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Về mặc định
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-4 xl:grid-cols-[1.15fr_1fr]">
              {/* Live 3D Turntable + Motion Tester */}
              <div className="space-y-2">
                <ModelPreview3D
                  slotId={selectedSlotId}
                  config={slotConfig}
                  motion={previewMotion}
                  showSizeGuide={showSizeGuide}
                  previewDefault={previewDefault}
                  onClipsDetected={setDetectedClips}
                  onMetricsDetected={setPreviewMetrics}
                />

                {/* Live 3D Design Size Readout + Wireframe Guide & Default Compare Toggles */}
                <div className="flex flex-wrap items-center justify-between gap-2 border border-slate-800 bg-[#0B1117] px-2.5 py-1.5 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-slate-300">
                    <Ruler className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                    {previewMetrics ? (
                      <>
                        <span>
                          {previewMetrics.isDefaultPreview ? 'Mô hình gốc:' : 'GLB thực tế:'}{' '}
                          <strong className="text-white">
                            C {previewMetrics.height}m × R {previewMetrics.width}m × S {previewMetrics.depth}m
                          </strong>
                        </span>
                        {previewMetrics.footprintClamped && (
                          <span className="border border-sky-500/50 bg-sky-950/60 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-sky-200">
                            Đã tự thu gọn bề ngang vừa khung game
                          </span>
                        )}
                      </>
                    ) : (
                      <span>
                        Khung chuẩn thiết kế:{' '}
                        <strong className="text-sky-300">
                          Cao {selectedMeta.defaultTargetHeight}m · Ngang tối đa {selectedMeta.defaultMaxFootprint}m
                        </strong>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {slotConfig.modelUrl && (
                      <label className="flex items-center gap-1.5 text-[11px] text-amber-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={previewDefault}
                          onChange={(e) => setPreviewDefault(e.target.checked)}
                          className="accent-amber-400"
                        />
                        So sánh mô hình gốc
                      </label>
                    )}
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showSizeGuide}
                        onChange={(e) => setShowSizeGuide(e.target.checked)}
                        className="accent-sky-400"
                      />
                      Khung chuẩn 3D
                    </label>
                  </div>
                </div>

                {selectedMeta.supportsRig && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                      <Play className="h-3 w-3 text-amber-400" />
                      Thử hành động:
                    </span>
                    {MOTION_BUTTONS.map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => setPreviewMotion(btn.id)}
                        className={`border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                          previewMotion === btn.id
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-slate-700 bg-[#0B1117] text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                )}

                {detectedClips.length > 0 && (
                  <div className="border border-slate-800 bg-[#0B1117] px-2.5 py-1.5 text-[11px] text-slate-400">
                    <span className="font-semibold text-emerald-300">
                      Animation phát hiện ({detectedClips.length}):
                    </span>{' '}
                    <span className="font-mono text-slate-300">{detectedClips.join(' · ')}</span>
                  </div>
                )}
              </div>

              {/* Transform & Orientation Calibration */}
              <div className="space-y-3 border border-slate-800 bg-[#0B1117] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Kéo chỉnh kích thước &amp; hướng mặt trực tiếp
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateSlot({
                        targetHeight: selectedMeta.defaultTargetHeight,
                        scale: 1.0,
                        yOffset: 0,
                        rotationYDeg: 0,
                      })
                    }
                    className="flex items-center gap-1 whitespace-nowrap border border-sky-500/60 bg-sky-950/50 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-900/60 cursor-pointer"
                    title={`Đưa về kích thước chuẩn thiết kế game (Cao ${selectedMeta.defaultTargetHeight}m · Ngang tối đa ${selectedMeta.defaultMaxFootprint}m)`}
                  >
                    <Ruler className="h-3 w-3" />
                    Căn chuẩn thiết kế
                  </button>
                </div>

                {/* Live Drag Sliders for Size, Height, Y-Offset & Yaw */}
                <div className="space-y-2.5">
                  {/* Scale Slider (Primary Quick Resize) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-amber-200">Tỉ lệ phóng to / thu nhỏ (Scale)</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0.2}
                          max={5}
                          step={0.05}
                          value={slotConfig.scale}
                          onChange={(e) => updateSlot({ scale: Math.max(0.2, Math.min(5, Number(e.target.value) || 1)) })}
                          className="w-16 border border-slate-700 bg-[#111822] px-1.5 py-0.5 text-right font-mono text-xs text-white tabular-nums"
                        />
                        <span className="font-mono text-[11px] text-slate-400">×</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={3.5}
                      step={0.05}
                      value={Math.min(3.5, Math.max(0.2, slotConfig.scale))}
                      onChange={(e) => updateSlot({ scale: Number(e.target.value) })}
                      className="h-1.5 w-full cursor-pointer accent-amber-400"
                    />
                    <div className="flex justify-between font-mono text-[10px] text-slate-500">
                      <span>Nhỏ (0.2×)</span>
                      <span>Chuẩn (1.0×)</span>
                      <span>Lớn (3.5×)</span>
                    </div>
                  </div>

                  {/* Target Height Slider */}
                  <div className="space-y-1 border-t border-slate-800/70 pt-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-300">Chiều cao chuẩn (m)</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0.3}
                          max={14}
                          step={0.05}
                          value={slotConfig.targetHeight}
                          onChange={(e) =>
                            updateSlot({ targetHeight: Number(e.target.value) || selectedMeta.defaultTargetHeight })
                          }
                          className="w-16 border border-slate-700 bg-[#111822] px-1.5 py-0.5 text-right font-mono text-xs text-white tabular-nums"
                        />
                        <span className="font-mono text-[11px] text-slate-400">m</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={8}
                      step={0.05}
                      value={Math.min(8, Math.max(0.3, slotConfig.targetHeight))}
                      onChange={(e) => updateSlot({ targetHeight: Number(e.target.value) })}
                      className="h-1.5 w-full cursor-pointer accent-sky-400"
                    />
                  </div>

                  {/* Foot Y-Offset Slider */}
                  <div className="space-y-1 border-t border-slate-800/70 pt-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-300">Độ cao chân Y (m)</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={-2.5}
                          max={4}
                          step={0.05}
                          value={slotConfig.yOffset}
                          onChange={(e) => updateSlot({ yOffset: Number(e.target.value) || 0 })}
                          className="w-16 border border-slate-700 bg-[#111822] px-1.5 py-0.5 text-right font-mono text-xs text-white tabular-nums"
                        />
                        <span className="font-mono text-[11px] text-slate-400">m</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={-1.5}
                      max={2.5}
                      step={0.05}
                      value={Math.min(2.5, Math.max(-1.5, slotConfig.yOffset))}
                      onChange={(e) => updateSlot({ yOffset: Number(e.target.value) })}
                      className="h-1.5 w-full cursor-pointer accent-emerald-400"
                    />
                  </div>

                  {/* Yaw Rotation Slider */}
                  <div className="space-y-1 border-t border-slate-800/70 pt-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-300">Xoay hướng mặt (°)</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={-180}
                          max={180}
                          step={5}
                          value={slotConfig.rotationYDeg}
                          onChange={(e) => updateSlot({ rotationYDeg: Number(e.target.value) || 0 })}
                          className="w-16 border border-slate-700 bg-[#111822] px-1.5 py-0.5 text-right font-mono text-xs text-white tabular-nums"
                        />
                        <span className="font-mono text-[11px] text-slate-400">°</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={5}
                      value={Math.min(180, Math.max(-180, slotConfig.rotationYDeg))}
                      onChange={(e) => updateSlot({ rotationYDeg: Number(e.target.value) })}
                      className="h-1.5 w-full cursor-pointer accent-purple-400"
                    />
                  </div>
                </div>

                {/* Quick 90-degree orientation buttons */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] text-slate-400">Xoay nhanh:</span>
                  {[0, 90, 180, -90].map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => updateSlot({ rotationYDeg: deg })}
                      className={`border px-2 py-0.5 font-mono text-[11px] cursor-pointer ${
                        slotConfig.rotationYDeg === deg
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-[#111822] text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {deg}°
                    </button>
                  ))}
                </div>

                {selectedMeta.supportsRig && (
                  <div className="border-t border-slate-800 pt-2.5">
                    <div className="text-[11px] font-semibold text-slate-400">
                      Tên Animation Clip (để trống = tự nhận diện)
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Idle clip..."
                        value={slotConfig.idleClip}
                        onChange={(e) => updateSlot({ idleClip: e.target.value })}
                        className="border border-slate-700 bg-[#111822] px-2 py-1 font-mono text-[11px] text-white"
                      />
                      <input
                        type="text"
                        placeholder="Walk clip..."
                        value={slotConfig.walkClip}
                        onChange={(e) => updateSlot({ walkClip: e.target.value })}
                        className="border border-slate-700 bg-[#111822] px-2 py-1 font-mono text-[11px] text-white"
                      />
                      <input
                        type="text"
                        placeholder="Run clip..."
                        value={slotConfig.runClip}
                        onChange={(e) => updateSlot({ runClip: e.target.value })}
                        className="border border-slate-700 bg-[#111822] px-2 py-1 font-mono text-[11px] text-white"
                      />
                      <input
                        type="text"
                        placeholder="Attack clip..."
                        value={slotConfig.attackClip}
                        onChange={(e) => updateSlot({ attackClip: e.target.value })}
                        className="border border-slate-700 bg-[#111822] px-2 py-1 font-mono text-[11px] text-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Local Upload & Direct URL Inputs */}
            <div className="mt-5 space-y-3 border-t border-slate-800 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                  <Upload className="h-3.5 w-3.5 text-emerald-400" />
                  Upload từ máy tính (.glb) hoặc dán URL HTTPS
                </div>
                <span className="text-[11px] text-slate-400">
                  Tự động nén texture &amp; căn chuẩn kích thước trên trình duyệt trước khi tải lên
                </span>
              </div>

              {/* Browser-side GLB Compression Preset Bar */}
              <div className="space-y-2 border border-slate-800 bg-[#0B1117] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
                    <Minimize2 className="h-3.5 w-3.5" />
                    Nén GLB toàn diện trên trình duyệt (Meshopt + giảm đa giác + texture, giữ xương &amp; hoạt ảnh):
                  </span>
                  <span className="text-slate-400">
                    {COMPRESSION_PRESETS.find((p) => p.id === compressionPreset)?.hint}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COMPRESSION_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={Boolean(uploadingTarget) || Boolean(optimizingAssetId) || batchOptimizing}
                      onClick={() => setCompressionPreset(p.id)}
                      className={`border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                        compressionPreset === p.id
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-700 bg-[#111822] text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                {lastCompressResult && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-2 font-mono text-[11px] tabular-nums">
                    {lastCompressResult.savedPct > 0 ? (
                      <>
                        <span className="text-emerald-300 font-bold">
                          Đã nén: {formatBytes(lastCompressResult.originalBytes)} →{' '}
                          {formatBytes(lastCompressResult.optimizedBytes)} (-{lastCompressResult.savedPct}%)
                        </span>
                        {lastCompressResult.trianglesBefore > 0 && (
                          <span className="text-sky-300">
                            · {lastCompressResult.trianglesBefore.toLocaleString('en-US')} →{' '}
                            {lastCompressResult.trianglesAfter.toLocaleString('en-US')} mặt
                          </span>
                        )}
                        <span className="text-slate-400">
                          · {lastCompressResult.texturesOptimized}/{lastCompressResult.texturesTotal} texture ({lastCompressResult.maxTextureSizeUsed}px)
                          {lastCompressResult.meshoptApplied ? ' · Meshopt' : ''}
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400">
                        Lần nén gần nhất: {formatBytes(lastCompressResult.originalBytes)} ({lastCompressResult.skippedReason || 'Giữ nguyên'})
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Primary Model GLB */}
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  placeholder="Đường dẫn /api/assets/... hoặc https://.../model.glb"
                  value={slotConfig.modelUrl}
                  onChange={(e) =>
                    updateSlot({
                      modelUrl: e.target.value,
                      enabled: e.target.value.trim().length > 0 ? true : false,
                    })
                  }
                  className="min-w-0 flex-1 border border-slate-700 bg-[#0B1117] px-3 py-2 font-mono text-xs text-white focus:border-amber-400 focus:outline-none"
                />
                {activeSlotStoredAsset && (
                  <button
                    type="button"
                    disabled={Boolean(uploadingTarget) || Boolean(optimizingAssetId) || batchOptimizing}
                    onClick={() => void optimizeExistingAsset(activeSlotStoredAsset)}
                    className="flex items-center justify-center gap-1.5 whitespace-nowrap border border-amber-500/70 bg-amber-950/60 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-900/70 disabled:opacity-50 cursor-pointer"
                    title="Nén trực tiếp file đang gắn cho slot này ngay trên trình duyệt, tự động cập nhật và xoá file nặng cũ"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    {optimizingAssetId === activeSlotStoredAsset.id
                      ? optimizingAssetStage || 'Đang nén...'
                      : `Làm nhẹ ngay (${formatBytes(activeSlotStoredAsset.byteSize)})`}
                  </button>
                )}
                <label className="flex items-center justify-center gap-1.5 whitespace-nowrap border border-emerald-500/70 bg-emerald-950/60 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900/70 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingTarget === 'modelUrl'
                    ? compressStage || `Đang tải ${uploadProgress}%...`
                    : 'Upload Model chính (.glb)'}
                  <input
                    type="file"
                    accept=".glb"
                    className="hidden"
                    disabled={Boolean(uploadingTarget) || Boolean(optimizingAssetId) || batchOptimizing}
                    onChange={(e) => {
                      void handleLocalUpload(e.target.files?.[0] ?? null, 'modelUrl');
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
              </div>

              {isLikelyWebPageUrl(slotConfig.modelUrl) && (
                <div className="border border-amber-500/50 bg-amber-950/40 px-3 py-2 text-xs leading-relaxed text-amber-200">
                  Link anh vừa dán là <strong>trang xem 3D trên web Tripo Studio</strong> (không phải file <code className="font-mono">.glb</code> trực tiếp nên trình duyệt sẽ chặn CORS). Anh hãy mở link đó trên Tripo Studio → bấm <strong>Export → GLB</strong> để tải file về máy, sau đó bấm nút xanh <strong>Upload Model chính (.glb)</strong> ở trên.
                </div>
              )}

              {/* Optional Separate Tripo Motion GLB Uploads (Walk / Run / Attack) */}
              {selectedMeta.supportsRig && (
                <div className="grid gap-2.5 border border-slate-800 bg-[#0B1117] p-3 md:grid-cols-3">
                  {(
                    [
                      { key: 'walkAnimUrl', label: 'Hành động Đi (Walk .glb)' },
                      { key: 'runAnimUrl', label: 'Hành động Chạy (Run .glb)' },
                      { key: 'attackAnimUrl', label: 'Hành động Bắn (Attack .glb)' },
                    ] as const
                  ).map((item) => (
                    <div key={item.key} className="space-y-1.5">
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-300">
                        <Footprints className="h-3 w-3 text-sky-400" />
                        {item.label}
                      </div>
                      <input
                        type="text"
                        placeholder="Tuỳ chọn nếu xuất rời từ Tripo..."
                        value={slotConfig[item.key]}
                        onChange={(e) => updateSlot({ [item.key]: e.target.value })}
                        className="w-full border border-slate-700 bg-[#111822] px-2 py-1 font-mono text-[11px] text-white"
                      />
                      <label className="flex items-center justify-center gap-1 border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:border-sky-400 cursor-pointer">
                        <Upload className="h-3 w-3" />
                        {uploadingTarget === item.key
                          ? `Đang tải ${uploadProgress}%...`
                          : 'Upload .glb'}
                        <input
                          type="file"
                          accept=".glb"
                          className="hidden"
                          disabled={Boolean(uploadingTarget)}
                          onChange={(e) => {
                            void handleLocalUpload(e.target.files?.[0] ?? null, item.key);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Tripo3D v3 REST API Generator, Auto-Rig & Animation Retargeting */}
          <section className="border border-slate-800 bg-[#111822] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wand2 className="h-4 w-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                  Tripo3D API v3 · Tạo 3D, Auto-Rig &amp; Gán Đi/Chạy
                </h3>
              </div>
              <span
                className={`border px-2 py-0.5 font-mono text-[11px] font-bold ${
                  tripoConfigured
                    ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300'
                    : 'border-amber-500/60 bg-amber-950/50 text-amber-300'
                }`}
              >
                {tripoConfigured === null
                  ? 'Đang kiểm tra...'
                  : tripoConfigured
                  ? 'TRIPO_API_KEY: Sẵn sàng'
                  : 'Chưa đặt TRIPO_API_KEY trên server'}
              </span>
            </div>

            {tripoConfigured === false && (
              <div className="mt-3 border border-amber-500/40 bg-amber-950/25 px-3 py-2 text-xs text-amber-200">
                Để dùng Tripo API trực tiếp từ server, thêm biến môi trường{' '}
                <code className="font-mono font-bold text-white">TRIPO_API_KEY</code> trong{' '}
                <strong>Settings → Secrets</strong> (hoặc{' '}
                <code className="font-mono text-white">npx wrangler secret put TRIPO_API_KEY</code> trên Cloudflare).
                Trong lúc chưa có API Key, anh vẫn upload file <span className="font-mono">.glb</span> từ máy hoàn toàn bình thường!
              </div>
            )}

            {/* Step A: Text-to-3D Prompt */}
            <div className="mt-4 space-y-2">
              <label className="block text-xs font-semibold text-slate-300">
                1. Mô tả 3D mới (Prompt tiếng Anh gợi ý sẵn cho "{selectedMeta.label}")
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <textarea
                  rows={2}
                  value={tripoPrompt}
                  onChange={(e) => setTripoPrompt(e.target.value)}
                  className="flex-1 border border-slate-700 bg-[#0B1117] px-3 py-2 text-xs text-white focus:border-purple-400 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!tripoConfigured || tripoBusy}
                  onClick={() => void handleTripoGenerate()}
                  className="flex shrink-0 items-center justify-center gap-1.5 border border-purple-500 bg-purple-600/80 px-4 py-2 text-xs font-bold text-white hover:bg-purple-500 disabled:opacity-40 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Tạo 3D (Tripo)
                </button>
              </div>
            </div>

            {/* Step B: Existing Task ID -> Auto-Rig -> Retarget Idle/Walk/Run -> Import to Game */}
            <div className="mt-4 space-y-3 border-t border-slate-800 pt-4">
              <div className="text-xs font-semibold text-slate-300">
                2. Dùng Tripo Task ID (từ bước trên hoặc mô hình sẵn có trên Tripo) để Auto-Rig &amp; Nhập vào Game
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="Dán Tripo task_id (vd: 123e4567-...)"
                  value={tripoTaskIdInput}
                  onChange={(e) => setTripoTaskIdInput(e.target.value)}
                  className="min-w-[220px] flex-1 border border-slate-700 bg-[#0B1117] px-3 py-2 font-mono text-xs text-white"
                />
                {selectedMeta.supportsRig && (
                  <>
                    <button
                      type="button"
                      disabled={!tripoConfigured || tripoBusy || !tripoTaskIdInput.trim()}
                      onClick={() => void handleTripoRig()}
                      className="flex items-center gap-1.5 border border-sky-500/70 bg-sky-950/60 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-900/70 disabled:opacity-40 cursor-pointer"
                    >
                      <Cpu className="h-3.5 w-3.5" />
                      Auto-Rig ({selectedMeta.defaultRigType})
                    </button>
                    <button
                      type="button"
                      disabled={!tripoConfigured || tripoBusy || !tripoTaskIdInput.trim()}
                      onClick={() => void handleTripoRetarget()}
                      className="flex items-center gap-1.5 border border-amber-500/70 bg-amber-950/60 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-900/70 disabled:opacity-40 cursor-pointer"
                    >
                      <Footprints className="h-3.5 w-3.5" />
                      Gán Đứng/Đi/Chạy
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={!tripoConfigured || tripoBusy || !tripoTaskIdInput.trim()}
                  onClick={() => void handleTripoImport('modelUrl')}
                  className="flex items-center gap-1.5 border border-emerald-500 bg-emerald-700/80 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Nhập GLB vào Slot này
                </button>
              </div>

              {selectedMeta.supportsRig && (
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
                  <span className="text-slate-400">Hành động gán khi bấm "Gán Đứng/Đi/Chạy":</span>
                  {TRIPO_PRESET_OPTIONS.map((p) => {
                    const checked = tripoSelectedPresets.includes(p.id);
                    return (
                      <label key={p.id} className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setTripoSelectedPresets((prev) =>
                              e.target.checked
                                ? [...prev, p.id]
                                : prev.filter((item) => item !== p.id)
                            );
                          }}
                          className="accent-amber-400"
                        />
                        <span>{p.label}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {activeTask && (
                <div className="border border-slate-700 bg-[#0B1117] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="text-slate-300">
                      Task: <strong className="text-white">{activeTask.taskId}</strong> ({activeTask.type})
                    </span>
                    <span
                      className={
                        activeTask.status === 'success'
                          ? 'text-emerald-400 font-bold'
                          : activeTask.status === 'failed'
                          ? 'text-red-400 font-bold'
                          : 'text-amber-300 font-bold'
                      }
                    >
                      {activeTask.status.toUpperCase()} · {activeTask.progress}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-slate-900">
                    <div
                      className={`h-full transition-all duration-300 ${
                        activeTask.status === 'success'
                          ? 'bg-emerald-400'
                          : activeTask.status === 'failed'
                          ? 'bg-red-500'
                          : 'bg-purple-400'
                      }`}
                      style={{ width: `${Math.max(4, activeTask.progress)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Stored D1 GLB Asset Library */}
          <section className="border border-slate-800 bg-[#111822] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                  Thư viện file GLB đã lưu trong D1 ({assets.length})
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Đổi tên file, bấm <strong className="text-emerald-300">Làm nhẹ</strong> trực tiếp hoặc chọn bất kỳ vật thể/nhân vật nào trong danh sách để gắn và căn chỉnh ngay.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {heavyAssets.length > 0 && (
                  <button
                    type="button"
                    disabled={Boolean(uploadingTarget) || Boolean(optimizingAssetId) || batchOptimizing}
                    onClick={() => void handleBatchOptimizeHeavy()}
                    className="flex items-center gap-1.5 border border-emerald-500/70 bg-emerald-950/60 px-3 py-1 text-xs font-bold text-emerald-200 hover:bg-emerald-900/70 disabled:opacity-50 cursor-pointer"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    {batchOptimizing
                      ? batchStatusText || 'Đang nén hàng loạt...'
                      : `Làm nhẹ tất cả file > 3 MB (${heavyAssets.length})`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadLibrary()}
                  disabled={loadingAssets || batchOptimizing}
                  className="border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  {loadingAssets ? 'Đang tải...' : 'Làm mới'}
                </button>
              </div>
            </div>

            {assets.length === 0 ? (
              <div className="mt-3 border border-dashed border-slate-800 px-4 py-6 text-center text-xs text-slate-500">
                Chưa có file .glb nào trong thư viện. Hãy upload từ máy hoặc nhập từ Tripo API ở trên.
              </div>
            ) : (
              <div className="mt-3 divide-y divide-slate-800/80 border border-slate-800 bg-[#0B1117]">
                {assets.map((asset) => {
                  const isAssignedHere = slotConfig.modelUrl === asset.url;
                  const assignedSlotIds = assignedSlotsByUrl.get(asset.url) ?? [];
                  const targetSlotId: ModelSlotId =
                    assetAssignTarget[asset.id] ?? assignedSlotIds[0] ?? selectedSlotId;
                  const isHeavy = asset.byteSize >= HEAVY_ASSET_THRESHOLD_BYTES;
                  const isOptimizingThis = optimizingAssetId === asset.id;
                  const isRenamingThis = renamingAssetId === asset.id;
                  const anyBusy =
                    Boolean(uploadingTarget) ||
                    Boolean(optimizingAssetId) ||
                    batchOptimizing ||
                    renamingBusy;
                  return (
                    <div
                      key={asset.id}
                      className="space-y-2 px-3 py-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          {isRenamingThis ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="text"
                                value={renameDraft}
                                maxLength={80}
                                autoFocus
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleCommitRename(asset);
                                  } else if (e.key === 'Escape') {
                                    setRenamingAssetId(null);
                                  }
                                }}
                                className="min-w-[180px] flex-1 border border-amber-400 bg-[#111822] px-2 py-1 text-xs text-white focus:outline-none"
                                placeholder="Nhập tên mô hình..."
                              />
                              <button
                                type="button"
                                disabled={renamingBusy}
                                onClick={() => void handleCommitRename(asset)}
                                className="flex items-center gap-1 border border-emerald-500/70 bg-emerald-950/70 px-2 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-900 cursor-pointer"
                              >
                                <Check className="h-3 w-3" />
                                Lưu
                              </button>
                              <button
                                type="button"
                                disabled={renamingBusy}
                                onClick={() => setRenamingAssetId(null)}
                                className="flex items-center gap-1 border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800 cursor-pointer"
                              >
                                <X className="h-3 w-3" />
                                Huỷ
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate font-semibold text-slate-100">{asset.name}</span>
                              <button
                                type="button"
                                disabled={anyBusy}
                                onClick={() => handleStartRename(asset)}
                                className="border border-slate-800 bg-slate-900/80 p-1 text-slate-400 hover:border-amber-400/60 hover:text-amber-200 cursor-pointer disabled:opacity-40"
                                title="Đổi tên mô hình"
                                aria-label="Đổi tên mô hình"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <span
                                className={`px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                  asset.source === 'tripo'
                                    ? 'bg-purple-950/70 text-purple-300'
                                    : 'bg-sky-950/70 text-sky-300'
                                }`}
                              >
                                {asset.source === 'tripo' ? 'Tripo' : 'Local'}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                  asset.byteSize >= 10 * 1024 * 1024
                                    ? 'border border-red-500/50 bg-red-950/60 text-red-300'
                                    : isHeavy
                                    ? 'border border-amber-500/50 bg-amber-950/50 text-amber-300'
                                    : 'text-emerald-300'
                                }`}
                              >
                                {formatBytes(asset.byteSize)}
                              </span>
                            </div>
                          )}

                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {isOptimizingThis ? (
                              <span className="font-mono text-[10px] text-emerald-300">
                                {optimizingAssetStage}
                              </span>
                            ) : assignedSlotIds.length > 0 ? (
                              assignedSlotIds.map((sId) => (
                                <button
                                  key={sId}
                                  type="button"
                                  onClick={() => {
                                    setCategory('all');
                                    setSelectedSlotId(sId);
                                    setPreviewDefault(false);
                                    editorTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                  }}
                                  className="flex items-center gap-1 border border-emerald-500/40 bg-emerald-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-900/60 cursor-pointer"
                                  title="Bấm để mở và căn chỉnh đối tượng này"
                                >
                                  <CheckCircle2 className="h-2.5 w-2.5" />
                                  {MODEL_SLOT_MAP[sId]?.label ?? sId}
                                </button>
                              ))
                            ) : (
                              <span className="font-mono text-[10px] text-slate-500">
                                Chưa gắn vật thể nào · {asset.url}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={anyBusy}
                            onClick={() => void optimizeExistingAsset(asset)}
                            className={`flex items-center gap-1 border px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                              isHeavy
                                ? 'border-emerald-400/80 bg-emerald-950/70 text-emerald-200 hover:bg-emerald-900/80'
                                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-400 hover:text-emerald-200'
                            }`}
                            title="Tải về trình duyệt, nén đa giác + Meshopt + texture và thay thế trực tiếp file này trong D1"
                          >
                            <Minimize2 className="h-3 w-3" />
                            {isOptimizingThis ? 'Đang nén...' : 'Làm nhẹ'}
                          </button>
                          {selectedMeta.supportsRig && (
                            <>
                              <button
                                type="button"
                                disabled={anyBusy}
                                onClick={() => updateSlot({ walkAnimUrl: asset.url })}
                                className="border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-sky-400 cursor-pointer disabled:opacity-50"
                                title={`Dùng file này làm hành động Đi (Walk) cho ${selectedMeta.label}`}
                              >
                                +Walk
                              </button>
                              <button
                                type="button"
                                disabled={anyBusy}
                                onClick={() => updateSlot({ runAnimUrl: asset.url })}
                                className="border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-sky-400 cursor-pointer disabled:opacity-50"
                                title={`Dùng file này làm hành động Chạy (Run) cho ${selectedMeta.label}`}
                              >
                                +Run
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            disabled={anyBusy}
                            onClick={() => void handleDeleteAsset(asset)}
                            className="border border-red-900/70 bg-red-950/40 p-1.5 text-red-300 hover:bg-red-900/60 cursor-pointer disabled:opacity-50"
                            title="Xoá file khỏi D1"
                            aria-label="Xoá mô hình"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Direct Target Object Assignment Row */}
                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/60 pt-2">
                        <span className="flex items-center gap-1 text-[11px] text-slate-400">
                          <Link2 className="h-3 w-3 text-amber-400" />
                          Gắn cho vật thể:
                        </span>
                        <select
                          value={targetSlotId}
                          disabled={anyBusy}
                          onChange={(e) =>
                            setAssetAssignTarget((prev) => ({
                              ...prev,
                              [asset.id]: e.target.value as ModelSlotId,
                            }))
                          }
                          className="min-w-[210px] flex-1 border border-slate-700 bg-[#111822] px-2 py-1 text-[11px] text-slate-100 focus:border-amber-400 focus:outline-none"
                        >
                          {SLOT_GROUPS_FOR_SELECT.map((grp) => (
                            <optgroup key={grp.label} label={grp.label}>
                              {grp.items.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.label}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={anyBusy}
                          onClick={() => handleAssignAssetToSpecificSlot(asset, targetSlotId)}
                          className={`flex items-center gap-1 whitespace-nowrap border px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                            isAssignedHere && targetSlotId === selectedSlotId
                              ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300'
                              : 'border-amber-500/70 bg-amber-950/60 text-amber-200 hover:bg-amber-900/70'
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Gắn &amp; Chỉnh
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
