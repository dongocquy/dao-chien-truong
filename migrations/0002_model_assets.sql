-- Red Falcon: 3D Model Asset Storage (Chunked GLB blobs for D1 compatibility)
-- Apply locally: npx wrangler d1 migrations apply red-falcon-db --local
-- Apply remote:  npx wrangler d1 migrations apply red-falcon-db --remote

CREATE TABLE IF NOT EXISTS model_assets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'local',
  mime_type TEXT NOT NULL DEFAULT 'model/gltf-binary',
  byte_size INTEGER NOT NULL,
  chunk_count INTEGER NOT NULL,
  tripo_task_id TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT 'admin'
);

CREATE INDEX IF NOT EXISTS idx_model_assets_created ON model_assets (created_at DESC);

CREATE TABLE IF NOT EXISTS model_asset_chunks (
  asset_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY (asset_id, chunk_index),
  FOREIGN KEY (asset_id) REFERENCES model_assets(id) ON DELETE CASCADE
);
