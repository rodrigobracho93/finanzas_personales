import { useRef, useState, type KeyboardEvent } from "react";
import { Logo } from "@/ui/Logo";
import type { ProfileKind } from "../shared/schema";
import { useStore } from "../store";

export const PROFILE_KINDS: { id: ProfileKind; title: string; text: string }[] = [
  { id: "salaried", title: "Asalariado", text: "Recibo un salario fijo cada mes o quincena." },
  { id: "independent", title: "Independiente", text: "Mis ingresos cambian de un mes a otro." },
  { id: "mixed", title: "Mixto", text: "Tengo salario y además otros ingresos que varían." },
];

/** Radiogroup de las tres formas de recibir ingresos (compartido con Perfil). */
export function ProfileKindPicker({ value, onChange }: { value: ProfileKind | null; onChange: (k: ProfileKind) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = PROFILE_KINDS.findIndex((o) => o.id === value);
  // Patrón ARIA de radiogroup: una sola parada de Tab y flechas para moverse y elegir.
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + PROFILE_KINDS.length) % PROFILE_KINDS.length;
    onChange(PROFILE_KINDS[next]!.id);
    refs.current[next]?.focus();
  };
  return (
    <div role="radiogroup" aria-label="Cómo recibes tus ingresos" className="grid gap-2.5">
      {PROFILE_KINDS.map((o, i) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (current === -1 && i === 0) ? 0 : -1}
            onKeyDown={(e) => onKey(e, i)}
            onClick={() => onChange(o.id)}
            className={`fy-focus min-h-11 rounded-[18px] px-4 py-3.5 text-left transition-[background-color,box-shadow] duration-300 ${
              on ? "bg-[var(--fy-soft)] shadow-[inset_0_0_0_2px_var(--fy-600)]" : "bg-muted shadow-[inset_0_0_0_1.5px_var(--border)] hover:bg-[var(--fy-soft)]"
            }`}
          >
            <span className="block text-[16px] font-medium text-foreground">{o.title}</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{o.text}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ProfileOnboarding() {
  const { update } = useStore();
  const [kind, setKind] = useState<ProfileKind | null>(null);

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-md rounded-[24px] bg-card p-5 shadow-[var(--fy-shadow)] sm:p-7">
        <Logo size={40} />
        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.02em]">¿Cómo recibes tus ingresos?</h1>
        <p className="mt-1 mb-5 text-sm text-muted-foreground">Así adaptamos tu presupuesto. Puedes cambiarlo cuando quieras en Perfil.</p>
        <ProfileKindPicker value={kind} onChange={setKind} />
        <button
          type="button"
          disabled={!kind}
          onClick={() => {
            if (!kind) return;
            update((x) => ({ ...x, profile: { ...x.profile, kind } }));
            // Al entrar a la app, el foco pasa al contenido principal para que el lector de pantalla lo anuncie.
            window.setTimeout(() => {
              const main = document.getElementById("fy-main");
              if (!main) return;
              main.setAttribute("tabindex", "-1");
              main.focus({ preventScroll: true });
            }, 60);
          }}
          className="fy-primary fy-focus mt-5 h-12 w-full rounded-full text-[15px] font-medium disabled:cursor-not-allowed disabled:opacity-50"
        >
          Continuar
        </button>
      </div>
    </main>
  );
}
