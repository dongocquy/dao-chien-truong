import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  Footprints,
  Minimize2,
  Play,
  RotateCcw,
  Ruler,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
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
} from '../../shared/systemConfig';
import { isLikelyWebPageUrl, MotionState } from '../game/customModels';
import {
  deleteModelAssetApi,
  fetchModelAssets,
  fetchTripoStatus,
  importTripoTaskToLibrary,
  pollTripoTask,
  startTripoGenerate,
  startTripoRetarget,
  startTripoRig,
  TripoTaskStatus,
  uploadLocalModelAsset,
} from './adminApi';
import {
  GlbCompressionPreset,
  GlbOptimizeResult,
  optimizeGlbFile,
} from './glbOptimizer';
import { ModelPreview3D, ModelPreviewMetrics } from './ModelPreview3D';

interface ModelStudioSectionProps {
  token: string;
  draft: SystemConfig;
  setDraft: React.Dispatch<React.SetStateAction<SystemConfig>>;
  onFeedback: (msg: { kind: 'success' | 'error'; text: string }) => void;
}

const CATEGORY_TABS: { id: 'all' | ModelSlotCategory; label: string }[] = [
  { id: 'all', label: 'Tất cả (22)' },
  { id: 'character', label: 'Nhân vật & Đồng hành' },
  { id: 'npc', label: 'NPC Căn Cứ' },
  { id: 'enemy', label: 'Quái & Boss' },
  { id: 'prop', label: 'Cây, Đá & Vật thể' },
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
  { id: 'auto', label: 'Tự động (Khuyên dùng)', hint: 'Nhân vật 1024px · Quái 768px · Cây/Đá 512px' },
  { id: 'mobile_512', label: 'Siêu nhẹ 512px', hint: 'Giảm 85–95% dung lượng, tối ưu điện thoại' },
  { id: 'balanced_1024', label: 'Cân bằng 1024px', hint: 'Sắc nét cho nhân vật chính & Boss' },
  { id: 'high_2048', label: 'Nét cao 2048px', hint: 'Giữ chi tiết cao, chuyển PNG → JPEG gọn' },
  { id: 'original', label: 'Giữ gốc', hint: 'Không nén trước khi tải lên' },
];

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
      const savingsSummary =
        optimized.savedPct > 0
          ? `Đã nén ${formatBytes(optimized.originalBytes)} → ${formatBytes(optimized.optimizedBytes)} (-${optimized.savedPct}%) và tải lên thành công!`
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
              Thay thế toàn bộ 22 nhân vật, đồng hành, NPC, quái vật, Boss và cây cối/đá/cổng Bí Cảnh bằng file{' '}
              <span className="font-mono text-slate-200">.glb</span> từ máy tính hoặc sinh trực tiếp qua Tripo3D API v3.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="border border-slate-700 bg-[#0B1117] px-2.5 py-1 font-mono text-slate-300 tabular-nums">
              Đang tuỳ chỉnh: <strong className="text-amber-300">{activeCustomCount}/22</strong>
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
        <div className="space-y-5">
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
                    Căn chỉnh kích thước &amp; hướng mặt
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateSlot({
                        targetHeight: selectedMeta.defaultTargetHeight,
                        scale: 1.0,
                        yOffset: 0,
                      })
                    }
                    className="flex items-center gap-1 whitespace-nowrap border border-sky-500/60 bg-sky-950/50 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-900/60 cursor-pointer"
                    title={`Đưa về kích thước chuẩn thiết kế game (Cao ${selectedMeta.defaultTargetHeight}m · Ngang tối đa ${selectedMeta.defaultMaxFootprint}m)`}
                  >
                    <Ruler className="h-3 w-3" />
                    Căn chuẩn thiết kế
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="text-xs text-slate-300">
                    Chiều cao chuẩn (m)
                    <input
                      type="number"
                      min={0.3}
                      max={14}
                      step={0.1}
                      value={slotConfig.targetHeight}
                      onChange={(e) =>
                        updateSlot({ targetHeight: Number(e.target.value) || selectedMeta.defaultTargetHeight })
                      }
                      className="mt-1 w-full border border-slate-700 bg-[#111822] px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </label>
                  <label className="text-xs text-slate-300">
                    Tỉ lệ Scale
                    <input
                      type="number"
                      min={0.2}
                      max={5}
                      step={0.05}
                      value={slotConfig.scale}
                      onChange={(e) => updateSlot({ scale: Number(e.target.value) || 1 })}
                      className="mt-1 w-full border border-slate-700 bg-[#111822] px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </label>
                  <label className="text-xs text-slate-300">
                    Độ cao chân Y (m)
                    <input
                      type="number"
                      min={-2.5}
                      max={4}
                      step={0.05}
                      value={slotConfig.yOffset}
                      onChange={(e) => updateSlot({ yOffset: Number(e.target.value) || 0 })}
                      className="mt-1 w-full border border-slate-700 bg-[#111822] px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </label>
                  <label className="text-xs text-slate-300">
                    Xoay hướng mặt (°)
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      step={15}
                      value={slotConfig.rotationYDeg}
                      onChange={(e) => updateSlot({ rotationYDeg: Number(e.target.value) || 0 })}
                      className="mt-1 w-full border border-slate-700 bg-[#111822] px-2.5 py-1.5 font-mono text-xs text-white"
                    />
                  </label>
                </div>

                {/* Quick 90-degree orientation buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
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
                    Nén GLB trên trình duyệt (giữ nguyên xương &amp; hoạt ảnh):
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
                      disabled={Boolean(uploadingTarget)}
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
                        <span className="text-slate-400">
                          · {lastCompressResult.texturesOptimized}/{lastCompressResult.texturesTotal} texture tối ưu ({lastCompressResult.maxTextureSizeUsed}px)
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400">
                        Lần tải gần nhất: {formatBytes(lastCompressResult.originalBytes)} ({lastCompressResult.skippedReason || 'Giữ nguyên'})
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Primary Model GLB */}
              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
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
                  className="w-full border border-slate-700 bg-[#0B1117] px-3 py-2 font-mono text-xs text-white focus:border-amber-400 focus:outline-none"
                />
                <label className="flex items-center justify-center gap-1.5 whitespace-nowrap border border-emerald-500/70 bg-emerald-950/60 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900/70 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingTarget === 'modelUrl'
                    ? compressStage || `Đang tải ${uploadProgress}%...`
                    : 'Upload Model chính (.glb)'}
                  <input
                    type="file"
                    accept=".glb"
                    className="hidden"
                    disabled={Boolean(uploadingTarget)}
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
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                  Thư viện file GLB đã lưu trong D1 ({assets.length})
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Dùng lại bất kỳ mô hình nào đã tải lên để gắn nhanh cho nhiều slot khác nhau.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadLibrary()}
                disabled={loadingAssets}
                className="border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                {loadingAssets ? 'Đang tải...' : 'Làm mới'}
              </button>
            </div>

            {assets.length === 0 ? (
              <div className="mt-3 border border-dashed border-slate-800 px-4 py-6 text-center text-xs text-slate-500">
                Chưa có file .glb nào trong thư viện. Hãy upload từ máy hoặc nhập từ Tripo API ở trên.
              </div>
            ) : (
              <div className="mt-3 divide-y divide-slate-800/80 border border-slate-800 bg-[#0B1117]">
                {assets.map((asset) => {
                  const isAssignedHere = slotConfig.modelUrl === asset.url;
                  return (
                    <div
                      key={asset.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-semibold text-slate-100">{asset.name}</span>
                          <span
                            className={`px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              asset.source === 'tripo'
                                ? 'bg-purple-950/70 text-purple-300'
                                : 'bg-sky-950/70 text-sky-300'
                            }`}
                          >
                            {asset.source === 'tripo' ? 'Tripo' : 'Local'}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {formatBytes(asset.byteSize)}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-slate-500">{asset.url}</div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateSlot({
                              enabled: true,
                              modelUrl: asset.url,
                              assetName: asset.name,
                              tripoTaskId: asset.tripoTaskId ?? slotConfig.tripoTaskId,
                            })
                          }
                          className={`flex items-center gap-1 border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                            isAssignedHere
                              ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300'
                              : 'border-amber-500/60 bg-amber-950/50 text-amber-200 hover:bg-amber-900/60'
                          }`}
                        >
                          {isAssignedHere && <CheckCircle2 className="h-3 w-3" />}
                          {isAssignedHere ? 'Đang dùng' : 'Gắn chính'}
                        </button>
                        {selectedMeta.supportsRig && (
                          <>
                            <button
                              type="button"
                              onClick={() => updateSlot({ walkAnimUrl: asset.url })}
                              className="border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-sky-400 cursor-pointer"
                              title="Dùng file này làm hành động Đi (Walk)"
                            >
                              +Walk
                            </button>
                            <button
                              type="button"
                              onClick={() => updateSlot({ runAnimUrl: asset.url })}
                              className="border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-sky-400 cursor-pointer"
                              title="Dùng file này làm hành động Chạy (Run)"
                            >
                              +Run
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteAsset(asset)}
                          className="border border-red-900/70 bg-red-950/40 p-1.5 text-red-300 hover:bg-red-900/60 cursor-pointer"
                          title="Xoá file khỏi D1"
                          aria-label="Xoá mô hình"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
