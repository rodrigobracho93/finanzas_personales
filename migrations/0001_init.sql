-- Un único presupuesto compartido por las personas que Cloudflare Access deje entrar.
CREATE TABLE IF NOT EXISTS budget (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  data       TEXT    NOT NULL,
  version    INTEGER NOT NULL,
  updated_at TEXT    NOT NULL,
  updated_by TEXT    NOT NULL
);
