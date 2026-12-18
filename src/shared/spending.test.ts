import { describe, expect, it } from "vitest";
import { emptyBudget } from "./defaults";
import {
  addExpense,
  goalPlan,
  goalsMonthly,
  localToday,
  monthProgress,
  monthsBetween,
  monthSpending,
  removeExpense,
  removeMonthExpenses,
  shiftMonth,
  spendingHighlights,
} from "./calc";
import { MAX_EXPENSES, budgetSchema, fitsBodyLimit, type Expense, type Goal } from "./schema";

const uid12 = (i: number) => `abcdef${String(i).padStart(6, "0")}`;

const exp = (id: string, date: string, cat: string, amount: number, note = ""): Expense => ({ id, date, cat, amount, note });

function base() {
  const b = emptyBudget();
  b.essentials = [{ id: "sup", name: "Súper", monthly: 200_000 }];
  b.savings = [{ id: "sos", name: "Ahorro SOS", monthly: 50_000 }];
  b.luxuries = [{ id: "ocio", name: "Ocio", monthly: 40_000 }];
  return b;
}

describe("meses", () => {
  it("avanza y retrocede cruzando el año", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2026-05", -17)).toBe("2024-12");
  });
  it("cuenta meses entre dos fechas", () => {
    expect(monthsBetween("2026-12", "2027-06")).toBe(6);
    expect(monthsBetween("2026-12", "2026-12")).toBe(0);
    expect(monthsBetween("2027-01", "2026-12")).toBe(-1);
  });
  it("hoy en hora local", () => {
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("gastos del mes", () => {
  it("suma por rubro solo los gastos del mes pedido", () => {
    let b = base();
    b = addExpense(b, exp("a", "2026-12-01", "sup", 30_000));
    b = addExpense(b, exp("b", "2026-12-15", "sup", 25_000));
    b = addExpense(b, exp("c", "2026-11-30", "sup", 99_000));
    b = addExpense(b, exp("d", "2026-12-03", "ocio", 50_000));
    const m = monthSpending(b, "2026-12");
    const sup = m.rows.find((r) => r.id === "sup")!;
    expect(sup.spent).toBe(55_000);
    expect(sup.remaining).toBe(145_000);
    expect(sup.over).toBe(false);
    const ocio = m.rows.find((r) => r.id === "ocio")!;
    expect(ocio.over).toBe(true);
    expect(ocio.remaining).toBe(-10_000);
    expect(m.count).toBe(3);
    expect(m.spent).toBe(105_000);
    expect(m.budget).toBe(290_000);
  });

  it("los gastos sin rubro o de un rubro borrado van aparte", () => {
    let b = base();
    b = addExpense(b, exp("a", "2026-12-01", "", 10_000));
    b = addExpense(b, exp("b", "2026-12-02", "ya-no-existe", 5_000));
    const m = monthSpending(b, "2026-12");
    expect(m.uncategorized).toBe(15_000);
    expect(m.spent).toBe(15_000);
  });

  it("incluye los pagos de deudas del mes frente a las cuotas", () => {
    const b = base();
    b.debts = [
      {
        id: "t",
        name: "Tarjeta",
        payment: 100_000,
        rate: 0,
        balance: 400_000,
        payments: [
          { id: "p1", date: "2026-12-10", amount: 100_000, interest: 0, principal: 100_000 },
          { id: "p0", date: "2026-11-10", amount: 100_000, interest: 0, principal: 100_000 },
        ],
      },
    ];
    const m = monthSpending(b, "2026-12");
    expect(m.debtPaid).toBe(100_000);
    expect(m.debtBudget).toBe(100_000);
    expect(m.budget).toBe(390_000);
    expect(m.spent).toBe(100_000);
  });

  it("un rubro sin presupuesto no divide entre cero", () => {
    const b = base();
    b.luxuries = [{ id: "ocio", name: "Ocio", monthly: 0 }];
    const m = monthSpending(addExpense(b, exp("a", "2026-12-01", "ocio", 1)), "2026-12");
    const ocio = m.rows.find((r) => r.id === "ocio")!;
    expect(ocio.ratio).toBeNull();
    expect(ocio.over).toBe(true);
  });

  it("presupuesto sin gastos (formato anterior) funciona", () => {
    const m = monthSpending(base(), "2026-12");
    expect(m.spent).toBe(0);
    expect(m.count).toBe(0);
  });
});

describe("resumen de gastos del mes", () => {
  it("avance del mes según el día", () => {
    expect(monthProgress("2026-12-01")).toBeCloseTo(1 / 31);
    expect(monthProgress("2026-12-31")).toBe(1);
    expect(monthProgress("2028-02-29")).toBe(1);
    expect(monthProgress("2027-02-14")).toBe(0.5);
  });

  it("primero los rubros que se pasaron, luego los más cerca del límite", () => {
    let b = base();
    b = addExpense(b, exp("a", "2026-12-01", "sup", 180_000)); // 90 %
    b = addExpense(b, exp("b", "2026-12-02", "ocio", 50_000)); // se pasa por 10 000
    b = addExpense(b, exp("c", "2026-12-03", "sos", 10_000)); // 20 %
    b = addExpense(b, exp("d", "2026-12-04", "", 30_000)); // sin rubro: se pasa por 30 000
    const h = spendingHighlights(monthSpending(b, "2026-12"));
    expect(h.map((x) => x.key)).toEqual(["none", "ocio", "sup", "sos"]);
    expect(h[0]).toMatchObject({ name: "Sin rubro", ratio: null, over: true });
  });

  it("solo incluye lo que tiene gastos y respeta el límite", () => {
    let b = base();
    b = addExpense(b, exp("a", "2026-12-01", "sup", 1_000));
    expect(spendingHighlights(monthSpending(b, "2026-12")).map((x) => x.key)).toEqual(["sup"]);
    b = addExpense(b, exp("b", "2026-12-01", "ocio", 1_000));
    b = addExpense(b, exp("c", "2026-12-01", "sos", 1_000));
    expect(spendingHighlights(monthSpending(b, "2026-12"), 2)).toHaveLength(2);
    expect(spendingHighlights(monthSpending(base(), "2026-12"))).toEqual([]);
  });

  it("los pagos de deudas del mes aparecen como una línea", () => {
    const b = base();
    b.debts = [{ id: "t", name: "Tarjeta", payment: 100_000, rate: 0, balance: 400_000, payments: [{ id: "p1", date: "2026-12-10", amount: 120_000, interest: 0, principal: 120_000 }] }];
    const [first] = spendingHighlights(monthSpending(b, "2026-12"));
    expect(first).toMatchObject({ key: "debts", name: "Cuotas de deudas", budget: 100_000, spent: 120_000, over: true });
  });
});

describe("anotar y borrar gastos", () => {
  it("ordena del más reciente al más antiguo e ignora montos en cero", () => {
    let b = base();
    b = addExpense(b, exp("a", "2026-12-01", "sup", 1));
    b = addExpense(b, exp("b", "2026-12-09", "sup", 1));
    b = addExpense(b, exp("c", "2026-12-05", "sup", 0));
    expect(b.expenses!.map((e) => e.id)).toEqual(["b", "a"]);
  });

  it("borra uno o todos los de un mes", () => {
    let b = base();
    b = addExpense(b, exp("a", "2026-12-01", "sup", 1));
    b = addExpense(b, exp("b", "2026-11-01", "sup", 1));
    b = addExpense(b, exp("c", "2026-11-20", "sup", 1));
    expect(removeExpense(b, "a").expenses!.map((e) => e.id)).toEqual(["c", "b"]);
    expect(removeMonthExpenses(b, "2026-11").expenses!.map((e) => e.id)).toEqual(["a"]);
  });

  it("con el máximo lleno no anota un gasto más antiguo que todos", () => {
    let b = base();
    b.expenses = Array.from({ length: MAX_EXPENSES }, (_, i) => exp(`e${i}`, "2026-12-01", "sup", 1));
    const same = addExpense(b, exp("viejo", "2025-01-01", "sup", 1));
    expect(same).toBe(b);
    const nuevo = addExpense(b, exp("nuevo", "2026-12-02", "sup", 1));
    expect(nuevo.expenses!.length).toBe(MAX_EXPENSES);
    expect(nuevo.expenses![0]?.id).toBe("nuevo");
  });
});

describe("metas de ahorro", () => {
  const g = (p: Partial<Goal>): Goal => ({ id: "g", name: "Viaje", target: 600_000, saved: 0, due: "", ...p });

  it("reparte lo que falta entre los meses que quedan, contando el actual", () => {
    const p = goalPlan(g({ saved: 100_000, due: "2027-04" }), "2026-12");
    expect(p.remaining).toBe(500_000);
    expect(p.monthsLeft).toBe(5);
    expect(p.monthly).toBe(100_000);
    expect(p.ratio).toBeCloseTo(1 / 6);
  });

  it("meta del mes actual pide todo lo que falta", () => {
    expect(goalPlan(g({ due: "2026-12" }), "2026-12").monthly).toBe(600_000);
  });

  it("sin fecha no hay cuota; vencida se marca", () => {
    expect(goalPlan(g({}), "2026-12").monthly).toBeNull();
    const v = goalPlan(g({ due: "2026-10" }), "2026-12");
    expect(v.overdue).toBe(true);
    expect(v.monthly).toBeNull();
  });

  it("cumplida no pide nada aunque se pase de la meta", () => {
    const p = goalPlan(g({ saved: 700_000, due: "2026-10" }), "2026-12");
    expect(p.done).toBe(true);
    expect(p.overdue).toBe(false);
    expect(p.ratio).toBe(1);
    expect(p.remaining).toBe(0);
  });

  it("casi completa no se marca cumplida y pide lo que falta", () => {
    const p = goalPlan(g({ saved: 599_999.5, due: "2026-12" }), "2026-12");
    expect(p.done).toBe(false);
    expect(p.remaining).toBe(0.5);
    expect(p.monthly).toBe(0.5);
  });

  it("meta en cero no cuenta como cumplida", () => {
    const p = goalPlan(g({ target: 0, due: "2027-01" }), "2026-12");
    expect(p.done).toBe(false);
    expect(p.monthly).toBeNull();
  });

  it("suma lo que piden todas las metas", () => {
    const b = base();
    b.goals = [g({ id: "a", target: 120_000, due: "2027-11" }), g({ id: "b", target: 50_000, due: "" })];
    expect(goalsMonthly(b, "2026-12")).toBe(10_000);
  });
});

describe("esquema de gastos y metas", () => {
  it("acepta presupuestos sin gastos ni metas y rechaza fechas o meses inválidos", () => {
    const b = base();
    expect(budgetSchema.safeParse(b).success).toBe(true);
    expect(budgetSchema.safeParse({ ...b, expenses: [exp("a", "2026-02-30", "sup", 1)] }).success).toBe(false);
    expect(budgetSchema.safeParse({ ...b, goals: [{ id: "g", name: "x", target: 1, saved: 0, due: "2026-13" }] }).success).toBe(false);
    expect(budgetSchema.safeParse({ ...b, goals: [{ id: "g", name: "x", target: 1, saved: 0, due: "2027-01" }] }).success).toBe(true);
    expect(budgetSchema.safeParse({ ...b, expenses: [exp("a", "2026-12-01", "sup", -5)] }).success).toBe(false);
  });

  it("fitsBodyLimit: un uso intenso realista cabe y uno desmedido no", () => {
    const b = base();
    // 800 gastos con notas cortas en español y 10 deudas con 60 pagos cada una
    b.expenses = Array.from({ length: MAX_EXPENSES }, (_, i) => exp(uid12(i), "2026-12-01", "abcdef123456", 18_450.5, "Súper en la feria"));
    b.debts = Array.from({ length: 10 }, (_, d) => ({
      id: `deuda${d}`,
      name: "Tarjeta de crédito",
      payment: 100_000,
      rate: 36,
      balance: 1_500_000,
      original: 2_000_000,
      payments: Array.from({ length: 60 }, (_, i) => ({ id: uid12(i), date: "2026-12-01", amount: 100_000, interest: 45_000.25, principal: 54_999.75 })),
    }));
    expect(fitsBodyLimit(b)).toBe(true);
    b.expenses = b.expenses.map((e) => ({ ...e, note: "€".repeat(60), amount: 123_456_789.12 }));
    b.essentials = Array.from({ length: 80 }, (_, i) => ({ id: uid12(i), name: "ñ".repeat(80), monthly: 1 }));
    expect(fitsBodyLimit(b)).toBe(false);
  });

});
