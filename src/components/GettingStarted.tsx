import { useId } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, Check } from "lucide-react";
import { guideSteps, profileKind, setGuideHidden, skipGuideStep, type GuideStepId } from "@/shared/calc";
import type { Budget, GuideSkippable } from "@/shared/schema";
import { CardTitle, E_OUT, MCard } from "@/components/ui/fy";
import { useBudget, useStore } from "@/store";

interface StepText {
  title: string;
  detail: string;
  to: string;
  cta: string;
  /** Solo para pasos que pueden no aplicar. */
  skip?: { action: string; done: string };
}

function texts(b: Budget): Record<GuideStepId, StepText> {
  const kind = profileKind(b);
  return {
    income: {
      title: "Anota tus ingresos",
      detail:
        kind === "salaried"
          ? "Tu salario neto de cada mes y los extras, si los tienes."
          : kind === "mixed"
            ? "Tu salario fijo y lo que recibes aparte en los últimos meses."
            : "Tu base fija, si la tienes, y lo que recibiste en los últimos meses.",
      to: "presupuesto",
      cta: "Ir a Presupuesto",
    },
    essentials: {
      title: "Agrega tus gastos esenciales",
      detail: "Alquiler, comida, servicios y transporte: lo que pagas sí o sí cada mes.",
      to: "presupuesto",
      cta: "Ir a Presupuesto",
    },
    debts: {
      title: "Registra tus deudas",
      detail: "Lo que debes, lo que pagas al mes y el interés de cada una.",
      to: "deudas",
      cta: "Ir a Deudas",
      skip: { action: "No tengo deudas", done: "Marcaste que no tienes deudas." },
    },
    saved: {
      title: "Anota tu dinero actual",
      detail: "El saldo de tu efectivo, cuentas del día a día y ahorros.",
      to: "ahorros",
      cta: "Ir a Dinero y ahorros",
      skip: { action: "Aún no tengo saldo", done: "Marcaste que aún no tienes saldo para anotar." },
    },
    expense: {
      title: "Anota tu primer gasto",
      detail: "Así el Resumen te muestra cuánto llevas gastado frente a tu presupuesto.",
      to: "gastos",
      cta: "Ir a Gastos",
    },
  };
}

const linkBtn = "fy-focus inline-flex min-h-10 items-center rounded-full px-2 text-[13px] font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";

/** Guía de primeros pasos en el Resumen. Se oculta cuando la persona la cierra. */
export function GettingStarted({ go }: { go: (p: string) => void }) {
  const b = useBudget();
  const { update } = useStore();
  const id = useId();
  if (b.guide?.hidden) return null;

  const steps = guideSteps(b);
  const txt = texts(b);
  const ready = steps.filter((s) => s.done || s.skipped).length;
  const all = ready === steps.length;
  const nextId = steps.find((s) => !s.done && !s.skipped)?.id;
  const hide = () => update((x) => setGuideHidden(x, true));
  const skip = (s: GuideSkippable, on: boolean) => update((x) => skipGuideStep(x, s, on));

  return (
    <MCard className="mb-3 sm:mb-4" label="Primeros pasos">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <CardTitle id={`${id}-h`}>{all ? "Tu presupuesto está armado" : "Primeros pasos"}</CardTitle>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {all
              ? "Completaste los cinco pasos. Desde ahora el Resumen te muestra cómo vas cada mes."
              : "Arma tu presupuesto en cinco pasos. Cada uno se marca solo cuando agregas los datos."}
          </p>
        </div>
        {all ? (
          <button type="button" onClick={hide} className="fy-primary fy-focus inline-flex h-11 items-center justify-center rounded-full px-5 text-sm font-medium">
            Cerrar guía
          </button>
        ) : (
          <button type="button" onClick={hide} className={linkBtn}>
            Ocultar guía
          </button>
        )}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <div
          role="progressbar"
          aria-label="Avance de la guía"
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={ready}
          aria-valuetext={`${ready} de ${steps.length} pasos listos`}
          className="h-2 flex-1 overflow-hidden rounded-full bg-border"
        >
          <motion.div
            className="h-full origin-left rounded-full bg-[var(--fy-700)]"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: ready / steps.length }}
            transition={{ duration: 0.8, ease: E_OUT, delay: 0.4 }}
          />
        </div>
        <p className="num flex-none text-[13px] font-medium" aria-hidden="true">
          {ready} de {steps.length}
        </p>
      </div>

      {all ? null : (
        <ol aria-labelledby={`${id}-h`} className="mt-4 grid gap-2.5 xl:grid-cols-5">
          {steps.map((s, i) => {
            const t = txt[s.id];
            const ok = s.done || s.skipped;
            const isNext = s.id === nextId;
            return (
              <li
                key={s.id}
                className={`flex min-w-0 flex-col rounded-2xl p-3.5 ${
                  isNext ? "bg-[var(--fy-soft)] shadow-[inset_0_0_0_1.5px_var(--fy-600)]" : "shadow-[inset_0_0_0_1px_var(--border)]"
                }`}
              >
                <div className={`flex gap-3 ${s.done ? "items-center xl:items-start" : "items-start"}`}>
                  <span
                    aria-hidden="true"
                    className={`grid h-7 w-7 flex-none place-items-center rounded-full text-[13px] font-semibold ${
                      ok ? "bg-[var(--fy-700)] text-[var(--fy-ontint)]" : "shadow-[inset_0_0_0_1.5px_currentColor] text-muted-foreground"
                    }`}
                  >
                    {ok ? <Check className="h-4 w-4" strokeWidth={2.6} /> : i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className={`text-[15px] leading-snug font-medium ${ok ? "text-muted-foreground" : ""}`}>
                      <span className="sr-only">{ok ? "Listo: " : "Pendiente: "}</span>
                      {t.title}
                    </p>
                    <p className={`mt-1 text-[13px] text-muted-foreground ${s.done ? "max-xl:hidden" : ""}`}>{s.skipped && t.skip ? t.skip.done : t.detail}</p>
                  </div>
                </div>
                <div className={`mt-auto flex flex-wrap items-center gap-x-1 gap-y-1 pt-3 ${s.done ? "max-xl:hidden" : ""}`}>
                  {s.done ? (
                    <span className="px-2 text-[13px] font-medium text-[var(--fy-text)]">Listo</span>
                  ) : s.skipped && t.skip ? (
                    <button type="button" onClick={() => skip(s.id as GuideSkippable, false)} className={linkBtn}>
                      Deshacer
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => go(t.to)}
                        className={`fy-focus inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors ${isNext ? "fy-primary" : "fy-chip"}`}
                      >
                        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        {t.cta}
                      </button>
                      {t.skip ? (
                        <button type="button" onClick={() => skip(s.id as GuideSkippable, true)} className={linkBtn}>
                          {t.skip.action}
                        </button>
                      ) : null}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </MCard>
  );
}
