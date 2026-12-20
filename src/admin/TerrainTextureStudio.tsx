import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Grid3X3,
  ImagePlus,
  Layers,
  Pencil,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  createDefaultTerrainTextureSlot,
  StoredTextureAssetSummary,
  SystemConfig,
  SystemConfigEnvelope,
  TERRAIN_SURFACE_CATALOG,
  TERRAIN_SURFACE_MAP,
  TerrainSurfaceCategory,
  TerrainSurfaceId,
  TerrainTextureSlotConfig,
} from '../../shared/systemConfig';
import { drawProceduralSurfaceCanvas } from '../game/terrainTextures';
import {
  deleteTerrainTextureAssetApi,
  fetchTerrainTextureAssets,
  renameTerrainTextureAssetApi,
  uploadTerrainTextureAsset,
} from './adminApi';

interface TerrainTextureStudioProps {
  token: string;
  draft: SystemConfig;
  setDraft: React.Dispatch<React.SetStateAction<SystemConfig>>;
  onFeedback: (fb: { kind: 'success' | 'error'; text: string } | null) => void;
  onEnvelopeSynced?: (env: SystemConfigEnvelope) => void;
}

const CATEGORY_TABS: { id: 'all' | TerrainSurfaceCategory; label: string }[] = [
  { id: 'all', label: 'Tất cả bề mặt' },
  { id: 'ground', label: 'Mặt Đất & Nước' },
  { id: 'wall', label: 'Vách Đá & Tường' },
  { id: 'dungeon', label: 'Sàn Bí Cảnh' },
];

type ResizePreset = '512' | '1024' | 'original';

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

async function optimizeImageForTerrain(
  file: File,
  preset: ResizePreset
): Promise<{ blob: Blob; name: string; width: number; height: number }> {
  const baseName = file.name.replace(/\.(png|jpe?g|webp)$/i, '') || 'surface';
  if (preset === 'original' && file.size <= 3.8 * 1024 * 1024) {
    return { blob: file, name: file.name, width: 0, height: 0 };
  }

  const targetSize = preset === '1024' ? 1024 : 512;
  const bitmap = await createImageBitmap(file);
  try {
    // Center-crop to square power-of-two texture for crisp seamless mipmaps in Three.js
    const minSide = Math.min(bitmap.width, bitmap.height);
    const sx = Math.floor((bitmap.width - minSide) / 2);
    const sy = Math.floor((bitmap.height - minSide) / 2);
    const outSide = Math.min(targetSize, minSide >= 256 ? targetSize : Math.max(256, minSide));

    const canvas = document.createElement('canvas');
    canvas.width = outSide;
    canvas.height = outSide;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: file, name: file.name, width: bitmap.width, height: bitmap.height };
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, sx, sy, minSide, minSide, 0, 0, outSide, outSide);

    const toBlob = (mime: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

    let outBlob = await toBlob('image/webp', 0.84);
    let ext = 'webp';
    if (!outBlob || outBlob.type !== 'image/webp') {
      outBlob = await toBlob('image/jpeg', 0.86);
      ext = 'jpg';
    }
    if (!outBlob) {
      return { blob: file, name: file.name, width: bitmap.width, height: bitmap.height };
    }
    return {
      blob: outBlob,
      name: `${baseName}_${outSide}.${ext}`.slice(0, 80),
      width: outSide,
      height: outSide,
    };
  } finally {
    bitmap.close();
  }
}

export const TerrainTextureStudio: React.FC<TerrainTextureStudioProps> = ({
  token,
  draft,
  setDraft,
  onFeedback,
  onEnvelopeSynced,
}) => {
  const [activeCategory, setActiveCategory] = useState<'all' | TerrainSurfaceCategory>('all');
  const [selectedSurfaceId, setSelectedSurfaceId] = useState<TerrainSurfaceId>('grass');
  const [previewMode, setPreviewMode] = useState<'tiled' | 'single'>('tiled');
  const [resizePreset, setResizePreset] = useState<ResizePreset>('512');

  const [textures, setTextures] = useState<StoredTextureAssetSummary[]>([]);
  const [loadingTextures, setLoadingTextures] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState<string>('');
  const [savingRename, setSavingRename] = useState<boolean>(false);
  const [assignTargets, setAssignTargets] = useState<Record<string, TerrainSurfaceId>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Cache data URLs of all 16 procedural default textures for instant thumbnail & tiled previews
  const proceduralThumbUrls = useMemo(() => {
    const out = {} as Record<TerrainSurfaceId, string>;
    if (typeof document === 'undefined') return out;
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) return out;
    for (const meta of TERRAIN_SURFACE_CATALOG) {
      drawProceduralSurfaceCanvas(meta.id, ctx, 192);
      out[meta.id] = canvas.toDataURL('image/png');
    }
    return out;
  }, []);

  const loadTextures = useCallback(async () => {
    setLoadingTextures(true);
    try {
      const list = await fetchTerrainTextureAssets(token);
      setTextures(list);
    } catch (err) {
      onFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không thể tải kho ảnh bề mặt.',
      });
    } finally {
      setLoadingTextures(false);
    }
  }, [token, onFeedback]);

  useEffect(() => {
    void loadTextures();
  }, [loadTextures]);

  const filteredSurfaces = useMemo(() => {
    if (activeCategory === 'all') return TERRAIN_SURFACE_CATALOG;
    return TERRAIN_SURFACE_CATALOG.filter((s) => s.category === activeCategory);
  }, [activeCategory]);

  const selectedMeta = TERRAIN_SURFACE_MAP[selectedSurfaceId];
  const selectedSlot: TerrainTextureSlotConfig =
    draft.terrainTextures?.slots?.[selectedSurfaceId] ??
    createDefaultTerrainTextureSlot(selectedSurfaceId);

  const activeCustomCount = useMemo(
    () =>
      TERRAIN_SURFACE_CATALOG.filter((m) => {
        const s = draft.terrainTextures?.slots?.[m.id];
        return Boolean(s && s.enabled && s.imageUrl);
      }).length,
    [draft.terrainTextures]
  );

  const updateSurfaceSlot = useCallback(
    (surfaceId: TerrainSurfaceId, patch: Partial<TerrainTextureSlotConfig>) => {
      setDraft((prev) => {
        const current =
          prev.terrainTextures?.slots?.[surfaceId] ?? createDefaultTerrainTextureSlot(surfaceId);
        return {
          ...prev,
          terrainTextures: {
            slots: {
              ...prev.terrainTextures.slots,
              [surfaceId]: {
                ...current,
                ...patch,
              },
            },
          },
        };
      });
    },
    [setDraft]
  );

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      onFeedback({
        kind: 'error',
        text: 'Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.',
      });
      return;
    }

    setUploading(true);
    onFeedback(null);
    try {
      const optimized = await optimizeImageForTerrain(file, resizePreset);
      const saved = await uploadTerrainTextureAsset(token, optimized.blob, optimized.name);
      setTextures((prev) => [saved, ...prev.filter((t) => t.id !== saved.id)]);
      updateSurfaceSlot(selectedSurfaceId, {
        enabled: true,
        imageUrl: saved.url,
        assetName: saved.name,
      });
      onFeedback({
        kind: 'success',
        text: `Đã tải "${saved.name}" (${formatBytes(saved.byteSize)}) và gắn vào "${selectedMeta.label}". Nhấn "Lưu cấu hình" trên thanh công cụ để áp dụng vào game.`,
      });
    } catch (err) {
      onFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Tải ảnh bề mặt thất bại.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleAssignLibraryTexture = (
    asset: StoredTextureAssetSummary,
    targetId: TerrainSurfaceId
  ) => {
    const meta = TERRAIN_SURFACE_MAP[targetId];
    updateSurfaceSlot(targetId, {
      enabled: true,
      imageUrl: asset.url,
      assetName: asset.name,
    });
    setSelectedSurfaceId(targetId);
    onFeedback({
      kind: 'success',
      text: `Đã gắn ảnh "${asset.name}" vào "${meta.label}". Nhấn "Lưu cấu hình" để lưu vĩnh viễn.`,
    });
  };

  const handleStartRename = (asset: StoredTextureAssetSummary) => {
    setRenamingId(asset.id);
    setRenameText(asset.name);
  };

  const handleConfirmRename = async (assetId: string) => {
    const trimmed = renameText.trim();
    if (!trimmed) return;
    setSavingRename(true);
    try {
      const res = await renameTerrainTextureAssetApi(token, assetId, trimmed);
      setTextures((prev) => prev.map((t) => (t.id === assetId ? res.texture : t)));
      if (res.envelope) {
        onEnvelopeSynced?.(res.envelope);
        setDraft((prev) => ({
          ...prev,
          terrainTextures: res.envelope.config.terrainTextures,
        }));
      }
      setRenamingId(null);
      onFeedback({
        kind: 'success',
        text: `Đã đổi tên ảnh thành "${res.texture.name}".`,
      });
    } catch (err) {
      onFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không thể đổi tên ảnh.',
      });
    } finally {
      setSavingRename(false);
    }
  };

  const handleDeleteTexture = async (asset: StoredTextureAssetSummary) => {
    try {
      await deleteTerrainTextureAssetApi(token, asset.id);
      setTextures((prev) => prev.filter((t) => t.id !== asset.id));
      setDraft((prev) => {
        const nextSlots = { ...prev.terrainTextures.slots };
        let changed = false;
        for (const meta of TERRAIN_SURFACE_CATALOG) {
          const slot = nextSlots[meta.id];
          if (slot && slot.imageUrl === asset.url) {
            nextSlots[meta.id] = {
              ...slot,
              enabled: false,
              imageUrl: '',
              assetName: '',
            };
            changed = true;
          }
        }
        return changed ? { ...prev, terrainTextures: { slots: nextSlots } } : prev;
      });
      onFeedback({
        kind: 'success',
        text: `Đã xoá ảnh "${asset.name}" khỏi kho bề mặt.`,
      });
    } catch (err) {
      onFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Không thể xoá ảnh.',
      });
    }
  };

  const handleResetSlot = () => {
    updateSurfaceSlot(selectedSurfaceId, createDefaultTerrainTextureSlot(selectedSurfaceId));
    onFeedback({
      kind: 'success',
      text: `Đã đưa "${selectedMeta.label}" về bề mặt mặc định thế hệ mới.`,
    });
  };

  const previewUrl =
    selectedSlot.enabled && selectedSlot.imageUrl
      ? selectedSlot.imageUrl
      : proceduralThumbUrls[selectedSurfaceId] || '';

  // Compute CSS tile size so slider change is immediately visible in 3x3 preview
  const previewTilePx = Math.max(44, Math.min(220, Math.round(selectedSlot.tileRepeat * 34)));

  return (
    <div className="space-y-6">
      {/* Header banner */}
      <section className="border border-slate-800 bg-[#111822] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-amber-400" />
              <h2 className="text-base font-semibold text-white">
                Mặt Đất, Mặt Băng, Nước &amp; Vách Đá ({TERRAIN_SURFACE_CATALOG.length} bề mặt)
              </h2>
            </div>
            <p className="mt-1 max-w-3xl text-xs text-slate-400">
              Toàn bộ mặt đất 3D đã được nâng cấp trải ảnh liền mạch không còn kẻ ô vuông. Bạn có thể
              tải ảnh bề mặt liền mạch (JPG/PNG/WebP — seamless texture) để thay thế từng vùng cỏ,
              băng tuyết, sa mạc, dung nham, mặt nước, vách đá và sàn hang động.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <div className="border border-slate-800 bg-[#0B1117] px-3 py-2 text-slate-300">
              Đang dùng ảnh riêng:{' '}
              <span className="font-mono font-semibold text-amber-400">
                {activeCustomCount}/{TERRAIN_SURFACE_CATALOG.length}
              </span>
            </div>
            <div className="border border-slate-800 bg-[#0B1117] px-3 py-2 text-slate-300">
              Kho ảnh:{' '}
              <span className="font-mono font-semibold text-white">{textures.length}</span>
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-800/80 pt-4">
          {CATEGORY_TABS.map((tab) => {
            const count =
              tab.id === 'all'
                ? TERRAIN_SURFACE_CATALOG.length
                : TERRAIN_SURFACE_CATALOG.filter((s) => s.category === tab.id).length;
            const active = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                className={`border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                    : 'border-slate-700 bg-[#0B1117] text-slate-300 hover:border-slate-500 hover:text-white'
                }`}
              >
                {tab.label} <span className="ml-1 font-mono text-[11px] opacity-75">({count})</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Split: Surface Grid (left) + Live Inspector (right) */}
      <div className="grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        {/* Surface Cards Grid */}
        <section className="border border-slate-800 bg-[#111822] p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredSurfaces.map((meta) => {
              const slot =
                draft.terrainTextures?.slots?.[meta.id] ?? createDefaultTerrainTextureSlot(meta.id);
              const isSelected = meta.id === selectedSurfaceId;
              const isCustom = Boolean(slot.enabled && slot.imageUrl);
              const thumbUrl = isCustom ? slot.imageUrl : proceduralThumbUrls[meta.id] || '';
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => setSelectedSurfaceId(meta.id)}
                  className={`flex items-start gap-3 border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-slate-800 bg-[#0B1117] hover:border-slate-600'
                  }`}
                >
                  <div
                    className="h-14 w-14 shrink-0 border border-slate-700 bg-cover bg-center"
                    style={{
                      backgroundImage: thumbUrl ? `url("${thumbUrl}")` : undefined,
                      backgroundColor: meta.defaultColorHex,
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-white">{meta.label}</span>
                      <span
                        className={`shrink-0 px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                          isCustom
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {isCustom ? 'Ảnh riêng' : 'Mặc định'}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">{meta.description}</p>
                    <div className="mt-1.5 flex items-center gap-2 font-mono text-[10px] text-slate-500">
                      <span>Lặp {slot.tileRepeat.toFixed(1)} ô</span>
                      <span>•</span>
                      <span>Nhám {slot.roughness.toFixed(2)}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Live Inspector & Uploader */}
        <section className="space-y-5 border border-slate-800 bg-[#111822] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-amber-400">
                Đang chỉnh bề mặt
              </div>
              <h3 className="mt-0.5 text-lg font-bold text-white">{selectedMeta.label}</h3>
              <p className="mt-1 text-xs text-slate-400">{selectedMeta.description}</p>
            </div>
            <button
              type="button"
              onClick={handleResetSlot}
              className="flex items-center gap-1.5 border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-500 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Về mặc định
            </button>
          </div>

          {/* Live Seamless Preview Box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                Xem trước ghép liền mạch (Seamless Preview)
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewMode('tiled')}
                  className={`flex items-center gap-1 border px-2 py-1 text-[11px] ${
                    previewMode === 'tiled'
                      ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                      : 'border-slate-700 bg-[#0B1117] text-slate-400'
                  }`}
                >
                  <Grid3X3 className="h-3 w-3" />
                  Ghép lặp
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('single')}
                  className={`flex items-center gap-1 border px-2 py-1 text-[11px] ${
                    previewMode === 'single'
                      ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                      : 'border-slate-700 bg-[#0B1117] text-slate-400'
                  }`}
                >
                  <Square className="h-3 w-3" />
                  Ảnh gốc 1×1
                </button>
              </div>
            </div>

            <div className="relative h-56 w-full overflow-hidden border border-slate-700 bg-[#0B1117]">
              <div
                className="h-full w-full"
                style={{
                  backgroundImage: previewUrl ? `url("${previewUrl}")` : undefined,
                  backgroundRepeat: previewMode === 'tiled' ? 'repeat' : 'no-repeat',
                  backgroundSize:
                    previewMode === 'tiled' ? `${previewTilePx}px ${previewTilePx}px` : 'contain',
                  backgroundPosition: 'center',
                }}
              />
              {selectedSlot.tintColor.toLowerCase() !== '#ffffff' && (
                <div
                  className="pointer-events-none absolute inset-0 mix-blend-multiply"
                  style={{ backgroundColor: selectedSlot.tintColor }}
                />
              )}
              <div className="pointer-events-none absolute bottom-2 left-2 bg-black/75 px-2 py-1 font-mono text-[10px] text-slate-200">
                {selectedSlot.enabled && selectedSlot.imageUrl
                  ? `Ảnh riêng: ${selectedSlot.assetName || 'Tuỳ chỉnh'}`
                  : 'Đang hiển thị chất liệu mặc định nâng cao'}
              </div>
            </div>
          </div>

          {/* Upload & Auto-Compress Controls */}
          <div className="space-y-3 border border-slate-800 bg-[#0B1117] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">Tải ảnh mới từ máy tính</span>
              <select
                value={resizePreset}
                onChange={(e) => setResizePreset(e.target.value as ResizePreset)}
                className="border border-slate-700 bg-[#111822] px-2 py-1 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
              >
                <option value="512">Tự nén 512×512 WebP (Nhẹ, mượt 60 FPS)</option>
                <option value="1024">Tự nén 1024×1024 WebP (Sắc nét HD)</option>
                <option value="original">Giữ nguyên kích thước gốc (&le; 4 MB)</option>
              </select>
            </div>
            <p className="text-[11px] text-slate-400">
              Mẹo: Nên dùng ảnh vuông liền mạch (seamless texture) từ Polyhaven, AmbientCG hoặc ảnh
              AI tạo bề mặt để ghép vào bản đồ không bị lộ mép.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileSelected}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
              >
                <ImagePlus className="h-4 w-4" />
                {uploading ? 'Đang tối ưu & tải lên...' : 'Chọn ảnh JPG / PNG / WebP'}
              </button>

              {selectedSlot.imageUrl && (
                <label className="flex cursor-pointer items-center gap-2 border border-slate-700 bg-[#111822] px-3 py-2 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={selectedSlot.enabled}
                    onChange={(e) =>
                      updateSurfaceSlot(selectedSurfaceId, { enabled: e.target.checked })
                    }
                    className="h-3.5 w-3.5 accent-amber-400"
                  />
                  Bật ảnh riêng này
                </label>
              )}
            </div>
          </div>

          {/* Material & Tiling Sliders */}
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">
                  Độ phủ 1 ảnh (số ô đất cho 1 lần lặp)
                </span>
                <span className="font-mono text-amber-300">
                  {selectedSlot.tileRepeat.toFixed(1)} ô
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={10}
                step={0.1}
                value={selectedSlot.tileRepeat}
                onChange={(e) =>
                  updateSurfaceSlot(selectedSurfaceId, { tileRepeat: Number(e.target.value) })
                }
                className="mt-1.5 w-full accent-amber-400"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>0.5 ô (chi tiết nhỏ)</span>
                <span>10 ô (phóng to, ít lặp)</span>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">Độ nhám (Roughness)</span>
                  <span className="font-mono text-slate-300">
                    {selectedSlot.roughness.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.08}
                  max={1}
                  step={0.02}
                  value={selectedSlot.roughness}
                  onChange={(e) =>
                    updateSurfaceSlot(selectedSurfaceId, { roughness: Number(e.target.value) })
                  }
                  className="mt-1.5 w-full accent-amber-400"
                />
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>Bóng (băng/nước)</span>
                  <span>Lì (cỏ/đất)</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">Độ kim loại (Metalness)</span>
                  <span className="font-mono text-slate-300">
                    {selectedSlot.metalness.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.9}
                  step={0.02}
                  value={selectedSlot.metalness}
                  onChange={(e) =>
                    updateSurfaceSlot(selectedSurfaceId, { metalness: Number(e.target.value) })
                  }
                  className="mt-1.5 w-full accent-amber-400"
                />
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>0.00 (tự nhiên)</span>
                  <span>0.90 (thép)</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
              <div>
                <div className="text-xs font-medium text-slate-200">Phủ tông màu (Tint)</div>
                <div className="text-[11px] text-slate-500">
                  Để #FFFFFF nếu muốn giữ nguyên màu gốc của ảnh.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={selectedSlot.tintColor}
                  onChange={(e) =>
                    updateSurfaceSlot(selectedSurfaceId, { tintColor: e.target.value })
                  }
                  className="h-8 w-10 cursor-pointer border border-slate-700 bg-transparent"
                />
                <span className="font-mono text-xs uppercase text-slate-300">
                  {selectedSlot.tintColor}
                </span>
                {selectedSlot.tintColor.toLowerCase() !== '#ffffff' && (
                  <button
                    type="button"
                    onClick={() => updateSurfaceSlot(selectedSurfaceId, { tintColor: '#ffffff' })}
                    className="border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-slate-500 hover:text-white"
                  >
                    Đặt lại trắng
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Uploaded Texture Asset Library */}
      <section className="border border-slate-800 bg-[#111822] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Kho Ảnh Bề Mặt Đã Lưu ({textures.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Chọn bất kỳ ảnh nào đã tải lên để gắn nhanh cho 1 trong 16 bề mặt, đổi tên hoặc xoá.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingTextures}
            onClick={() => void loadTextures()}
            className="flex items-center gap-1.5 border border-slate-700 bg-[#0B1117] px-3 py-1.5 text-xs text-slate-300 hover:border-slate-500 hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingTextures ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
        </div>

        {textures.length === 0 ? (
          <div className="mt-4 border border-dashed border-slate-800 bg-[#0B1117] px-4 py-8 text-center text-xs text-slate-400">
            Chưa có ảnh bề mặt nào được tải lên. Hãy chọn một bề mặt ở trên rồi nhấn{' '}
            <span className="text-amber-300">Chọn ảnh JPG / PNG / WebP</span>.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {textures.map((asset) => {
              const targetSlotId = assignTargets[asset.id] ?? selectedSurfaceId;
              const isRenaming = renamingId === asset.id;
              const usedBy = TERRAIN_SURFACE_CATALOG.filter((m) => {
                const s = draft.terrainTextures?.slots?.[m.id];
                return s && s.enabled && s.imageUrl === asset.url;
              });

              return (
                <div
                  key={asset.id}
                  className="flex flex-col justify-between gap-3 border border-slate-800 bg-[#0B1117] p-3"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="h-16 w-16 shrink-0 border border-slate-700 bg-cover bg-center"
                      style={{ backgroundImage: `url("${asset.url}")` }}
                    />
                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            maxLength={80}
                            value={renameText}
                            onChange={(e) => setRenameText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleConfirmRename(asset.id);
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            className="w-full border border-amber-400 bg-[#111822] px-2 py-1 text-xs text-white focus:outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            disabled={savingRename}
                            onClick={() => void handleConfirmRename(asset.id)}
                            className="border border-emerald-500/60 bg-emerald-500/20 p-1 text-emerald-300"
                            title="Lưu tên"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="border border-slate-700 p-1 text-slate-400"
                            title="Huỷ"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-1">
                          <div className="truncate text-xs font-semibold text-white" title={asset.name}>
                            {asset.name}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartRename(asset)}
                              className="p-1 text-slate-400 hover:text-amber-300"
                              title="Đổi tên"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteTexture(asset)}
                              className="p-1 text-slate-400 hover:text-rose-400"
                              title="Xoá ảnh"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                      <div className="mt-1 font-mono text-[10px] text-slate-400">
                        {formatBytes(asset.byteSize)} • {asset.mimeType.replace('image/', '').toUpperCase()}
                      </div>
                      {usedBy.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {usedBy.map((u) => (
                            <span
                              key={u.id}
                              className="bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300"
                            >
                              {u.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Quick assign row */}
                  <div className="flex items-center gap-2 border-t border-slate-800/80 pt-2.5">
                    <select
                      value={targetSlotId}
                      onChange={(e) =>
                        setAssignTargets((prev) => ({
                          ...prev,
                          [asset.id]: e.target.value as TerrainSurfaceId,
                        }))
                      }
                      className="min-w-0 flex-1 border border-slate-700 bg-[#111822] px-2 py-1 text-[11px] text-slate-200 focus:border-amber-400 focus:outline-none"
                    >
                      {TERRAIN_SURFACE_CATALOG.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleAssignLibraryTexture(asset, targetSlotId)}
                      className="shrink-0 border border-amber-400/60 bg-amber-400/15 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-400/25"
                    >
                      Gắn ngay
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
