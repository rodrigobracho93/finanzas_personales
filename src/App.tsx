import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { CircleCheck, LoaderCircle, Monitor, Moon, Sun, TriangleAlert } from "lucide-react";
import { TopographyBackground } from "@/components/ui/backgrounds-topography";
import { Avatar, Seg, E_IN, E_OUT, viewV } from "@/components/ui/fy";
import { NAV, Sidebar, TabBar, type PageId } from "@/components/Shell";
import { StoreProvider, useStore, type SaveStatus } from "@/store";
import { AuthProvider, useAuth } from "@/auth";
import { AuthScreen } from "@/components/AuthScreen";
import { useThemePref, type ThemePref } from "@/theme";
import { baseCurrency, needsOnboarding, secondaryCurrency, totals, toDisplay } from "@/shared/calc";
import { ProfileOnboarding } from "@/components/ProfileOnboarding";
import { currencySymbol, money } from "@/shared/format";
import { Resumen } from "@/pages/Resumen";
import { Presupuesto } from "@/pages/Presupuesto";
import { Gastos } from "@/pages/Gastos";
import { Deudas } from "@/pages/Deudas";
import { Ahorros } from "@/pages/Ahorros";
import { Perfil } from "@/pages/Perfil";
import { Admin } from "@/pages/Admin";
import { Ayuda } from "@/pages/Ayuda";

const readHash = (): PageId => {
  const h = location.hash.replace("#/", "").replace("#", "");
  return NAV.some((n) => n.id === h) ? (h as PageId) : "resumen";
};

function SaveBadge({ status }: { status: SaveStatus }) {
  const map: Partial<Record<SaveStatus, { icon: ReactNode; text: string; cls: string }>> = {
    saving: { icon: <LoaderCircle size={14} className="animate-spin" aria-hidden />, text: "Guardando…", cls: "text-muted-foreground" },
    saved: { icon: <CircleCheck size={14} aria-hidden />, text: "Guardado", cls: "text-[var(--good)]" },
    invalid: { icon: <TriangleAlert size={14} aria-hidden />, text: "Hay un dato inválido: no se guarda", cls: "text-[var(--fy-rose)]" },
    error: { icon: <TriangleAlert size={14} aria-hidden />, text: "Error al guardar, reintentando", cls: "text-[var(--fy-rose)]" },
  };
  const m = map[status];
  return (
    <span role="status" aria-live="polite" className={`flex items-center gap-1 text-xs ${m?.cls ?? ""}`}>
      {m && (
        <>
          {m.icon}
          <span className="hidden md:inline">{m.text}</span>
          <span className="sr-only md:hidden">{m.text}</span>
        </>
      )}
    </span>
  );
}

function Shell() {
  const { budget, status, errorMessage, reload, view, setView } = useStore();
  const { user } = useAuth();
  const [page, setPage] = useState<PageId>(readHash);
  const [themePref, setThemePref] = useThemePref();
  const isAdmin = user?.role === "admin";
  const readOnly = user?.role === "viewer";
  const effectivePage: PageId = page === "admin" && !isAdmin ? "resumen" : page;

  useEffect(() => {
    const on = () => setPage(readHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const go = (p: string) => {
    location.hash = `/${p}`;
    document.getElementById("fy-main")?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  };
  const cycleTheme = () => {
    const order: ThemePref[] = ["auto", "light", "dark"];
    setThemePref(order[(order.indexOf(themePref) + 1) % order.length]!);
  };
  const themeLabel =
    themePref === "auto"
      ? "Tema automático (cambiar a claro)"
      : themePref === "light"
        ? "Tema claro (cambiar a oscuro)"
        : "Tema oscuro (cambiar a automático)";

  if (status === "fatal") {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <div className="max-w-sm rounded-[20px] bg-card p-6 text-center shadow-[var(--fy-shadow)]">
          <TriangleAlert className="mx-auto text-[var(--fy-rose)]" aria-hidden />
          <h1 className="mt-3 text-2xl font-semibold">No se pudo cargar</h1>
          <p className="mt-1 text-muted-foreground">{errorMessage}</p>
          <button onClick={reload} className="fy-primary fy-focus mt-4 h-11 rounded-full px-5 font-medium">
            Reintentar
          </button>
        </div>
      </div>
    );
  }
  if (!budget) {
    return (
      <div className="grid min-h-dvh place-items-center text-muted-foreground" role="status">
        <LoaderCircle className="animate-spin" aria-label="Cargando" />
      </div>
    );
  }

  if (needsOnboarding(budget)) return <ProfileOnboarding />;

  const t = totals(budget);
  const baseCur = baseCurrency(budget);
  const secCur = secondaryCurrency(baseCur);
  const activeCur = view.currency === baseCur || view.currency === secCur ? view.currency : baseCur;
  const periodLabel = view.period === "monthly" ? "mensual" : "quincenal";
  const balanceText = money(toDisplay(t.balance, view.period, activeCur, budget.exchangeRate, baseCur), activeCur);
  const assignedPct = t.net > 0 ? Math.round((t.spent / t.net) * 100) : 0;
  const who = budget.profile.name.trim() || "Tu perfil";

  const body =
    effectivePage === "resumen" ? (
      <Resumen go={go} />
    ) : effectivePage === "presupuesto" ? (
      <Presupuesto go={go} />
    ) : effectivePage === "gastos" ? (
      <Gastos go={go} />
    ) : effectivePage === "deudas" ? (
      <Deudas />
    ) : effectivePage === "ahorros" ? (
      <Ahorros />
    ) : effectivePage === "admin" ? (
      <Admin />
    ) : effectivePage === "ayuda" ? (
      <Ayuda go={go} />
    ) : (
      <Perfil go={go} />
    );

  return (
    <MotionConfig reducedMotion="user">
      <a href="#fy-main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-card focus:p-2">
        Saltar al contenido
      </a>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
        <TopographyBackground interactive={false} className="bg-[radial-gradient(ellipse_at_center,var(--card)_0%,var(--background)_100%)] text-[var(--fy-hatch)]" />
      </div>
      <div className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[100rem] gap-[14px] p-2.5 sm:p-[14px] lg:h-[100dvh] lg:min-h-0 lg:overflow-hidden">
        <Sidebar page={effectivePage} onGo={(p) => go(p)} periodLabel={periodLabel} balanceText={balanceText} assignedPct={assignedPct} isAdmin={isAdmin} />

        <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:gap-[14px] lg:min-h-0">
          <motion.header
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: E_OUT, delay: 0.08 }}
            className="relative z-30 flex items-center gap-2 rounded-[22px] bg-muted/65 p-2.5 backdrop-blur-[3px] sm:gap-3 sm:rounded-[26px] sm:px-4 sm:py-3"
          >
            <Seg id="fy-period" label="Periodo" value={view.period} onChange={(period) => setView({ period })} options={[{ id: "monthly", label: "Mensual" }, { id: "biweekly", label: "Quincenal" }]} />
            <Seg id="fy-cur" label="Moneda" value={activeCur} onChange={(currency) => setView({ currency })} options={[{ id: baseCur, label: currencySymbol(baseCur) }, { id: secCur, label: currencySymbol(secCur) }]} />
            <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
              <SaveBadge status={status} />
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                onClick={cycleTheme}
                aria-label={themeLabel}
                title={themeLabel}
                className="fy-focus relative grid h-11 w-11 place-items-center overflow-hidden rounded-full bg-card sm:h-12 sm:w-12"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span key={themePref} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.3, ease: E_OUT }}>
                    {themePref === "auto" ? (
                      <Monitor className="h-5 w-5" strokeWidth={1.8} />
                    ) : themePref === "dark" ? (
                      <Moon className="h-5 w-5" strokeWidth={1.8} />
                    ) : (
                      <Sun className="h-5 w-5" strokeWidth={1.8} />
                    )}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
              <button type="button" onClick={() => go("perfil")} aria-label={`Perfil de ${who}`} className="fy-focus hidden items-center gap-3 rounded-full py-0.5 pr-1.5 pl-0.5 text-left sm:flex">
                <Avatar name={who} tint="var(--fy-soft)" size={44} />
                <span className="hidden xl:grid">
                  <span className="max-w-[180px] truncate text-[15px] leading-tight font-medium">{who}</span>
                </span>
              </button>
            </div>
          </motion.header>

          {readOnly && (
            <div role="status" className="rounded-[20px] bg-[var(--fy-soft)] px-4 py-3 text-sm text-[var(--fy-text)]">
              Tu cuenta tiene rol de <strong>solo lectura</strong>: puedes consultar tu presupuesto, pero no modificarlo.
            </div>
          )}

          {status === "conflict" && (
            <div role="alert" className="rounded-[20px] bg-[var(--fy-rose-bg)] p-3 text-sm text-[var(--fy-rose)]">
              Otra persona guardó cambios más recientes. Recarga para ver la última versión (tus últimos cambios en esta pantalla no se guardaron).{" "}
              <button onClick={reload} className="font-semibold underline">
                Recargar
              </button>
            </div>
          )}

          <main
            id="fy-main"
            aria-labelledby={`fy-h-${effectivePage}`}
            className="fy-scroll min-w-0 flex-1 rounded-[22px] outline-none bg-muted/65 px-2.5 pt-6 pb-28 sm:rounded-[26px] sm:px-[22px] backdrop-blur-[3px] lg:min-h-0 lg:overflow-y-auto lg:pb-[22px]"
          >
            <AnimatePresence mode="wait">
              <motion.div key={effectivePage} variants={viewV} initial="hidden" animate="show" exit="exit" transition={{ ease: E_IN }} className="lg:flex lg:min-h-full lg:flex-col">
                <div className={effectivePage === "resumen" ? "contents" : "mx-auto w-full max-w-4xl"}>{body}</div>
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
      <TabBar page={effectivePage} onGo={(p) => go(p)} isAdmin={isAdmin} />
    </MotionConfig>
  );
}

function AuthGate() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center text-muted-foreground" role="status">
        <LoaderCircle className="animate-spin" aria-label="Cargando" />
      </div>
    );
  }
  if (!user) return <AuthScreen />;
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}
