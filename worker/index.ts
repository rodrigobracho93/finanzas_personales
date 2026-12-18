import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { MAX_BODY_BYTES, saveRequestSchema } from "../src/shared/schema";
import { emptyBudget } from "../src/shared/defaults";
import { canEditBudget, canUseAdvanced, type AdminUser, type AuthProvider, type AuthUser, type McpTokenInfo, type Role } from "../src/shared/auth";
import { DEFAULT_ACCENT, normalizeAccent } from "../src/shared/appearance";
import { getOfficialRate } from "./exchange";
import { handleMcpRequest } from "./mcp";
import {
  adminUserPatchSchema,
  CAPTCHA_TTL_MS,
  googleAuthSchema,
  hashPassword,
  isLocalHost,
  loginSchema,
  makeCaptcha,
  mcpTokenCreateSchema,
  MCP_TOKEN_PREFIX,
  MAX_MCP_TOKENS_PER_USER,
  normalizeEmail,
  parseAdminEmails,
  preferencesSchema,
  randomToken,
  registerSchema,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  sha256Hex,
  verifyGoogleIdToken,
  verifyPassword,
  verifyTurnstile,
} from "./auth";

type Bindings = {
  API_LIMITER?: RateLimit;
  AUTH_LIMITER?: RateLimit;
  MCP_TOKEN?: string;
  DEV_BYPASS_AUTH?: string;
  DEV_BYPASS_TURNSTILE?: string;
  GOOGLE_CLIENT_ID?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  ADMIN_EMAILS?: string;
  DB: D1Database;
  ASSETS: Fetcher;
};
type Env = { Bindings: Bindings; Variables: { user: AuthUser | null } };

interface UserRow {
  id: string;
  email: string;
  name: string;
  picture: string | null;
  role: Role;
  advanced_approved: number;
  active: number;
  provider: AuthProvider;
  password_hash: string | null;
  google_sub: string | null;
  accent_color: string;
  created_at: string;
  last_login_at: string | null;
}

const USER_COLS = "id, email, name, picture, role, advanced_approved, active, provider, password_hash, google_sub, accent_color, created_at, last_login_at";
const SESSION_USER_COLS =
  "u.id, u.email, u.name, u.picture, u.role, u.advanced_approved, u.active, u.provider, u.accent_color, u.created_at";

const toAuthUser = (row: UserRow): AuthUser => ({
  id: row.id,
  email: row.email,
  name: row.name,
  picture: row.picture,
  role: row.role,
  provider: row.provider,
  advancedApproved: row.role === "admin" || row.advanced_approved === 1,
  accentColor: normalizeAccent(row.accent_color),
  createdAt: row.created_at,
});

const toAdminUser = (row: UserRow): AdminUser => ({
  ...toAuthUser(row),
  active: row.active === 1,
  lastLoginAt: row.last_login_at,
});

const enc = new TextEncoder();

function constantTimeEqual(a: string, b: string): boolean {
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i]! ^ bb[i]!;
  return diff === 0;
}

const app = new Hono<Env>();

async function limited(limiter: RateLimit | undefined, key: string) {
  if (!limiter) return false;
  const { success } = await limiter.limit({ key });
  return !success;
}

const clientIp = (c: Context<Env>) => c.req.header("CF-Connecting-IP") ?? "x";

const MCP_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
};

function applyMcpCors(c: Context<Env>) {
  for (const [k, v] of Object.entries(MCP_CORS_HEADERS)) c.header(k, v);
}

app.use("*", async (c, next) => {
  await next();
  c.res.headers.set("X-Content-Type-Options", "nosniff");
  c.res.headers.set("X-Frame-Options", "DENY");
  c.res.headers.set("Referrer-Policy", "same-origin");
  c.res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  c.res.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; img-src 'self' data: https://*.googleusercontent.com; font-src 'self' data:; connect-src 'self' https://accounts.google.com/gsi/ https://challenges.cloudflare.com; frame-src https://accounts.google.com/gsi/ https://challenges.cloudflare.com; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  );
});

/* ───────────── Servidor MCP remoto (/mcp) ───────────── */

app.options("/mcp", (c) => {
  applyMcpCors(c);
  return c.body(null, 204);
});

app.all("/mcp", bodyLimit({ maxSize: 32 * 1024, onError: (c) => c.json({ error: "Cuerpo demasiado grande" }, 413) }), async (c) => {
  applyMcpCors(c);
  c.header("Cache-Control", "no-store");
  if (await limited(c.env.API_LIMITER, `mcp_ip:${clientIp(c)}`)) {
    return c.json({ error: "Demasiadas solicitudes" }, 429);
  }

  const expected = c.env.MCP_TOKEN?.trim();
  const host = new URL(c.req.url).hostname;
  const localBypass = !expected && c.env.DEV_BYPASS_AUTH === "true" && (host === "localhost" || host === "127.0.0.1");
  const header = c.req.header("Authorization") ?? "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7).trim() : "";

  let mcpUserId = "default";
  let mcpScope = "budget:read budget:write";
  let tokenId: string | null = null;

  if (bearer) {
    if (expected && constantTimeEqual(bearer, expected)) {
      // Token heredado (MCP_TOKEN): actúa como el primer administrador activo o como "default" si aún no hay usuarios.
      const admin = await c.env.DB.prepare("SELECT id FROM users WHERE role = 'admin' AND active = 1 ORDER BY created_at ASC LIMIT 1").first<{ id: string }>();
      mcpUserId = admin?.id ?? "default";
      mcpScope = "budget:read budget:write";
    } else {
      const tokenHash = await sha256Hex(bearer);
      const row = await c.env.DB.prepare(
        "SELECT t.id AS token_id, t.user_id, u.role, u.advanced_approved FROM mcp_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ? AND t.revoked_at IS NULL AND u.active = 1",
      )
        .bind(tokenHash)
        .first<{ token_id: string; user_id: string; role: Role; advanced_approved: number }>();
      if (!row) return c.json({ error: "Autenticación requerida" }, 401);
      if (!(row.role === "admin" || row.advanced_approved === 1)) {
        return c.json({ error: "Las opciones avanzadas requieren aprobación del administrador." }, 403);
      }
      mcpUserId = row.user_id;
      mcpScope = row.role === "viewer" ? "budget:read" : "budget:read budget:write";
      tokenId = row.token_id;
    }
  } else if (!localBypass) {
    const anyToken = await c.env.DB.prepare("SELECT 1 AS ok FROM mcp_tokens WHERE revoked_at IS NULL LIMIT 1").first<{ ok: number }>();
    if (!expected && !anyToken) {
      return c.json({ error: "MCP no configurado: define el secreto MCP_TOKEN o crea un token MCP en tu perfil" }, 503);
    }
    return c.json({ error: "Autenticación requerida" }, 401);
  }

  if (tokenId) {
    await c.env.DB.prepare("UPDATE mcp_tokens SET last_used_at = ? WHERE id = ?").bind(new Date().toISOString(), tokenId).run();
  }

  let parsedBody: unknown;
  if (c.req.method === "POST") {
    try {
      parsedBody = await c.req.json();
    } catch {
      return c.json({ error: "JSON inválido" }, 400);
    }
    if (Array.isArray(parsedBody)) {
      return c.json({ error: "No se permiten lotes JSON-RPC en /mcp" }, 400);
    }
  }

  const res = await handleMcpRequest(c.req.raw, c.env.DB, mcpUserId, mcpScope, parsedBody);
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(MCP_CORS_HEADERS)) headers.set(k, v);
  headers.set("Cache-Control", "no-store");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
});

/* ───────────── Utilidades de autenticación ───────────── */

async function sessionUser(c: Context<Env>): Promise<AuthUser | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await c.env.DB.prepare(
    `SELECT ${SESSION_USER_COLS} FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`,
  )
    .bind(tokenHash, new Date().toISOString())
    .first<UserRow>();
  return row ? toAuthUser(row) : null;
}

async function createSession(c: Context<Env>, userId: string): Promise<void> {
  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
  await c.env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(tokenHash, userId, now.toISOString(), expires.toISOString())
    .run();
  const secure = new URL(c.req.url).protocol === "https:";
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

async function authLimited(c: Context<Env>, email?: string): Promise<boolean> {
  if (await limited(c.env.AUTH_LIMITER, `auth_ip:${clientIp(c)}`)) return true;
  if (email && (await limited(c.env.AUTH_LIMITER, `auth_email:${email}`))) return true;
  return false;
}

type BotCheck = { ok: true } | { ok: false; status: 403 | 503; error: string };

/** Verificación adicional con Cloudflare Turnstile. En producción falla cerrado si falta configurarla. */
async function checkBot(c: Context<Env>, token: string | undefined): Promise<BotCheck> {
  const secret = c.env.TURNSTILE_SECRET_KEY?.trim();
  if (secret) {
    const passed = await verifyTurnstile(secret, token ?? "", c.req.header("CF-Connecting-IP"));
    if (!passed) return { ok: false, status: 403, error: "No pudimos verificar que seas una persona. Intenta de nuevo." };
    return { ok: true };
  }
  const host = new URL(c.req.url).hostname;
  if (c.env.DEV_BYPASS_TURNSTILE === "true" && isLocalHost(host)) return { ok: true };
  return {
    ok: false,
    status: 503,
    error: "El acceso con correo no está disponible: falta configurar la verificación anti-bots (Turnstile).",
  };
}

type CaptchaCheck = { ok: true } | { ok: false; error: string };

/** Valida y consume (un solo uso) un reto matemático anti-bots. */
async function checkCaptcha(c: Context<Env>, id: string, answer: number): Promise<CaptchaCheck> {
  const row = await c.env.DB.prepare("SELECT answer, expires_at FROM auth_challenges WHERE id = ?").bind(id).first<{ answer: number; expires_at: string }>();
  // Se borra siempre para que el mismo reto no se pueda reutilizar.
  if (row) await c.env.DB.prepare("DELETE FROM auth_challenges WHERE id = ?").bind(id).run();
  if (!row || row.expires_at <= new Date().toISOString()) return { ok: false, error: "El código de seguridad expiró. Inténtalo de nuevo." };
  if (Number(row.answer) !== answer) return { ok: false, error: "Código de seguridad incorrecto." };
  return { ok: true };
}

async function userCount(db: D1Database): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM users").first<{ n: number }>();
  return Number(row?.n ?? 0);
}

/** El primer administrador hereda el presupuesto de la versión de un solo usuario (user_id = "default"). */
async function claimLegacyBudget(db: D1Database, adminId: string): Promise<void> {
  await db
    .prepare("UPDATE budget SET user_id = ? WHERE user_id = 'default' AND NOT EXISTS (SELECT 1 FROM budget WHERE user_id = ?)")
    .bind(adminId, adminId)
    .run();
}

/* ───────────── API de la aplicación web ───────────── */

app.get("/api/exchange-rate", async (c) => {
  if (await limited(c.env.API_LIMITER, `ip:${clientIp(c)}`)) return c.json({ error: "Demasiadas solicitudes" }, 429);
  try {
    const rate = await getOfficialRate();
    c.header("Cache-Control", "public, max-age=900");
    return c.json(rate);
  } catch {
    c.header("Cache-Control", "no-store");
    return c.json({ error: "No se pudo consultar el tipo de cambio oficial" }, 502);
  }
});

app.use("/api/*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  c.header("X-Content-Type-Options", "nosniff");
  if (await limited(c.env.API_LIMITER, `ip:${clientIp(c)}`)) {
    return c.json({ error: "Demasiadas solicitudes. Espera un momento." }, 429);
  }
  if (c.req.method !== "GET" && c.req.method !== "HEAD") {
    const origin = c.req.header("Origin");
    if (!origin || origin !== new URL(c.req.url).origin) return c.json({ error: "Origen no permitido" }, 403);
    if (!c.req.header("Content-Type")?.startsWith("application/json")) {
      return c.json({ error: "Content-Type debe ser application/json" }, 415);
    }
  }
  c.set("user", await sessionUser(c));
  await next();
});

const smallBody = bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.json({ error: "Cuerpo demasiado grande" }, 413) });
app.use("/api/auth/*", smallBody);
app.use("/api/admin/*", smallBody);
app.use("/api/mcp/*", smallBody);

/* ───────────── Autenticación ───────────── */

app.get("/api/auth/config", async (c) => {
  const total = await userCount(c.env.DB);
  return c.json({
    googleClientId: c.env.GOOGLE_CLIENT_ID?.trim() || null,
    turnstileSiteKey: c.env.TURNSTILE_SITE_KEY?.trim() || null,
    hasUsers: total > 0,
  });
});

app.get("/api/auth/me", (c) => c.json({ user: c.get("user") }));

app.get("/api/auth/captcha", async (c) => {
  const challenge = makeCaptcha();
  const now = Date.now();
  await c.env.DB.prepare("DELETE FROM auth_challenges WHERE expires_at <= ?").bind(new Date(now).toISOString()).run();
  await c.env.DB.prepare("INSERT INTO auth_challenges (id, answer, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(challenge.id, challenge.answer, new Date(now).toISOString(), new Date(now + CAPTCHA_TTL_MS).toISOString())
    .run();
  return c.json({ id: challenge.id, question: challenge.question });
});

app.post("/api/auth/register", async (c) => {
  const parsed = registerSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? "Datos inválidos." }, 400);
  const email = normalizeEmail(parsed.data.email);
  if (await authLimited(c, email)) return c.json({ error: "Demasiados intentos. Espera un momento." }, 429);
  if (parsed.data.website && parsed.data.website.trim() !== "") return c.json({ error: "No se pudo completar la solicitud." }, 400);
  const cap = await checkCaptcha(c, parsed.data.captchaId, parsed.data.captchaAnswer);
  if (!cap.ok) return c.json({ error: cap.error }, 400);
  const bot = await checkBot(c, parsed.data.turnstileToken);
  if (!bot.ok) return c.json({ error: bot.error }, bot.status);

  const existing = await c.env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first<{ id: string }>();
  if (existing) return c.json({ error: "Ya existe una cuenta con ese correo." }, 409);

  const first = (await userCount(c.env.DB)) === 0;
  const role: Role = first ? "admin" : "editor";
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = await hashPassword(parsed.data.password);
  try {
    await c.env.DB.prepare(
      "INSERT INTO users (id, email, name, picture, role, advanced_approved, active, provider, password_hash, google_sub, created_at, last_login_at) VALUES (?, ?, ?, NULL, ?, ?, 1, 'password', ?, NULL, ?, ?)",
    )
      .bind(id, email, parsed.data.name, role, role === "admin" ? 1 : 0, passwordHash, now, now)
      .run();
  } catch {
    return c.json({ error: "No se pudo crear la cuenta. Intenta de nuevo." }, 409);
  }
  if (role === "admin") await claimLegacyBudget(c.env.DB, id);
  await createSession(c, id);
  const user: AuthUser = {
    id,
    email,
    name: parsed.data.name,
    picture: null,
    role,
    provider: "password",
    advancedApproved: role === "admin",
    accentColor: DEFAULT_ACCENT,
    createdAt: now,
  };
  return c.json({ user }, 201);
});

app.post("/api/auth/login", async (c) => {
  const parsed = loginSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? "Datos inválidos." }, 400);
  const email = normalizeEmail(parsed.data.email);
  if (await authLimited(c, email)) return c.json({ error: "Demasiados intentos. Espera un momento." }, 429);
  if (parsed.data.website && parsed.data.website.trim() !== "") return c.json({ error: "No se pudo completar la solicitud." }, 400);
  const cap = await checkCaptcha(c, parsed.data.captchaId, parsed.data.captchaAnswer);
  if (!cap.ok) return c.json({ error: cap.error }, 400);
  const bot = await checkBot(c, parsed.data.turnstileToken);
  if (!bot.ok) return c.json({ error: bot.error }, bot.status);

  const row = await c.env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE email = ?`).bind(email).first<UserRow>();
  const valid = await verifyPassword(parsed.data.password, row?.provider === "password" ? row?.password_hash : null);
  if (!row || !valid) return c.json({ error: "Correo o contraseña incorrectos." }, 401);
  if (row.active !== 1) return c.json({ error: "Tu cuenta está suspendida. Contacta al administrador." }, 403);

  const now = new Date().toISOString();
  await c.env.DB.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").bind(now, row.id).run();
  await createSession(c, row.id);
  return c.json({ user: toAuthUser({ ...row, last_login_at: now }) });
});

app.post("/api/auth/google", async (c) => {
  const parsed = googleAuthSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? "Credencial inválida." }, 400);
  const clientId = c.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) return c.json({ error: "El inicio de sesión con Google no está configurado." }, 503);
  if (await authLimited(c)) return c.json({ error: "Demasiados intentos. Espera un momento." }, 429);

  let identity;
  try {
    identity = await verifyGoogleIdToken(parsed.data.credential, clientId);
  } catch {
    return c.json({ error: "No se pudo verificar tu cuenta de Google." }, 401);
  }

  const now = new Date().toISOString();
  const adminEmails = parseAdminEmails(c.env.ADMIN_EMAILS);
  let row = await c.env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE google_sub = ?`).bind(identity.sub).first<UserRow>();
  if (!row) row = await c.env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE email = ?`).bind(identity.email).first<UserRow>();

  if (row) {
    if (row.active !== 1) return c.json({ error: "Tu cuenta está suspendida. Contacta al administrador." }, 403);
    // No vinculamos automáticamente una cuenta de correo/contraseña sin verificar al correo de Google
    // para evitar que alguien registre el correo de otra persona y luego herede su sesión de Google.
    if (row.provider !== "google" && !row.google_sub) {
      return c.json({ error: "Ya existe una cuenta con ese correo. Inicia sesión con tu contraseña." }, 409);
    }
    if (row.google_sub && row.google_sub !== identity.sub) {
      return c.json({ error: "Ese correo ya está vinculado a otra cuenta de Google." }, 409);
    }
    const promote = adminEmails.includes(identity.email) && row.role !== "admin";
    const nextRole: Role = promote ? "admin" : row.role;
    const nextApproved = nextRole === "admin" ? 1 : row.advanced_approved;
    const nextName = row.name || identity.name || identity.email.split("@")[0] || "Usuario";
    const nextPicture = identity.picture ?? row.picture;
    await c.env.DB.prepare("UPDATE users SET google_sub = ?, name = ?, picture = ?, role = ?, advanced_approved = ?, last_login_at = ? WHERE id = ?")
      .bind(identity.sub, nextName, nextPicture, nextRole, nextApproved, now, row.id)
      .run();
    if (nextRole === "admin") await claimLegacyBudget(c.env.DB, row.id);
    row = { ...row, google_sub: identity.sub, name: nextName, picture: nextPicture, role: nextRole, advanced_approved: nextApproved, last_login_at: now };
  } else {
    const first = (await userCount(c.env.DB)) === 0;
    const role: Role = first || adminEmails.includes(identity.email) ? "admin" : "editor";
    const id = crypto.randomUUID();
    const name = identity.name || identity.email.split("@")[0] || "Usuario";
    await c.env.DB.prepare(
      "INSERT INTO users (id, email, name, picture, role, advanced_approved, active, provider, password_hash, google_sub, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, 1, 'google', NULL, ?, ?, ?)",
    )
      .bind(id, identity.email, name, identity.picture, role, role === "admin" ? 1 : 0, identity.sub, now, now)
      .run();
    if (role === "admin") await claimLegacyBudget(c.env.DB, id);
    row = {
      id,
      email: identity.email,
      name,
      picture: identity.picture,
      role,
      advanced_approved: role === "admin" ? 1 : 0,
      active: 1,
      provider: "google",
      password_hash: null,
      google_sub: identity.sub,
      accent_color: DEFAULT_ACCENT,
      created_at: now,
      last_login_at: now,
    };
  }

  await createSession(c, row.id);
  return c.json({ user: toAuthUser(row) });
});

app.patch("/api/auth/preferences", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Inicia sesión para continuar." }, 401);
  const parsed = preferencesSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? "Color no válido." }, 400);
  await c.env.DB.prepare("UPDATE users SET accent_color = ? WHERE id = ?").bind(parsed.data.accentColor, user.id).run();
  return c.json({ user: { ...user, accentColor: parsed.data.accentColor } });
});

app.post("/api/auth/logout", async (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return c.json({ ok: true });
});

/* ───────────── Presupuesto del usuario autenticado ───────────── */

app.get("/api/budget", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Inicia sesión para continuar." }, 401);
  const row = await c.env.DB.prepare("SELECT data, version, updated_at FROM budget WHERE user_id = ?").bind(user.id).first<{
    data: string;
    version: number;
    updated_at: string;
  }>();
  if (!row) return c.json({ budget: emptyBudget(), version: 0, updatedAt: null });
  return c.json({ budget: JSON.parse(row.data), version: row.version, updatedAt: row.updated_at });
});

app.put("/api/budget", bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => c.json({ error: "Cuerpo demasiado grande" }, 413) }), async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Inicia sesión para continuar." }, 401);
  if (!canEditBudget(user)) return c.json({ error: "Tu rol es de solo lectura: no puedes modificar el presupuesto." }, 403);

  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    return c.json({ error: "JSON inválido" }, 400);
  }
  const parsed = saveRequestSchema.safeParse(raw);
  if (!parsed.success) return c.json({ error: "Datos inválidos" }, 400);

  const { baseVersion, budget } = parsed.data;
  const data = JSON.stringify(budget);
  const now = new Date().toISOString();

  const stmt =
    baseVersion === 0
      ? c.env.DB.prepare("INSERT INTO budget (user_id, data, version, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT(user_id) DO NOTHING").bind(user.id, data, now)
      : c.env.DB.prepare("UPDATE budget SET data = ?, version = version + 1, updated_at = ? WHERE user_id = ? AND version = ?").bind(data, now, user.id, baseVersion);

  const res = await stmt.run();
  if (!res.meta.changes) return c.json({ error: "Conflicto: hay una versión más reciente" }, 409);
  return c.json({ version: baseVersion + 1, updatedAt: now });
});

/* ───────────── Administración de usuarios (solo admin) ───────────── */

app.get("/api/admin/users", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Inicia sesión para continuar." }, 401);
  if (user.role !== "admin") return c.json({ error: "Solo un administrador puede gestionar usuarios." }, 403);
  const { results } = await c.env.DB.prepare(`SELECT ${USER_COLS} FROM users ORDER BY created_at ASC`).all<UserRow>();
  return c.json({ users: results.map(toAdminUser) });
});

app.patch("/api/admin/users/:id", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Inicia sesión para continuar." }, 401);
  if (user.role !== "admin") return c.json({ error: "Solo un administrador puede gestionar usuarios." }, 403);
  const parsed = adminUserPatchSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? "Datos inválidos." }, 400);

  const id = c.req.param("id");
  const target = await c.env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE id = ?`).bind(id).first<UserRow>();
  if (!target) return c.json({ error: "Usuario no encontrado." }, 404);

  const nextRole: Role = parsed.data.role ?? target.role;
  const nextActive = parsed.data.active !== undefined ? parsed.data.active : target.active === 1;
  const requestedApproved = parsed.data.advancedApproved !== undefined ? parsed.data.advancedApproved : target.advanced_approved === 1;
  const nextApproved = nextRole === "admin" || requestedApproved;

  const removingActiveAdmin = target.role === "admin" && target.active === 1 && (nextRole !== "admin" || !nextActive);
  if (removingActiveAdmin) {
    const admins = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1").first<{ n: number }>();
    if (Number(admins?.n ?? 0) <= 1) return c.json({ error: "Debe quedar al menos un administrador activo." }, 400);
  }

  await c.env.DB.prepare("UPDATE users SET role = ?, advanced_approved = ?, active = ? WHERE id = ?")
    .bind(nextRole, nextApproved ? 1 : 0, nextActive ? 1 : 0, id)
    .run();
  if (!nextActive) await c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id).run();

  return c.json({
    user: toAdminUser({ ...target, role: nextRole, advanced_approved: nextApproved ? 1 : 0, active: nextActive ? 1 : 0 }),
  });
});

/* ───────────── Tokens MCP por usuario (opción avanzada) ───────────── */

app.get("/api/mcp/tokens", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Inicia sesión para continuar." }, 401);
  const { results } = await c.env.DB.prepare(
    "SELECT id, label, created_at, last_used_at FROM mcp_tokens WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC",
  )
    .bind(user.id)
    .all<{ id: string; label: string; created_at: string; last_used_at: string | null }>();
  const tokens: McpTokenInfo[] = results.map((r) => ({ id: r.id, label: r.label, createdAt: r.created_at, lastUsedAt: r.last_used_at }));
  return c.json({ tokens });
});

app.post("/api/mcp/tokens", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Inicia sesión para continuar." }, 401);
  if (!canUseAdvanced(user)) return c.json({ error: "Las opciones avanzadas requieren aprobación del administrador." }, 403);
  if (user.role === "viewer") return c.json({ error: "Los tokens MCP requieren rol Editor o Administrador." }, 403);
  const body = (await c.req.json().catch(() => ({}))) ?? {};
  const parsed = mcpTokenCreateSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? "Datos inválidos." }, 400);

  const count = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM mcp_tokens WHERE user_id = ? AND revoked_at IS NULL").bind(user.id).first<{ n: number }>();
  if (Number(count?.n ?? 0) >= MAX_MCP_TOKENS_PER_USER) {
    return c.json({ error: `Puedes tener como máximo ${MAX_MCP_TOKENS_PER_USER} tokens activos.` }, 400);
  }

  const token = MCP_TOKEN_PREFIX + randomToken(32);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const label = parsed.data.label?.trim() || "Token MCP";
  await c.env.DB.prepare("INSERT INTO mcp_tokens (id, user_id, label, token_hash, created_at, last_used_at, revoked_at) VALUES (?, ?, ?, ?, ?, NULL, NULL)")
    .bind(id, user.id, label, await sha256Hex(token), now)
    .run();
  const record: McpTokenInfo = { id, label, createdAt: now, lastUsedAt: null };
  return c.json({ token, record }, 201);
});

app.delete("/api/mcp/tokens/:id", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ error: "Inicia sesión para continuar." }, 401);
  const id = c.req.param("id");
  const res = await c.env.DB.prepare("UPDATE mcp_tokens SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL")
    .bind(new Date().toISOString(), id, user.id)
    .run();
  if (!res.meta.changes) return c.json({ error: "Token no encontrado." }, 404);
  return c.json({ ok: true });
});

app.all("/api/*", (c) => c.json({ error: "No encontrado" }, 404));
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

app.onError((err, c) => {
  console.error("error no controlado", err instanceof Error ? err.message : "desconocido");
  return c.json({ error: "Error interno" }, 500);
});

export default app;
