import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import app from "./index";
import { createFakeDB } from "./fake-d1";
import { hashPassword, verifyGoogleIdToken, verifyPassword, verifyTurnstile } from "./auth";

const ORIGIN = "http://localhost:5173";
let fake: ReturnType<typeof createFakeDB>;
const env = (overrides: Record<string, unknown> = {}) => ({
  DB: fake.db,
  DEV_BYPASS_TURNSTILE: "true",
  ASSETS: { fetch: async () => new Response("spa") },
  ...overrides,
});

const call = (path: string, init: RequestInit = {}, envOverrides: Record<string, unknown> = {}, origin = ORIGIN) =>
  app.request(
    origin + path,
    { ...init, headers: { Origin: origin, "Content-Type": "application/json", ...(init.headers as Record<string, string>) } },
    env(envOverrides) as never,
  );

function cookieFrom(res: Response): string {
  return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

async function getCaptcha(origin = ORIGIN, envOverrides: Record<string, unknown> = {}) {
  const res = await call("/api/auth/captcha", {}, envOverrides, origin);
  const j = (await res.json()) as { id: string; question: string };
  return { ...j, answer: fake.state.challenges.get(j.id)?.answer ?? -1 };
}

async function withCaptcha(origin = ORIGIN, envOverrides: Record<string, unknown> = {}) {
  const c = await getCaptcha(origin, envOverrides);
  return { captchaId: c.id, captchaAnswer: c.answer };
}

async function register(email: string, name = "Persona", password = "clave-segura-123") {
  const res = await call("/api/auth/register", { method: "POST", body: JSON.stringify({ name, email, password, ...(await withCaptcha()) }) });
  const json = (await res.json()) as any;
  return { res, json, cookie: cookieFrom(res) };
}

async function login(email: string, password: string) {
  return call("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password, ...(await withCaptcha()) }) });
}

const withCookie = (cookie: string, extra: Record<string, string> = {}) => ({ Cookie: cookie, ...extra });

beforeEach(() => {
  fake = createFakeDB();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("contraseñas y tokens", () => {
  it("hashea con PBKDF2 y verifica correctamente", async () => {
    const hash = await hashPassword("mi-clave-super-segura");
    expect(hash.startsWith("pbkdf2_sha256$")).toBe(true);
    expect(await verifyPassword("mi-clave-super-segura", hash)).toBe(true);
    expect(await verifyPassword("otra-clave", hash)).toBe(false);
    expect(await verifyPassword("x", "formato-invalido")).toBe(false);
    expect(await verifyPassword("x", null)).toBe(false);
  });

  it("verifica el token de Cloudflare Turnstile", async () => {
    const okFetch = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 }));
    expect(await verifyTurnstile("secret", "token", "1.2.3.4", okFetch)).toBe(true);
    const badFetch = vi.fn(async () => new Response(JSON.stringify({ success: false }), { status: 200 }));
    expect(await verifyTurnstile("secret", "token", undefined, badFetch)).toBe(false);
    expect(await verifyTurnstile("secret", "", undefined, okFetch)).toBe(false);
  });

  it("verifica un ID token de Google (firma, audiencia, emisor y correo verificado)", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const jwk = { ...(await exportJWK(publicKey)), kid: "test-key", alg: "RS256", use: "sig" };
    const jwks = createLocalJWKSet({ keys: [jwk] });
    const sign = (claims: Record<string, unknown>, aud = "client-id") =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: "RS256", kid: "test-key" })
        .setIssuer("https://accounts.google.com")
        .setAudience(aud)
        .setSubject("google-sub-1")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey);

    const token = await sign({ email: "Ana@Example.com", email_verified: true, name: "Ana", picture: "https://example.com/a.png" });
    const identity = await verifyGoogleIdToken(token, "client-id", jwks);
    expect(identity).toEqual({ sub: "google-sub-1", email: "ana@example.com", name: "Ana", picture: "https://example.com/a.png" });

    await expect(verifyGoogleIdToken(token, "otro-client", jwks)).rejects.toThrow();
    await expect(verifyGoogleIdToken(await sign({ email: "ana@example.com", email_verified: false }), "client-id", jwks)).rejects.toThrow();
  });
});

describe("registro, sesión y anti-bots", () => {
  it("configuración pública, validaciones y fallo cerrado sin Turnstile en producción", async () => {
    const cfg = (await (await call("/api/auth/config")).json()) as any;
    expect(cfg).toEqual({ googleClientId: null, turnstileSiteKey: null, hasUsers: false });
    expect((await call("/api/auth/google", { method: "POST", body: JSON.stringify({ credential: "x".repeat(40) }) })).status).toBe(503);

    const shortCap = await withCaptcha();
    expect(
      (await call("/api/auth/register", { method: "POST", body: JSON.stringify({ name: "A", email: "a@example.com", password: "corta", ...shortCap }) })).status,
    ).toBe(400);
    const spamCap = await withCaptcha();
    expect(
      (
        await call("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ name: "A", email: "a@example.com", password: "clave-segura-123", website: "http://spam.example", ...spamCap }),
        })
      ).status,
    ).toBe(400);

    // En producción sin TURNSTILE_SECRET_KEY ni bypass local: no permite registro con correo.
    const prodOrigin = "https://app.example.com";
    const prodCap = await withCaptcha(prodOrigin, { DEV_BYPASS_TURNSTILE: undefined });
    const prod = await call(
      "/api/auth/register",
      { method: "POST", body: JSON.stringify({ name: "A", email: "a@example.com", password: "clave-segura-123", ...prodCap }) },
      { DEV_BYPASS_TURNSTILE: undefined },
      prodOrigin,
    );
    expect(prod.status).toBe(503);
  });

  it("exige un código de seguridad matemático de un solo uso", async () => {
    const cap = await getCaptcha();
    expect(cap.question).toMatch(/^¿Cuánto es \d+ [+−] \d+\?$/);

    const wrong = await call("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name: "A", email: "a@example.com", password: "clave-segura-123", captchaId: cap.id, captchaAnswer: cap.answer + 1 }),
    });
    expect(wrong.status).toBe(400);
    expect(((await wrong.json()) as any).error).toContain("incorrecto");

    // El reto ya se consumió: no se puede reutilizar.
    const replay = await call("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name: "A", email: "a@example.com", password: "clave-segura-123", captchaId: cap.id, captchaAnswer: cap.answer }),
    });
    expect(replay.status).toBe(400);
    expect(((await replay.json()) as any).error).toContain("expiró");

    const fresh = await withCaptcha();
    const ok = await call("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name: "A", email: "a@example.com", password: "clave-segura-123", ...fresh }),
    });
    expect(ok.status).toBe(201);
  });

  it("con Turnstile configurado exige un token válido (verificado con siteverify)", async () => {
    const fetchMock = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const body = String(init?.body ?? "");
      const ok = body.includes("response=token-bueno");
      return new Response(JSON.stringify({ success: ok }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const secretEnv = { TURNSTILE_SECRET_KEY: "turnstile-secret", DEV_BYPASS_TURNSTILE: undefined };

    const noToken = await call(
      "/api/auth/register",
      { method: "POST", body: JSON.stringify({ name: "A", email: "a@example.com", password: "clave-segura-123", ...(await withCaptcha()) }) },
      secretEnv,
    );
    expect(noToken.status).toBe(403);

    const bad = await call(
      "/api/auth/register",
      {
        method: "POST",
        body: JSON.stringify({ name: "A", email: "a@example.com", password: "clave-segura-123", turnstileToken: "token-malo", ...(await withCaptcha()) }),
      },
      secretEnv,
    );
    expect(bad.status).toBe(403);

    const good = await call(
      "/api/auth/register",
      {
        method: "POST",
        body: JSON.stringify({ name: "A", email: "a@example.com", password: "clave-segura-123", turnstileToken: "token-bueno", ...(await withCaptcha()) }),
      },
      secretEnv,
    );
    expect(good.status).toBe(201);
    expect(fetchMock).toHaveBeenCalled();
  });

  it("registra, inicia y cierra sesión; el primer usuario es admin y el segundo editor", async () => {
    const first = await register("Admin@Example.com", "Admin");
    expect(first.res.status).toBe(201);
    expect(first.json.user.email).toBe("admin@example.com");
    expect(first.json.user.role).toBe("admin");
    expect(first.json.user.advancedApproved).toBe(true);
    const setCookie = first.res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("fy_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");

    const duplicate = await register("admin@example.com", "Otro");
    expect(duplicate.res.status).toBe(409);

    const second = await register("editor@example.com", "Editor");
    expect(second.res.status).toBe(201);
    expect(second.json.user.role).toBe("editor");
    expect(second.json.user.advancedApproved).toBe(false);

    const me = (await (await call("/api/auth/me", { headers: withCookie(first.cookie) })).json()) as any;
    expect(me.user.email).toBe("admin@example.com");
    expect((await (await call("/api/auth/me")).json()) as any).toEqual({ user: null });

    const wrong = await login("admin@example.com", "incorrecta");
    expect(wrong.status).toBe(401);
    const loginRes = await login("ADMIN@example.com", "clave-segura-123");
    expect(loginRes.status).toBe(200);
    const loginCookie = cookieFrom(loginRes);

    expect((await call("/api/auth/me", { headers: withCookie(loginCookie) })).status).toBe(200);
    expect((await call("/api/auth/logout", { method: "POST", headers: withCookie(loginCookie), body: "{}" })).status).toBe(200);
    expect(((await (await call("/api/auth/me", { headers: withCookie(loginCookie) })).json()) as any).user).toBeNull();
    expect(((await (await call("/api/auth/me", { headers: withCookie(first.cookie) })).json()) as any).user).not.toBeNull();
  });
});

describe("roles, aprobación de opciones avanzadas y tokens MCP", () => {
  it("solo el admin gestiona usuarios; el editor y el viewer tienen permisos limitados", async () => {
    const admin = await register("admin@example.com", "Admin");
    const editor = await register("editor@example.com", "Editor");
    const viewer = await register("viewer@example.com", "Viewer");

    expect((await call("/api/admin/users", { headers: withCookie(editor.cookie) })).status).toBe(403);
    expect((await call("/api/admin/users", { headers: withCookie(viewer.cookie) })).status).toBe(403);
    expect((await call("/api/admin/users")).status).toBe(401);

    // El admin asigna el rol de solo lectura al tercer usuario.
    const viewerId = viewer.json.user.id as string;
    expect(
      (
        await call(`/api/admin/users/${viewerId}`, {
          method: "PATCH",
          headers: withCookie(admin.cookie),
          body: JSON.stringify({ role: "viewer" }),
        })
      ).status,
    ).toBe(200);

    // Viewer: lectura sí, escritura no.
    expect((await call("/api/budget", { headers: withCookie(viewer.cookie) })).status).toBe(200);
    const putViewer = await call("/api/budget", {
      method: "PUT",
      headers: withCookie(viewer.cookie),
      body: JSON.stringify({ baseVersion: 0, budget: {} }),
    });
    expect(putViewer.status).toBe(403);

    // Editor sin aprobación no puede crear tokens MCP.
    expect((await call("/api/mcp/tokens", { method: "POST", headers: withCookie(editor.cookie), body: "{}" })).status).toBe(403);

    // El admin ve todos los usuarios y aprueba opciones avanzadas del editor.
    const listed = (await (await call("/api/admin/users", { headers: withCookie(admin.cookie) })).json()) as any;
    expect(listed.users).toHaveLength(3);
    const editorId = editor.json.user.id as string;
    const patched = await call(`/api/admin/users/${editorId}`, {
      method: "PATCH",
      headers: withCookie(admin.cookie),
      body: JSON.stringify({ advancedApproved: true }),
    });
    expect(patched.status).toBe(200);
    expect(((await patched.json()) as any).user.advancedApproved).toBe(true);

    // Ahora sí puede crear un token y usarlo en /mcp.
    const created = await call("/api/mcp/tokens", {
      method: "POST",
      headers: withCookie(editor.cookie),
      body: JSON.stringify({ label: "Claude" }),
    });
    expect(created.status).toBe(201);
    const { token, record } = (await created.json()) as any;
    expect(token.startsWith("fy_mcp_")).toBe(true);
    expect(record.label).toBe("Claude");
    expect(fake.state.mcpTokens.size).toBe(1);

    const mcpHeaders = { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: `Bearer ${token}` };
    const mcpRes = await app.request(
      ORIGIN + "/mcp",
      { method: "POST", headers: mcpHeaders, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) },
      env() as never,
    );
    expect(mcpRes.status).toBe(200);
    const mcpJson = (await mcpRes.json()) as any;
    expect(mcpJson.result.tools).toHaveLength(31);
    expect(fake.state.mcpTokens.get(record.id)?.last_used_at).not.toBeNull();

    // Si el admin retira la aprobación, el token deja de funcionar (403).
    await call(`/api/admin/users/${editorId}`, {
      method: "PATCH",
      headers: withCookie(admin.cookie),
      body: JSON.stringify({ advancedApproved: false }),
    });
    const blocked = await app.request(
      ORIGIN + "/mcp",
      { method: "POST", headers: mcpHeaders, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) },
      env() as never,
    );
    expect(blocked.status).toBe(403);

    // El editor puede listar y revocar su token; luego /mcp da 401.
    const list = (await (await call("/api/mcp/tokens", { headers: withCookie(editor.cookie) })).json()) as any;
    expect(list.tokens).toHaveLength(1);
    expect((await call(`/api/mcp/tokens/${record.id}`, { method: "DELETE", headers: withCookie(editor.cookie), body: "{}" })).status).toBe(200);
    const revoked = await app.request(
      ORIGIN + "/mcp",
      { method: "POST", headers: mcpHeaders, body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list" }) },
      env() as never,
    );
    expect(revoked.status).toBe(401);

    // Viewer aprobado tampoco puede crear tokens MCP.
    await call(`/api/admin/users/${viewerId}`, {
      method: "PATCH",
      headers: withCookie(admin.cookie),
      body: JSON.stringify({ advancedApproved: true }),
    });
    expect((await call("/api/mcp/tokens", { method: "POST", headers: withCookie(viewer.cookie), body: "{}" })).status).toBe(403);
  });

  it("protege al último admin y permite suspender/reactivar cuentas", async () => {
    const admin = await register("admin@example.com", "Admin");
    const editor = await register("editor@example.com", "Editor");
    const adminId = admin.json.user.id as string;
    const editorId = editor.json.user.id as string;

    // Último admin: no se puede degradar ni suspender a sí mismo.
    expect(
      (
        await call(`/api/admin/users/${adminId}`, {
          method: "PATCH",
          headers: withCookie(admin.cookie),
          body: JSON.stringify({ role: "editor" }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call(`/api/admin/users/${adminId}`, {
          method: "PATCH",
          headers: withCookie(admin.cookie),
          body: JSON.stringify({ active: false }),
        })
      ).status,
    ).toBe(400);

    // Suspender al editor invalida su sesión y le impide iniciar sesión.
    expect(
      (
        await call(`/api/admin/users/${editorId}`, {
          method: "PATCH",
          headers: withCookie(admin.cookie),
          body: JSON.stringify({ active: false }),
        })
      ).status,
    ).toBe(200);
    expect(((await (await call("/api/auth/me", { headers: withCookie(editor.cookie) })).json()) as any).user).toBeNull();
    expect((await login("editor@example.com", "clave-segura-123")).status).toBe(403);

    // Reactivar permite volver a entrar.
    await call(`/api/admin/users/${editorId}`, {
      method: "PATCH",
      headers: withCookie(admin.cookie),
      body: JSON.stringify({ active: true }),
    });
    expect((await login("editor@example.com", "clave-segura-123")).status).toBe(200);

    // Con un segundo admin, el primero ya puede degradarse.
    await call(`/api/admin/users/${editorId}`, {
      method: "PATCH",
      headers: withCookie(admin.cookie),
      body: JSON.stringify({ role: "admin" }),
    });
    const demoted = await call(`/api/admin/users/${adminId}`, {
      method: "PATCH",
      headers: withCookie(admin.cookie),
      body: JSON.stringify({ role: "editor" }),
    });
    expect(demoted.status).toBe(200);
    expect(((await demoted.json()) as any).user.role).toBe("editor");
    expect((await call("/api/admin/users", { headers: withCookie(admin.cookie) })).status).toBe(403);
  });

  it("guarda el color de acento por usuario y lo conserva al iniciar sesión de nuevo", async () => {
    const ana = await register("ana@example.com", "Ana");
    const beto = await register("beto@example.com", "Beto");
    expect(ana.json.user.accentColor).toBe("#1d4f91");

    const patchAccent = (cookie: string, accentColor: string) =>
      call("/api/auth/preferences", { method: "PATCH", headers: withCookie(cookie), body: JSON.stringify({ accentColor }) });

    expect((await call("/api/auth/preferences", { method: "PATCH", body: JSON.stringify({ accentColor: "#7e22ce" }) })).status).toBe(401);

    const okAna = await patchAccent(ana.cookie, "#7e22ce");
    expect(okAna.status).toBe(200);
    expect(((await okAna.json()) as any).user.accentColor).toBe("#7e22ce");

    // El color de Ana no afecta al de Beto.
    const meAna = (await (await call("/api/auth/me", { headers: withCookie(ana.cookie) })).json()) as any;
    const meBeto = (await (await call("/api/auth/me", { headers: withCookie(beto.cookie) })).json()) as any;
    expect(meAna.user.accentColor).toBe("#7e22ce");
    expect(meBeto.user.accentColor).toBe("#1d4f91");

    expect((await patchAccent(beto.cookie, "#be185d")).status).toBe(200);
    expect(fake.state.users.get(beto.json.user.id)?.accent_color).toBe("#be185d");
    expect(fake.state.users.get(ana.json.user.id)?.accent_color).toBe("#7e22ce");

    // Solo se aceptan colores de la paleta.
    expect((await patchAccent(ana.cookie, "#000000")).status).toBe(400);
    expect((await patchAccent(ana.cookie, "rojo")).status).toBe(400);

    // Se conserva al cerrar sesión y volver a entrar.
    const again = await login("ana@example.com", "clave-segura-123");
    expect(((await again.json()) as any).user.accentColor).toBe("#7e22ce");
  });

  it("el rol viewer solo puede leer (GET) y el admin puede cambiar roles", async () => {
    const admin = await register("admin@example.com", "Admin");
    const editor = await register("editor@example.com", "Editor");
    const editorId = editor.json.user.id as string;

    const changed = await call(`/api/admin/users/${editorId}`, {
      method: "PATCH",
      headers: withCookie(admin.cookie),
      body: JSON.stringify({ role: "viewer" }),
    });
    expect(changed.status).toBe(200);
    expect(((await changed.json()) as any).user.role).toBe("viewer");

    // La sesión existente ya refleja el rol de solo lectura.
    const put = await call("/api/budget", {
      method: "PUT",
      headers: withCookie(editor.cookie),
      body: JSON.stringify({ baseVersion: 0, budget: {} }),
    });
    expect(put.status).toBe(403);
  });
});
