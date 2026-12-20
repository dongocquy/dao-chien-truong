import {
  AuditLogEntry,
  cloneDefaultSystemConfig,
  sanitizeSystemConfig,
  StoredModelAssetSummary,
  StoredTextureAssetSummary,
  summarizeConfigDiff,
  SystemConfig,
  SystemConfigEnvelope,
} from '../shared/systemConfig';
import { randomHex } from './crypto';
import { D1Database, D1PreparedStatement } from './types';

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

  // One-time migration: promote legacy Lv.0 difficulty baseline to previous Lv.30 baseline
  const migKey = 'migration_baseline_diff_lv30_v1';
  const applied = await db
    .prepare('SELECT value FROM server_secrets WHERE key = ?')
    .bind(migKey)
    .first<{ value: string }>();

  if (!applied) {
    const row = await db
      .prepare('SELECT version, config_json FROM system_config WHERE id = 1')
      .first<{ version: number; config_json: string }>();
    const now = new Date().toISOString();

    if (row) {
      try {
        const parsed = sanitizeSystemConfig(JSON.parse(row.config_json));
        const d = parsed.difficulty;
        const isLegacyBaseline =
          Math.abs(d.baselinePlayerBonus - 0.3) < 0.001 &&
          Math.abs(d.baselinePlayerPower - 0.51) < 0.001 &&
          Math.abs(d.baselineResourceGain - 0.475) < 0.001 &&
          Math.abs(d.baselineMonsterHp - 1.7) < 0.001 &&
          Math.abs(d.baselineMonsterDamage - 1.7) < 0.001 &&
          Math.abs(d.baselineMonsterSpeed - 1.175) < 0.001 &&
          Math.abs(d.baselineMonsterFireRate - 1.21) < 0.001;

        if (isLegacyBaseline) {
          const defDiff = cloneDefaultSystemConfig().difficulty;
          const nextConfig: SystemConfig = {
            ...parsed,
            difficulty: {
              ...d,
              // If admin had previously set level to 30 to test, normalize back to 0 so it does not double-stack
              level: d.level === 30 ? 0 : d.level,
              baselinePlayerBonus: defDiff.baselinePlayerBonus,
              baselinePlayerPower: defDiff.baselinePlayerPower,
              baselineResourceGain: defDiff.baselineResourceGain,
              baselineMonsterHp: defDiff.baselineMonsterHp,
              baselineMonsterDamage: defDiff.baselineMonsterDamage,
              baselineMonsterSpeed: defDiff.baselineMonsterSpeed,
              baselineMonsterFireRate: defDiff.baselineMonsterFireRate,
            },
          };
          const nextVersion = (Number(row.version) || 1) + 1;
          await db
            .prepare(
              'UPDATE system_config SET version = ?, config_json = ?, updated_at = ?, updated_by = ? WHERE id = 1'
            )
            .bind(nextVersion, JSON.stringify(nextConfig), now, 'system')
            .run();
        }
      } catch {
        // Ignore malformed legacy JSON; fallback path handles it
      }
    }

    await db
      .prepare('INSERT OR IGNORE INTO server_secrets (key, value, created_at) VALUES (?, ?, ?)')
      .bind(migKey, '1', now)
      .run();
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

export const MODEL_CHUNK_BYTES = 256 * 1024; // 256 KB raw (~341 KB base64 per row, well under D1 row cap)
export const MAX_MODEL_BYTES = 80 * 1024 * 1024; // 80 MB max via chunked upload
export const MODEL_READ_BATCH_CHUNKS = 8; // Read 8 chunks (~2 MB raw) per D1 query

function encodeChunkBase64(bytes: Uint8Array): string {
  // 8 KB keeps String.fromCharCode under the Workers argument-stack limit.
  const step = 0x2000;
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += step) {
    const sub = bytes.subarray(i, Math.min(bytes.byteLength, i + step));
    binary += String.fromCharCode(...sub);
  }
  return `b64:${btoa(binary)}`;
}

async function insertModelChunks(db: D1Database, assetId: string, bytes: Uint8Array): Promise<void> {
  // Eight rows per round trip stays under the Worker subrequest cap for an 80 MB GLB.
  const batchSize = 8;
  let index = 0;
  for (let offset = 0; offset < bytes.byteLength; ) {
    const statements: D1PreparedStatement[] = [];
    for (let n = 0; n < batchSize && offset < bytes.byteLength; n += 1) {
      const end = Math.min(bytes.byteLength, offset + MODEL_CHUNK_BYTES);
      statements.push(
        db
          .prepare('INSERT INTO model_asset_chunks (asset_id, chunk_index, data) VALUES (?, ?, ?)')
          .bind(assetId, index, encodeChunkBase64(bytes.subarray(offset, end)))
      );
      index += 1;
      offset = end;
    }
    await db.batch(statements);
  }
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

export async function initModelAssetUpload(
  db: D1Database,
  input: {
    name: string;
    source: 'local' | 'tripo';
    byteSize: number;
    chunkCount: number;
    tripoTaskId?: string | null;
    actor: string;
  }
): Promise<{ id: string; chunkBytes: number }> {
  await ensureSchema(db);
  const id = `m3d_${randomHex(10)}`;
  const cleanName = input.name.trim().slice(0, 80) || `${id}.glb`;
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
      input.byteSize,
      input.chunkCount,
      input.tripoTaskId ?? null,
      now,
      input.actor
    )
    .run();

  return { id, chunkBytes: MODEL_CHUNK_BYTES };
}

export async function saveModelAssetChunk(
  db: D1Database,
  assetId: string,
  chunkIndex: number,
  bytes: Uint8Array
): Promise<boolean> {
  await ensureSchema(db);
  const meta = await db
    .prepare('SELECT chunk_count FROM model_assets WHERE id = ?')
    .bind(assetId)
    .first<{ chunk_count: number }>();
  if (!meta) return false;
  if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= Number(meta.chunk_count)) {
    return false;
  }

  const encoded = encodeChunkBase64(bytes);
  await db
    .prepare(
      'INSERT OR REPLACE INTO model_asset_chunks (asset_id, chunk_index, data) VALUES (?, ?, ?)'
    )
    .bind(assetId, chunkIndex, encoded)
    .run();
  return true;
}

export async function finalizeModelAssetUpload(
  db: D1Database,
  assetId: string
): Promise<StoredModelAssetSummary | null> {
  await ensureSchema(db);
  const meta = await db
    .prepare(
      'SELECT id, name, source, mime_type, byte_size, chunk_count, tripo_task_id, created_at, created_by FROM model_assets WHERE id = ?'
    )
    .bind(assetId)
    .first<ModelAssetRow>();
  if (!meta) return null;

  const countRow = await db
    .prepare('SELECT COUNT(*) as cnt FROM model_asset_chunks WHERE asset_id = ?')
    .bind(assetId)
    .first<{ cnt: number }>();
  const uploadedChunks = Number(countRow?.cnt ?? 0);
  if (uploadedChunks !== Number(meta.chunk_count)) {
    await deleteModelAsset(db, assetId);
    return null;
  }

  return {
    id: meta.id,
    name: meta.name,
    url: `/api/assets/${meta.id}`,
    source: meta.source === 'tripo' ? 'tripo' : 'local',
    byteSize: Number(meta.byte_size) || 0,
    tripoTaskId: meta.tripo_task_id ?? null,
    createdAt: meta.created_at,
    createdBy: meta.created_by,
  };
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
    await insertModelChunks(db, id, input.bytes);
  } catch (err) {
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
      "SELECT id, name, source, mime_type, byte_size, chunk_count, tripo_task_id, created_at, created_by FROM model_assets WHERE source != 'texture' ORDER BY created_at DESC LIMIT 120"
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

export async function saveTerrainTextureAsset(
  db: D1Database,
  input: {
    name: string;
    mimeType: 'image/webp' | 'image/jpeg' | 'image/png';
    bytes: Uint8Array;
    actor: string;
  }
): Promise<StoredTextureAssetSummary> {
  await ensureSchema(db);
  const id = `tex_${randomHex(10)}`;
  const cleanName = input.name.trim().slice(0, 80) || `${id}.webp`;
  const byteSize = input.bytes.byteLength;
  const chunkCount = Math.max(1, Math.ceil(byteSize / MODEL_CHUNK_BYTES));
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO model_assets (id, name, source, mime_type, byte_size, chunk_count, tripo_task_id, created_at, created_by)
       VALUES (?, ?, 'texture', ?, ?, ?, NULL, ?, ?)`
    )
    .bind(id, cleanName, input.mimeType, byteSize, chunkCount, now, input.actor)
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
    mimeType: input.mimeType,
    byteSize,
    createdAt: now,
    createdBy: input.actor,
  };
}

export async function listTerrainTextureAssets(db: D1Database): Promise<StoredTextureAssetSummary[]> {
  await ensureSchema(db);
  const res = await db
    .prepare(
      "SELECT id, name, source, mime_type, byte_size, chunk_count, tripo_task_id, created_at, created_by FROM model_assets WHERE source = 'texture' ORDER BY created_at DESC LIMIT 120"
    )
    .all<ModelAssetRow>();

  return (res.results ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    url: `/api/assets/${row.id}`,
    mimeType: row.mime_type || 'image/webp',
    byteSize: Number(row.byte_size) || 0,
    createdAt: row.created_at,
    createdBy: row.created_by,
  }));
}

export async function renameTerrainTextureAsset(
  db: D1Database,
  id: string,
  newName: string
): Promise<StoredTextureAssetSummary | null> {
  await ensureSchema(db);
  const cleanName = newName.trim().slice(0, 80);
  if (!cleanName) return null;

  const res = await db
    .prepare("UPDATE model_assets SET name = ? WHERE id = ? AND source = 'texture'")
    .bind(cleanName, id)
    .run();
  if ((res.meta?.changes ?? 0) === 0) return null;

  const row = await db
    .prepare(
      "SELECT id, name, source, mime_type, byte_size, chunk_count, tripo_task_id, created_at, created_by FROM model_assets WHERE id = ? AND source = 'texture'"
    )
    .bind(id)
    .first<ModelAssetRow>();
  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    url: `/api/assets/${row.id}`,
    mimeType: row.mime_type || 'image/webp',
    byteSize: Number(row.byte_size) || 0,
    createdAt: row.created_at,
    createdBy: row.created_by,
  };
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

export async function getModelAssetMeta(
  db: D1Database,
  id: string
): Promise<{
  id: string;
  name: string;
  mimeType: string;
  byteSize: number;
  chunkCount: number;
} | null> {
  await ensureSchema(db);
  const meta = await db
    .prepare('SELECT id, name, mime_type, byte_size, chunk_count FROM model_assets WHERE id = ?')
    .bind(id)
    .first<Pick<ModelAssetRow, 'id' | 'name' | 'mime_type' | 'byte_size' | 'chunk_count'>>();
  if (!meta) return null;
  return {
    id: meta.id,
    name: meta.name,
    mimeType: meta.mime_type || 'model/gltf-binary',
    byteSize: Number(meta.byte_size) || 0,
    chunkCount: Math.max(1, Number(meta.chunk_count) || 1),
  };
}

export async function getModelAssetChunkRange(
  db: D1Database,
  id: string,
  startIdx: number,
  endIdx: number
): Promise<Uint8Array[]> {
  const chunksRes = await db
    .prepare(
      'SELECT chunk_index, data FROM model_asset_chunks WHERE asset_id = ? AND chunk_index >= ? AND chunk_index < ? ORDER BY chunk_index ASC'
    )
    .bind(id, startIdx, endIdx)
    .all<{ chunk_index: number; data: unknown }>();
  return (chunksRes.results ?? []).map((row) => toUint8ArrayChunk(row.data));
}

export async function getModelAssetBinary(
  db: D1Database,
  id: string
): Promise<{ bytes: Uint8Array; mimeType: string; name: string } | null> {
  const meta = await getModelAssetMeta(db, id);
  if (!meta) return null;

  const chunks: Uint8Array[] = [];
  for (let startIdx = 0; startIdx < meta.chunkCount; startIdx += MODEL_READ_BATCH_CHUNKS) {
    const batch = await getModelAssetChunkRange(db, id, startIdx, startIdx + MODEL_READ_BATCH_CHUNKS);
    chunks.push(...batch);
  }

  const totalLen = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  if (totalLen === 0 || (meta.byteSize > 0 && totalLen !== meta.byteSize)) {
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
    mimeType: meta.mimeType,
    name: meta.name,
  };
}

export async function deleteModelAsset(db: D1Database, id: string): Promise<boolean> {
  await ensureSchema(db);
  await db.prepare('DELETE FROM model_asset_chunks WHERE asset_id = ?').bind(id).run();
  const res = await db.prepare('DELETE FROM model_assets WHERE id = ?').bind(id).run();
  return (res.meta?.changes ?? 0) > 0;
}

export async function renameModelAsset(
  db: D1Database,
  id: string,
  newName: string
): Promise<StoredModelAssetSummary | null> {
  await ensureSchema(db);
  const cleanName = newName.trim().slice(0, 80);
  if (!cleanName) return null;

  const res = await db
    .prepare('UPDATE model_assets SET name = ? WHERE id = ?')
    .bind(cleanName, id)
    .run();
  if ((res.meta?.changes ?? 0) === 0) return null;

  const row = await db
    .prepare(
      'SELECT id, name, source, mime_type, byte_size, chunk_count, tripo_task_id, created_at, created_by FROM model_assets WHERE id = ?'
    )
    .bind(id)
    .first<ModelAssetRow>();
  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    url: `/api/assets/${row.id}`,
    source: row.source === 'tripo' ? 'tripo' : 'local',
    byteSize: Number(row.byte_size) || 0,
    tripoTaskId: row.tripo_task_id ?? null,
    createdAt: row.created_at,
    createdBy: row.created_by,
  };
}
