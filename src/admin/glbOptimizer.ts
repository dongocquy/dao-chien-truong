import { Document, Primitive, Texture, WebIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, quantize, resample, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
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
  trianglesBefore: number;
  trianglesAfter: number;
  meshoptApplied: boolean;
  maxTextureSizeUsed: number | null;
  skippedReason?: string;
}

interface CompressionProfile {
  maxSize: number;
  colorQuality: number;
  normalQuality: number;
  targetTriangles: number;
  simplifyError: number;
}

export function resolveCompressionProfile(
  preset: GlbCompressionPreset,
  category?: ModelSlotCategory
): CompressionProfile | null {
  if (preset === 'original') return null;

  if (preset === 'mobile_512') {
    const targetTriangles =
      category === 'prop' ? 5000 : category === 'enemy' ? 8000 : 12000;
    return {
      maxSize: 512,
      colorQuality: 0.76,
      normalQuality: 0.86,
      targetTriangles,
      simplifyError: 0.025,
    };
  }

  if (preset === 'balanced_1024') {
    const targetTriangles =
      category === 'prop' ? 12000 : category === 'enemy' ? 18000 : 28000;
    return {
      maxSize: 1024,
      colorQuality: 0.82,
      normalQuality: 0.9,
      targetTriangles,
      simplifyError: 0.015,
    };
  }

  if (preset === 'high_2048') {
    const targetTriangles =
      category === 'prop' ? 22000 : category === 'enemy' ? 35000 : 55000;
    return {
      maxSize: 2048,
      colorQuality: 0.86,
      normalQuality: 0.92,
      targetTriangles,
      simplifyError: 0.008,
    };
  }

  // 'auto': smart resolution & polygon budget per 3D category
  if (category === 'prop') {
    return {
      maxSize: 512,
      colorQuality: 0.78,
      normalQuality: 0.88,
      targetTriangles: 9000,
      simplifyError: 0.02,
    };
  }
  if (category === 'enemy') {
    return {
      maxSize: 768,
      colorQuality: 0.8,
      normalQuality: 0.89,
      targetTriangles: 14000,
      simplifyError: 0.018,
    };
  }
  // character & npc get crisp 1024px textures & smooth rigged silhouette
  return {
    maxSize: 1024,
    colorQuality: 0.83,
    normalQuality: 0.91,
    targetTriangles: 22000,
    simplifyError: 0.015,
  };
}

let cachedWebIoPromise: Promise<WebIO> | null = null;

async function getReadyWebIO(): Promise<WebIO> {
  if (!cachedWebIoPromise) {
    cachedWebIoPromise = (async () => {
      await Promise.all([
        MeshoptDecoder.ready,
        MeshoptEncoder.ready,
        MeshoptSimplifier.ready,
      ]);
      return new WebIO()
        .registerExtensions(ALL_EXTENSIONS)
        .registerDependencies({
          'meshopt.decoder': MeshoptDecoder,
          'meshopt.encoder': MeshoptEncoder,
        });
    })();
  }
  return cachedWebIoPromise;
}

function countDocumentTriangles(doc: Document): number {
  let total = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      // 4 = TRIANGLES, 5 = TRIANGLE_STRIP, 6 = TRIANGLE_FAN
      const mode = prim.getMode();
      if (mode !== Primitive.Mode.TRIANGLES && mode !== Primitive.Mode.TRIANGLE_STRIP && mode !== Primitive.Mode.TRIANGLE_FAN) {
        continue;
      }
      const indices = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      const count = indices ? indices.getCount() : pos ? pos.getCount() : 0;
      if (mode === Primitive.Mode.TRIANGLES) {
        total += Math.floor(count / 3);
      } else if (count >= 3) {
        total += count - 2;
      }
    }
  }
  return total;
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
  const stride = w * h > 512 * 512 ? 16 : 4;
  for (let i = 3; i < data.length; i += stride) {
    if (data[i] < 245) return true;
  }
  return false;
}

type TextureRole = 'alpha_color' | 'normal' | 'pbr_data' | 'opaque_color';

function classifyDocumentTextures(doc: Document): Map<Texture, TextureRole> {
  const roles = new Map<Texture, TextureRole>();
  for (const mat of doc.getRoot().listMaterials()) {
    const alphaMode = mat.getAlphaMode();
    const baseTex = mat.getBaseColorTexture();
    if (baseTex) {
      if (alphaMode === 'BLEND' || alphaMode === 'MASK') {
        roles.set(baseTex, 'alpha_color');
      } else if (!roles.has(baseTex)) {
        roles.set(baseTex, 'opaque_color');
      }
    }
    const normalTex = mat.getNormalTexture();
    if (normalTex && roles.get(normalTex) !== 'alpha_color') {
      roles.set(normalTex, 'normal');
    }
    const mrTex = mat.getMetallicRoughnessTexture();
    if (mrTex && roles.get(mrTex) !== 'alpha_color') {
      roles.set(mrTex, 'pbr_data');
    }
    const occTex = mat.getOcclusionTexture();
    if (occTex && roles.get(occTex) !== 'alpha_color') {
      roles.set(occTex, 'pbr_data');
    }
  }
  return roles;
}

async function compressSingleTexture(
  rawBytes: Uint8Array,
  originalMime: string,
  role: TextureRole,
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

    // Skip already-compact JPEG images that don't need downscaling
    if (scale === 1 && mime === 'image/jpeg' && rawBytes.byteLength <= 32 * 1024) {
      return { bytes: rawBytes, mimeType: mime, changed: false };
    }

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d', { willReadFrequently: role === 'alpha_color' });
    if (!ctx) {
      return { bytes: rawBytes, mimeType: mime, changed: false };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Only materials explicitly using alphaMode BLEND or MASK actually need an alpha channel.
    // Tripo3D opaque models often ship RGBA PNGs with transparent UV gutters — filling a clean
    // neutral backdrop lets us convert them safely to compact JPEG (cutting 10–25 MB PNGs down to ~150 KB).
    let keepAlpha = false;
    if (role === 'alpha_color' && mime !== 'image/jpeg') {
      ctx.clearRect(0, 0, dstW, dstH);
      ctx.drawImage(decoded.source, 0, 0, dstW, dstH);
      keepAlpha = hasMeaningfulAlpha(ctx, dstW, dstH);
    }

    if (!keepAlpha) {
      ctx.fillStyle =
        role === 'normal' ? '#8080ff' : role === 'pbr_data' ? '#ffffff' : '#1e242c';
      ctx.fillRect(0, 0, dstW, dstH);
      ctx.drawImage(decoded.source, 0, 0, dstW, dstH);
    }

    const targetMime = keepAlpha ? 'image/png' : 'image/jpeg';
    const encoded = await canvasToBytes(canvas, targetMime, keepAlpha ? undefined : quality);

    if (!encoded || encoded.byteLength >= rawBytes.byteLength * 0.97) {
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

/**
 * Full browser-side GLB optimizer:
 * 1. Downscales & converts PBR textures (fixes Tripo3D RGBA PNG gutter bloat -> JPEG)
 * 2. Deduplicates & prunes unused resources + resamples redundant animation keyframes
 * 3. Welds & simplifies ultra-high-poly meshes (e.g. 500k tris -> 14k–22k tris via MeshoptSimplifier WASM)
 * 4. Applies KHR_mesh_quantization + EXT_meshopt_compression (70–95% total size reduction)
 * Preserves skeletons, rigs, UVs, and all animation clips.
 */
export async function optimizeGlbArrayBuffer(
  arrayBuffer: ArrayBuffer,
  fileName: string,
  options: GlbOptimizeOptions
): Promise<GlbOptimizeResult> {
  const originalBytes = arrayBuffer.byteLength;
  const makeOriginalFile = () => {
    const copy = new Uint8Array(originalBytes);
    copy.set(new Uint8Array(arrayBuffer));
    return new File([copy], fileName, {
      type: 'model/gltf-binary',
      lastModified: Date.now(),
    });
  };

  const profile = resolveCompressionProfile(options.preset, options.category);
  if (!profile) {
    return {
      file: makeOriginalFile(),
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPct: 0,
      texturesTotal: 0,
      texturesOptimized: 0,
      trianglesBefore: 0,
      trianglesAfter: 0,
      meshoptApplied: false,
      maxTextureSizeUsed: null,
      skippedReason: 'Giữ nguyên file gốc',
    };
  }

  options.onStage?.('Đang nạp bộ nén 3D (Meshopt WASM)...');
  const io = await getReadyWebIO();

  options.onStage?.('Đang đọc cấu trúc lưới & texture GLB...');
  let doc: Document;
  try {
    doc = await io.readBinary(new Uint8Array(arrayBuffer));
  } catch {
    return {
      file: makeOriginalFile(),
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPct: 0,
      texturesTotal: 0,
      texturesOptimized: 0,
      trianglesBefore: 0,
      trianglesAfter: 0,
      meshoptApplied: false,
      maxTextureSizeUsed: profile.maxSize,
      skippedReason: 'Không đọc được định dạng GLB này',
    };
  }

  const trianglesBefore = countDocumentTriangles(doc);
  const textures = doc.getRoot().listTextures();
  const textureRoles = classifyDocumentTextures(doc);
  let texturesOptimized = 0;

  // Stage 1: Texture downscaling & smart JPEG/PNG encoding
  for (let i = 0; i < textures.length; i++) {
    const tex = textures[i];
    const raw = tex.getImage();
    if (!raw || raw.byteLength === 0) continue;

    options.onStage?.(
      `Đang nén texture ${i + 1}/${textures.length} (${profile.maxSize}px)...`
    );

    const role = textureRoles.get(tex) ?? 'opaque_color';
    const quality = role === 'normal' || role === 'pbr_data' ? profile.normalQuality : profile.colorQuality;
    const compressed = await compressSingleTexture(
      raw,
      tex.getMimeType(),
      role,
      profile.maxSize,
      quality
    );
    if (compressed.changed) {
      tex.setImage(compressed.bytes);
      tex.setMimeType(compressed.mimeType);
      texturesOptimized += 1;
    }
  }

  // Stage 2: Clean duplicates, unused buffers, and dense redundant animation keyframes
  options.onStage?.('Đang dọn dữ liệu thừa & tối ưu hoạt ảnh...');
  try {
    await doc.transform(dedup(), prune(), resample());
  } catch {
    // Continue even if optional cleanup step encounters unusual node data
  }

  // Stage 3: Weld & Simplify ultra-high-poly Tripo meshes while keeping rigs & UVs
  if (trianglesBefore > profile.targetTriangles) {
    const ratio = Math.max(0.03, Math.min(0.95, profile.targetTriangles / trianglesBefore));
    options.onStage?.(
      `Đang giảm đa giác (${trianglesBefore.toLocaleString('en-US')} → ~${profile.targetTriangles.toLocaleString('en-US')} mặt)...`
    );
    try {
      await doc.transform(
        weld(),
        simplify({
          simplifier: MeshoptSimplifier,
          ratio,
          error: profile.simplifyError,
          lockBorder: false,
        }),
        prune()
      );
    } catch {
      // If weld/simplify fails on an exotic non-manifold mesh, keep geometry and still apply meshopt
    }
  }

  const trianglesAfter = countDocumentTriangles(doc);

  // Stage 4: Quantize + EXT_meshopt_compression (cuts vertex & animation buffers by 70–85%)
  let meshoptApplied = false;
  options.onStage?.('Đang nén lưới 3D & xương (Meshopt)...');
  try {
    await doc.transform(
      meshopt({
        encoder: MeshoptEncoder,
        level: 'medium',
      })
    );
    meshoptApplied = true;
  } catch {
    try {
      await doc.transform(quantize());
    } catch {
      // Fallback gracefully if quantization is not applicable
    }
  }

  // Stage 5: Write final GLB binary
  options.onStage?.('Đang đóng gói file GLB nhẹ...');
  const rebuiltBytes = await io.writeBinary(doc);

  if (rebuiltBytes.byteLength >= originalBytes * 0.99) {
    return {
      file: makeOriginalFile(),
      originalBytes,
      optimizedBytes: originalBytes,
      savedBytes: 0,
      savedPct: 0,
      texturesTotal: textures.length,
      texturesOptimized,
      trianglesBefore,
      trianglesAfter,
      meshoptApplied,
      maxTextureSizeUsed: profile.maxSize,
      skippedReason: 'File gốc đã gọn nhất ở mức nén này',
    };
  }

  const safeOut = new Uint8Array(rebuiltBytes.byteLength);
  safeOut.set(rebuiltBytes);
  const optimizedFile = new File([safeOut], fileName, {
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
    texturesTotal: textures.length,
    texturesOptimized,
    trianglesBefore,
    trianglesAfter,
    meshoptApplied,
    maxTextureSizeUsed: profile.maxSize,
  };
}

export async function optimizeGlbFile(
  file: File,
  options: GlbOptimizeOptions
): Promise<GlbOptimizeResult> {
  const arrayBuffer = await file.arrayBuffer();
  return optimizeGlbArrayBuffer(arrayBuffer, file.name, options);
}
