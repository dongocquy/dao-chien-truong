import { ModelSlotCategory } from '../../shared/modelSlots';

export type GlbCompressionPreset = 'auto' | 'mobile_512' | 'balanced_1024' | 'high_2048' | 'original';

export interface GlbOptimizeOptions {
  preset: GlbCompressionPreset;
  category?: ModelSlotCategory;
  onStage?: (label: string) => void;
}

export interface GlbOptimizeResult {
  file: File;
  originalBytes: number;
  optimizedBytes: number;
  savedBytes: number;
  savedPct: number;
  texturesTotal: number;
  texturesOptimized: number;
  maxTextureSizeUsed: number | null;
  skippedReason?: string;
}

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'

interface GltfBufferView {
  buffer?: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
  target?: number;
}

interface GltfImage {
  bufferView?: number;
  mimeType?: string;
  uri?: string;
  name?: string;
}

interface GltfTexture {
  source?: number;
  sampler?: number;
  extensions?: Record<string, { source?: number } | undefined>;
}

interface GltfMaterial {
  normalTexture?: { index?: number };
  pbrMetallicRoughness?: {
    baseColorTexture?: { index?: number };
    metallicRoughnessTexture?: { index?: number };
  };
}

interface GltfJson {
  asset?: { version?: string };
  buffers?: Array<{ byteLength: number; uri?: string }>;
  bufferViews?: GltfBufferView[];
  accessors?: Array<{
    bufferView?: number;
    sparse?: {
      indices?: { bufferView?: number };
      values?: { bufferView?: number };
    };
  }>;
  images?: GltfImage[];
  textures?: GltfTexture[];
  materials?: GltfMaterial[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  [key: string]: unknown;
}

export interface ParsedGlb {
  json: GltfJson;
  bin: Uint8Array;
}

export function resolveMaxTextureSize(
  preset: GlbCompressionPreset,
  category?: ModelSlotCategory
): { maxSize: number; colorQuality: number; normalQuality: number } | null {
  if (preset === 'original') return null;
  if (preset === 'mobile_512') {
    return { maxSize: 512, colorQuality: 0.78, normalQuality: 0.88 };
  }
  if (preset === 'balanced_1024') {
    return { maxSize: 1024, colorQuality: 0.84, normalQuality: 0.91 };
  }
  if (preset === 'high_2048') {
    return { maxSize: 2048, colorQuality: 0.88, normalQuality: 0.93 };
  }
  // 'auto': smart resolution per 3D category
  if (category === 'prop') {
    return { maxSize: 512, colorQuality: 0.8, normalQuality: 0.88 };
  }
  if (category === 'enemy') {
    return { maxSize: 768, colorQuality: 0.82, normalQuality: 0.9 };
  }
  // character & npc get crisp 1024px textures
  return { maxSize: 1024, colorQuality: 0.85, normalQuality: 0.92 };
}

export function parseGlbBinary(buffer: ArrayBuffer): ParsedGlb | null {
  if (buffer.byteLength < 20) return null;
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const totalLen = view.getUint32(8, true);

  if (magic !== GLB_MAGIC || version !== 2 || totalLen > buffer.byteLength) {
    return null;
  }

  let offset = 12;
  let jsonText: string | null = null;
  let binChunk: Uint8Array | null = null;

  while (offset + 8 <= totalLen) {
    const chunkLen = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const chunkDataStart = offset + 8;
    const chunkDataEnd = chunkDataStart + chunkLen;
    if (chunkDataEnd > totalLen) break;

    if (chunkType === CHUNK_JSON && jsonText === null) {
      const bytes = new Uint8Array(buffer, chunkDataStart, chunkLen);
      jsonText = new TextDecoder('utf-8').decode(bytes);
    } else if (chunkType === CHUNK_BIN && binChunk === null) {
      binChunk = new Uint8Array(buffer, chunkDataStart, chunkLen);
    }
    offset = chunkDataEnd;
  }

  if (!jsonText) return null;
  const json = JSON.parse(jsonText) as GltfJson;
  return {
    json,
    bin: binChunk ?? new Uint8Array(0),
  };
}

export function buildGlbBinary(json: GltfJson, binBytes: Uint8Array): Uint8Array {
  const jsonRaw = new TextEncoder().encode(JSON.stringify(json));
  const jsonPad = (4 - (jsonRaw.byteLength % 4)) % 4;
  const jsonChunkLen = jsonRaw.byteLength + jsonPad;

  const hasBin = binBytes.byteLength > 0;
  const binPad = hasBin ? (4 - (binBytes.byteLength % 4)) % 4 : 0;
  const binChunkLen = hasBin ? binBytes.byteLength + binPad : 0;

  const totalLen = 12 + 8 + jsonChunkLen + (hasBin ? 8 + binChunkLen : 0);
  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);

  // Header
  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLen, true);

  // JSON chunk
  let pos = 12;
  view.setUint32(pos, jsonChunkLen, true);
  view.setUint32(pos + 4, CHUNK_JSON, true);
  pos += 8;
  out.set(jsonRaw, pos);
  for (let i = 0; i < jsonPad; i++) {
    out[pos + jsonRaw.byteLength + i] = 0x20; // ASCII space padding per glTF 2.0 spec
  }
  pos += jsonChunkLen;

  // BIN chunk
  if (hasBin) {
    view.setUint32(pos, binChunkLen, true);
    view.setUint32(pos + 4, CHUNK_BIN, true);
    pos += 8;
    out.set(binBytes, pos);
    // Remaining binPad bytes are already 0x00
  }

  return out;
}

function sniffImageMime(bytes: Uint8Array, fallback?: string): string {
  if (bytes.byteLength >= 4) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return 'image/png';
    }
    if (bytes[0] === 0xff && bytes[1] === 0xd8) {
      return 'image/jpeg';
    }
    if (
      bytes.byteLength >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
  }
  return fallback || 'image/png';
}

function canvasToBytes(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        const ab = await blob.arrayBuffer();
        resolve(new Uint8Array(ab));
      },
      mime,
      quality
    );
  });
}

async function decodeImageToDrawable(
  bytes: Uint8Array,
  mime: string
): Promise<{ source: ImageBitmap | HTMLImageElement; width: number; height: number; cleanup: () => void }> {
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  const blob = new Blob([safeCopy], { type: mime });
  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(blob);
    return {
      source: bmp,
      width: bmp.width,
      height: bmp.height,
      cleanup: () => bmp.close(),
    };
  }
  const url = URL.createObjectURL(blob);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Image decode failed'));
    el.src = url;
  });
  return {
    source: img,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    cleanup: () => URL.revokeObjectURL(url),
  };
}

function hasMeaningfulAlpha(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  const data = ctx.getImageData(0, 0, w, h).data;
  // Sample alpha channel (step by 4 pixels = 16 bytes for fast scan on large maps)
  const stride = w * h > 512 * 512 ? 16 : 4;
  for (let i = 3; i < data.length; i += stride) {
    if (data[i] < 248) return true;
  }
  return false;
}

async function compressTextureBytes(
  rawBytes: Uint8Array,
  originalMime: string,
  maxSize: number,
  quality: number
): Promise<{ bytes: Uint8Array; mimeType: string; changed: boolean }> {
  const mime = sniffImageMime(rawBytes, originalMime);
  if (mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/webp') {
    return { bytes: rawBytes, mimeType: mime, changed: false };
  }

  let decoded: Awaited<ReturnType<typeof decodeImageToDrawable>> | null = null;
  try {
    decoded = await decodeImageToDrawable(rawBytes, mime);
    const srcW = Math.max(1, decoded.width);
    const srcH = Math.max(1, decoded.height);
    const longest = Math.max(srcW, srcH);

    const scale = longest > maxSize ? maxSize / longest : 1;
    const dstW = Math.max(4, Math.round(srcW * scale));
    const dstH = Math.max(4, Math.round(srcH * scale));

    // Skip tiny images that are already JPEG and smaller than 24KB
    if (scale === 1 && mime === 'image/jpeg' && rawBytes.byteLength <= 24 * 1024) {
      return { bytes: rawBytes, mimeType: mime, changed: false };
    }

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d', { willReadFrequently: mime !== 'image/jpeg' });
    if (!ctx) {
      return { bytes: rawBytes, mimeType: mime, changed: false };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, dstW, dstH);
    ctx.drawImage(decoded.source, 0, 0, dstW, dstH);

    // Opaque PBR maps (99% of Tripo models) -> JPEG with zero glTF extension dependencies!
    // Transparent maps (alpha cutouts / foliage) -> resized PNG.
    const needsAlpha = mime !== 'image/jpeg' && hasMeaningfulAlpha(ctx, dstW, dstH);
    const targetMime = needsAlpha ? 'image/png' : 'image/jpeg';
    const encoded = await canvasToBytes(canvas, targetMime, needsAlpha ? undefined : quality);

    if (!encoded || encoded.byteLength >= rawBytes.byteLength * 0.96) {
      return { bytes: rawBytes, mimeType: mime, changed: false };
    }

    return {
      bytes: encoded,
      mimeType: targetMime,
      changed: true,
    };
  } catch {
    return { bytes: rawBytes, mimeType: mime, changed: false };
  } finally {
    decoded?.cleanup();
  }
}

function collectNormalMapImageIndices(json: GltfJson): Set<number> {
  const normalImgSet = new Set<number>();
  const textures = json.textures ?? [];
  for (const mat of json.materials ?? []) {
    const texIdx = mat.normalTexture?.index;
    if (typeof texIdx !== 'number') continue;
    const tex = textures[texIdx];
    if (!tex) continue;
    if (typeof tex.source === 'number') {
      normalImgSet.add(tex.source);
    }
    const webpSrc = tex.extensions?.EXT_texture_webp?.source;
    if (typeof webpSrc === 'number') {
      normalImgSet.add(webpSrc);
    }
  }
  return normalImgSet;
}

/**
 * Pure browser-side GLB texture compressor.
 * Downscales & re-encodes embedded 2K/4K PNG PBR textures into compact 512px–1024px JPEG/PNG
 * while preserving 100% of meshes, skeletons, weights, and animation clips intact.
 */
export async function optimizeGlbFile(
  file: File,
  options: GlbOptimizeOptions
): Promise<GlbOptimizeResult> {
  const originalBytes = file.size;
  const profile = resolveMaxTextureSize(options.preset, options.category);

  if (!profile) {
    return {
      file,
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPct: 0,
      texturesTotal: 0,
      texturesOptimized: 0,
      maxTextureSizeUsed: null,
      skippedReason: 'Giữ nguyên file gốc',
    };
  }

  options.onStage?.('Đang phân tích cấu trúc GLB...');
  const arrayBuffer = await file.arrayBuffer();
  const parsed = parseGlbBinary(arrayBuffer);
  if (!parsed) {
    return {
      file,
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPct: 0,
      texturesTotal: 0,
      texturesOptimized: 0,
      maxTextureSizeUsed: profile.maxSize,
      skippedReason: 'File không phải GLB v2 chuẩn',
    };
  }

  const { json, bin } = parsed;
  const images = json.images ?? [];
  const bufferViews = json.bufferViews ?? [];

  if (images.length === 0 || bufferViews.length === 0 || bin.byteLength === 0) {
    return {
      file,
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPct: 0,
      texturesTotal: images.length,
      texturesOptimized: 0,
      maxTextureSizeUsed: profile.maxSize,
      skippedReason: 'Không có texture nhúng để nén',
    };
  }

  // Never modify bufferViews that are referenced by any mesh/animation accessor
  const protectedBufferViews = new Set<number>();
  for (const acc of json.accessors ?? []) {
    if (typeof acc.bufferView === 'number') protectedBufferViews.add(acc.bufferView);
    if (typeof acc.sparse?.indices?.bufferView === 'number') {
      protectedBufferViews.add(acc.sparse.indices.bufferView);
    }
    if (typeof acc.sparse?.values?.bufferView === 'number') {
      protectedBufferViews.add(acc.sparse.values.bufferView);
    }
  }

  const normalImageIndices = collectNormalMapImageIndices(json);
  const replacementByBv = new Map<number, { bytes: Uint8Array; mimeType: string }>();
  const convertedImageIndices = new Set<number>();

  let texturesOptimized = 0;

  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    const bvIdx = img.bufferView;
    if (typeof bvIdx !== 'number' || protectedBufferViews.has(bvIdx)) continue;
    const bv = bufferViews[bvIdx];
    if (!bv || (bv.buffer ?? 0) !== 0) continue;

    // If two images share the exact same bufferView, reuse already compressed result
    if (replacementByBv.has(bvIdx)) {
      const existing = replacementByBv.get(bvIdx)!;
      img.mimeType = existing.mimeType;
      convertedImageIndices.add(i);
      continue;
    }

    const start = bv.byteOffset ?? 0;
    const end = start + bv.byteLength;
    if (start < 0 || end > bin.byteLength) continue;

    options.onStage?.(`Đang nén texture ${i + 1}/${images.length} (${profile.maxSize}px)...`);

    const rawSlice = bin.subarray(start, end);
    const isNormal = normalImageIndices.has(i);
    const quality = isNormal ? profile.normalQuality : profile.colorQuality;

    const compressed = await compressTextureBytes(
      rawSlice,
      img.mimeType ?? '',
      profile.maxSize,
      quality
    );

    if (compressed.changed) {
      replacementByBv.set(bvIdx, {
        bytes: compressed.bytes,
        mimeType: compressed.mimeType,
      });
      img.mimeType = compressed.mimeType;
      convertedImageIndices.add(i);
      texturesOptimized += 1;
    }
  }

  if (texturesOptimized === 0) {
    return {
      file,
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPct: 0,
      texturesTotal: images.length,
      texturesOptimized: 0,
      maxTextureSizeUsed: profile.maxSize,
      skippedReason: 'Texture đã ở mức tối ưu',
    };
  }

  options.onStage?.('Đang đóng gói lại file GLB...');

  // Clean up EXT_texture_webp pointers on textures whose source image was converted to JPEG/PNG
  let anyWebpLeft = false;
  for (const tex of json.textures ?? []) {
    const webpExt = tex.extensions?.EXT_texture_webp;
    if (webpExt && typeof webpExt.source === 'number') {
      if (convertedImageIndices.has(webpExt.source)) {
        tex.source = webpExt.source;
        delete tex.extensions!.EXT_texture_webp;
        if (Object.keys(tex.extensions!).length === 0) {
          delete tex.extensions;
        }
      } else {
        anyWebpLeft = true;
      }
    }
  }
  if (!anyWebpLeft) {
    if (Array.isArray(json.extensionsUsed)) {
      json.extensionsUsed = json.extensionsUsed.filter((e) => e !== 'EXT_texture_webp');
      if (json.extensionsUsed.length === 0) delete json.extensionsUsed;
    }
    if (Array.isArray(json.extensionsRequired)) {
      json.extensionsRequired = json.extensionsRequired.filter((e) => e !== 'EXT_texture_webp');
      if (json.extensionsRequired.length === 0) delete json.extensionsRequired;
    }
  }

  // Rebuild BIN buffer by copying every bufferView cleanly with 4-byte alignment
  const chunks: Uint8Array[] = [];
  let newBinOffset = 0;

  for (let bvIdx = 0; bvIdx < bufferViews.length; bvIdx++) {
    const bv = bufferViews[bvIdx];
    if ((bv.buffer ?? 0) !== 0) continue;

    // Align every bufferView to 4-byte boundary per glTF 2.0 spec
    const pad = (4 - (newBinOffset % 4)) % 4;
    if (pad > 0) {
      chunks.push(new Uint8Array(pad));
      newBinOffset += pad;
    }

    const replaced = replacementByBv.get(bvIdx);
    let slice: Uint8Array;
    if (replaced) {
      slice = replaced.bytes;
    } else {
      const start = bv.byteOffset ?? 0;
      const end = Math.min(bin.byteLength, start + bv.byteLength);
      slice = bin.subarray(start, end);
    }

    bv.byteOffset = newBinOffset;
    bv.byteLength = slice.byteLength;
    chunks.push(slice);
    newBinOffset += slice.byteLength;
  }

  const mergedBin = new Uint8Array(newBinOffset);
  let writeCursor = 0;
  for (const c of chunks) {
    mergedBin.set(c, writeCursor);
    writeCursor += c.byteLength;
  }

  if (json.buffers && json.buffers[0]) {
    json.buffers[0].byteLength = mergedBin.byteLength;
  }

  const rebuiltBytes = buildGlbBinary(json, mergedBin);

  // Safety check: only adopt optimized GLB if it is genuinely smaller than original
  if (rebuiltBytes.byteLength >= originalBytes) {
    return {
      file,
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPct: 0,
      texturesTotal: images.length,
      texturesOptimized: 0,
      maxTextureSizeUsed: profile.maxSize,
      skippedReason: 'File gốc đã gọn nhất',
    };
  }

  const safeOut = new Uint8Array(rebuiltBytes.byteLength);
  safeOut.set(rebuiltBytes);
  const optimizedFile = new File([safeOut], file.name, {
    type: 'model/gltf-binary',
    lastModified: Date.now(),
  });

  const savedBytes = originalBytes - optimizedFile.size;
  const savedPct = Math.round((savedBytes / Math.max(1, originalBytes)) * 100);

  return {
    file: optimizedFile,
    originalBytes,
    optimizedBytes: optimizedFile.size,
    savedBytes,
    savedPct,
    texturesTotal: images.length,
    texturesOptimized,
    maxTextureSizeUsed: profile.maxSize,
  };
}
