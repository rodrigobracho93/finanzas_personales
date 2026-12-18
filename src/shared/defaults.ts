import type { Budget } from "./schema";

export const uid = () => crypto.randomUUID().slice(0, 12);

/** Presupuesto limpio: sin ninguna fila ni dato; cada persona arma el suyo. */
export function emptyBudget(): Budget {
  return {
    profile: { name: "", age: "", profession: "", goals: "", motivators: "", notes: "" },
    baseCurrency: "PYG",
    exchangeRate: 1,
    exchangeAuto: false,
    income: { fixed: 0, extras: 0, taxes: 0 },
    essentials: [],
    savings: [],
    luxuries: [],
    debts: [],
    accounts: [],
    assets: [],
    steps: [],
    resources: [],
  };
}
