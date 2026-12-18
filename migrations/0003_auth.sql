-- Cuentas, sesiones, roles y aprobación de opciones avanzadas (MCP/IA).
CREATE TABLE IF NOT EXISTS users (
  id                TEXT    PRIMARY KEY,
  email             TEXT    NOT NULL UNIQUE,
  name              TEXT    NOT NULL DEFAULT '',
  picture           TEXT,
  role              TEXT    NOT NULL DEFAULT 'editor' CHECK (role IN ('admin', 'editor', 'viewer')),
  advanced_approved INTEGER NOT NULL DEFAULT 0,
  active            INTEGER NOT NULL DEFAULT 1,
  provider          TEXT    NOT NULL DEFAULT 'password' CHECK (provider IN ('password', 'google')),
  password_hash     TEXT,
  google_sub        TEXT    UNIQUE,
  created_at        TEXT    NOT NULL,
  last_login_at     TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS mcp_tokens (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label        TEXT NOT NULL DEFAULT '',
  token_hash   TEXT NOT NULL UNIQUE,
  created_at   TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at   TEXT
);
CREATE INDEX IF NOT EXISTS idx_mcp_tokens_user ON mcp_tokens(user_id);
