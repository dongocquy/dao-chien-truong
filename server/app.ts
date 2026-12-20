import { Hono } from 'hono';
import { cloneDefaultSystemConfig, SystemConfig } from '../shared/systemConfig';
import {
  constantTimeEqualString,
  generateSessionToken,
  hashPassword,
  hmacSignHex,
  sha256Hex,
  verifyHmacHex,
  verifyPassword,
} from './crypto';
import {
  claimInitialAdminCredential,
  clearAllAdminSessions,
  createAdminSession,
  deleteAdminSession,
  deleteModelAsset,
  finalizeModelAssetUpload,
  findActiveAdminSession,
  getAdminCredential,
  getModelAssetChunkRange,
  getModelAssetMeta,
  getOrCreateServerSecret,
  getSystemConfigEnvelope,
  initModelAssetUpload,
  listAuditLogs,
  listModelAssets,
  listTerrainTextureAssets,
  MAX_MODEL_BYTES,
  MODEL_CHUNK_BYTES,
  MODEL_READ_BATCH_CHUNKS,
  renameModelAsset,
  renameTerrainTextureAsset,
  restoreConfigFromAudit,
  saveModelAsset,
  saveModelAssetChunk,
  saveSystemConfig,
  saveTerrainTextureAsset,
  updateAdminCredential,
} from './db';
import {
  downloadTripoTaskGlb,
  isValidGlbBinary,
  isValidTaskId,
  tripoGetTaskStatus,
  tripoRetargetAnimations,
  tripoRigModel,
  tripoTextToModel,
} from './tripo';
import { WorkerBindings } from './types';

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const SESSION_COOKIE_NAME = 'rf_admin_session';
let cachedDbSessionSecret: string | null = null;

interface AppVariables {
  adminActor: string;
  sessionTokenHash: string;
}

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      const raw = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return null;
}

function isHttpsRequest(reqUrl: string, forwardedProto?: string): boolean {
  if (forwardedProto && forwardedProto.toLowerCase().includes('https')) return true;
  return reqUrl.toLowerCase().startsWith('https://');
}

function buildSessionSetCookieHeader(token: string, reqUrl: string, forwardedProto?: string): string {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const secure = isHttpsRequest(reqUrl, forwardedProto);
  // SameSite=None; Secure; Partitioned (CHIPS) works across direct domains and HTTPS preview iframes;
  // SameSite=Lax works cleanly on local HTTP dev servers.
  const sameSite = secure ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax';
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/api; HttpOnly; Max-Age=${maxAgeSec}; ${sameSite}`;
}

function buildClearSessionCookieHeader(reqUrl: string, forwardedProto?: string): string {
  const secure = isHttpsRequest(reqUrl, forwardedProto);
  const sameSite = secure ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax';
  return `${SESSION_COOKIE_NAME}=; Path=/api; HttpOnly; Max-Age=0; ${sameSite}`;
}

async function getSessionSecret(env: WorkerBindings): Promise<string> {
  const configured = env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (!cachedDbSessionSecret) {
    cachedDbSessionSecret = await getOrCreateServerSecret(env.DB, 'session_secret');
  }
  return cachedDbSessionSecret;
}

function getEnvAdminPassword(env: WorkerBindings): string | null {
  const raw = env.ADMIN_PASSWORD?.trim();
  return raw && raw.length > 0 ? raw : null;
}

async function issueSignedSessionToken(
  env: WorkerBindings,
  actor: string
): Promise<{ token: string; expiresAt: number }> {
  const rawToken = generateSessionToken();
  const secret = await getSessionSecret(env);
  const sig = await hmacSignHex(rawToken, secret);
  const fullToken = `${rawToken}.${sig}`;
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  await createAdminSession(env.DB, tokenHash, actor, expiresAt);
  return { token: fullToken, expiresAt };
}

async function verifyRawSessionToken(
  fullToken: string | null | undefined,
  env: WorkerBindings
): Promise<{ actor: string; tokenHash: string; expiresAt: number } | null> {
  if (!fullToken) return null;
  const trimmed = fullToken.trim();
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx <= 0) return null;

  const rawToken = trimmed.slice(0, dotIdx);
  const sig = trimmed.slice(dotIdx + 1);
  if (!rawToken || !sig) return null;

  const secret = await getSessionSecret(env);
  const sigValid = await verifyHmacHex(rawToken, sig, secret);
  if (!sigValid) return null;

  const tokenHash = await sha256Hex(rawToken);
  const session = await findActiveAdminSession(env.DB, tokenHash);
  if (!session) return null;

  return {
    actor: session.actor,
    tokenHash,
    expiresAt: session.expiresAt,
  };
}

async function verifyRequestSession(
  authHeader: string | undefined,
  cookieHeader: string | undefined,
  env: WorkerBindings
): Promise<{ actor: string; tokenHash: string; expiresAt: number; viaCookie: boolean } | null> {
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    const verified = await verifyRawSessionToken(bearer, env);
    if (verified) return { ...verified, viaCookie: false };
  }
  const cookieToken = parseCookieValue(cookieHeader, SESSION_COOKIE_NAME);
  if (cookieToken) {
    const verified = await verifyRawSessionToken(cookieToken, env);
    if (verified) return { ...verified, viaCookie: true };
  }
  return null;
}

function isSameOriginOrCustomHeader(
  originHeader: string | undefined,
  forwardedHost: string | undefined,
  hostHeader: string | undefined,
  requestedWith: string | undefined
): boolean {
  if (requestedWith && requestedWith.trim().length > 0) {
    return true;
  }
  if (!originHeader) return false;
  try {
    const originHost = new URL(originHeader).host.toLowerCase();
    const expectedHosts = [forwardedHost, hostHeader]
      .filter((h): h is string => Boolean(h))
      .flatMap((h) => h.split(',').map((part) => part.trim().toLowerCase()));
    return expectedHosts.includes(originHost);
  } catch {
    return false;
  }
}

export function createApiApp() {
  const app = new Hono<{ Bindings: WorkerBindings; Variables: AppVariables }>();

  // Security headers on all API responses
  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (!c.res.headers.has('Cache-Control')) {
      c.header('Cache-Control', 'no-store');
    }
  });

  app.get('/health', (c) => {
    return c.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // Public runtime system config for Game Client
  app.get('/config', async (c) => {
    const envelope = await getSystemConfigEnvelope(c.env.DB);
    c.header('Cache-Control', 'no-cache');
    return c.json(envelope);
  });

  // Public streaming binary serving for stored 3D GLB models (low-RAM chunked stream)
  app.get('/assets/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
      return c.json({ error: 'ID mô hình không hợp lệ.' }, 400);
    }
    const meta = await getModelAssetMeta(c.env.DB, id);
    if (!meta || meta.byteSize <= 0) {
      return c.json({ error: 'Không tìm thấy mô hình 3D.' }, 404);
    }

    const db = c.env.DB;
    let nextIdx = 0;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          if (nextIdx >= meta.chunkCount) {
            controller.close();
            return;
          }
          const batch = await getModelAssetChunkRange(
            db,
            id,
            nextIdx,
            nextIdx + MODEL_READ_BATCH_CHUNKS
          );
          nextIdx += MODEL_READ_BATCH_CHUNKS;
          if (batch.length === 0) {
            controller.error(new Error('Missing model asset chunk'));
            return;
          }
          for (const chunk of batch) {
            controller.enqueue(chunk);
          }
          if (nextIdx >= meta.chunkCount) {
            controller.close();
          }
        } catch (err) {
          controller.error(err);
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': meta.mimeType || 'model/gltf-binary',
        'Content-Length': String(meta.byteSize),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  });

  // Admin auth status check (supports both HttpOnly session cookie and Bearer token)
  app.get('/admin/auth/status', async (c) => {
    const envPass = getEnvAdminPassword(c.env);
    const stored = await getAdminCredential(c.env.DB);
    const session = await verifyRequestSession(
      c.req.header('Authorization'),
      c.req.header('Cookie'),
      c.env
    );

    return c.json({
      hasEnvPassword: Boolean(envPass),
      hasStoredPassword: Boolean(stored),
      needsSetup: !envPass && !stored,
      authenticated: Boolean(session),
      actor: session?.actor ?? null,
    });
  });

  // One-time first-run admin password setup when ADMIN_PASSWORD secret is unset and DB has no credential
  app.post('/admin/auth/setup', async (c) => {
    const envPass = getEnvAdminPassword(c.env);
    if (envPass) {
      return c.json(
        { error: 'Mật khẩu quản trị đã được cấu hình qua biến môi trường máy chủ.' },
        409
      );
    }

    let body: { password?: unknown } = {};
    try {
      body = (await c.req.json()) as { password?: unknown };
    } catch {
      return c.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400);
    }

    const password = typeof body.password === 'string' ? body.password : '';
    if (password.length < 8 || password.length > 128) {
      return c.json({ error: 'Mật khẩu quản trị phải có từ 8 đến 128 ký tự.' }, 400);
    }

    const { hash, salt } = await hashPassword(password);
    const claimed = await claimInitialAdminCredential(c.env.DB, hash, salt);
    if (!claimed) {
      return c.json({ error: 'Tài khoản quản trị đã được thiết lập trước đó.' }, 409);
    }

    const session = await issueSignedSessionToken(c.env, 'admin');
    c.header(
      'Set-Cookie',
      buildSessionSetCookieHeader(session.token, c.req.url, c.req.header('X-Forwarded-Proto'))
    );
    return c.json({
      ok: true,
      token: session.token,
      actor: 'admin',
      expiresAt: session.expiresAt,
    });
  });

  // Admin login
  app.post('/admin/auth/login', async (c) => {
    let body: { password?: unknown } = {};
    try {
      body = (await c.req.json()) as { password?: unknown };
    } catch {
      return c.json({ error: 'Dữ liệu đăng nhập không hợp lệ.' }, 400);
    }

    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) {
      return c.json({ error: 'Vui lòng nhập mật khẩu quản trị.' }, 400);
    }

    const envPass = getEnvAdminPassword(c.env);
    let valid = false;

    if (envPass) {
      valid = constantTimeEqualString(password, envPass);
    } else {
      const stored = await getAdminCredential(c.env.DB);
      if (!stored) {
        return c.json(
          { error: 'Chưa thiết lập mật khẩu quản trị. Vui lòng tạo mật khẩu lần đầu.' },
          412
        );
      }
      valid = await verifyPassword(password, stored.password_hash, stored.salt);
    }

    if (!valid) {
      return c.json({ error: 'Mật khẩu quản trị không chính xác.' }, 401);
    }

    const session = await issueSignedSessionToken(c.env, 'admin');
    c.header(
      'Set-Cookie',
      buildSessionSetCookieHeader(session.token, c.req.url, c.req.header('X-Forwarded-Proto'))
    );
    return c.json({
      ok: true,
      token: session.token,
      actor: 'admin',
      expiresAt: session.expiresAt,
    });
  });

  // Protected admin middleware for all remaining /admin/* endpoints
  app.use('/admin/*', async (c, next) => {
    const path = c.req.path;
    if (
      path.endsWith('/admin/auth/status') ||
      path.endsWith('/admin/auth/setup') ||
      path.endsWith('/admin/auth/login')
    ) {
      return next();
    }

    const session = await verifyRequestSession(
      c.req.header('Authorization'),
      c.req.header('Cookie'),
      c.env
    );
    if (!session) {
      return c.json({ error: 'Phiên đăng nhập hết hạn hoặc chưa xác thực.' }, 401);
    }

    const method = c.req.method.toUpperCase();
    const isMutating = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
    if (
      session.viaCookie &&
      isMutating &&
      !isSameOriginOrCustomHeader(
        c.req.header('Origin'),
        c.req.header('X-Forwarded-Host'),
        c.req.header('Host'),
        c.req.header('X-Requested-With')
      )
    ) {
      return c.json({ error: 'Yêu cầu không hợp lệ (kiểm tra nguồn gốc phiên thất bại).' }, 403);
    }

    c.set('adminActor', session.actor);
    c.set('sessionTokenHash', session.tokenHash);
    return next();
  });

  app.post('/admin/auth/logout', async (c) => {
    const tokenHash = c.get('sessionTokenHash');
    await deleteAdminSession(c.env.DB, tokenHash);
    c.header(
      'Set-Cookie',
      buildClearSessionCookieHeader(c.req.url, c.req.header('X-Forwarded-Proto'))
    );
    return c.json({ ok: true });
  });

  app.post('/admin/auth/password', async (c) => {
    if (getEnvAdminPassword(c.env)) {
      return c.json(
        {
          error:
            'Mật khẩu đang được quản lý bởi Secret ADMIN_PASSWORD trên máy chủ. Hãy đổi trong Cloudflare Secret.',
        },
        409
      );
    }

    let body: { currentPassword?: unknown; newPassword?: unknown } = {};
    try {
      body = (await c.req.json()) as { currentPassword?: unknown; newPassword?: unknown };
    } catch {
      return c.json({ error: 'Dữ liệu không hợp lệ.' }, 400);
    }

    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < 8 || newPassword.length > 128) {
      return c.json({ error: 'Mật khẩu mới phải có từ 8 đến 128 ký tự.' }, 400);
    }

    const stored = await getAdminCredential(c.env.DB);
    if (!stored || !(await verifyPassword(currentPassword, stored.password_hash, stored.salt))) {
      return c.json({ error: 'Mật khẩu hiện tại không đúng.' }, 401);
    }

    const { hash, salt } = await hashPassword(newPassword);
    await updateAdminCredential(c.env.DB, hash, salt);
    await clearAllAdminSessions(c.env.DB);
    const fresh = await issueSignedSessionToken(c.env, c.get('adminActor'));
    c.header(
      'Set-Cookie',
      buildSessionSetCookieHeader(fresh.token, c.req.url, c.req.header('X-Forwarded-Proto'))
    );

    return c.json({
      ok: true,
      token: fresh.token,
      expiresAt: fresh.expiresAt,
    });
  });

  app.get('/admin/config', async (c) => {
    const envelope = await getSystemConfigEnvelope(c.env.DB);
    return c.json(envelope);
  });

  app.put('/admin/config', async (c) => {
    let body: { config?: unknown; note?: unknown } = {};
    try {
      body = (await c.req.json()) as { config?: unknown; note?: unknown };
    } catch {
      return c.json({ error: 'Payload JSON không hợp lệ.' }, 400);
    }

    const payload = body.config ?? body;
    const note =
      typeof body.note === 'string' && body.note.trim().length > 0
        ? body.note.trim().slice(0, 160)
        : undefined;

    const updated = await saveSystemConfig(
      c.env.DB,
      payload,
      c.get('adminActor'),
      'update',
      note
    );
    return c.json(updated);
  });

  app.post('/admin/config/reset', async (c) => {
    const updated = await saveSystemConfig(
      c.env.DB,
      cloneDefaultSystemConfig(),
      c.get('adminActor'),
      'reset'
    );
    return c.json(updated);
  });

  app.get('/admin/audit', async (c) => {
    const rawLimit = Number(c.req.query('limit') ?? 30);
    const entries = await listAuditLogs(c.env.DB, Number.isFinite(rawLimit) ? rawLimit : 30);
    return c.json({ entries });
  });

  app.post('/admin/audit/:id/restore', async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return c.json({ error: 'ID lịch sử không hợp lệ.' }, 400);
    }
    const restored = await restoreConfigFromAudit(c.env.DB, id, c.get('adminActor'));
    if (!restored) {
      return c.json({ error: 'Không tìm thấy bản ghi lịch sử tương ứng.' }, 404);
    }
    return c.json(restored);
  });

  // ---------------------------------------------------------------------------
  // 3D Model Asset Library (Local GLB upload + D1 chunked storage)
  // ---------------------------------------------------------------------------
  app.get('/admin/assets', async (c) => {
    const assets = await listModelAssets(c.env.DB);
    return c.json({ assets });
  });

  // Chunked upload protocol (supports GLB files up to 80 MB without 413 or Worker RAM spikes)
  app.post('/admin/assets/upload/init', async (c) => {
    let body: { name?: unknown; byteSize?: unknown } = {};
    try {
      body = (await c.req.json()) as { name?: unknown; byteSize?: unknown };
    } catch {
      return c.json({ error: 'Payload khởi tạo tải lên không hợp lệ.' }, 400);
    }
    const name =
      typeof body.name === 'string' && body.name.trim().length > 0
        ? body.name.trim().slice(0, 80)
        : 'custom-model.glb';
    const byteSize = Math.floor(Number(body.byteSize));
    if (!Number.isFinite(byteSize) || byteSize < 12) {
      return c.json({ error: 'Kích thước file GLB không hợp lệ.' }, 400);
    }
    if (byteSize > MAX_MODEL_BYTES) {
      return c.json(
        { error: `File GLB vượt quá giới hạn tối đa ${Math.round(MAX_MODEL_BYTES / (1024 * 1024))} MB.` },
        413
      );
    }
    const chunkCount = Math.max(1, Math.ceil(byteSize / MODEL_CHUNK_BYTES));
    const init = await initModelAssetUpload(c.env.DB, {
      name,
      source: 'local',
      byteSize,
      chunkCount,
      actor: c.get('adminActor'),
    });
    return c.json({
      ok: true,
      assetId: init.id,
      chunkBytes: init.chunkBytes,
      chunkCount,
    });
  });

  app.put('/admin/assets/upload/:id/chunk/:index', async (c) => {
    const id = c.req.param('id');
    const chunkIndex = Number(c.req.param('index'));
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(id) || !Number.isInteger(chunkIndex) || chunkIndex < 0) {
      return c.json({ error: 'Tham số chunk không hợp lệ.' }, 400);
    }
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > MODEL_CHUNK_BYTES) {
      return c.json({ error: 'Kích thước chunk vượt giới hạn cho phép.' }, 413);
    }
    // Validate GLB "glTF" magic header on the very first chunk
    if (chunkIndex === 0 && (bytes.byteLength < 12 || bytes[0] !== 0x67 || bytes[1] !== 0x6c || bytes[2] !== 0x54 || bytes[3] !== 0x46)) {
      await deleteModelAsset(c.env.DB, id);
      return c.json(
        { error: 'Chỉ hỗ trợ file nhị phân GLB (.glb chuẩn glTF 2.0). Hãy xuất dạng GLB từ Tripo Studio.' },
        400
      );
    }
    const saved = await saveModelAssetChunk(c.env.DB, id, chunkIndex, bytes);
    if (!saved) {
      return c.json({ error: 'Không tìm thấy phiên tải lên hoặc chỉ số chunk không khớp.' }, 404);
    }
    return c.json({ ok: true, chunkIndex });
  });

  app.post('/admin/assets/upload/:id/complete', async (c) => {
    const id = c.req.param('id');
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
      return c.json({ error: 'ID phiên tải lên không hợp lệ.' }, 400);
    }
    const asset = await finalizeModelAssetUpload(c.env.DB, id);
    if (!asset) {
      return c.json({ error: 'File tải lên chưa đủ dữ liệu, vui lòng thử lại.' }, 400);
    }
    return c.json({ ok: true, asset }, 201);
  });

  app.post('/admin/assets/upload', async (c) => {
    const contentType = (c.req.header('Content-Type') ?? '').toLowerCase();
    let bytes: Uint8Array | null = null;
    let fileName = 'custom-model.glb';

    if (contentType.includes('multipart/form-data')) {
      try {
        const form = await c.req.formData();
        const fileEntry = form.get('file');
        const customName = form.get('name');
        if (!(fileEntry instanceof File)) {
          return c.json({ error: 'Vui lòng chọn file .glb hợp lệ để tải lên.' }, 400);
        }
        bytes = new Uint8Array(await fileEntry.arrayBuffer());
        fileName =
          typeof customName === 'string' && customName.trim().length > 0
            ? customName.trim()
            : fileEntry.name || fileName;
      } catch {
        return c.json({ error: 'Không thể đọc dữ liệu file tải lên.' }, 400);
      }
    } else {
      const rawBuf = await c.req.arrayBuffer();
      bytes = new Uint8Array(rawBuf);
      const headerName = c.req.header('X-Model-Name');
      if (headerName) {
        try {
          fileName = decodeURIComponent(headerName).trim() || fileName;
        } catch {
          fileName = headerName.trim() || fileName;
        }
      }
    }

    if (!bytes || bytes.byteLength < 12) {
      return c.json({ error: 'File rỗng hoặc không hợp lệ.' }, 400);
    }
    if (bytes.byteLength > 50 * 1024 * 1024) {
      return c.json({ error: 'File GLB vượt quá giới hạn 50 MB cho chế độ tải 1 lần.' }, 413);
    }
    if (!isValidGlbBinary(bytes)) {
      return c.json(
        { error: 'Chỉ hỗ trợ file nhị phân GLB (.glb chuẩn glTF 2.0). Hãy xuất dạng GLB từ Tripo Studio.' },
        400
      );
    }

    const saved = await saveModelAsset(c.env.DB, {
      name: fileName,
      source: 'local',
      bytes,
      actor: c.get('adminActor'),
    });
    return c.json({ ok: true, asset: saved }, 201);
  });

  app.post('/admin/assets/:oldId/replace', async (c) => {
    const oldId = c.req.param('oldId');
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(oldId)) {
      return c.json({ error: 'ID mô hình cũ không hợp lệ.' }, 400);
    }
    let body: { newAssetId?: unknown } = {};
    try {
      body = (await c.req.json()) as { newAssetId?: unknown };
    } catch {
      return c.json({ error: 'Payload thay thế mô hình không hợp lệ.' }, 400);
    }
    const newAssetId = typeof body.newAssetId === 'string' ? body.newAssetId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(newAssetId) || newAssetId === oldId) {
      return c.json({ error: 'ID mô hình mới không hợp lệ.' }, 400);
    }

    const newMeta = await getModelAssetMeta(c.env.DB, newAssetId);
    if (!newMeta) {
      return c.json({ error: 'Không tìm thấy mô hình mới đã nén trong D1.' }, 404);
    }

    const oldUrl = `/api/assets/${oldId}`;
    const newUrl = `/api/assets/${newAssetId}`;

    // Rebind any saved system_config slot pointing to oldUrl -> newUrl
    const currentEnv = await getSystemConfigEnvelope(c.env.DB);
    const nextConfig = JSON.parse(JSON.stringify(currentEnv.config)) as SystemConfig;
    let updatedSlots = 0;

    if (nextConfig.models3d?.slots) {
      for (const slot of Object.values(nextConfig.models3d.slots)) {
        if (!slot) continue;
        let touched = false;
        if (slot.modelUrl === oldUrl) {
          slot.modelUrl = newUrl;
          touched = true;
        }
        if (slot.walkAnimUrl === oldUrl) {
          slot.walkAnimUrl = newUrl;
          touched = true;
        }
        if (slot.runAnimUrl === oldUrl) {
          slot.runAnimUrl = newUrl;
          touched = true;
        }
        if (slot.attackAnimUrl === oldUrl) {
          slot.attackAnimUrl = newUrl;
          touched = true;
        }
        if (touched) updatedSlots += 1;
      }
    }

    let finalEnvelope = currentEnv;
    if (updatedSlots > 0) {
      finalEnvelope = await saveSystemConfig(
        c.env.DB,
        nextConfig,
        c.get('adminActor'),
        'update',
        `Nén tối ưu GLB "${newMeta.name}" (${updatedSlots} slot tự động cập nhật)`
      );
    }

    // Delete the old bloated asset only AFTER new asset is verified and config rebound
    await deleteModelAsset(c.env.DB, oldId);

    return c.json({
      ok: true,
      oldAssetId: oldId,
      newAssetId,
      oldUrl,
      newUrl,
      updatedSlots,
      envelope: finalEnvelope,
    });
  });

  app.patch('/admin/assets/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
      return c.json({ error: 'ID mô hình không hợp lệ.' }, 400);
    }
    let body: { name?: unknown } = {};
    try {
      body = (await c.req.json()) as { name?: unknown };
    } catch {
      return c.json({ error: 'Payload đổi tên không hợp lệ.' }, 400);
    }
    const cleanName = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    if (!cleanName) {
      return c.json({ error: 'Tên mô hình không được để trống.' }, 400);
    }
    const updatedAsset = await renameModelAsset(c.env.DB, id, cleanName);
    if (!updatedAsset) {
      return c.json({ error: 'Không tìm thấy mô hình cần đổi tên.' }, 404);
    }

    // Keep assetName synced in any saved slot using this model URL
    const targetUrl = `/api/assets/${id}`;
    const currentEnv = await getSystemConfigEnvelope(c.env.DB);
    const nextConfig = JSON.parse(JSON.stringify(currentEnv.config)) as SystemConfig;
    let updatedSlots = 0;
    if (nextConfig.models3d?.slots) {
      for (const slot of Object.values(nextConfig.models3d.slots)) {
        if (slot && slot.modelUrl === targetUrl && slot.assetName !== updatedAsset.name) {
          slot.assetName = updatedAsset.name;
          updatedSlots += 1;
        }
      }
    }
    let finalEnvelope = currentEnv;
    if (updatedSlots > 0) {
      finalEnvelope = await saveSystemConfig(
        c.env.DB,
        nextConfig,
        c.get('adminActor'),
        'update',
        `Đổi tên mô hình GLB thành "${updatedAsset.name}"`
      );
    }

    return c.json({
      ok: true,
      asset: updatedAsset,
      updatedSlots,
      envelope: finalEnvelope,
    });
  });

  app.delete('/admin/assets/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
      return c.json({ error: 'ID mô hình không hợp lệ.' }, 400);
    }
    const deleted = await deleteModelAsset(c.env.DB, id);
    if (!deleted) {
      return c.json({ error: 'Không tìm thấy mô hình cần xoá.' }, 404);
    }
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Terrain & Surface Texture Library (Seamless JPG / PNG / WebP stored in D1)
  // ---------------------------------------------------------------------------
  const detectSafeImageMime = (
    bytes: Uint8Array
  ): 'image/png' | 'image/jpeg' | 'image/webp' | null => {
    if (bytes.byteLength < 12) return null;
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return 'image/png';
    }
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    // WebP: RIFF....WEBP
    if (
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
    return null;
  };

  app.get('/admin/textures', async (c) => {
    const textures = await listTerrainTextureAssets(c.env.DB);
    return c.json({ textures });
  });

  app.post('/admin/textures/upload', async (c) => {
    const contentType = (c.req.header('Content-Type') ?? '').toLowerCase();
    let bytes: Uint8Array | null = null;
    let fileName = 'terrain-texture.webp';

    if (contentType.includes('multipart/form-data')) {
      try {
        const form = await c.req.formData();
        const fileEntry = form.get('file');
        const customName = form.get('name');
        if (!(fileEntry instanceof File)) {
          return c.json({ error: 'Vui lòng chọn file ảnh JPG, PNG hoặc WebP hợp lệ.' }, 400);
        }
        bytes = new Uint8Array(await fileEntry.arrayBuffer());
        fileName =
          typeof customName === 'string' && customName.trim().length > 0
            ? customName.trim()
            : fileEntry.name || fileName;
      } catch {
        return c.json({ error: 'Không thể đọc dữ liệu ảnh tải lên.' }, 400);
      }
    } else {
      const rawBuf = await c.req.arrayBuffer();
      bytes = new Uint8Array(rawBuf);
      const headerName = c.req.header('X-Texture-Name');
      if (headerName) {
        try {
          fileName = decodeURIComponent(headerName).trim() || fileName;
        } catch {
          fileName = headerName.trim() || fileName;
        }
      }
    }

    if (!bytes || bytes.byteLength < 12) {
      return c.json({ error: 'File ảnh rỗng hoặc không hợp lệ.' }, 400);
    }
    const MAX_TEXTURE_BYTES = 4 * 1024 * 1024; // 4 MB max
    if (bytes.byteLength > MAX_TEXTURE_BYTES) {
      return c.json({ error: 'Ảnh vượt quá giới hạn 4 MB. Hãy nén ảnh trước khi tải lên.' }, 413);
    }

    const mimeType = detectSafeImageMime(bytes);
    if (!mimeType) {
      return c.json(
        { error: 'Chỉ chấp nhận ảnh định dạng JPG, PNG hoặc WebP hợp lệ.' },
        400
      );
    }

    const saved = await saveTerrainTextureAsset(c.env.DB, {
      name: fileName,
      mimeType,
      bytes,
      actor: c.get('adminActor'),
    });
    return c.json({ ok: true, texture: saved }, 201);
  });

  app.patch('/admin/textures/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^tex_[a-zA-Z0-9_-]{4,60}$/.test(id)) {
      return c.json({ error: 'ID ảnh bề mặt không hợp lệ.' }, 400);
    }
    let body: { name?: unknown } = {};
    try {
      body = (await c.req.json()) as { name?: unknown };
    } catch {
      return c.json({ error: 'Payload đổi tên không hợp lệ.' }, 400);
    }
    const cleanName = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    if (!cleanName) {
      return c.json({ error: 'Tên ảnh không được để trống.' }, 400);
    }
    const updated = await renameTerrainTextureAsset(c.env.DB, id, cleanName);
    if (!updated) {
      return c.json({ error: 'Không tìm thấy ảnh bề mặt cần đổi tên.' }, 404);
    }

    const targetUrl = `/api/assets/${id}`;
    const currentEnv = await getSystemConfigEnvelope(c.env.DB);
    const nextConfig = JSON.parse(JSON.stringify(currentEnv.config)) as SystemConfig;
    let updatedSlots = 0;
    if (nextConfig.terrainTextures?.slots) {
      for (const slot of Object.values(nextConfig.terrainTextures.slots)) {
        if (slot && slot.imageUrl === targetUrl && slot.assetName !== updated.name) {
          slot.assetName = updated.name;
          updatedSlots += 1;
        }
      }
    }
    let finalEnvelope = currentEnv;
    if (updatedSlots > 0) {
      finalEnvelope = await saveSystemConfig(
        c.env.DB,
        nextConfig,
        c.get('adminActor'),
        'update',
        `Đổi tên ảnh bề mặt thành "${updated.name}"`
      );
    }
    return c.json({ ok: true, texture: updated, updatedSlots, envelope: finalEnvelope });
  });

  app.delete('/admin/textures/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^tex_[a-zA-Z0-9_-]{4,60}$/.test(id)) {
      return c.json({ error: 'ID ảnh bề mặt không hợp lệ.' }, 400);
    }
    const deleted = await deleteModelAsset(c.env.DB, id);
    if (!deleted) {
      return c.json({ error: 'Không tìm thấy ảnh bề mặt cần xoá.' }, 404);
    }
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Tripo3D v3 REST API Proxy (server-side TRIPO_API_KEY only)
  // ---------------------------------------------------------------------------
  const getTripoKey = (env: WorkerBindings): string | null => {
    const k = env.TRIPO_API_KEY?.trim();
    return k && k.length > 0 ? k : null;
  };

  app.get('/admin/tripo/status', (c) => {
    return c.json({ configured: Boolean(getTripoKey(c.env)) });
  });

  app.post('/admin/tripo/generate', async (c) => {
    const apiKey = getTripoKey(c.env);
    if (!apiKey) {
      return c.json(
        { error: 'Chưa cấu hình TRIPO_API_KEY trên máy chủ (Settings -> Secrets hoặc wrangler secret put TRIPO_API_KEY).' },
        503
      );
    }
    let body: { prompt?: unknown; modelVersion?: unknown } = {};
    try {
      body = (await c.req.json()) as { prompt?: unknown; modelVersion?: unknown };
    } catch {
      return c.json({ error: 'Payload không hợp lệ.' }, 400);
    }
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (prompt.length < 4 || prompt.length > 600) {
      return c.json({ error: 'Prompt mô tả 3D cần từ 4 đến 600 ký tự.' }, 400);
    }
    const modelVersion =
      typeof body.modelVersion === 'string' && /^[a-zA-Z0-9._-]{3,32}$/.test(body.modelVersion)
        ? body.modelVersion
        : 'v3.1-20260211';

    try {
      const result = await tripoTextToModel(apiKey, prompt, modelVersion);
      return c.json({ ok: true, taskId: result.taskId });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Lỗi gọi Tripo3D API.' },
        502
      );
    }
  });

  app.post('/admin/tripo/rig', async (c) => {
    const apiKey = getTripoKey(c.env);
    if (!apiKey) {
      return c.json({ error: 'Chưa cấu hình TRIPO_API_KEY trên máy chủ.' }, 503);
    }
    let body: { inputTaskId?: unknown; rigType?: unknown } = {};
    try {
      body = (await c.req.json()) as { inputTaskId?: unknown; rigType?: unknown };
    } catch {
      return c.json({ error: 'Payload không hợp lệ.' }, 400);
    }
    const inputTaskId = typeof body.inputTaskId === 'string' ? body.inputTaskId.trim() : '';
    if (!isValidTaskId(inputTaskId)) {
      return c.json({ error: 'Tripo Task ID đầu vào không hợp lệ.' }, 400);
    }
    const rigType = body.rigType === 'quadruped' ? 'quadruped' : 'biped';

    try {
      const result = await tripoRigModel(apiKey, inputTaskId, rigType);
      return c.json({ ok: true, taskId: result.taskId });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Lỗi Auto-Rig trên Tripo3D.' },
        502
      );
    }
  });

  app.post('/admin/tripo/retarget', async (c) => {
    const apiKey = getTripoKey(c.env);
    if (!apiKey) {
      return c.json({ error: 'Chưa cấu hình TRIPO_API_KEY trên máy chủ.' }, 503);
    }
    let body: { rigTaskId?: unknown; presets?: unknown } = {};
    try {
      body = (await c.req.json()) as { rigTaskId?: unknown; presets?: unknown };
    } catch {
      return c.json({ error: 'Payload không hợp lệ.' }, 400);
    }
    const rigTaskId = typeof body.rigTaskId === 'string' ? body.rigTaskId.trim() : '';
    if (!isValidTaskId(rigTaskId)) {
      return c.json({ error: 'Rig Task ID không hợp lệ.' }, 400);
    }
    const presets = Array.isArray(body.presets)
      ? body.presets.filter((x): x is string => typeof x === 'string')
      : ['preset:idle', 'preset:walk', 'preset:run'];

    try {
      const result = await tripoRetargetAnimations(apiKey, rigTaskId, presets);
      return c.json({ ok: true, taskId: result.taskId });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Lỗi gán hành động trên Tripo3D.' },
        502
      );
    }
  });

  app.get('/admin/tripo/task/:taskId', async (c) => {
    const apiKey = getTripoKey(c.env);
    if (!apiKey) {
      return c.json({ error: 'Chưa cấu hình TRIPO_API_KEY trên máy chủ.' }, 503);
    }
    const taskId = c.req.param('taskId');
    if (!isValidTaskId(taskId)) {
      return c.json({ error: 'Task ID không hợp lệ.' }, 400);
    }
    try {
      const { summary } = await tripoGetTaskStatus(apiKey, taskId);
      return c.json({ ok: true, task: summary });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Không kiểm tra được trạng thái Tripo task.' },
        502
      );
    }
  });

  app.post('/admin/tripo/import', async (c) => {
    const apiKey = getTripoKey(c.env);
    if (!apiKey) {
      return c.json({ error: 'Chưa cấu hình TRIPO_API_KEY trên máy chủ.' }, 503);
    }
    let body: { taskId?: unknown; name?: unknown } = {};
    try {
      body = (await c.req.json()) as { taskId?: unknown; name?: unknown };
    } catch {
      return c.json({ error: 'Payload không hợp lệ.' }, 400);
    }
    const taskId = typeof body.taskId === 'string' ? body.taskId.trim() : '';
    if (!isValidTaskId(taskId)) {
      return c.json({ error: 'Task ID không hợp lệ.' }, 400);
    }
    const name =
      typeof body.name === 'string' && body.name.trim().length > 0
        ? body.name.trim().slice(0, 80)
        : `tripo-${taskId.slice(0, 12)}.glb`;

    try {
      const bytes = await downloadTripoTaskGlb(apiKey, taskId);
      const asset = await saveModelAsset(c.env.DB, {
        name,
        source: 'tripo',
        bytes,
        tripoTaskId: taskId,
        actor: c.get('adminActor'),
      });
      return c.json({ ok: true, asset }, 201);
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Không thể nhập file GLB từ Tripo3D.' },
        502
      );
    }
  });

  app.notFound((c) => c.json({ error: 'Không tìm thấy API endpoint.' }, 404));

  app.onError((err, c) => {
    console.error('[API Error]', err);
    return c.json({ error: 'Lỗi xử lý máy chủ.' }, 500);
  });

  return app;
}
