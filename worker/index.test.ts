import { beforeEach, describe, expect, it } from "vitest";
import { emptyBudget } from "../src/shared/defaults";
import app from "./index";

function fakeDB() {
  const rows = new Map<string, { data: string; version: number; updated_at: string }>();
  const db = {
    prepare(sql: string) {
      return {
        bind(...a: any[]) {
          return {
            async first() {
              const r = rows.get(a[0]);
              return r ? { ...r } : null;
            },
            async run() {
              if (sql.startsWith("INSERT")) {
                if (rows.has(a[0])) return { meta: { changes: 0 } };
                rows.set(a[0], { data: a[1], version: 1, updated_at: a[2] });
                return { meta: { changes: 1 } };
              }
              if (sql.startsWith("UPDATE")) {
                const r = rows.get(a[2]);
                if (!r || r.version !== a[3]) return { meta: { changes: 0 } };
                rows.set(a[2], { data: a[0], version: r.version + 1, updated_at: a[1] });
                return { meta: { changes: 1 } };
              }
              throw new Error("consulta no esperada: " + sql);
            },
          };
        },
      };
    },
  };
  return { db, rows };
}

const ORIGIN = "https://budget.example.com";
let fake: ReturnType<typeof fakeDB>;
const env = () => ({ DB: fake.db, MCP_TOKEN: "secret-mcp-token", ASSETS: { fetch: async () => new Response("spa") } });
const call = (path: string, init: RequestInit = {}) =>
  app.request(
    ORIGIN + path,
    { ...init, headers: { Origin: ORIGIN, "Content-Type": "application/json", ...(init.headers as Record<string, string>) } },
    env() as never,
  );

beforeEach(() => {
  fake = fakeDB();
});

describe("API del presupuesto", () => {
  it("devuelve presupuesto vacío al inicio, guarda y detecta conflicto de versión (409)", async () => {
    const init = (await (await call("/api/budget")).json()) as { version: number };
    expect(init.version).toBe(0);

    const b = emptyBudget();
    b.income.fixed = 750_000;
    expect((await call("/api/budget", { method: "PUT", body: JSON.stringify({ baseVersion: 0, budget: b }) })).status).toBe(200);
    expect((await call("/api/budget", { method: "PUT", body: JSON.stringify({ baseVersion: 0, budget: b }) })).status).toBe(409);

    const saved = (await (await call("/api/budget")).json()) as { budget: { income: { fixed: number } }; version: number };
    expect(saved.version).toBe(1);
    expect(saved.budget.income.fixed).toBe(750_000);
  });

  it("rechaza escrituras de otro origen (CSRF 403) y datos inválidos (400)", async () => {
    const res = await app.request(
      ORIGIN + "/api/budget",
      { method: "PUT", headers: { Origin: "https://evil.example", "Content-Type": "application/json" }, body: "{}" },
      env() as never,
    );
    expect(res.status).toBe(403);
    expect((await call("/api/budget", { method: "PUT", body: JSON.stringify({ baseVersion: 0, budget: {} }) })).status).toBe(400);
  });
});
