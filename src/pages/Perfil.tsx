import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, KeyRound, Link2, LoaderCircle, LockKeyhole, LogOut, Monitor, Moon, Plus, ShieldCheck, Sun, TriangleAlert, Upload } from "lucide-react";
import { Card, CardHead, DeleteButton, SelectField, TextField } from "../ui/primitives";
import { ViewHead } from "@/components/ui/fy";
import { ProfileKindPicker } from "@/components/ProfileOnboarding";
import { baseCurrency, DEFAULT_EXCHANGE_RATES, localToday, profileKind, setGuideHidden } from "../shared/calc";
import { CURRENCY_META } from "../shared/format";
import { CURRENCIES, budgetSchema, fitsBodyLimit, type BaseCurrency } from "../shared/schema";
import { useBudget, useStore } from "../store";
import { useAuth } from "../auth";
import { canUseAdvanced, ROLE_HINT, ROLE_LABEL, type McpTokenInfo } from "../shared/auth";
import { ACCENT_COLORS, normalizeAccent, type AccentColor } from "../shared/appearance";
import { applyAccent, useThemePref, type ThemePref } from "@/theme";

const tokenDateFmt = new Intl.DateTimeFormat("es-CR", { day: "numeric", month: "short", year: "numeric" });
const fmtTokenDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : tokenDateFmt.format(d);
};

const THEMES: { id: ThemePref; label: string; icon: typeof Monitor }[] = [
  { id: "auto", label: "Automático", icon: Monitor },
  { id: "light", label: "Claro", icon: Sun },
  { id: "dark", label: "Oscuro", icon: Moon },
];

function Appearance() {
  const [themePref, setThemePref] = useThemePref();
  const { user, setAccent } = useAuth();
  const accent = normalizeAccent(user?.accentColor);
  const [saving, setSaving] = useState<AccentColor | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const pick = async (hex: AccentColor) => {
    if (hex === accent || saving) return;
    setSaving(hex);
    setMsg(null);
    applyAccent(hex); // se aplica al instante; si falla, se revierte abajo
    try {
      await setAccent(hex);
      setMsg({ ok: true, text: "Color guardado en tu cuenta." });
    } catch (e) {
      applyAccent(accent);
      setMsg({ ok: false, text: e instanceof Error ? e.message : "No se pudo guardar el color." });
    } finally {
      setSaving(null);
    }
  };

  return (
    <Card>
      <CardHead title="Apariencia" hint="El tema se guarda en este dispositivo; el color de acento se guarda en tu cuenta y te sigue a cualquier equipo." />
      <p className="mb-2 text-xs font-medium text-muted-foreground">Tema</p>
      <div role="radiogroup" aria-label="Tema" className="mb-4 flex flex-wrap gap-2">
        {THEMES.map((t) => {
          const on = t.id === themePref;
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setThemePref(t.id)}
              className={`fy-focus inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14.5px] font-medium transition-[background-color,box-shadow] duration-300 ${
                on ? "bg-[var(--fy-soft)] text-foreground shadow-[inset_0_0_0_2px_var(--fy-600)]" : "bg-muted text-muted-foreground shadow-[inset_0_0_0_1.5px_var(--border)] hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden />
              {t.label}
            </button>
          );
        })}
      </div>
      <p className="mb-2 text-xs font-medium text-muted-foreground">Color de acento ({ACCENT_COLORS.length} colores)</p>
      <div role="radiogroup" aria-label="Color de acento" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ACCENT_COLORS.map((a) => {
          const on = a.hex === accent;
          const pending = saving === a.hex;
          return (
            <button
              key={a.hex}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={saving !== null}
              onClick={() => void pick(a.hex)}
              className={`fy-focus inline-flex min-h-11 items-center gap-2.5 rounded-full pr-3 pl-2 text-left text-[14px] font-medium transition-[background-color,box-shadow] duration-300 disabled:cursor-wait disabled:opacity-70 ${
                on ? "bg-[var(--fy-soft)] text-foreground shadow-[inset_0_0_0_2px_var(--fy-600)]" : "bg-muted text-muted-foreground shadow-[inset_0_0_0_1.5px_var(--border)] hover:text-foreground"
              }`}
            >
              <span className="grid h-7 w-7 flex-none place-items-center rounded-full text-white" style={{ background: a.hex }}>
                {pending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : on ? <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden /> : null}
              </span>
              <span className="truncate">{a.name}</span>
            </button>
          );
        })}
      </div>
      {msg && (
        <p role="status" className={`mt-2 text-xs ${msg.ok ? "text-[var(--good)]" : "text-[var(--fy-rose)]"}`}>
          {msg.text}
        </p>
      )}
    </Card>
  );
}

function McpInfoCard() {
  const { user } = useAuth();
  const approved = canUseAdvanced(user);
  const canCreate = approved && user?.role !== "viewer";
  const [copied, setCopied] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [tokens, setTokens] = useState<McpTokenInfo[]>([]);
  const [label, setLabel] = useState("");
  const [newToken, setNewToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const mcpUrl = `${location.origin}/mcp`;

  useEffect(() => {
    if (!approved) return;
    let alive = true;
    fetch("/api/mcp/tokens")
      .then(async (r) => (r.ok ? ((await r.json()) as { tokens?: McpTokenInfo[] }) : null))
      .then((j) => {
        if (alive && j?.tokens) setTokens(j.tokens);
      })
      .catch(() => {
        /* sin red */
      });
    return () => {
      alive = false;
    };
  }, [approved]);

  const copyText = async (text: string, which: "url" | "token") => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "url") {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } else {
        setCopiedToken(true);
        window.setTimeout(() => setCopiedToken(false), 2000);
      }
    } catch {
      /* portapapeles bloqueado */
    }
  };

  const createToken = async () => {
    setBusy(true);
    setMsg(null);
    setNewToken(null);
    setCopiedToken(false);
    try {
      const r = await fetch("/api/mcp/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label }),
      });
      const j = (await r.json().catch(() => ({}))) as { token?: string; record?: McpTokenInfo; error?: string };
      if (!r.ok || !j.token || !j.record) throw new Error(j.error ?? "No se pudo crear el token.");
      setNewToken(j.token);
      setTokens((prev) => [j.record!, ...prev]);
      setLabel("");
      setMsg({ ok: true, text: "Token creado. Cópialo ahora: no se volverá a mostrar." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "No se pudo crear el token." });
    } finally {
      setBusy(false);
    }
  };

  const revokeToken = async (t: McpTokenInfo) => {
    if (!window.confirm(`¿Revocar el token «${t.label}»? Las conexiones que lo usen dejarán de funcionar.`)) return;
    setMsg(null);
    try {
      const r = await fetch(`/api/mcp/tokens/${encodeURIComponent(t.id)}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(j.error ?? "No se pudo revocar el token.");
      setTokens((prev) => prev.filter((x) => x.id !== t.id));
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "No se pudo revocar el token." });
    }
  };

  return (
    <Card>
      <CardHead
        title="Opciones avanzadas · Conectar con una IA (MCP)"
        hint="Endpoint Streamable HTTP con 31 herramientas. Requiere aprobación del administrador."
      />
      {!approved ? (
        <div className="flex items-start gap-2.5 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
          <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p>
            Las opciones avanzadas están pendientes de aprobación por un administrador. Cuando te aprueben podrás conectar la app con una IA (MCP) y
            crear tokens de acceso.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted p-3">
            <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <code className="min-w-0 flex-1 truncate text-sm font-medium">{mcpUrl}</code>
            <button
              type="button"
              onClick={() => void copyText(mcpUrl, "url")}
              className="fy-focus inline-flex h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-xs font-medium shadow-[inset_0_0_0_1px_var(--border)] hover:bg-[var(--fy-soft)]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[var(--good)]" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
              {copied ? "Copiada" : "Copiar URL"}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Autoriza con el encabezado <code className="font-medium">Authorization: Bearer &lt;token&gt;</code> usando uno de tus tokens.
          </p>

          {canCreate ? (
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <label className="min-w-44 flex-1 text-xs font-medium text-muted-foreground">
                Nombre del token (opcional)
                <TextField
                  className="mt-1"
                  label="Nombre del token MCP"
                  placeholder="Ej. Claude Desktop"
                  max={60}
                  value={label}
                  onChange={setLabel}
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void createToken()}
                className="fy-primary fy-focus inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
                Crear token
              </button>
            </div>
          ) : (
            <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">Los tokens MCP requieren rol Editor o Administrador.</p>
          )}

          {newToken && (
            <div className="mt-3 rounded-xl border border-[var(--fy-600)] bg-[var(--fy-soft)] p-3">
              <p className="text-xs font-medium text-[var(--fy-text)]">Copia tu token ahora; no se volverá a mostrar:</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 rounded-lg bg-card px-2.5 py-2 text-xs break-all">{newToken}</code>
                <button
                  type="button"
                  onClick={() => void copyText(newToken, "token")}
                  className="fy-focus inline-flex h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-xs font-medium shadow-[inset_0_0_0_1px_var(--border)] hover:bg-[var(--fy-soft)]"
                >
                  {copiedToken ? <Check className="h-3.5 w-3.5 text-[var(--good)]" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
                  {copiedToken ? "Copiado" : "Copiar token"}
                </button>
              </div>
            </div>
          )}

          {msg && (
            <p role="status" className={`mt-2 text-sm ${msg.ok ? "text-[var(--good)]" : "text-[var(--fy-rose)]"}`}>
              {msg.text}
            </p>
          )}

          {tokens.length > 0 && (
            <ul className="mt-3 divide-y divide-border rounded-xl bg-muted px-3">
              {tokens.map((t) => (
                <li key={t.id} className="flex items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-sm font-medium">
                      <KeyRound className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                      {t.label}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Creado {fmtTokenDate(t.createdAt)} · Último uso: {t.lastUsedAt ? fmtTokenDate(t.lastUsedAt) : "nunca"}
                    </p>
                  </div>
                  <DeleteButton label={`Revocar ${t.label}`} onClick={() => void revokeToken(t)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}

function AccountCard() {
  const { user, logout } = useAuth();
  if (!user) return null;
  return (
    <Card>
      <CardHead title="Tu cuenta" hint="Sesión iniciada en este dispositivo." />
      <div className="space-y-1.5 rounded-xl bg-muted p-3 text-sm">
        <p>
          <span className="text-muted-foreground">Nombre:</span> <strong className="font-medium">{user.name || "Sin nombre"}</strong>
        </p>
        <p className="break-all">
          <span className="text-muted-foreground">Correo:</span> <strong className="font-medium">{user.email}</strong>
        </p>
        <p className="flex flex-wrap items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[var(--fy-mark)]" aria-hidden />
          <strong className="font-medium">{ROLE_LABEL[user.role]}</strong>
          <span className="text-muted-foreground">· {ROLE_HINT[user.role]}</span>
        </p>
        <p>
          <span className="text-muted-foreground">Acceso:</span> {user.provider === "google" ? "Google" : "Correo y contraseña"}
        </p>
        <p>
          <span className="text-muted-foreground">Opciones avanzadas:</span>{" "}
          <strong className={canUseAdvanced(user) ? "font-medium text-[var(--good)]" : "font-medium text-muted-foreground"}>
            {canUseAdvanced(user) ? "Aprobadas" : "Pendientes de aprobación"}
          </strong>
        </p>
      </div>
      <button
        type="button"
        onClick={() => void logout()}
        className="fy-focus mt-3 inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-border px-5 text-sm font-medium transition-colors hover:bg-[var(--fy-soft)]"
      >
        <LogOut className="h-4 w-4" aria-hidden />
        Cerrar sesión
      </button>
    </Card>
  );
}

function BackupCard() {
  const b = useBudget();
  const { update } = useStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const download = () => {
    const blob = new Blob([JSON.stringify(b, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `finanzas-respaldo-${localToday()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const restore = async (file: File | undefined) => {
    if (!file) return;
    setMsg(null);
    try {
      const parsed = budgetSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success || !fitsBodyLimit(parsed.data)) {
        setMsg({ ok: false, text: "El archivo no es un respaldo válido o supera el límite de tamaño." });
        return;
      }
      if (!window.confirm("¿Reemplazar tus datos actuales con este respaldo?")) return;
      update(() => parsed.data);
      setMsg({ ok: true, text: "Respaldo restaurado y guardado." });
    } catch {
      setMsg({ ok: false, text: "No se pudo leer el archivo JSON." });
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <Card>
      <CardHead title="Respaldo de tus datos" hint="Descarga una copia en JSON o restaura un respaldo anterior." />
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={download}
          className="fy-focus inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-border px-5 text-sm font-medium transition-colors hover:bg-[var(--fy-soft)]"
        >
          <Download className="h-4 w-4" aria-hidden />
          Descargar respaldo (JSON)
        </button>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="fy-focus inline-flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-border px-5 text-sm font-medium transition-colors hover:bg-[var(--fy-soft)]"
        >
          <Upload className="h-4 w-4" aria-hidden />
          Importar respaldo
        </button>
        <input ref={inputRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void restore(e.target.files?.[0])} />
      </div>
      {msg && (
        <p role="status" className={`mt-3 flex items-center gap-1.5 text-sm ${msg.ok ? "text-[var(--good)]" : "text-[var(--fy-rose)]"}`}>
          {!msg.ok && <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />}
          {msg.text}
        </p>
      )}
    </Card>
  );
}

export function Perfil({ go }: { go: (p: string) => void }) {
  const b = useBudget();
  const { update, setView, officialRate } = useStore();
  const setName = (name: string) => update((x) => ({ ...x, profile: { ...x.profile, name } }));
  const curBase = baseCurrency(b);
  const currencyOptions = CURRENCIES.map((c) => ({ value: c, label: CURRENCY_META[c].label }));

  return (
    <div className="space-y-4">
      <ViewHead title="Perfil" sub="Tu nombre, moneda y aspecto de la app." id="fy-h-perfil" />

      <AccountCard />

      <Card>
        <CardHead title="Tu nombre" hint="Se usa para saludarte en el Resumen." />
        <TextField label="Nombre" value={b.profile.name} onChange={setName} />
      </Card>

      <Card>
        <CardHead title="Moneda principal" hint="Elige la moneda en la que guardas tu presupuesto. Puedes alternar con moneda secundaria en la barra superior." />
        <SelectField
          label="Moneda principal"
          value={curBase}
          onChange={(v) => {
            const next = v as BaseCurrency;
            update((x) => ({
              ...x,
              baseCurrency: next,
              exchangeAuto: next === "CRC",
              exchangeRate: next === "CRC" && officialRate ? officialRate.venta : DEFAULT_EXCHANGE_RATES[next],
            }));
            setView({ currency: next });
          }}
          options={currencyOptions}
        />
      </Card>

      <Card>
        <CardHead title="Cómo recibes tus ingresos" hint="Cambiarlo no borra tus datos: solo muestra u oculta opciones." />
        <ProfileKindPicker value={profileKind(b)} onChange={(kind) => update((x) => ({ ...x, profile: { ...x.profile, kind } }))} />
      </Card>

      {b.guide?.hidden ? (
        <Card>
          <CardHead title="Guía de primeros pasos" hint="La ocultaste del Resumen. Puedes volver a mostrarla cuando quieras." />
          <button
            type="button"
            onClick={() => {
              update((x) => setGuideHidden(x, false));
              go("resumen");
            }}
            className="fy-focus inline-flex min-h-11 items-center justify-center rounded-full border-[1.5px] border-border px-5 text-sm font-medium transition-colors hover:bg-[var(--fy-soft)]"
          >
            Mostrar la guía en el Resumen
          </button>
        </Card>
      ) : null}

      <McpInfoCard />

      <BackupCard />

      <Appearance />

      <p className="num pt-1 text-center text-xs text-muted-foreground">Finanzas · v{__APP_VERSION__}</p>
    </div>
  );
}
