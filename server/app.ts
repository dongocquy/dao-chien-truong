import { Hono } from 'hono';
import { cloneDefaultSystemConfig } from '../shared/systemConfig';
import {
  constantTimeEqualString,
  generateSessionToken,
  hashPassword,
  hmacSignHex,
  randomHex,
  sha256Hex,
  verifyHmacHex,
  verifyPassword,
} from './crypto';
import {
  claimInitialAdminCredential,
  clearAllAdminSessions,
  createAdminSession,
  deleteAdminSession,
  findActiveAdminSession,
  getAdminCredential,
  getSystemConfigEnvelope,
  listAuditLogs,
  restoreConfigFromAudit,
  saveSystemConfig,
  updateAdminCredential,
} from './db';
import { WorkerBindings } from './types';

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const EPHEMERAL_SESSION_SECRET = randomHex(32);

interface AppVariables {
  adminActor: string;
  sessionTokenHash: string;
}

function getSessionSecret(env: WorkerBindings): string {
  const configured = env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SESSION_SECRET;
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
  const sig = await hmacSignHex(rawToken, getSessionSecret(env));
  const fullToken = `${rawToken}.${sig}`;
  const tokenHash = await sha256Hex(rawToken);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  await createAdminSession(env.DB, tokenHash, actor, expiresAt);
  return { token: fullToken, expiresAt };
}

async function verifyBearerSession(
  authHeader: string | undefined,
  env: WorkerBindings
): Promise<{ actor: string; tokenHash: string; expiresAt: number } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const fullToken = authHeader.slice('Bearer '.length).trim();
  const dotIdx = fullToken.lastIndexOf('.');
  if (dotIdx <= 0) return null;

  const rawToken = fullToken.slice(0, dotIdx);
  const sig = fullToken.slice(dotIdx + 1);
  if (!rawToken || !sig) return null;

  const sigValid = await verifyHmacHex(rawToken, sig, getSessionSecret(env));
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

export function createApiApp() {
  const app = new Hono<{ Bindings: WorkerBindings; Variables: AppVariables }>();

  // Security headers on all API responses
  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('Cache-Control', 'no-store');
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

  // Admin auth status check (also checks if caller's Bearer token is currently valid)
  app.get('/admin/auth/status', async (c) => {
    const envPass = getEnvAdminPassword(c.env);
    const stored = await getAdminCredential(c.env.DB);
    const session = await verifyBearerSession(c.req.header('Authorization'), c.env);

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

    const session = await verifyBearerSession(c.req.header('Authorization'), c.env);
    if (!session) {
      return c.json({ error: 'Phiên đăng nhập hết hạn hoặc chưa xác thực.' }, 401);
    }

    c.set('adminActor', session.actor);
    c.set('sessionTokenHash', session.tokenHash);
    return next();
  });

  app.post('/admin/auth/logout', async (c) => {
    const tokenHash = c.get('sessionTokenHash');
    await deleteAdminSession(c.env.DB, tokenHash);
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

  app.notFound((c) => c.json({ error: 'Không tìm thấy API endpoint.' }, 404));

  app.onError((err, c) => {
    console.error('[API Error]', err);
    return c.json({ error: 'Lỗi xử lý máy chủ.' }, 500);
  });

  return app;
}
