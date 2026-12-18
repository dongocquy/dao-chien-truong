import {
  AuditLogEntry,
  StoredModelAssetSummary,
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
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchAdminAuthStatus(token: string | null): Promise<AdminAuthStatus> {
  const res = await fetch('/api/admin/auth/status', {
    method: 'GET',
    cache: 'no-store',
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
    headers: authHeaders(null),
    body: JSON.stringify({ password }),
  });
  const data = await parseJsonSafe<AdminLoginResponse>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Đăng nhập thất bại.');
  }
  return data;
}

export async function logoutAdmin(token: string): Promise<void> {
  await fetch('/api/admin/auth/logout', {
    method: 'POST',
    headers: authHeaders(token),
  }).catch(() => {});
}

export async function changeAdminPassword(
  token: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; token: string; expiresAt: number }> {
  const res = await fetch('/api/admin/auth/password', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await parseJsonSafe<{ ok: boolean; token: string; expiresAt: number }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể đổi mật khẩu.');
  }
  return data;
}

export async function fetchAdminConfig(token: string): Promise<SystemConfigEnvelope> {
  const res = await fetch('/api/admin/config', {
    method: 'GET',
    cache: 'no-store',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<SystemConfigEnvelope>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể tải cấu hình hệ thống.');
  }
  return data;
}

export async function saveAdminConfig(
  token: string,
  config: SystemConfig,
  note?: string
): Promise<SystemConfigEnvelope> {
  const res = await fetch('/api/admin/config', {
    method: 'PUT',
    headers: authHeaders(token),
    body: JSON.stringify({ config, note }),
  });
  const data = await parseJsonSafe<SystemConfigEnvelope>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể lưu cấu hình hệ thống.');
  }
  return data;
}

export async function resetAdminConfig(token: string): Promise<SystemConfigEnvelope> {
  const res = await fetch('/api/admin/config/reset', {
    method: 'POST',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<SystemConfigEnvelope>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể khôi phục mặc định.');
  }
  return data;
}

export async function fetchAdminAudit(token: string, limit = 40): Promise<AuditLogEntry[]> {
  const res = await fetch(`/api/admin/audit?limit=${encodeURIComponent(limit)}`, {
    method: 'GET',
    cache: 'no-store',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<{ entries: AuditLogEntry[] }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể tải lịch sử thay đổi.');
  }
  return data.entries ?? [];
}

export async function restoreAdminAudit(
  token: string,
  auditId: number
): Promise<SystemConfigEnvelope> {
  const res = await fetch(`/api/admin/audit/${encodeURIComponent(auditId)}/restore`, {
    method: 'POST',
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

export async function fetchModelAssets(token: string): Promise<StoredModelAssetSummary[]> {
  const res = await fetch('/api/admin/assets', {
    method: 'GET',
    cache: 'no-store',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<{ assets: StoredModelAssetSummary[] }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể tải danh sách mô hình 3D.');
  }
  return data.assets ?? [];
}

export async function uploadLocalModelAsset(
  token: string,
  file: File,
  customName?: string
): Promise<StoredModelAssetSummary> {
  const buffer = await file.arrayBuffer();
  const displayName = (customName?.trim() || file.name || 'model.glb').slice(0, 80);
  const res = await fetch('/api/admin/assets/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'model/gltf-binary',
      'X-Model-Name': encodeURIComponent(displayName),
    },
    body: buffer,
  });
  const data = await parseJsonSafe<{ asset: StoredModelAssetSummary }>(res);
  if (!res.ok || !data.asset) {
    throw new Error(data.error || 'Không thể tải file .glb lên máy chủ.');
  }
  return data.asset;
}

export async function deleteModelAssetApi(token: string, assetId: string): Promise<void> {
  const res = await fetch(`/api/admin/assets/${encodeURIComponent(assetId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<{ ok: boolean }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không thể xoá mô hình 3D.');
  }
}

export async function fetchTripoStatus(token: string): Promise<{ configured: boolean }> {
  const res = await fetch('/api/admin/tripo/status', {
    method: 'GET',
    cache: 'no-store',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<{ configured: boolean }>(res);
  if (!res.ok) {
    throw new Error(data.error || 'Không kiểm tra được trạng thái Tripo API.');
  }
  return { configured: Boolean(data.configured) };
}

export async function startTripoGenerate(
  token: string,
  prompt: string,
  modelVersion = 'v3.1-20260211'
): Promise<{ taskId: string }> {
  const res = await fetch('/api/admin/tripo/generate', {
    method: 'POST',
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
  token: string,
  inputTaskId: string,
  rigType: 'biped' | 'quadruped' = 'biped'
): Promise<{ taskId: string }> {
  const res = await fetch('/api/admin/tripo/rig', {
    method: 'POST',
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
  token: string,
  rigTaskId: string,
  presets: string[]
): Promise<{ taskId: string }> {
  const res = await fetch('/api/admin/tripo/retarget', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ rigTaskId, presets }),
  });
  const data = await parseJsonSafe<{ taskId: string }>(res);
  if (!res.ok || !data.taskId) {
    throw new Error(data.error || 'Không khởi tạo được bước gán hành động trên Tripo.');
  }
  return { taskId: data.taskId };
}

export async function pollTripoTask(token: string, taskId: string): Promise<TripoTaskStatus> {
  const res = await fetch(`/api/admin/tripo/task/${encodeURIComponent(taskId)}`, {
    method: 'GET',
    cache: 'no-store',
    headers: authHeaders(token),
  });
  const data = await parseJsonSafe<{ task: TripoTaskStatus }>(res);
  if (!res.ok || !data.task) {
    throw new Error(data.error || 'Không lấy được tiến độ tác vụ Tripo.');
  }
  return data.task;
}

export async function importTripoTaskToLibrary(
  token: string,
  taskId: string,
  name: string
): Promise<StoredModelAssetSummary> {
  const res = await fetch('/api/admin/tripo/import', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ taskId, name }),
  });
  const data = await parseJsonSafe<{ asset: StoredModelAssetSummary }>(res);
  if (!res.ok || !data.asset) {
    throw new Error(data.error || 'Không thể nhập mô hình từ Tripo vào kho game.');
  }
  return data.asset;
}
