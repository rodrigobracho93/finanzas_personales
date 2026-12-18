/**
 * D1 en memoria para las pruebas del Worker. Implementa solo las consultas que usa la app.
 * No se incluye en el build de producción (solo lo importan los archivos *.test.ts).
 */

export interface FakeUser {
  id: string;
  email: string;
  name: string;
  picture: string | null;
  role: "admin" | "editor" | "viewer";
  advanced_approved: number;
  active: number;
  provider: "password" | "google";
  password_hash: string | null;
  google_sub: string | null;
  accent_color: string;
  created_at: string;
  last_login_at: string | null;
}

export interface FakeSession {
  token_hash: string;
  user_id: string;
  created_at: string;
  expires_at: string;
}

export interface FakeMcpToken {
  id: string;
  user_id: string;
  label: string;
  token_hash: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface FakeBudget {
  data: string;
  version: number;
  updated_at: string;
}

export interface FakeChallenge {
  id: string;
  answer: number;
  created_at: string;
  expires_at: string;
}

export interface FakeState {
  users: Map<string, FakeUser>;
  sessions: Map<string, FakeSession>;
  mcpTokens: Map<string, FakeMcpToken>;
  budgets: Map<string, FakeBudget>;
  challenges: Map<string, FakeChallenge>;
}

const ok = (changes = 1) => ({ meta: { changes } });
const clone = <T extends object>(v: T): T => ({ ...v });

function first(sql: string, a: any[], s: FakeState): unknown {
  if (sql.includes("FROM sessions s JOIN users u")) {
    const sess = s.sessions.get(a[0]);
    if (!sess || sess.expires_at <= a[1]) return null;
    const u = s.users.get(sess.user_id);
    if (!u || u.active !== 1) return null;
    return clone(u);
  }
  if (sql.includes("FROM mcp_tokens t JOIN users u")) {
    const t = [...s.mcpTokens.values()].find((x) => x.token_hash === a[0] && !x.revoked_at);
    if (!t) return null;
    const u = s.users.get(t.user_id);
    if (!u || u.active !== 1) return null;
    return { token_id: t.id, user_id: t.user_id, role: u.role, advanced_approved: u.advanced_approved };
  }
  if (sql.startsWith("SELECT 1 AS ok FROM mcp_tokens")) {
    return [...s.mcpTokens.values()].some((x) => !x.revoked_at) ? { ok: 1 } : null;
  }
  if (sql.includes("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1")) {
    return { n: [...s.users.values()].filter((u) => u.role === "admin" && u.active === 1).length };
  }
  if (sql.includes("SELECT COUNT(*) AS n FROM mcp_tokens WHERE user_id = ? AND revoked_at IS NULL")) {
    return { n: [...s.mcpTokens.values()].filter((x) => x.user_id === a[0] && !x.revoked_at).length };
  }
  if (sql.includes("SELECT COUNT(*) AS n FROM users")) {
    return { n: s.users.size };
  }
  if (sql.includes("FROM users WHERE role = 'admin' AND active = 1 ORDER BY created_at ASC LIMIT 1")) {
    const admins = [...s.users.values()].filter((u) => u.role === "admin" && u.active === 1).sort((x, y) => x.created_at.localeCompare(y.created_at));
    return admins[0] ? { id: admins[0].id } : null;
  }
  if (sql.includes("FROM users WHERE email = ?")) {
    const u = [...s.users.values()].find((x) => x.email === a[0]);
    return u ? clone(u) : null;
  }
  if (sql.includes("FROM users WHERE google_sub = ?")) {
    const u = [...s.users.values()].find((x) => x.google_sub === a[0]);
    return u ? clone(u) : null;
  }
  if (sql.includes("FROM users WHERE id = ?")) {
    const u = s.users.get(a[0]);
    return u ? clone(u) : null;
  }
  if (sql.includes("FROM budget WHERE user_id = ?")) {
    const b = s.budgets.get(a[0]);
    return b ? clone(b) : null;
  }
  if (sql.includes("FROM auth_challenges WHERE id = ?")) {
    const ch = s.challenges.get(a[0]);
    return ch ? { answer: ch.answer, expires_at: ch.expires_at } : null;
  }
  throw new Error("first() no soportado: " + sql);
}

function all(sql: string, a: any[], s: FakeState): unknown[] {
  if (sql.includes("FROM users ORDER BY created_at ASC")) {
    return [...s.users.values()].sort((x, y) => x.created_at.localeCompare(y.created_at)).map(clone);
  }
  if (sql.includes("FROM mcp_tokens WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC")) {
    return [...s.mcpTokens.values()]
      .filter((x) => x.user_id === a[0] && !x.revoked_at)
      .sort((x, y) => y.created_at.localeCompare(x.created_at))
      .map((x) => ({ id: x.id, label: x.label, created_at: x.created_at, last_used_at: x.last_used_at }));
  }
  throw new Error("all() no soportado: " + sql);
}

function run(sql: string, a: any[], s: FakeState) {
  if (sql.startsWith("INSERT INTO sessions")) {
    if (s.sessions.has(a[0])) return ok(0);
    s.sessions.set(a[0], { token_hash: a[0], user_id: a[1], created_at: a[2], expires_at: a[3] });
    return ok(1);
  }
  if (sql.startsWith("DELETE FROM sessions WHERE token_hash = ?")) {
    return ok(s.sessions.delete(a[0]) ? 1 : 0);
  }
  if (sql.startsWith("DELETE FROM sessions WHERE user_id = ?")) {
    let n = 0;
    for (const [k, v] of s.sessions) {
      if (v.user_id === a[0]) {
        s.sessions.delete(k);
        n++;
      }
    }
    return ok(n);
  }
  if (sql.startsWith("INSERT INTO users")) {
    const provider = sql.includes("'google'") ? "google" : "password";
    const u: FakeUser =
      provider === "google"
        ? {
            id: a[0],
            email: a[1],
            name: a[2],
            picture: a[3] ?? null,
            role: a[4],
            advanced_approved: a[5],
            active: 1,
            provider: "google",
            password_hash: null,
            google_sub: a[6],
            accent_color: "#1d4f91",
            created_at: a[7],
            last_login_at: a[8],
          }
        : {
            id: a[0],
            email: a[1],
            name: a[2],
            picture: null,
            role: a[3],
            advanced_approved: a[4],
            active: 1,
            provider: "password",
            password_hash: a[5],
            google_sub: null,
            accent_color: "#1d4f91",
            created_at: a[6],
            last_login_at: a[7],
          };
    if ([...s.users.values()].some((x) => x.email === u.email || x.id === u.id)) return ok(0);
    s.users.set(u.id, u);
    return ok(1);
  }
  if (sql.startsWith("UPDATE users SET last_login_at = ? WHERE id = ?")) {
    const u = s.users.get(a[1]);
    if (!u) return ok(0);
    u.last_login_at = a[0];
    return ok(1);
  }
  if (sql.startsWith("UPDATE users SET google_sub = ?")) {
    const u = s.users.get(a[6]);
    if (!u) return ok(0);
    Object.assign(u, { google_sub: a[0], name: a[1], picture: a[2], role: a[3], advanced_approved: a[4], last_login_at: a[5] });
    return ok(1);
  }
  if (sql.startsWith("UPDATE users SET accent_color = ? WHERE id = ?")) {
    const u = s.users.get(a[1]);
    if (!u) return ok(0);
    u.accent_color = a[0];
    return ok(1);
  }
  if (sql.startsWith("UPDATE users SET role = ?, advanced_approved = ?, active = ? WHERE id = ?")) {
    const u = s.users.get(a[3]);
    if (!u) return ok(0);
    Object.assign(u, { role: a[0], advanced_approved: a[1], active: a[2] });
    return ok(1);
  }
  if (sql.startsWith("INSERT INTO mcp_tokens")) {
    s.mcpTokens.set(a[0], {
      id: a[0],
      user_id: a[1],
      label: a[2],
      token_hash: a[3],
      created_at: a[4],
      last_used_at: null,
      revoked_at: null,
    });
    return ok(1);
  }
  if (sql.startsWith("UPDATE mcp_tokens SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL")) {
    const t = s.mcpTokens.get(a[1]);
    if (!t || t.user_id !== a[2] || t.revoked_at) return ok(0);
    t.revoked_at = a[0];
    return ok(1);
  }
  if (sql.startsWith("UPDATE mcp_tokens SET last_used_at = ? WHERE id = ?")) {
    const t = s.mcpTokens.get(a[1]);
    if (!t) return ok(0);
    t.last_used_at = a[0];
    return ok(1);
  }
  if (sql.startsWith("INSERT INTO auth_challenges")) {
    s.challenges.set(a[0], { id: a[0], answer: a[1], created_at: a[2], expires_at: a[3] });
    return ok(1);
  }
  if (sql.startsWith("DELETE FROM auth_challenges WHERE id = ?")) {
    return ok(s.challenges.delete(a[0]) ? 1 : 0);
  }
  if (sql.startsWith("DELETE FROM auth_challenges WHERE expires_at <= ?")) {
    let n = 0;
    for (const [k, v] of s.challenges) {
      if (v.expires_at <= a[0]) {
        s.challenges.delete(k);
        n++;
      }
    }
    return ok(n);
  }
  if (sql.startsWith("UPDATE budget SET user_id = ? WHERE user_id = 'default'")) {
    if (s.budgets.has(a[1]) || !s.budgets.has("default")) return ok(0);
    const b = s.budgets.get("default")!;
    s.budgets.delete("default");
    s.budgets.set(a[0], b);
    return ok(1);
  }
  if (sql.startsWith("INSERT INTO budget")) {
    if (s.budgets.has(a[0])) return ok(0);
    s.budgets.set(a[0], { data: a[1], version: 1, updated_at: a[2] });
    return ok(1);
  }
  if (sql.startsWith("UPDATE budget SET data = ?, version = version + 1")) {
    const b = s.budgets.get(a[2]);
    if (!b || b.version !== a[3]) return ok(0);
    s.budgets.set(a[2], { data: a[0], version: b.version + 1, updated_at: a[1] });
    return ok(1);
  }
  throw new Error("run() no soportado: " + sql);
}

export function createFakeDB() {
  const state: FakeState = { users: new Map(), sessions: new Map(), mcpTokens: new Map(), budgets: new Map(), challenges: new Map() };
  const statement = (sqlRaw: string, args: any[]) => {
    const sql = sqlRaw.replace(/\s+/g, " ").trim();
    return {
      async first() {
        return first(sql, args, state);
      },
      async all() {
        return { results: all(sql, args, state) };
      },
      async run() {
        return run(sql, args, state);
      },
    };
  };
  const db = {
    prepare(sql: string) {
      const base = statement(sql, []);
      return {
        ...base,
        bind(...args: any[]) {
          return statement(sql, args);
        },
      };
    },
  };
  return { db, state };
}
