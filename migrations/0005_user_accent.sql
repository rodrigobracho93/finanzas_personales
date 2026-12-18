-- Color de acento elegido por cada usuario (se guarda en su cuenta).
ALTER TABLE users ADD COLUMN accent_color TEXT NOT NULL DEFAULT '#1d4f91';
