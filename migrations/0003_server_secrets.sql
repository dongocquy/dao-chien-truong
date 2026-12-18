-- Persistent server signing secrets shared across Cloudflare Workers isolates
CREATE TABLE IF NOT EXISTS server_secrets (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  created_at TEXT NOT NULL
);
