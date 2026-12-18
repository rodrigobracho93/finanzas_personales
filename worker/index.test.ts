import { beforeEach, describe, expect, it } from "vitest";
import { emptyBudget } from "../src/shared/defaults";
import app from "./index";
import { createFakeDB } from "./fake-d1";

const ORIGIN = "http://localhost:5173";
let fake: ReturnType<typeof createFakeDB>;
const env = (overrides: Record<string, unknown> = {}) => ({
  DB: fake.db,
  DEV_BYPASS_TURNSTILE: "true",
  MCP_TOKEN: "secret-mcp-token",
  ASSETS: { fetch: async () => new Response("spa") },
  ...overrides,
});

const request = (path: string, init: RequestInit = {}, envOverrides: Record<string, unknown> = {}) =>
  app.request(
    ORIGIN + path,
    { ...init, headers: { Origin: ORIGIN, "Content-Type": "application/json", ...(init.headers as Record<string, string>) } },
    env(envOverrides) as never,
  );

function cookieFrom(res: Response): string {
  const raw = res.headers.get("set-cookie") ?? "";
  return raw.split(";")[0] ?? "";
}

async function captchaFields() {
  const res = await request("/api/auth/captcha");
  const j = (await res.json()) as { id: string; question: string };
  return { captchaId: j.id, captchaAnswer: fake.state.challenges.get(j.id)?.answer ?? 0 };
}

async function register(email: string, name = "Persona", password = "clave-segura-123", envOverrides: Record<string, unknown> = {}) {
  const captcha = await captchaFields();
  const res = await request("/api/auth/register", { method: "POST", body: JSON.stringify({ name, email, password, ...captcha }) }, envOverrides);
  const json = (await res.json()) as any;
  return { res, json, cookie: cookieFrom(res) };
}

const auth = (cookie: string) => ({ Cookie: cookie });

beforeEach(() => {
  fake = createFakeDB();
});

describe("API del presupuesto", () => {
  it("exige sesión y devuelve presupuesto vacío, guarda y detecta conflicto de versión (409)", async () => {
    expect((await request("/api/budget")).status).toBe(401);

    const { cookie } = await register("ana@example.com", "Ana");
    const init = (await (await request("/api/budget", { headers: auth(cookie) })).json()) as { version: number };
    expect(init.version).toBe(0);

    const b = emptyBudget();
    b.income.fixed = 750_000;
    expect((await request("/api/budget", { method: "PUT", headers: auth(cookie), body: JSON.stringify({ baseVersion: 0, budget: b }) })).status).toBe(200);
    expect((await request("/api/budget", { method: "PUT", headers: auth(cookie), body: JSON.stringify({ baseVersion: 0, budget: b }) })).status).toBe(409);

    const saved = (await (await request("/api/budget", { headers: auth(cookie) })).json()) as { budget: { income: { fixed: number } }; version: number };
    expect(saved.version).toBe(1);
    expect(saved.budget.income.fixed).toBe(750_000);
  });

  it("rechaza escrituras de otro origen (CSRF 403) y datos inválidos (400)", async () => {
    const { cookie } = await register("ana@example.com", "Ana");
    const res = await app.request(
      ORIGIN + "/api/budget",
      { method: "PUT", headers: { Origin: "https://evil.example", "Content-Type": "application/json", ...auth(cookie) }, body: "{}" },
      env() as never,
    );
    expect(res.status).toBe(403);
    expect((await request("/api/budget", { method: "PUT", headers: auth(cookie), body: JSON.stringify({ baseVersion: 0, budget: {} }) })).status).toBe(400);
  });

  it("el primer administrador hereda el presupuesto de la versión de un solo usuario", async () => {
    const legacy = emptyBudget();
    legacy.income.fixed = 1_234_567;
    fake.state.budgets.set("default", { data: JSON.stringify(legacy), version: 3, updated_at: "2026-01-01T00:00:00.000Z" });
    const { json, cookie } = await register("admin@example.com", "Admin");
    expect(json.user.role).toBe("admin");
    const saved = (await (await request("/api/budget", { headers: auth(cookie) })).json()) as { budget: { income: { fixed: number } }; version: number };
    expect(saved.version).toBe(3);
    expect(saved.budget.income.fixed).toBe(1_234_567);
    expect(fake.state.budgets.has("default")).toBe(false);
  });
});
