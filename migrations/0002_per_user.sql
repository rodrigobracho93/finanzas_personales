-- Un presupuesto por usuario (clave user_id). Reemplaza el presupuesto compartido inicial.
DROP TABLE IF EXISTS budget;
CREATE TABLE budget (
  user_id    TEXT    PRIMARY KEY,
  data       TEXT    NOT NULL,
  version    INTEGER NOT NULL,
  updated_at TEXT    NOT NULL
);
