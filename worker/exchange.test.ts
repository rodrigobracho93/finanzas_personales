import { describe, expect, it } from "vitest";
import { fetchOfficialRate, getOfficialRate } from "./exchange";

const reply = (body: unknown, ok = true) => async () => ({ ok, json: async () => body }) as unknown as Response;
const good = { dolar: { venta: { fecha: "2026-12-01", valor: 445.39 }, compra: { fecha: "2026-12-01", valor: 439.39 } }, euro: {} };

describe("tipo de cambio oficial", () => {
  it("lee compra, venta y fecha", async () => {
    expect(await fetchOfficialRate(reply(good))).toMatchObject({ compra: 439.39, venta: 445.39, fecha: "2026-12-01" });
  });
  it("falla si el servicio responde con error", async () => {
    await expect(fetchOfficialRate(reply(good, false))).rejects.toThrow();
  });
  it("rechaza formas inesperadas y valores absurdos", async () => {
    await expect(fetchOfficialRate(reply({}))).rejects.toThrow();
    await expect(fetchOfficialRate(reply({ dolar: { venta: { fecha: "2026-12-01", valor: 5 }, compra: { valor: 4 } } }))).rejects.toThrow();
    await expect(fetchOfficialRate(reply({ dolar: { venta: { fecha: "ayer", valor: 445 }, compra: { valor: 439 } } }))).rejects.toThrow();
    await expect(fetchOfficialRate(reply({ dolar: { venta: { fecha: "2026-12-01", valor: 445 }, compra: { valor: 900 } } }))).rejects.toThrow();
  });
});

describe("caché del tipo de cambio", () => {
  it("reutiliza el valor bueno 10 min y, si el proveedor falla, sirve el último valor bueno sin reintentar de inmediato", async () => {
    let calls = 0;
    const ok = async () => (calls++, ({ ok: true, json: async () => good }) as unknown as Response);
    const bad = async () => (calls++, ({ ok: false, json: async () => ({}) }) as unknown as Response);
    const t0 = 1_000_000_000_000;
    expect((await getOfficialRate(t0, ok)).venta).toBe(445.39);
    expect((await getOfficialRate(t0 + 5 * 60_000, bad)).venta).toBe(445.39);
    expect(calls).toBe(1);
    // pasados 10 min se reintenta; si falla se conserva el último valor bueno y se pausa 60 s
    expect((await getOfficialRate(t0 + 11 * 60_000, bad)).venta).toBe(445.39);
    expect(calls).toBe(2);
    expect((await getOfficialRate(t0 + 11 * 60_000 + 30_000, bad)).venta).toBe(445.39);
    expect(calls).toBe(2);
  });
});
