import { AuditLogEntry, SystemConfig, SystemConfigEnvelope } from '../../shared/systemConfig';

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
