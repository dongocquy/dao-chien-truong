import {
  AuditLogEntry,
  cloneDefaultSystemConfig,
  sanitizeSystemConfig,
  StoredModelAssetSummary,
  summarizeConfigDiff,
  SystemConfig,
  SystemConfigEnvelope,
} from '../shared/systemConfig';
import { randomHex } from './crypto';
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
  `CREATE TABLE IF NOT EXISTS model_assets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'local',
    mime_type TEXT NOT NULL DEFAULT 'model/gltf-binary',
    byte_size INTEGER NOT NULL,
    chunk_count INTEGER NOT NULL,
    tripo_task_id TEXT,
    created_at TEXT NOT NULL,
    created_by TEXT NOT NULL DEFAULT 'admin'
  )`,
  `CREATE INDEX IF NOT EXISTS idx_model_assets_created ON model_assets (created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS model_asset_chunks (
    asset_id TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    data BLOB NOT NULL,
    PRIMARY KEY (asset_id, chunk_index),
    FOREIGN KEY (asset_id) REFERENCES model_assets(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS server_secrets (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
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

export async function getOrCreateServerSecret(db: D1Database, key: string): Promise<string> {
  await ensureSchema(db);
  const existing = await db
    .prepare('SELECT value FROM server_secrets WHERE key = ?')
    .bind(key)
    .first<{ value: string }>();
  if (existing?.value && existing.value.length >= 16) {
    return existing.value;
  }

  const generated = randomHex(32);
  const now = new Date().toISOString();
  await db
    .prepare('INSERT OR IGNORE INTO server_secrets (key, value, created_at) VALUES (?, ?, ?)')
    .bind(key, generated, now)
    .run();

  const persisted = await db
    .prepare('SELECT value FROM server_secrets WHERE key = ?')
    .bind(key)
    .first<{ value: string }>();
  return persisted?.value && persisted.value.length >= 16 ? persisted.value : generated;
}

const MODEL_CHUNK_BYTES = 256 * 1024; // 256 KB raw (~341 KB base64 per row, well under D1 row cap)
const MODEL_READ_BATCH_CHUNKS = 6; // Read 6 chunks (~1.5 MB raw) per D1 query to stay well under wire limits

function encodeChunkBase64(bytes: Uint8Array): string {
  const step = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += step) {
    const sub = bytes.subarray(i, Math.min(bytes.byteLength, i + step));
    binary += String.fromCharCode(...sub);
  }
  return `b64:${btoa(binary)}`;
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

interface ModelAssetRow {
  id: string;
  name: string;
  source: string;
  mime_type: string;
  byte_size: number;
  chunk_count: number;
  tripo_task_id: string | null;
  created_at: string;
  created_by: string;
}

export async function saveModelAsset(
  db: D1Database,
  input: {
    name: string;
    source: 'local' | 'tripo';
    bytes: Uint8Array;
    tripoTaskId?: string | null;
    actor: string;
  }
): Promise<StoredModelAssetSummary> {
  await ensureSchema(db);
  const id = `m3d_${randomHex(10)}`;
  const cleanName = input.name.trim().slice(0, 80) || `${id}.glb`;
  const byteSize = input.bytes.byteLength;
  const chunkCount = Math.max(1, Math.ceil(byteSize / MODEL_CHUNK_BYTES));
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO model_assets (id, name, source, mime_type, byte_size, chunk_count, tripo_task_id, created_at, created_by)
       VALUES (?, ?, ?, 'model/gltf-binary', ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      cleanName,
      input.source,
      byteSize,
      chunkCount,
      input.tripoTaskId ?? null,
      now,
      input.actor
    )
    .run();

  try {
    for (let i = 0; i < chunkCount; i++) {
      const start = i * MODEL_CHUNK_BYTES;
      const end = Math.min(byteSize, start + MODEL_CHUNK_BYTES);
      const slice = input.bytes.subarray(start, end);
      const encoded = encodeChunkBase64(slice);
      await db
        .prepare('INSERT INTO model_asset_chunks (asset_id, chunk_index, data) VALUES (?, ?, ?)')
        .bind(id, i, encoded)
        .run();
    }
  } catch (err) {
    // Clean up partial chunks & metadata so corrupted/truncated GLBs are never served
    try {
      await db.prepare('DELETE FROM model_asset_chunks WHERE asset_id = ?').bind(id).run();
      await db.prepare('DELETE FROM model_assets WHERE id = ?').bind(id).run();
    } catch {
      // ignore cleanup error
    }
    throw err;
  }

  return {
    id,
    name: cleanName,
    url: `/api/assets/${id}`,
    source: input.source,
    byteSize,
    tripoTaskId: input.tripoTaskId ?? null,
    createdAt: now,
    createdBy: input.actor,
  };
}

export async function listModelAssets(db: D1Database): Promise<StoredModelAssetSummary[]> {
  await ensureSchema(db);
  const res = await db
    .prepare(
      'SELECT id, name, source, mime_type, byte_size, chunk_count, tripo_task_id, created_at, created_by FROM model_assets ORDER BY created_at DESC LIMIT 120'
    )
    .all<ModelAssetRow>();

  return (res.results ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    url: `/api/assets/${row.id}`,
    source: row.source === 'tripo' ? 'tripo' : 'local',
    byteSize: Number(row.byte_size) || 0,
    tripoTaskId: row.tripo_task_id ?? null,
    createdAt: row.created_at,
    createdBy: row.created_by,
  }));
}

function toUint8ArrayChunk(val: unknown): Uint8Array {
  if (typeof val === 'string') {
    if (val.startsWith('b64:')) {
      return decodeBase64ToBytes(val.slice(4));
    }
    return decodeBase64ToBytes(val);
  }
  if (val instanceof Uint8Array) return val;
  if (val instanceof ArrayBuffer) return new Uint8Array(val);
  if (Array.isArray(val)) return new Uint8Array(val as number[]);
  if (val && typeof val === 'object' && 'buffer' in val) {
    const view = val as ArrayBufferView;
    return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  }
  return new Uint8Array(0);
}

export async function getModelAssetBinary(
  db: D1Database,
  id: string
): Promise<{ bytes: Uint8Array; mimeType: string; name: string } | null> {
  await ensureSchema(db);
  const meta = await db
    .prepare('SELECT id, name, mime_type, byte_size, chunk_count FROM model_assets WHERE id = ?')
    .bind(id)
    .first<Pick<ModelAssetRow, 'id' | 'name' | 'mime_type' | 'byte_size' | 'chunk_count'>>();

  if (!meta) return null;

  const expectedChunks = Math.max(1, Number(meta.chunk_count) || 1);
  const expectedSize = Number(meta.byte_size) || 0;
  const chunks: Uint8Array[] = [];

  for (let startIdx = 0; startIdx < expectedChunks; startIdx += MODEL_READ_BATCH_CHUNKS) {
    const endIdx = startIdx + MODEL_READ_BATCH_CHUNKS;
    const chunksRes = await db
      .prepare(
        'SELECT chunk_index, data FROM model_asset_chunks WHERE asset_id = ? AND chunk_index >= ? AND chunk_index < ? ORDER BY chunk_index ASC'
      )
      .bind(id, startIdx, endIdx)
      .all<{ chunk_index: number; data: unknown }>();
    for (const row of chunksRes.results ?? []) {
      chunks.push(toUint8ArrayChunk(row.data));
    }
  }

  const totalLen = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  if (totalLen === 0 || (expectedSize > 0 && totalLen !== expectedSize)) {
    return null;
  }

  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    bytes: merged,
    mimeType: meta.mime_type || 'model/gltf-binary',
    name: meta.name,
  };
}

export async function deleteModelAsset(db: D1Database, id: string): Promise<boolean> {
  await ensureSchema(db);
  await db.prepare('DELETE FROM model_asset_chunks WHERE asset_id = ?').bind(id).run();
  const res = await db.prepare('DELETE FROM model_assets WHERE id = ?').bind(id).run();
  return (res.meta?.changes ?? 0) > 0;
}
