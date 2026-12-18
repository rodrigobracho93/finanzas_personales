-- Retos matemáticos anti-bots para registro e inicio de sesión con correo.
CREATE TABLE IF NOT EXISTS auth_challenges (
  id         TEXT    PRIMARY KEY,
  answer     INTEGER NOT NULL,
  created_at TEXT    NOT NULL,
  expires_at TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_challenges_expires ON auth_challenges(expires_at);
