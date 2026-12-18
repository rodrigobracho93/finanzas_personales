import { describe, expect, it } from "vitest";
import { emptyBudget } from "./defaults";
import { addIncome, addExpense, needsOnboarding, profileKind, removeIncome, totals, variableIncome } from "./calc";
import { MAX_INCOMES, budgetSchema, type Income } from "./schema";

const inc = (id: string, date: string, amount: number, note = ""): Income => ({ id, date, amount, note });

function indep() {
  const b = emptyBudget();
  b.profile.kind = "independent";
  b.income = { fixed: 300_000, extras: 150_000, taxes: 0 };
  return b;
}

describe("perfil", () => {
  it("sin perfil cuenta como asalariado", () => {
    expect(profileKind(emptyBudget())).toBe("salaried");
  });

  it("pide elegir perfil solo a una cuenta nueva y vacía", () => {
    expect(needsOnboarding(emptyBudget())).toBe(true);
    const conDatos = emptyBudget();
    conDatos.income.fixed = 500_000;
    expect(needsOnboarding(conDatos)).toBe(false);
    const conGasto = addExpense(emptyBudget(), { id: "e", date: "2026-12-01", cat: "", amount: 1, note: "" });
    expect(needsOnboarding(conGasto)).toBe(false);
    expect(needsOnboarding(indep())).toBe(false);
    const conNotas = emptyBudget();
    conNotas.profile.notes = "Ahorrar para la casa";
    expect(needsOnboarding(conNotas)).toBe(false);
    const conTipoManual = emptyBudget();
    conTipoManual.exchangeAuto = false;
    expect(needsOnboarding(conTipoManual)).toBe(false);
  });

  it("acepta los tres perfiles y rechaza otros", () => {
    const b = emptyBudget();
    for (const kind of ["salaried", "independent", "mixed"] as const) {
      expect(budgetSchema.safeParse({ ...b, profile: { ...b.profile, kind } }).success).toBe(true);
    }
    expect(budgetSchema.safeParse({ ...b, profile: { ...b.profile, kind: "jefe" } }).success).toBe(false);
  });
});

describe("ingreso variable", () => {
  it("sin un mes completo registrado usa el extra estimado a mano", () => {
    let b = indep();
    b = addIncome(b, inc("a", "2026-12-03", 400_000));
    const v = variableIncome(b, "2026-12");
    expect(v.source).toBe("manual");
    expect(v.estimate).toBe(150_000);
    expect(v.current).toBe(400_000);
  });

  it("promedia los últimos 3 meses completos, sin contar el actual", () => {
    let b = indep();
    b = addIncome(b, inc("a", "2026-08-10", 999_999)); // fuera de la ventana
    b = addIncome(b, inc("b", "2026-09-10", 200_000));
    b = addIncome(b, inc("c", "2026-10-05", 300_000));
    b = addIncome(b, inc("d", "2026-10-25", 100_000));
    b = addIncome(b, inc("e", "2026-11-15", 500_000));
    b = addIncome(b, inc("f", "2026-12-01", 800_000)); // mes en curso
    const v = variableIncome(b, "2026-12");
    expect(v.months).toEqual([
      { month: "2026-09", total: 200_000 },
      { month: "2026-10", total: 400_000 },
      { month: "2026-11", total: 500_000 },
    ]);
    expect(v.average).toBeCloseTo(366_666.67, 2);
    expect(v.lowest).toBe(200_000);
    expect(v.estimate).toBeCloseTo(366_666.67, 2);
    expect(v.source).toBe("history");
  });

  it("con «el más bajo» usa el peor mes", () => {
    let b = indep();
    b.incomeBasis = "lowest";
    b = addIncome(b, inc("a", "2026-10-05", 300_000));
    b = addIncome(b, inc("b", "2026-11-05", 100_000));
    expect(variableIncome(b, "2026-12").estimate).toBe(100_000);
  });

  it("un mes sin ingresos cuenta como 0, pero solo desde el mes siguiente al primer registro", () => {
    let b = indep();
    b = addIncome(b, inc("z", "2026-09-28", 50_000)); // primer registro: septiembre puede estar incompleto y no cuenta
    b = addIncome(b, inc("a", "2026-10-05", 600_000));
    // noviembre sin ingresos
    const v = variableIncome(b, "2026-12");
    expect(v.months.map((m) => m.month)).toEqual(["2026-10", "2026-11"]);
    expect(v.average).toBe(300_000);
    expect(v.lowest).toBe(0);
  });

  it("el mes en que empezó a anotar no cuenta como mes completo", () => {
    let b = indep();
    b = addIncome(b, inc("a", "2026-11-20", 80_000)); // empezó a anotar a medio mes
    const nov = variableIncome(b, "2026-12");
    expect(nov.source).toBe("manual");
    expect(nov.estimate).toBe(150_000);
    b = addIncome(b, inc("b", "2026-12-10", 500_000));
    const ene = variableIncome(b, "2027-01");
    expect(ene.months).toEqual([{ month: "2026-12", total: 500_000 }]);
    expect(ene.source).toBe("history");
  });

  it("un registro muy antiguo hace contar los meses sin ingresos como 0", () => {
    let b = indep();
    b = addIncome(b, inc("viejo", "2025-01-15", 300_000));
    const v = variableIncome(b, "2026-12");
    expect(v.source).toBe("history");
    expect(v.months.map((m) => m.total)).toEqual([0, 0, 0]);
    expect(v.estimate).toBe(0);
  });

  it("cruza el cambio de año", () => {
    let b = indep();
    b = addIncome(b, inc("z", "2026-10-30", 1));
    b = addIncome(b, inc("a", "2026-11-05", 100_000));
    b = addIncome(b, inc("b", "2026-12-05", 200_000));
    const v = variableIncome(b, "2027-01");
    expect(v.months.map((m) => m.month)).toEqual(["2026-11", "2026-12"]);
    expect(v.average).toBe(150_000);
  });
});

describe("totals según perfil", () => {
  it("asalariado usa los extras escritos a mano aunque haya ingresos registrados", () => {
    let b = indep();
    b.profile.kind = "salaried";
    b = addIncome(b, inc("a", "2026-11-05", 900_000));
    expect(totals(b, "2026-12").net).toBe(450_000);
  });

  it("independiente y mixto usan la base fija más el ingreso variable", () => {
    let b = indep();
    b.income.taxes = 50_000;
    b = addIncome(b, inc("z", "2026-10-31", 1));
    b = addIncome(b, inc("a", "2026-11-05", 400_000));
    expect(totals(b, "2026-12").net).toBe(650_000);
    b.profile.kind = "mixed";
    expect(totals(b, "2026-12").net).toBe(650_000);
  });
});

describe("anotar y borrar ingresos", () => {
  it("ordena, ignora montos en cero y borra", () => {
    let b = indep();
    b = addIncome(b, inc("a", "2026-12-01", 1));
    b = addIncome(b, inc("b", "2026-12-09", 1));
    b = addIncome(b, inc("c", "2026-12-05", 0));
    expect(b.incomes!.map((i) => i.id)).toEqual(["b", "a"]);
    expect(removeIncome(b, "b").incomes!.map((i) => i.id)).toEqual(["a"]);
  });

  it("con el máximo lleno no anota uno más antiguo que todos", () => {
    const b = indep();
    b.incomes = Array.from({ length: MAX_INCOMES }, (_, i) => inc(`i${i}`, "2026-12-01", 1));
    expect(addIncome(b, inc("viejo", "2025-01-01", 1))).toBe(b);
    expect(addIncome(b, inc("nuevo", "2026-12-02", 1)).incomes![0]?.id).toBe("nuevo");
  });

  it("el esquema rechaza fechas inválidas y notas largas", () => {
    const b = indep();
    expect(budgetSchema.safeParse({ ...b, incomes: [inc("a", "2026-02-30", 1)] }).success).toBe(false);
    expect(budgetSchema.safeParse({ ...b, incomes: [inc("a", "2026-12-01", 1, "x".repeat(61))] }).success).toBe(false);
    expect(budgetSchema.safeParse({ ...b, incomeBasis: "lowest", incomes: [inc("a", "2026-12-01", 1)] }).success).toBe(true);
  });
});
