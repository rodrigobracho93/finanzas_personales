import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimate, useReducedMotion } from "motion/react";
import { CircleHelp, CreditCard, Ellipsis, LayoutDashboard, PiggyBank, Receipt, ShieldCheck, UserRound, Wallet, X, type LucideIcon } from "lucide-react";
import { Logo } from "@/ui/Logo";
import { E_INOUT, E_OUT } from "@/components/ui/fy";

export type PageId = "resumen" | "presupuesto" | "gastos" | "deudas" | "ahorros" | "perfil" | "admin" | "ayuda";

interface NavItem {
  id: PageId;
  label: string;
  icon: LucideIcon;
}

export const NAV_GROUPS: { id: string; label: string; items: NavItem[] }[] = [
  {
    id: "menu",
    label: "Menú",
    items: [
      { id: "resumen", label: "Resumen", icon: LayoutDashboard },
      { id: "presupuesto", label: "Presupuesto", icon: Wallet },
      { id: "gastos", label: "Gastos", icon: Receipt },
      { id: "deudas", label: "Deudas", icon: CreditCard },
      { id: "ahorros", label: "Dinero y ahorros", icon: PiggyBank },
    ],
  },
  {
    id: "general",
    label: "General",
    items: [
      { id: "perfil", label: "Perfil", icon: UserRound },
      { id: "ayuda", label: "Ayuda", icon: CircleHelp },
      { id: "admin", label: "Usuarios", icon: ShieldCheck },
    ],
  },
];
export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export function Sidebar({
  page,
  onGo,
  periodLabel,
  balanceText,
  assignedPct,
  isAdmin = false,
}: {
  page: PageId;
  onGo: (p: PageId) => void;
  periodLabel: string;
  balanceText: string;
  assignedPct: number;
  isAdmin?: boolean;
}) {
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => n.id !== "admin" || isAdmin) })).filter((g) => g.items.length > 0);
  const reduce = useReducedMotion();
  const [scope, run] = useAnimate<HTMLSpanElement>();
  const refs = useRef<Partial<Record<PageId, HTMLButtonElement | null>>>({});
  const lastY = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = refs.current[page];
    const rail = scope.current;
    if (!el || !rail) return;
    const y = el.offsetTop + (el.offsetHeight - 40) / 2;
    if (lastY.current === null || reduce) {
      run(rail, { y, opacity: 1 }, { duration: 0 });
      if (lastY.current === null && !reduce) run(rail, { scaleY: [0, 1] }, { duration: 0.6, delay: 0.45, ease: E_OUT });
    } else {
      run(rail, { y }, { duration: 0.5, ease: E_INOUT });
    }
    lastY.current = y;
  }, [page, reduce, run, scope]);

  return (
    <motion.aside
      aria-label="Principal"
      initial={{ opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.7, ease: E_OUT }}
      className="fy-scroll hidden h-full w-[224px] flex-none flex-col overflow-y-auto overscroll-contain rounded-[26px] bg-muted/65 pt-[22px] pb-[18px] backdrop-blur-[3px] lg:flex xl:w-[252px]"
    >
      <div className="flex items-center gap-3 px-[26px]">
        <Logo size={38} />
        <div className="min-w-0">
          <span className="block text-[19px] leading-tight font-semibold tracking-[-0.03em]">Finanzas</span>
          <span className="num block text-[11px] leading-tight text-muted-foreground">v{__APP_VERSION__}</span>
        </div>
      </div>
      <div className="relative mt-8">
        <span ref={scope} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-[1] h-10 w-[5px] origin-center rounded-r-md bg-[var(--fy-700)] opacity-0" />
        {groups.map((g, gi) => (
          <nav key={g.id} aria-labelledby={`fy-nav-${g.id}`} className={gi ? "mt-5" : ""}>
            <p id={`fy-nav-${g.id}`} className="px-7 pb-3 text-xs font-medium tracking-[0.06em] text-[var(--fy-faint)] uppercase">
              {g.label}
            </p>
            <ul>
              {g.items.map((n) => {
                const on = n.id === page;
                const Icon = n.icon;
                return (
                  <li key={n.id}>
                    <button
                      ref={(el) => {
                        refs.current[n.id] = el;
                      }}
                      type="button"
                      aria-current={on ? "page" : undefined}
                      onClick={() => onGo(n.id)}
                      className={`fy-focus-in relative flex w-full items-center gap-3 px-5 py-2.5 text-left text-[15px] whitespace-nowrap transition-colors duration-200 xl:gap-3.5 xl:px-7 xl:text-base ${on ? "font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      <Icon className={`h-[22px] w-[22px] flex-none transition-colors ${on ? "text-[var(--fy-mark)]" : ""}`} strokeWidth={1.7} />
                      {n.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        ))}
      </div>
      <div className="fy-swirl mx-[18px] mt-auto rounded-[20px] px-4 pt-[18px] pb-4">
        <p className="text-xs text-white/70">Balance {periodLabel}</p>
        <p className="num mt-1 text-[22px] leading-[1.15] font-semibold tracking-[-0.02em]">{balanceText}</p>
        <p className="mt-1.5 text-xs text-white/70">{assignedPct}% de tus ingresos asignado</p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/20">
          <motion.div className="h-full origin-left rounded-full bg-[var(--fy-ontint)]" initial={{ scaleX: 0 }} animate={{ scaleX: Math.min(assignedPct, 100) / 100 }} transition={{ duration: 1, ease: E_OUT, delay: 0.6 }} />
        </div>
        <button type="button" onClick={() => onGo("presupuesto")} className="mt-5 block w-full rounded-full bg-[var(--fy-800)] p-2.5 text-center text-[13.5px] font-semibold text-inherit transition-colors hover:bg-[var(--fy-700)] focus-visible:shadow-[0_0_0_2px_var(--fy-ontint)] focus-visible:outline-none">
          Abrir presupuesto
        </button>
      </div>
    </motion.aside>
  );
}

const PHONE_IDS: PageId[] = ["resumen", "gastos", "presupuesto", "deudas"];
const PHONE_MAIN = NAV.filter((n) => PHONE_IDS.includes(n.id));

export function TabBar({ page, onGo, isAdmin = false }: { page: PageId; onGo: (p: PageId) => void; isAdmin?: boolean }) {
  const phoneMore = NAV.filter((n) => !PHONE_IDS.includes(n.id) && (isAdmin || n.id !== "admin"));
  const [open, setOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const sheetId = useId();
  const moreOn = !PHONE_IDS.includes(page);
  const moreLabel = NAV.find((n) => n.id === page)?.label;

  useEffect(() => {
    if (!open) return;
    sheetRef.current?.querySelector<HTMLElement>("[data-sheet-item]")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        moreRef.current?.focus();
      }
      if (e.key === "Tab" && sheetRef.current) {
        const els = [...sheetRef.current.querySelectorAll<HTMLElement>("button")];
        const first = els[0];
        const last = els[els.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const mq = window.matchMedia("(min-width: 1024px)");
    const wide = () => {
      if (mq.matches) setOpen(false);
    };
    document.addEventListener("keydown", key);
    mq.addEventListener("change", wide);
    return () => {
      document.removeEventListener("keydown", key);
      mq.removeEventListener("change", wide);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    moreRef.current?.focus();
  };
  const cell = (on: boolean) =>
    `fy-focus-in relative flex h-14 w-full flex-col items-center justify-center gap-1 rounded-full text-[11px] font-semibold leading-none transition-colors sm:text-[12.5px] ${on ? "text-[var(--fy-ontint)]" : "text-muted-foreground hover:text-foreground"}`;
  const pill = <motion.span layoutId="fy-tab-pill" className="fy-primary absolute inset-0 rounded-full" transition={{ type: "spring", bounce: 0, duration: 0.45 }} />;

  return (
    <div className="lg:hidden">
      <AnimatePresence>
        {open ? (
          <motion.button
            key="scrim"
            type="button"
            tabIndex={-1}
            aria-label="Cerrar menú"
            onClick={close}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[39] cursor-default bg-[rgb(8_14_22/0.4)] backdrop-blur-[2px]"
          />
        ) : null}
      </AnimatePresence>
      <AnimatePresence>
        {open ? (
          <motion.div
            key="sheet"
            ref={sheetRef}
            id={sheetId}
            role="dialog"
            aria-modal="true"
            aria-label="Más secciones"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98, transition: { duration: 0.16 } }}
            transition={{ type: "spring", bounce: 0, duration: 0.45 }}
            className="fixed inset-x-4 bottom-[calc(92px+env(safe-area-inset-bottom))] z-[41] mx-auto max-w-[360px] origin-bottom-right rounded-[22px] bg-card p-2.5 shadow-[var(--fy-pop)]"
          >
            <div className="flex items-center justify-between px-2.5 pt-1 pb-1">
              <p className="text-[15px] font-semibold">
                Más <span className="num ml-1 text-xs font-normal text-muted-foreground">v{__APP_VERSION__}</span>
              </p>
              <button type="button" onClick={close} aria-label="Cerrar" className="fy-focus grid h-9 w-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
                <X className="h-[18px] w-[18px]" />
              </button>
            </div>
            <ul className="grid gap-0.5">
              {phoneMore.map((n) => {
                const on = n.id === page;
                const Icon = n.icon;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      data-sheet-item
                      aria-current={on ? "page" : undefined}
                      onClick={() => {
                        onGo(n.id);
                        close();
                      }}
                      className={`fy-focus-in flex h-12 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[15px] transition-colors ${on ? "bg-[var(--fy-soft)] font-semibold text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                    >
                      <Icon className={`h-5 w-5 flex-none ${on ? "text-[var(--fy-mark)]" : ""}`} strokeWidth={1.8} />
                      {n.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        ) : null}
      </AnimatePresence>
      <nav aria-label="Principal" className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-4 pb-[env(safe-area-inset-bottom)]">
        <ul className="grid w-full max-w-[400px] grid-cols-5 gap-1 rounded-full bg-card p-1.5 shadow-[0_0_0_1px_var(--border),0_18px_40px_-14px_rgb(8_14_22/0.35)]">
          {PHONE_MAIN.map((n) => {
            const on = n.id === page;
            const Icon = n.icon;
            return (
              <li key={n.id}>
                <button type="button" aria-current={on ? "page" : undefined} onClick={() => onGo(n.id)} className={cell(on)}>
                  {on ? pill : null}
                  <Icon className="relative h-5 w-5" strokeWidth={1.8} />
                  <span className="relative">{n.label}</span>
                </button>
              </li>
            );
          })}
          <li>
            <button ref={moreRef} type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? sheetId : undefined} onClick={() => setOpen((o) => !o)} className={cell(moreOn)}>
              {moreOn ? pill : null}
              <span className="relative">
                <Ellipsis className="h-5 w-5" strokeWidth={1.8} />
              </span>
              <span className="relative">Más</span>
              {moreOn && moreLabel ? <span className="sr-only">, en {moreLabel}</span> : null}
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
