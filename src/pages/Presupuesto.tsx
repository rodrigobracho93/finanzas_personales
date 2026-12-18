import { Calendar } from "lucide-react";
import { profileKind, totals, localToday, monthOf, nextPayday, variableIncome, toDisplay } from "../shared/calc";
import { VariableIncomes } from "@/components/VariableIncomes";
import { uid } from "../shared/defaults";
import { formatNextPayday, money, percent } from "../shared/format";
import type { ItemSection } from "../shared/schema";
import { AddButton, AmountField, Card, CardHead, DeleteButton, SelectField, TextField } from "../ui/primitives";
import { ViewHead } from "@/components/ui/fy";
import { useBudget, useStore } from "../store";

type PayMode = "none" | "biweekly15" | "monthly" | "two";
const PAY_MODE_OPTIONS: { value: PayMode; label: string }[] = [
  { value: "none", label: "Sin fecha fija" },
  { value: "biweekly15", label: "Quincenal (15 y fin de mes)" },
  { value: "monthly", label: "Un día fijo al mes" },
  { value: "two", label: "Dos días específicos al mes" },
];
const DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => {
  const d = i + 1;
  return { value: String(d), label: d === 31 ? "Último día del mes" : `Día ${d}` };
});

function payModeOf(days: readonly number[] | undefined): PayMode {
  if (!days || days.length === 0) return "none";
  if (days.length === 1) return "monthly";
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted[0] === 15 && sorted[1] === 31) return "biweekly15";
  return "two";
}

const SECTIONS: { key: ItemSection; title: string; hint: string; pct: "essentials" | "savings" | "luxuries" }[] = [
  { key: "essentials", title: "Esenciales", hint: "Lo que no puedes dejar de pagar", pct: "essentials" },
  { key: "savings", title: "Ahorro del mes", hint: "Lo que apartas cada mes para tus metas, tu colchón o inversiones", pct: "savings" },
  { key: "luxuries", title: "Lujos", hint: "Lo que disfrutas, con límite", pct: "luxuries" },
];

export function Presupuesto({ go }: { go: (p: string) => void }) {
  const b = useBudget();
  const { update, view } = useStore();
  const t = totals(b);
  const kind = profileKind(b);
  const today = localToday();
  const vi = variableIncome(b, monthOf(today));
  const payDays = b.income.payDays;
  const payMode = payModeOf(payDays);
  const nextPay = nextPayday(payDays, today);
  const setPayDays = (next: number[] | undefined) =>
    update((x) => ({ ...x, income: next && next.length > 0 ? { ...x.income, payDays: next } : { fixed: x.income.fixed, extras: x.income.extras, taxes: x.income.taxes } }));
  const onPayMode = (m: PayMode) => {
    if (m === "none") setPayDays(undefined);
    else if (m === "biweekly15") setPayDays([15, 31]);
    else if (m === "monthly") setPayDays([payDays?.[0] ?? 30]);
    else setPayDays([payDays?.[0] ?? 10, payDays?.[1] && payDays[1] !== 31 ? payDays[1] : 25]);
  };
  const baseCur = "PYG" as const;
  const show = (amt: number) => money(toDisplay(amt, view.period, baseCur, 1, baseCur), baseCur);

  return (
    <div className="space-y-4">
      <ViewHead title="Presupuesto" sub="Ingresos y rubros: lo que entra y a dónde va." id="fy-h-presupuesto" />

      <Card>
        <CardHead title="Ingresos" hint="Lo que entra cada periodo" right={<span className="num text-xl font-semibold">{show(t.net)}</span>} />
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm font-medium text-muted-foreground">
            {kind === "independent" ? "Base fija (opcional)" : "Salario"}
            <AmountField className="mt-1" label={kind === "independent" ? "Base fija" : "Salario"} value={b.income.fixed} onChange={(v) => update((x) => ({ ...x, income: { ...x.income, fixed: v } }))} />
          </label>
          {kind === "salaried" ? (
            <label className="block text-sm font-medium text-muted-foreground">
              Extras
              <AmountField className="mt-1" label="Ingresos extras" value={b.income.extras} onChange={(v) => update((x) => ({ ...x, income: { ...x.income, extras: v } }))} />
            </label>
          ) : vi.source === "manual" ? (
            <div className="block text-sm font-medium text-muted-foreground">
              <label>
                Ingreso variable estimado
                <AmountField className="mt-1" label="Ingreso variable estimado" value={b.income.extras} onChange={(v) => update((x) => ({ ...x, income: { ...x.income, extras: v } }))} />
              </label>
              <p className="mt-1 text-xs font-normal">Mientras no tengas un mes completo anotado, se usa este estimado.</p>
            </div>
          ) : (
            <div className="text-sm font-medium text-muted-foreground">
              Ingreso variable {view.period === "biweekly" ? "por quincena" : "al mes"}
              <p className="num mt-1 flex h-12 items-center justify-end rounded-xl bg-muted px-3.5 text-[15px] text-foreground">{show(vi.estimate)}</p>
              <p className="mt-1 text-xs font-normal">
                {vi.estimate > 0
                  ? "Sale de los ingresos que anotas abajo."
                  : vi.basis === "lowest"
                    ? `Uno de tus últimos meses quedó en ${money(0, baseCur)}. Anota lo que recibiste o cambia la base a Promedio.`
                    : `Tus ingresos anotados de los últimos meses suman ${money(0, baseCur)}. Anota lo que recibiste.`}
              </p>
            </div>
          )}
          <label className="block text-sm font-medium text-muted-foreground">
            Impuestos y cargas (resta)
            <AmountField className="mt-1" label="Impuestos y cargas" value={b.income.taxes} onChange={(v) => update((x) => ({ ...x, income: { ...x.income, taxes: v } }))} />
          </label>
        </div>
        <div className="mt-4 rounded-[14px] bg-muted p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">¿Cuándo entra este ingreso cada mes? (opcional)</p>
            {nextPay && (
              <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--fy-text)]">
                <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                Próximo ingreso: {formatNextPayday(nextPay)}
              </p>
            )}
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
            <SelectField
              label="Frecuencia de cobro"
              value={payMode}
              onChange={(v) => onPayMode(v as PayMode)}
              options={PAY_MODE_OPTIONS}
            />
            {payMode === "monthly" && (
              <SelectField
                label="Día de cobro al mes"
                value={String(payDays?.[0] ?? 30)}
                onChange={(v) => setPayDays([Number(v)])}
                options={DAY_OPTIONS}
              />
            )}
            {payMode === "two" && (
              <>
                <SelectField
                  label="Primer día de cobro"
                  value={String(payDays?.[0] ?? 10)}
                  onChange={(v) => setPayDays([Number(v), payDays?.[1] ?? 25])}
                  options={DAY_OPTIONS}
                />
                <SelectField
                  label="Segundo día de cobro"
                  value={String(payDays?.[1] ?? 25)}
                  onChange={(v) => setPayDays([payDays?.[0] ?? 10, Number(v)])}
                  options={DAY_OPTIONS}
                />
              </>
            )}
          </div>
        </div>
      </Card>

      {kind !== "salaried" && <VariableIncomes />}

      {SECTIONS.map((s) => {
        const rows = b[s.key];
        const total = t[s.key];
        return (
          <Card key={s.key}>
            <CardHead
              title={s.title}
              hint={s.hint}
              right={
                <>
                  <div className="num text-xl font-semibold">{show(total)}</div>
                  <div className="num text-sm text-muted-foreground">{percent(t.pct[s.pct])} de tus ingresos</div>
                </>
              }
            />
            {rows.length === 0 && <p className="mb-2 rounded-lg bg-muted px-3 py-3 text-sm text-muted-foreground">Aún no hay rubros. Añade el primero.</p>}
            <ul className="space-y-2">
              {rows.map((r) => (
                <li key={r.id} className="flex items-center gap-1.5">
                  <TextField
                    className="min-w-0 flex-1"
                    label={`Nombre del rubro en ${s.title}`}
                    value={r.name}
                    onChange={(v) => update((x) => ({ ...x, [s.key]: x[s.key].map((i) => (i.id === r.id ? { ...i, name: v } : i)) }))}
                  />
                  <AmountField
                    className="w-32 shrink-0 sm:w-40"
                    label={`Monto de ${r.name || "rubro"}`}
                    value={r.monthly}
                    onChange={(v) => update((x) => ({ ...x, [s.key]: x[s.key].map((i) => (i.id === r.id ? { ...i, monthly: v } : i)) }))}
                  />
                  <DeleteButton label={`Quitar ${r.name || "rubro"}`} onClick={() => update((x) => ({ ...x, [s.key]: x[s.key].filter((i) => i.id !== r.id) }))} />
                </li>
              ))}
            </ul>
            {s.key === "essentials" && (
              <div className="mt-3 flex items-center justify-between rounded-lg bg-muted px-3 py-3 text-[15px]">
                <span>
                  Cuotas de deudas{" "}
                  <button className="text-[var(--fy-text)] underline-offset-4 hover:underline" onClick={() => go("deudas")}>
                    (editar en Deudas)
                  </button>
                </span>
                <span className="num font-medium">{show(t.debts)}</span>
              </div>
            )}
            <AddButton onClick={() => update((x) => ({ ...x, [s.key]: [...x[s.key], { id: uid(), name: "", monthly: 0 }].slice(0, 80) }))}>
              Añadir rubro
            </AddButton>
          </Card>
        );
      })}
    </div>
  );
}
