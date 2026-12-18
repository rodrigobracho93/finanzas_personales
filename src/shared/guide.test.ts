import { describe, expect, it } from "vitest";
import { emptyBudget } from "./defaults";
import { guideSteps, needsOnboarding, setGuideHidden, skipGuideStep } from "./calc";
import { budgetSchema } from "./schema";

const ids = (b: ReturnType<typeof emptyBudget>) =>
  guideSteps(b)
    .filter((s) => s.done || s.skipped)
    .map((s) => s.id);

describe("guía de primeros pasos", () => {
  it("una cuenta nueva no tiene ningún paso listo", () => {
    const steps = guideSteps(emptyBudget());
    expect(steps.map((s) => s.id)).toEqual(["income", "essentials", "debts", "saved", "expense"]);
    expect(steps.every((s) => !s.done && !s.skipped)).toBe(true);
  });

  it("cada paso se marca solo con datos reales", () => {
    const b = emptyBudget();
    b.income.fixed = 500_000;
    b.essentials = [{ id: "a", name: "Alquiler", monthly: 0 }];
    expect(ids(b)).toEqual(["income"]);
    b.essentials[0]!.monthly = 200_000;
    b.debts = [{ id: "d", name: "Tarjeta", payment: 0, rate: 0, balance: 1 }];
    b.accounts = [{ id: "c", name: "Ahorro", bank: "", crc: 10, usd: 0 }];
    b.expenses = [{ id: "e", date: "2026-12-01", cat: "", amount: 1, note: "" }];
    expect(ids(b)).toEqual(["income", "essentials", "debts", "saved", "expense"]);
  });

  it("los ingresos variables cuentan como ingresos", () => {
    const b = emptyBudget();
    b.incomes = [{ id: "i", date: "2026-11-02", amount: 100_000, note: "" }];
    expect(guideSteps(b)[0]!.done).toBe(true);
  });

  it("deudas y ahorros se pueden marcar como «no aplica» y deshacer", () => {
    let b = skipGuideStep(emptyBudget(), "debts", true);
    b = skipGuideStep(b, "debts", true);
    expect(b.guide).toEqual({ hidden: false, skipped: ["debts"] });
    expect(guideSteps(b).find((s) => s.id === "debts")).toMatchObject({ done: false, skipped: true });
    b = skipGuideStep(b, "debts", false);
    expect(b.guide?.skipped).toEqual([]);
  });

  it("si hay datos, el paso cuenta como hecho aunque se haya saltado", () => {
    const b = skipGuideStep(emptyBudget(), "debts", true);
    b.debts = [{ id: "d", name: "Tarjeta", payment: 0, rate: 0, balance: 5 }];
    expect(guideSteps(b).find((s) => s.id === "debts")).toMatchObject({ done: true, skipped: false });
  });

  it("ocultar conserva los pasos saltados y el esquema lo acepta", () => {
    const b = setGuideHidden(skipGuideStep(emptyBudget(), "saved", true), true);
    expect(b.guide).toEqual({ hidden: true, skipped: ["saved"] });
    expect(budgetSchema.safeParse(b).success).toBe(true);
  });

  it("el esquema rechaza pasos desconocidos y acepta presupuestos sin guía", () => {
    const b = emptyBudget();
    expect(budgetSchema.safeParse(b).success).toBe(true);
    expect(budgetSchema.safeParse({ ...b, guide: { hidden: false, skipped: ["income"] } }).success).toBe(false);
  });

  it("el dinero disponible también completa el paso de dinero actual", () => {
    const b = emptyBudget();
    b.accounts = [{ id: "c", kind: "available", name: "Efectivo", bank: "", crc: 50_000, usd: 0 }];
    expect(guideSteps(b).find((s) => s.id === "saved")?.done).toBe(true);
  });

  it("guardar la guía no cambia si hace falta la bienvenida", () => {
    expect(needsOnboarding(setGuideHidden(emptyBudget(), true))).toBe(true);
  });
});
