import { beforeEach, describe, expect, it } from "vitest";
import app from "./index";
import { createFakeDB } from "./fake-d1";

const ORIGIN = "https://budget.example.com";
const TOKEN = "test-mcp-token-123456";
let fake: ReturnType<typeof createFakeDB>;
const env = (overrides: Record<string, unknown> = {}) => ({ DB: fake.db, MCP_TOKEN: TOKEN, ASSETS: { fetch: async () => new Response("spa") }, ...overrides });

async function mcpCall(token: string | null, body: unknown, envOverrides: Record<string, unknown> = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await app.request(ORIGIN + "/mcp", { method: "POST", headers, body: JSON.stringify(body) }, env(envOverrides) as never);
  return { status: res.status, json: (await res.json()) as any };
}

beforeEach(() => {
  fake = createFakeDB();
});

describe("Servidor MCP en modo self-hosted", () => {
  it("falla cerrado (503) sin MCP_TOKEN, rechaza token incorrecto (401) y rechaza lotes JSON-RPC (400)", async () => {
    expect((await mcpCall(null, { jsonrpc: "2.0", id: 1, method: "tools/list" }, { MCP_TOKEN: undefined })).status).toBe(503);
    expect((await mcpCall("wrong", { jsonrpc: "2.0", id: 1, method: "tools/list" })).status).toBe(401);
    expect((await mcpCall(TOKEN, [{ jsonrpc: "2.0", id: 1, method: "tools/list" }])).status).toBe(400);
  });

  it("expone las 31 herramientas y permite CRUD completo", async () => {
    const listed = await mcpCall(TOKEN, { jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(listed.status).toBe(200);
    expect(listed.json.result.tools).toHaveLength(31);

    const created = await mcpCall(TOKEN, {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "create_budget_item", arguments: { section: "essentials", name: "Comida", monthly: 200_000 } },
    });
    expect(created.json.result.isError).toBeUndefined();

    const exp = await mcpCall(TOKEN, {
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: { name: "add_expense", arguments: { amount: 15_000, category: "Comida", date: "2026-12-15", note: "Almuerzo" } },
    });
    expect(exp.json.result.isError).toBeUndefined();

    const sum = await mcpCall(TOKEN, {
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: { name: "get_summary", arguments: { month: "2026-12" } },
    });
    expect(JSON.parse(sum.json.result.content[0].text).monthSpending.spent).toBe(15_000);
  });
});
