import {
  AuditLogEntry,
  StoredModelAssetSummary,
  StoredTextureAssetSummary,
  SystemConfig,
  SystemConfigEnvelope,
} from '../../shared/systemConfig';

export interface AdminAuthStatus {
  hasEnvPassword: boolean;
  hasStoredPassword: boolean;
  needsSetup: boolean;
  authenticated: boolean;
  actor: string | null;
}

export interface AdminLoginResponse {
  ok: boolean;
  token: string;
  actor: string;
  expiresAt: number;
}

async function parseJsonSafe<T>(res: Response): Promise<T & { error?: string }> {
  try {
    return (await res.json()) as T & { error?: string };
  } catch {
    return {} as T & { error?: string };
  }
}

function authHeaders(token: string | null): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (token && token.trim().length > 0) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function binaryAuthHeaders(token: string | null): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/octet-stream',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (token && token.trim().length > 0) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchAdminAuthStatus(token: string | null): Promise<AdminAuthStatus> {
  const res = await fetch('/api/admin/auth/status', {
    method: 'GET',
    cache: 'no-store',
    credentials: 'include',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<AdminAuthStatus>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể kiểm tra trạng thái xác thực.');
  }
  return data;
}

export async function setupInitialAdminPassword(password: string): Promise<AdminLoginResponse> {
  const res = await fetch('/api/admin/auth/setup', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(null),
    body: JSON.stringify({ password }),
  });
  const data = await parseJsonSafe<AdminLoginResponse>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Thiết lập mật khẩu thất bại.');
  }
  return data;
}

export async function loginAdmin(password: string): Promise<AdminLoginResponse> {
  const res = await fetch('/api/admin/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(null),
    body: JSON.stringify({ password }),
  });
  const data = await parseJsonSafe<AdminLoginResponse>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Đăng nhập thất bại.');
  }
  return data;
}

export async function logoutAdmin(token: string | null): Promise<void> {
  await fetch('/api/admin/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token),
  }).catch(() => {});
}

export async function changeAdminPassword(
  token: string | null,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; token: string; expiresAt: number }> {
  const res = await fetch('/api/admin/auth/password', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token),
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await parseJsonSafe<{ ok: boolean; token: string; expiresAt: number }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể đổi mật khẩu.');
  }
  return data;
}

export async function fetchAdminConfig(token: string | null): Promise<SystemConfigEnvelope> {
  const res = await fetch('/api/admin/config', {
    method: 'GET',
    cache: 'no-store',
    credentials: 'include',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<SystemConfigEnvelope>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể tải cấu hình hệ thống.');
  }
  return data;
}

export async function saveAdminConfig(
  token: string | null,
  config: SystemConfig,
  note?: string
): Promise<SystemConfigEnvelope> {
  const res = await fetch('/api/admin/config', {
    method: 'PUT',
    credentials: 'include',
    headers: authHeaders(token),
    body: JSON.stringify({ config, note }),
  });
  const data = await parseJsonSafe<SystemConfigEnvelope>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể lưu cấu hình hệ thống.');
  }
  return data;
}

export async function resetAdminConfig(token: string | null): Promise<SystemConfigEnvelope> {
  const res = await fetch('/api/admin/config/reset', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<SystemConfigEnvelope>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể khôi phục mặc định.');
  }
  return data;
}

export async function fetchAdminAudit(token: string | null, limit = 40): Promise<AuditLogEntry[]> {
  const res = await fetch(`/api/admin/audit?limit=${encodeURIComponent(limit)}`, {
    method: 'GET',
    cache: 'no-store',
    credentials: 'include',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<{ entries: AuditLogEntry[] }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể tải lịch sử thay đổi.');
  }
  return data.entries ?? [];
}

export async function restoreAdminAudit(
  token: string | null,
  auditId: number
): Promise<SystemConfigEnvelope> {
  const res = await fetch(`/api/admin/audit/${encodeURIComponent(auditId)}/restore`, {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<SystemConfigEnvelope>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể khôi phục phiên bản này.');
  }
  return data;
}

export interface TripoTaskStatus {
  taskId: string;
  status: 'queued' | 'running' | 'success' | 'failed';
  progress: number;
  type: string;
  hasModel: boolean;
  error?: string;
}

export async function fetchModelAssets(token: string | null): Promise<StoredModelAssetSummary[]> {
  const res = await fetch('/api/admin/assets', {
    method: 'GET',
    cache: 'no-store',
    credentials: 'include',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<{ assets: StoredModelAssetSummary[] }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể tải danh sách mô hình 3D.');
  }
  return data.assets ?? [];
}

export async function uploadLocalModelAsset(
  token: string | null,
  file: File,
  customName?: string,
  onProgress?: (pct: number) => void
): Promise<StoredModelAssetSummary> {
  const MAX_CLIENT_BYTES = 80 * 1024 * 1024;
  if (file.size < 12) {
    throw new Error('File rỗng hoặc không hợp lệ.');
  }
  if (file.size > MAX_CLIENT_BYTES) {
    throw new Error('File GLB vượt quá giới hạn tối đa 80 MB. Hãy giảm độ phân giải texture khi Export từ Tripo.');
  }

  // Verify GLB "glTF" magic header client-side before starting upload
  const headerBuf = await file.slice(0, 4).arrayBuffer();
  const h = new Uint8Array(headerBuf);
  if (h[0] !== 0x67 || h[1] !== 0x6c || h[2] !== 0x54 || h[3] !== 0x46) {
    throw new Error('File không đúng định dạng nhị phân GLB (.glb chuẩn glTF 2.0). Hãy xuất dạng GLB từ Tripo Studio.');
  }

  const displayName = (customName?.trim() || file.name || 'model.glb').slice(0, 80);
  onProgress?.(1);

  // Step 1: Initialize chunked upload session
  const initRes = await fetch('/api/admin/assets/upload/init', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token),
    body: JSON.stringify({ name: displayName, byteSize: file.size }),
  });
  const initData = await parseJsonSafe<{
    assetId: string;
    chunkBytes: number;
    chunkCount: number;
  }>(initRes);
  if (!initRes.ok || !initData.assetId) {
    throw new Error(initData.error || 'Không thể khởi tạo phiên tải file .glb lên máy chủ.');
  }

  const { assetId, chunkBytes, chunkCount } = initData;
  let completed = 0;

  // Step 2: Upload 256 KB chunks with controlled concurrency (4 parallel requests)
  const uploadOneChunk = async (index: number) => {
    const start = index * chunkBytes;
    const end = Math.min(file.size, start + chunkBytes);
    const chunkBuf = await file.slice(start, end).arrayBuffer();
    const res = await fetch(
      `/api/admin/assets/upload/${encodeURIComponent(assetId)}/chunk/${index}`,
      {
        method: 'PUT',
        credentials: 'include',
        headers: binaryAuthHeaders(token),
        body: chunkBuf,
      }
    );
    const data = await parseJsonSafe<{ ok: boolean }>(res);
    if (!res.ok) {
      throw new Error(data.error || `Lỗi khi gửi phần dữ liệu ${index + 1}/${chunkCount}.`);
    }
    completed += 1;
    onProgress?.(Math.min(98, Math.round((completed / chunkCount) * 96) + 2));
  };

  try {
    // Always upload chunk 0 first so server validates GLB magic header immediately
    await uploadOneChunk(0);

    let nextIdx = 1;
    const concurrency = Math.min(4, Math.max(1, chunkCount - 1));
    const workers: Promise<void>[] = [];
    for (let w = 0; w < concurrency; w++) {
      workers.push(
        (async () => {
          while (nextIdx < chunkCount) {
            const idx = nextIdx++;
            await uploadOneChunk(idx);
          }
        })()
      );
    }
    await Promise.all(workers);

    // Step 3: Finalize and verify chunk completeness
    const completeRes = await fetch(
      `/api/admin/assets/upload/${encodeURIComponent(assetId)}/complete`,
      {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(token),
      }
    );
    const completeData = await parseJsonSafe<{ asset: StoredModelAssetSummary }>(completeRes);
    if (!completeRes.ok || !completeData.asset) {
      throw new Error(completeData.error || 'Không thể hoàn tất lưu file .glb trên máy chủ.');
    }
    onProgress?.(100);
    return completeData.asset;
  } catch (err) {
    // Clean up incomplete asset on error
    void deleteModelAssetApi(token, assetId).catch(() => {});
    throw err;
  }
}

export async function deleteModelAssetApi(token: string | null, assetId: string): Promise<void> {
  const res = await fetch(`/api/admin/assets/${encodeURIComponent(assetId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<{ ok: boolean }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể xoá mô hình 3D.');
  }
}

export interface ReplaceModelAssetResponse {
  ok: boolean;
  oldAssetId: string;
  newAssetId: string;
  oldUrl: string;
  newUrl: string;
  updatedSlots: number;
  envelope: SystemConfigEnvelope;
}

export async function replaceModelAssetApi(
  token: string | null,
  oldAssetId: string,
  newAssetId: string
): Promise<ReplaceModelAssetResponse> {
  const res = await fetch(`/api/admin/assets/${encodeURIComponent(oldAssetId)}/replace`, {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token),
    body: JSON.stringify({ newAssetId }),
  });
  const data = await parseJsonSafe<ReplaceModelAssetResponse>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể thay thế mô hình cũ bằng bản đã nén.');
  }
  return data;
}

export interface RenameModelAssetResponse {
  ok: boolean;
  asset: StoredModelAssetSummary;
  updatedSlots: number;
  envelope: SystemConfigEnvelope;
}

export async function renameModelAssetApi(
  token: string | null,
  assetId: string,
  name: string
): Promise<RenameModelAssetResponse> {
  const res = await fetch(`/api/admin/assets/${encodeURIComponent(assetId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: authHeaders(token),
    body: JSON.stringify({ name }),
  });
  const data = await parseJsonSafe<RenameModelAssetResponse>(res);
  if (!res.ok || !data.asset) {
    throw new Error(data.error || 'Không thể đổi tên mô hình 3D.');
  }
  return data;
}

export async function fetchTripoStatus(token: string | null): Promise<{ configured: boolean }> {
  const res = await fetch('/api/admin/tripo/status', {
    method: 'GET',
    cache: 'no-store',
    credentials: 'include',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<{ configured: boolean }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không kiểm tra được trạng thái Tripo API.');
  }
  return { configured: Boolean(data.configured) };
}

export async function startTripoGenerate(
  token: string | null,
  prompt: string,
  modelVersion = 'v3.1-20260211'
): Promise<{ taskId: string }> {
  const res = await fetch('/api/admin/tripo/generate', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token),
    body: JSON.stringify({ prompt, modelVersion }),
  });
  const data = await parseJsonSafe<{ taskId: string }>(res);
  if (!res.ok || !data.taskId) {
    throw new Error(data.error || 'Không khởi tạo được tác vụ tạo 3D trên Tripo.');
  }
  return { taskId: data.taskId };
}

export async function startTripoRig(
  token: string | null,
  inputTaskId: string,
  rigType: 'biped' | 'quadruped' = 'biped'
): Promise<{ taskId: string }> {
  const res = await fetch('/api/admin/tripo/rig', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token),
    body: JSON.stringify({ inputTaskId, rigType }),
  });
  const data = await parseJsonSafe<{ taskId: string }>(res);
  if (!res.ok || !data.taskId) {
    throw new Error(data.error || 'Không khởi tạo được bước Auto-Rig trên Tripo.');
  }
  return { taskId: data.taskId };
}

export async function startTripoRetarget(
  token: string | null,
  rigTaskId: string,
  presets: string[]
): Promise<{ taskId: string }> {
  const res = await fetch('/api/admin/tripo/retarget', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token),
    body: JSON.stringify({ rigTaskId, presets }),
  });
  const data = await parseJsonSafe<{ taskId: string }>(res);
  if (!res.ok || !data.taskId) {
    throw new Error(data.error || 'Không khởi tạo được bước gán hành động trên Tripo.');
  }
  return { taskId: data.taskId };
}

export async function pollTripoTask(token: string | null, taskId: string): Promise<TripoTaskStatus> {
  const res = await fetch(`/api/admin/tripo/task/${encodeURIComponent(taskId)}`, {
    method: 'GET',
    cache: 'no-store',
    credentials: 'include',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<{ task: TripoTaskStatus }>(res);
  if (!res.ok || !data.task) {
    throw new Error(data.error || 'Không lấy được tiến độ tác vụ Tripo.');
  }
  return data.task;
}

export async function importTripoTaskToLibrary(
  token: string | null,
  taskId: string,
  name: string
): Promise<StoredModelAssetSummary> {
  const res = await fetch('/api/admin/tripo/import', {
    method: 'POST',
    credentials: 'include',
    headers: authHeaders(token),
    body: JSON.stringify({ taskId, name }),
  });
  const data = await parseJsonSafe<{ asset: StoredModelAssetSummary }>(res);
  if (!res.ok || !data.asset) {
    throw new Error(data.error || 'Không thể nhập mô hình từ Tripo vào kho game.');
  }
  return data.asset;
}

// --- TERRAIN & SURFACE TEXTURE ASSETS ---

export async function fetchTerrainTextureAssets(
  token: string | null
): Promise<StoredTextureAssetSummary[]> {
  const res = await fetch('/api/admin/textures', {
    method: 'GET',
    cache: 'no-store',
    credentials: 'include',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<{ textures: StoredTextureAssetSummary[] }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể tải kho ảnh bề mặt.');
  }
  return data.textures ?? [];
}

export async function uploadTerrainTextureAsset(
  token: string | null,
  file: Blob,
  displayName: string
): Promise<StoredTextureAssetSummary> {
  const MAX_TEX_BYTES = 4 * 1024 * 1024;
  if (file.size < 16) {
    throw new Error('File ảnh rỗng hoặc không hợp lệ.');
  }
  if (file.size > MAX_TEX_BYTES) {
    throw new Error('Ảnh vượt quá giới hạn tối đa 4 MB sau khi nén.');
  }
  const buf = await file.arrayBuffer();
  const safeName = (displayName.trim() || 'texture.webp').slice(0, 80);
  const headers: Record<string, string> = {
    'Content-Type': file.type || 'application/octet-stream',
    'X-Requested-With': 'XMLHttpRequest',
    'X-Texture-Name': encodeURIComponent(safeName),
  };
  if (token && token.trim().length > 0) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch('/api/admin/textures/upload', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: buf,
  });
  const data = await parseJsonSafe<{ texture: StoredTextureAssetSummary }>(res);
  if (!res.ok || !data.texture) {
    throw new Error(data.error || 'Không thể tải ảnh bề mặt lên máy chủ.');
  }
  return data.texture;
}

export interface RenameTerrainTextureResponse {
  ok: boolean;
  texture: StoredTextureAssetSummary;
  updatedSlots: number;
  envelope: SystemConfigEnvelope;
}

export async function renameTerrainTextureAssetApi(
  token: string | null,
  assetId: string,
  name: string
): Promise<RenameTerrainTextureResponse> {
  const res = await fetch(`/api/admin/textures/${encodeURIComponent(assetId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: authHeaders(token),
    body: JSON.stringify({ name }),
  });
  const data = await parseJsonSafe<RenameTerrainTextureResponse>(res);
  if (!res.ok || !data.texture) {
    throw new Error(data.error || 'Không thể đổi tên ảnh bề mặt.');
  }
  return data;
}

export async function deleteTerrainTextureAssetApi(
  token: string | null,
  assetId: string
): Promise<void> {
  const res = await fetch(`/api/admin/textures/${encodeURIComponent(assetId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<{ ok: boolean }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể xoá ảnh bề mặt.');
  }
}

