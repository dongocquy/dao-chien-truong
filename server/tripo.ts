import { MAX_MODEL_BYTES } from './db';

const TRIPO_BASE_URL = 'https://openapi.tripo3d.ai/v3';
const MAX_GLB_BYTES = MAX_MODEL_BYTES;

const ALLOWED_DOWNLOAD_HOST_SUFFIXES = [
  'tripo3d.ai',
  'tripo3d.com',
  'amazonaws.com',
  'cloudfront.net',
  'aliyuncs.com',
  'r2.cloudflarestorage.com',
];

export interface TripoTaskSummary {
  taskId: string;
  status: 'queued' | 'running' | 'success' | 'failed';
  progress: number;
  type: string;
  hasModel: boolean;
  error?: string;
}

export function isValidGlbBinary(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12 || bytes.byteLength > MAX_GLB_BYTES) return false;
  // GLB magic bytes: ASCII "glTF" (0x67, 0x6C, 0x54, 0x46)
  return (
    bytes[0] === 0x67 &&
    bytes[1] === 0x6c &&
    bytes[2] === 0x54 &&
    bytes[3] === 0x46
  );
}

export function isValidTaskId(taskId: string): boolean {
  return /^[a-zA-Z0-9_-]{6,96}$/.test(taskId);
}

function isAllowedTripoDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    // Reject IP literals and localhost/private addresses
    if (
      host === 'localhost' ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
      host.includes(':')
    ) {
      return false;
    }
    return ALLOWED_DOWNLOAD_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`)
    );
  } catch {
    return false;
  }
}

function extractModelUrlFromOutput(output: Record<string, unknown> | undefined): string | null {
  if (!output) return null;
  const candidates = [
    output.model_url,
    output.pbr_model,
    output.model,
    output.base_model,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.startsWith('https://')) {
      return candidate;
    }
    if (candidate && typeof candidate === 'object') {
      const url = (candidate as Record<string, unknown>).url;
      if (typeof url === 'string' && url.startsWith('https://')) {
        return url;
      }
    }
  }
  return null;
}

async function tripoRequest<T>(
  apiKey: string,
  path: string,
  init: RequestInit
): Promise<T> {
  const res = await fetch(`${TRIPO_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init.headers ?? {}),
    },
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // Non-JSON response
  }

  if (!res.ok) {
    const msg =
      typeof json.message === 'string'
        ? json.message
        : typeof json.error === 'string'
        ? json.error
        : `Tripo API trả về mã lỗi ${res.status}`;
    throw new Error(msg);
  }

  const data = (json.data ?? json) as T;
  return data;
}

export async function tripoTextToModel(
  apiKey: string,
  prompt: string,
  modelVersion = 'v3.1-20260211'
): Promise<{ taskId: string }> {
  const data = await tripoRequest<{ task_id?: string; id?: string }>(
    apiKey,
    '/generation/text-to-model',
    {
      method: 'POST',
      body: JSON.stringify({
        prompt: prompt.trim().slice(0, 600),
        model: modelVersion,
      }),
    }
  );
  const taskId = data.task_id ?? data.id;
  if (!taskId) {
    throw new Error('Tripo API không trả về task_id.');
  }
  return { taskId };
}

export async function tripoRigModel(
  apiKey: string,
  inputTaskId: string,
  rigType: 'biped' | 'quadruped' = 'biped'
): Promise<{ taskId: string }> {
  const data = await tripoRequest<{ task_id?: string; id?: string }>(
    apiKey,
    '/animations/rig',
    {
      method: 'POST',
      body: JSON.stringify({
        input: inputTaskId,
        model: 'v3.0-20260909',
        rig_type: rigType,
        spec: 'mixamo',
      }),
    }
  );
  const taskId = data.task_id ?? data.id;
  if (!taskId) {
    throw new Error('Tripo API không trả về task_id cho bước Auto-Rig.');
  }
  return { taskId };
}

export const TRIPO_ANIMATION_PRESETS = [
  'preset:idle',
  'preset:walk',
  'preset:run',
  'preset:jump',
  'preset:slash',
  'preset:shoot',
] as const;

export async function tripoRetargetAnimations(
  apiKey: string,
  rigTaskId: string,
  presets: string[]
): Promise<{ taskId: string }> {
  const clean = presets.filter((p) =>
    (TRIPO_ANIMATION_PRESETS as readonly string[]).includes(p)
  );
  const selected = clean.length > 0 ? clean : ['preset:idle', 'preset:walk', 'preset:run'];
  const payload: Record<string, unknown> = {
    input: rigTaskId,
    out_format: 'glb',
  };
  if (selected.length === 1) {
    payload.animation = selected[0];
  } else {
    payload.animations = selected;
  }

  const data = await tripoRequest<{ task_id?: string; id?: string }>(
    apiKey,
    '/animations/retarget',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  const taskId = data.task_id ?? data.id;
  if (!taskId) {
    throw new Error('Tripo API không trả về task_id cho bước gán hành động.');
  }
  return { taskId };
}

export async function tripoGetTaskStatus(
  apiKey: string,
  taskId: string
): Promise<{ summary: TripoTaskSummary; modelUrl: string | null }> {
  const data = await tripoRequest<Record<string, unknown>>(
    apiKey,
    `/tasks/${encodeURIComponent(taskId)}`,
    { method: 'GET' }
  );

  const rawStatus = String(data.status ?? 'queued').toLowerCase();
  const status: TripoTaskSummary['status'] =
    rawStatus === 'success' || rawStatus === 'completed'
      ? 'success'
      : rawStatus === 'failed' || rawStatus === 'cancelled' || rawStatus === 'banned'
      ? 'failed'
      : rawStatus === 'running' || rawStatus === 'processing'
      ? 'running'
      : 'queued';

  const progress = Math.max(
    0,
    Math.min(100, Math.round(Number(data.progress ?? (status === 'success' ? 100 : 0))))
  );
  const output = (data.output ?? data.result) as Record<string, unknown> | undefined;
  const modelUrl = extractModelUrlFromOutput(output);

  return {
    summary: {
      taskId,
      status,
      progress,
      type: String(data.type ?? 'model'),
      hasModel: Boolean(modelUrl),
      error: typeof data.message === 'string' && status === 'failed' ? data.message : undefined,
    },
    modelUrl,
  };
}

export async function downloadTripoTaskGlb(
  apiKey: string,
  taskId: string
): Promise<Uint8Array> {
  const { summary, modelUrl } = await tripoGetTaskStatus(apiKey, taskId);
  if (summary.status !== 'success' || !modelUrl) {
    throw new Error('Tác vụ Tripo chưa hoàn tất hoặc chưa có file GLB để tải.');
  }
  if (!isAllowedTripoDownloadUrl(modelUrl)) {
    throw new Error('Liên kết tải mô hình từ Tripo không nằm trong danh sách tên miền hợp lệ.');
  }

  const res = await fetch(modelUrl, { method: 'GET', redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`Không thể tải file GLB từ Tripo (HTTP ${res.status}).`);
  }
  const finalUrl = res.url || modelUrl;
  if (!isAllowedTripoDownloadUrl(finalUrl)) {
    throw new Error('Đích chuyển hướng tải GLB không hợp lệ.');
  }

  const contentLength = Number(res.headers.get('content-length') ?? 0);
  if (contentLength > MAX_GLB_BYTES) {
    throw new Error(`File GLB vượt quá giới hạn tối đa ${Math.round(MAX_GLB_BYTES / (1024 * 1024))} MB.`);
  }

  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength > MAX_GLB_BYTES) {
    throw new Error(`File GLB vượt quá giới hạn tối đa ${Math.round(MAX_GLB_BYTES / (1024 * 1024))} MB.`);
  }
  if (!isValidGlbBinary(bytes)) {
    throw new Error('Dữ liệu tải về không phải file nhị phân GLB hợp lệ.');
  }
  return bytes;
}
