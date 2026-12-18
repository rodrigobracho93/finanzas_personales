import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, LoaderCircle, LockKeyhole, RefreshCw } from "lucide-react";
import { Logo } from "@/ui/Logo";
import { useAuth } from "../auth";
import type { AuthUser } from "../shared/auth";

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
          theme?: "auto" | "light" | "dark";
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove?: (widgetId: string) => void;
    };
    google?: {
      accounts: {
        id: {
          initialize: (opts: { client_id: string; callback: (res: { credential?: string }) => void }) => void;
          renderButton: (
            el: HTMLElement,
            opts: { theme?: string; size?: string; width?: number; text?: string; shape?: string },
          ) => void;
        };
      };
    };
  }
}

const inputBase =
  "h-12 w-full rounded-xl border-[1.5px] border-border bg-muted px-3.5 text-[15px] text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 focus-visible:border-[var(--fy-600)] focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--fy-600)_20%,transparent)]";

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === "true") resolve();
      else {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error("script")), { once: true });
      }
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.defer = true;
    s.dataset.src = src;
    s.onload = () => {
      s.dataset.loaded = "true";
      resolve();
    };
    s.onerror = () => reject(new Error("script"));
    document.head.appendChild(s);
  });
}

type Mode = "login" | "register";

export function AuthScreen() {
  const { config, setUser } = useAuth();
  const [mode, setMode] = useState<Mode>(config.hasUsers ? "login" : "register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [captcha, setCaptcha] = useState<{ id: string; question: string } | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const turnstileId = useRef<string | null>(null);
  const googleRef = useRef<HTMLDivElement | null>(null);

  // Reto matemático anti-bots (suma o resta sencilla), generado y validado en el Worker.
  const loadCaptcha = useCallback(async () => {
    setCaptcha(null);
    setCaptchaAnswer("");
    try {
      const r = await fetch("/api/auth/captcha");
      const j = (await r.json().catch(() => ({}))) as { id?: string; question?: string };
      if (!r.ok || !j.id || !j.question) throw new Error("captcha");
      setCaptcha({ id: j.id, question: j.question });
    } catch {
      setError("No se pudo cargar el código de seguridad. Recarga la página.");
    }
  }, []);

  useEffect(() => {
    void loadCaptcha();
  }, [loadCaptcha]);

  // Google Identity Services: botón de inicio de sesión con Google.
  useEffect(() => {
    const clientId = config.googleClientId;
    const el = googleRef.current;
    if (!clientId || !el) return;
    let alive = true;
    loadScript("https://accounts.google.com/gsi/client")
      .then(() => {
        if (!alive || !window.google || !el) return;
        el.innerHTML = "";
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: async (res) => {
            if (!res.credential) return;
            setError("");
            setBusy(true);
            try {
              const r = await fetch("/api/auth/google", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ credential: res.credential }),
              });
              const j = (await r.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
              if (!r.ok || !j.user) throw new Error(j.error ?? "No se pudo iniciar sesión con Google.");
              setUser(j.user);
            } catch (e) {
              setError(e instanceof Error ? e.message : "No se pudo iniciar sesión con Google.");
              setBusy(false);
            }
          },
        });
        window.google.accounts.id.renderButton(el, { theme: "outline", size: "large", text: "continue_with", shape: "pill", width: 320 });
      })
      .catch(() => {
        if (alive) setError("No se pudo cargar el inicio de sesión con Google.");
      });
    return () => {
      alive = false;
    };
  }, [config.googleClientId, setUser]);

  // Cloudflare Turnstile (protección anti-bots).
  useEffect(() => {
    const siteKey = config.turnstileSiteKey;
    const el = turnstileRef.current;
    if (!siteKey || !el) return;
    let alive = true;
    loadScript("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit")
      .then(() => {
        if (!alive || !window.turnstile || !el) return;
        el.innerHTML = "";
        turnstileId.current = window.turnstile.render(el, {
          sitekey: siteKey,
          theme: "auto",
          callback: (token) => setTurnstileToken(token),
          "expired-callback": () => setTurnstileToken(""),
          "error-callback": () => setTurnstileToken(""),
        });
      })
      .catch(() => {
        if (alive) setError("No se pudo cargar la verificación anti-bots.");
      });
    return () => {
      alive = false;
      if (turnstileId.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(turnstileId.current);
        } catch {
          /* ya eliminado */
        }
      }
      turnstileId.current = null;
    };
  }, [config.turnstileSiteKey]);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError("");
    setPassword("");
    setShowPassword(false);
    setTurnstileToken("");
    if (turnstileId.current) window.turnstile?.reset(turnstileId.current);
    void loadCaptcha();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!captcha) {
      setError("Espera a que cargue el código de seguridad o genera otro.");
      return;
    }
    if (captchaAnswer.trim() === "") {
      setError("Responde el código de seguridad antes de continuar.");
      return;
    }
    if (config.turnstileSiteKey && !turnstileToken) {
      setError("Completa la verificación anti-bots antes de continuar.");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(mode === "register" ? { name } : {}),
          email,
          password,
          captchaId: captcha.id,
          captchaAnswer: Number(captchaAnswer),
          turnstileToken: turnstileToken || undefined,
          website,
        }),
      });
      const j = (await r.json().catch(() => ({}))) as { user?: AuthUser; error?: string };
      if (!r.ok || !j.user) throw new Error(j.error ?? "No se pudo completar la solicitud.");
      setUser(j.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo completar la solicitud.");
      setTurnstileToken("");
      if (turnstileId.current) window.turnstile?.reset(turnstileId.current);
      void loadCaptcha();
      setBusy(false);
    }
  };

  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === m}
      onClick={() => switchMode(m)}
      className={`fy-focus h-11 flex-1 rounded-full text-sm font-medium transition-colors ${
        mode === m ? "bg-card text-foreground shadow-[0_1px_4px_rgb(8_14_22/0.12)]" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-md rounded-[24px] bg-card p-5 shadow-[var(--fy-shadow)] sm:p-7">
        <Logo size={40} />
        <h1 className="mt-4 text-2xl font-semibold tracking-[-0.02em]">{mode === "login" ? "Inicia sesión" : "Crea tu cuenta"}</h1>
        <p className="mt-1 mb-5 text-sm text-muted-foreground">
          {mode === "login"
            ? "Entra para ver y gestionar tus finanzas."
            : "Regístrate para empezar a organizar tu presupuesto."}
        </p>

        <div role="tablist" aria-label="Acceso" className="mb-5 flex gap-1 rounded-full bg-muted p-1">
          {tab("login", "Iniciar sesión")}
          {tab("register", "Crear cuenta")}
        </div>

        {config.googleClientId ? (
          <>
            <div ref={googleRef} className="flex min-h-11 justify-center" />
            <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              o con tu correo
              <span className="h-px flex-1 bg-border" />
            </div>
          </>
        ) : null}

        <form onSubmit={(e) => void submit(e)} noValidate={false}>
          {mode === "register" && (
            <label className="mb-3 block text-sm font-medium text-muted-foreground">
              Nombre
              <input
                className={`${inputBase} mt-1`}
                name="name"
                autoComplete="name"
                placeholder="Tu nombre"
                maxLength={80}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          )}
          <label className="mb-3 block text-sm font-medium text-muted-foreground">
            Correo electrónico
            <input
              className={`${inputBase} mt-1`}
              type="email"
              name="email"
              autoComplete="email"
              placeholder="tu@correo.com"
              maxLength={254}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <div>
            <label htmlFor="fy-auth-password" className="block text-sm font-medium text-muted-foreground">
              Contraseña
            </label>
            <div className="relative mt-1">
              <input
                id="fy-auth-password"
                className={`${inputBase} pr-12`}
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                placeholder={mode === "register" ? "Mínimo 8 caracteres" : "Tu contraseña"}
                minLength={mode === "register" ? 8 : 1}
                maxLength={200}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                aria-pressed={showPassword}
                className="fy-focus absolute top-1/2 right-1.5 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-[var(--fy-soft)] hover:text-foreground"
              >
                {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
              </button>
            </div>
          </div>

          {/* Honeypot invisible para bots: una persona nunca lo llena. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>
              Sitio web
              <input name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>

          <div className="mt-3">
            <p className="mb-1 text-sm font-medium text-muted-foreground">Código de seguridad anti-bots</p>
            <div className="flex items-center gap-2">
              <span
                aria-live="polite"
                className="num flex h-12 shrink-0 items-center rounded-xl bg-muted px-3.5 text-[15px] font-semibold whitespace-nowrap text-foreground shadow-[inset_0_0_0_1.5px_var(--border)]"
              >
                {captcha ? captcha.question : "Cargando…"}
              </span>
              <input
                className={`${inputBase} min-w-0 flex-1 text-right`}
                aria-label="Respuesta del código de seguridad"
                inputMode="numeric"
                autoComplete="off"
                placeholder="Respuesta"
                maxLength={4}
                value={captchaAnswer}
                onChange={(e) => setCaptchaAnswer(e.target.value.replace(/\D/g, "").slice(0, 4))}
              />
              <button
                type="button"
                onClick={() => void loadCaptcha()}
                aria-label="Generar otro código de seguridad"
                title="Generar otro código"
                className="fy-focus grid h-12 w-12 shrink-0 place-items-center rounded-xl border-[1.5px] border-border text-muted-foreground transition-colors hover:bg-[var(--fy-soft)] hover:text-foreground"
              >
                <RefreshCw className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Resuelve la operación y escribe el resultado (ej.: si dice 2 + 8, escribe 10). Así comprobamos que eres una persona.
            </p>
          </div>

          {config.turnstileSiteKey ? <div ref={turnstileRef} className="mt-4 flex min-h-[65px] justify-center" /> : null}

          {mode === "register" && !config.hasUsers && (
            <p className="mt-1 flex items-start gap-2 rounded-xl bg-[var(--fy-soft)] px-3 py-2 text-xs text-[var(--fy-text)]">
              <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              Serás el administrador de esta instalación: podrás aprobar opciones avanzadas y gestionar roles.
            </p>
          )}

          {error && (
            <p role="alert" className="mt-3 rounded-xl bg-[var(--fy-rose-bg)] px-3 py-2 text-sm text-[var(--fy-rose)]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="fy-primary fy-focus mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-medium disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}
            {mode === "login" ? "Entrar" : "Crear cuenta"}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          {mode === "login" ? "¿No tienes cuenta? " : "¿Ya tienes cuenta? "}
          <button type="button" onClick={() => switchMode(mode === "login" ? "register" : "login")} className="fy-focus font-medium text-[var(--fy-text)] underline-offset-4 hover:underline">
            {mode === "login" ? "Regístrate" : "Inicia sesión"}
          </button>
        </p>
      </div>
    </main>
  );
}
