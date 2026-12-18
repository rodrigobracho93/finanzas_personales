import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AuthConfig, AuthUser } from "./shared/auth";

interface AuthCtx {
  user: AuthUser | null;
  loading: boolean;
  config: AuthConfig;
  refresh: () => Promise<void>;
  setUser: (u: AuthUser | null) => void;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export const useAuth = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth fuera de AuthProvider");
  return c;
};

const DEFAULT_CONFIG: AuthConfig = { googleClientId: null, turnstileSiteKey: null, hasUsers: true };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<AuthConfig>(DEFAULT_CONFIG);

  const refresh = useCallback(async () => {
    try {
      const [me, cfg] = await Promise.all([fetch("/api/auth/me"), fetch("/api/auth/config")]);
      if (me.ok) {
        const j = (await me.json()) as { user: AuthUser | null };
        setUser(j.user ?? null);
      } else {
        setUser(null);
      }
      if (cfg.ok) setConfig((await cfg.json()) as AuthConfig);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    } catch {
      /* sin red: igual cerramos la sesión local */
    }
    setUser(null);
    setConfig((c) => ({ ...c, hasUsers: true }));
  }, []);

  const value = useMemo<AuthCtx>(() => ({ user, loading, config, refresh, setUser, logout }), [user, loading, config, refresh, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
