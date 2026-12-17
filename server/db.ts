import {
  AuditLogEntry,
  cloneDefaultSystemConfig,
  sanitizeSystemConfig,
  summarizeConfigDiff,
  SystemConfig,
  SystemConfigEnvelope,
} from '../shared/systemConfig';
import { D1Database } from './types';

let schemaInitialized = false;

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS system_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    version INTEGER NOT NULL DEFAULT 1,
    config_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by TEXT NOT NULL DEFAULT 'system'
  )`,
  `CREATE TABLE IF NOT EXISTS admin_credentials (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash TEXT PRIMARY KEY,
    actor TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions (expires_at)`,
  `CREATE TABLE IF NOT EXISTS config_audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version INTEGER NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    summary TEXT NOT NULL,
    config_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_config_audit_created ON config_audit_log (id DESC)`,
];

export async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaInitialized) return;
  for (const sql of SCHEMA_STATEMENTS) {
    await db.prepare(sql).run();
  }
  schemaInitialized = true;
}

interface SystemConfigRow {
  version: number;
  config_json: string;
  updated_at: string;
  updated_by: string;
}

export async function getSystemConfigEnvelope(db: D1Database): Promise<SystemConfigEnvelope> {
  await ensureSchema(db);
  const row = await db
    .prepare('SELECT version, config_json, updated_at, updated_by FROM system_config WHERE id = 1')
    .first<SystemConfigRow>();

  if (!row) {
    const def = cloneDefaultSystemConfig();
    const now = new Date().toISOString();
    const json = JSON.stringify(def);
    await db
      .prepare(
        'INSERT OR IGNORE INTO system_config (id, version, config_json, updated_at, updated_by) VALUES (1, 1, ?, ?, ?)'
      )
      .bind(json, now, 'system')
      .run();

    const seeded = await db
      .prepare('SELECT version, config_json, updated_at, updated_by FROM system_config WHERE id = 1')
      .first<SystemConfigRow>();

    if (!seeded) {
      return {
        version: 1,
        updatedAt: now,
        updatedBy: 'system',
        config: def,
      };
    }

    return {
      version: Number(seeded.version) || 1,
      updatedAt: seeded.updated_at,
      updatedBy: seeded.updated_by,
      config: sanitizeSystemConfig(JSON.parse(seeded.config_json)),
    };
  }

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(row.config_json);
  } catch {
    parsed = null;
  }

  return {
    version: Number(row.version) || 1,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
    config: sanitizeSystemConfig(parsed),
  };
}

export async function saveSystemConfig(
  db: D1Database,
  rawConfig: unknown,
  actor: string,
  action: 'update' | 'reset' | 'restore',
  explicitSummary?: string
): Promise<SystemConfigEnvelope> {
  await ensureSchema(db);
  const current = await getSystemConfigEnvelope(db);
  const sanitized: SystemConfig = sanitizeSystemConfig(rawConfig);
  const nextVersion = current.version + 1;
  const now = new Date().toISOString();
  const configJson = JSON.stringify(sanitized);
  const summary =
    explicitSummary ??
    (action === 'reset'
      ? 'Khôi phục toàn bộ cấu hình mặc định'
      : summarizeConfigDiff(current.config, sanitized));

  await db
    .prepare(
      'UPDATE system_config SET version = ?, config_json = ?, updated_at = ?, updated_by = ? WHERE id = 1'
    )
    .bind(nextVersion, configJson, now, actor)
    .run();

  await db
    .prepare(
      'INSERT INTO config_audit_log (version, actor, action, summary, config_json, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .bind(nextVersion, actor, action, summary, configJson, now)
    .run();

  return {
    version: nextVersion,
    updatedAt: now,
    updatedBy: actor,
    config: sanitized,
  };
}

interface AuditRow {
  id: number;
  version: number;
  actor: string;
  action: string;
  summary: string;
  config_json: string;
  created_at: string;
}

export async function listAuditLogs(db: D1Database, limit = 30): Promise<AuditLogEntry[]> {
  await ensureSchema(db);
  const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));
  const res = await db
    .prepare(
      'SELECT id, version, actor, action, summary, created_at FROM config_audit_log ORDER BY id DESC LIMIT ?'
    )
    .bind(safeLimit)
    .all<Omit<AuditRow, 'config_json'>>();

  return (res.results ?? []).map((row) => ({
    id: Number(row.id),
    version: Number(row.version),
    actor: row.actor,
    action: row.action,
    summary: row.summary,
    createdAt: row.created_at,
  }));
}

export async function restoreConfigFromAudit(
  db: D1Database,
  auditId: number,
  actor: string
): Promise<SystemConfigEnvelope | null> {
  await ensureSchema(db);
  const row = await db
    .prepare('SELECT id, version, config_json FROM config_audit_log WHERE id = ?')
    .bind(auditId)
    .first<Pick<AuditRow, 'id' | 'version' | 'config_json'>>();

  if (!row) return null;

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(row.config_json);
  } catch {
    return null;
  }

  return saveSystemConfig(
    db,
    parsed,
    actor,
    'restore',
    `Khôi phục cấu hình từ phiên bản v${row.version}`
  );
}

export interface AdminCredentialRow {
  password_hash: string;
  salt: string;
  created_at: string;
  updated_at: string;
}

export async function getAdminCredential(db: D1Database): Promise<AdminCredentialRow | null> {
  await ensureSchema(db);
  return db
    .prepare('SELECT password_hash, salt, created_at, updated_at FROM admin_credentials WHERE id = 1')
    .first<AdminCredentialRow>();
}

export async function claimInitialAdminCredential(
  db: D1Database,
  passwordHash: string,
  salt: string
): Promise<boolean> {
  await ensureSchema(db);
  const now = new Date().toISOString();
  const res = await db
    .prepare(
      'INSERT OR IGNORE INTO admin_credentials (id, password_hash, salt, created_at, updated_at) VALUES (1, ?, ?, ?, ?)'
    )
    .bind(passwordHash, salt, now, now)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

export async function updateAdminCredential(
  db: D1Database,
  passwordHash: string,
  salt: string
): Promise<void> {
  await ensureSchema(db);
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO admin_credentials (id, password_hash, salt, created_at, updated_at)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET password_hash = excluded.password_hash, salt = excluded.salt, updated_at = excluded.updated_at`
    )
    .bind(passwordHash, salt, now, now)
    .run();
}

export async function createAdminSession(
  db: D1Database,
  tokenHash: string,
  actor: string,
  expiresAtMs: number
): Promise<void> {
  await ensureSchema(db);
  const now = new Date().toISOString();
  await db
    .prepare(
      'INSERT INTO admin_sessions (token_hash, actor, created_at, expires_at) VALUES (?, ?, ?, ?)'
    )
    .bind(tokenHash, actor, now, expiresAtMs)
    .run();
  // Clean up expired sessions lazily
  await db.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').bind(Date.now()).run();
}

export async function findActiveAdminSession(
  db: D1Database,
  tokenHash: string
): Promise<{ actor: string; expiresAt: number } | null> {
  await ensureSchema(db);
  const row = await db
    .prepare('SELECT actor, expires_at FROM admin_sessions WHERE token_hash = ? AND expires_at > ?')
    .bind(tokenHash, Date.now())
    .first<{ actor: string; expires_at: number }>();

  if (!row) return null;
  return {
    actor: row.actor,
    expiresAt: Number(row.expires_at),
  };
}

export async function deleteAdminSession(db: D1Database, tokenHash: string): Promise<void> {
  await ensureSchema(db);
  await db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(tokenHash).run();
}

export async function clearAllAdminSessions(db: D1Database): Promise<void> {
  await ensureSchema(db);
  await db.prepare('DELETE FROM admin_sessions').run();
}
