import { useCallback, useEffect, useState } from "react";
import { Card, CardHead, Empty, SelectField, Stat } from "../ui/primitives";
import { ViewHead } from "@/components/ui/fy";
import { useAuth } from "../auth";
import { ROLE_HINT, ROLE_LABEL, ROLES, type AdminUser, type Role } from "../shared/auth";

const secondaryBtn =
  "fy-focus inline-flex min-h-10 items-center justify-center rounded-full border-[1.5px] border-border px-4 text-sm font-medium transition-colors hover:bg-[var(--fy-soft)] disabled:cursor-not-allowed disabled:opacity-50";

const dateFmt = new Intl.DateTimeFormat("es-CR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const fmtDate = (iso: string | null) => {
  if (!iso) return "nunca";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : dateFmt.format(d);
};

export function Admin() {
  const { user: me, refresh } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/admin/users");
      const j = (await r.json().catch(() => ({}))) as { users?: AdminUser[]; error?: string };
      if (!r.ok || !j.users) throw new Error(j.error ?? "No se pudieron cargar los usuarios.");
      setUsers(j.users);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar los usuarios.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = async (id: string, changes: Partial<Pick<AdminUser, "role" | "advancedApproved" | "active">>) => {
    setBusyId(id);
    setError("");
    setNotice("");
    try {
      const r = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const j = (await r.json().catch(() => ({}))) as { user?: AdminUser; error?: string };
      if (!r.ok || !j.user) throw new Error(j.error ?? "No se pudo actualizar el usuario.");
      setUsers((prev) => prev.map((u) => (u.id === id ? j.user! : u)));
      setNotice(`Usuario ${j.user.email} actualizado.`);
      if (id === me?.id) await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo actualizar el usuario.");
    } finally {
      setBusyId(null);
    }
  };

  const active = users.filter((u) => u.active).length;
  const approved = users.filter((u) => u.role === "admin" || u.advancedApproved).length;

  return (
    <div className="space-y-4">
      <ViewHead title="Usuarios" sub="Roles, accesos y aprobación de opciones avanzadas." id="fy-h-admin" />

      <div className="grid grid-cols-2 gap-4">
        <Card>
          <Stat label="Usuarios activos" value={String(active)} />
        </Card>
        <Card>
          <Stat label="Con opciones avanzadas" value={String(approved)} />
        </Card>
      </div>

      <Card>
        <CardHead title="Roles" hint="Los permisos se validan siempre en el servidor." />
        <ul className="space-y-2 text-sm">
          {ROLES.map((r) => (
            <li key={r} className="rounded-xl bg-muted px-3 py-2.5">
              <strong className="font-medium text-foreground">{ROLE_LABEL[r]}</strong>
              <span className="text-muted-foreground"> · {ROLE_HINT[r]}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          Las <strong className="font-medium text-foreground">opciones avanzadas</strong> habilitan la conexión con IA (MCP) y la creación de tokens.
          Los administradores las tienen aprobadas automáticamente.
        </p>
      </Card>

      {notice && (
        <p role="status" className="rounded-xl bg-[var(--fy-soft)] px-3 py-2 text-sm text-[var(--fy-text)]">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-[var(--fy-rose-bg)] px-3 py-2 text-sm text-[var(--fy-rose)]">
          {error}
        </p>
      )}

      {loading ? (
        <Empty>Cargando usuarios…</Empty>
      ) : users.length === 0 ? (
        <Empty>Aún no hay usuarios registrados.</Empty>
      ) : (
        users.map((u) => {
          const isMe = u.id === me?.id;
          const isAdminRole = u.role === "admin";
          return (
            <Card key={u.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">
                    {u.name || "Sin nombre"}{" "}
                    {isMe && (
                      <span className="ml-1 rounded-full bg-[var(--fy-soft)] px-2 py-0.5 text-xs font-medium text-[var(--fy-text)]">Vos</span>
                    )}
                  </p>
                  <p className="text-sm break-all text-muted-foreground">{u.email}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Acceso: {u.provider === "google" ? "Google" : "Correo y contraseña"} · Registro: {fmtDate(u.createdAt)} · Último acceso:{" "}
                    {fmtDate(u.lastLoginAt)}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                    u.active ? "bg-[var(--fy-soft)] text-[var(--fy-text)]" : "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                  }`}
                >
                  {u.active ? "Activo" : "Suspendido"}
                </span>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-medium text-muted-foreground">
                  Rol
                  <SelectField
                    className="mt-1"
                    label={`Rol de ${u.email}`}
                    value={u.role}
                    onChange={(v) => void patch(u.id, { role: v as Role })}
                    options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
                  />
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-muted px-3 py-2.5 text-sm sm:mt-[22px]">
                  <input
                    type="checkbox"
                    checked={isAdminRole || u.advancedApproved}
                    disabled={isAdminRole || busyId === u.id}
                    onChange={(e) => void patch(u.id, { advancedApproved: e.target.checked })}
                    className="h-4 w-4 accent-[var(--fy-700)]"
                  />
                  <span>
                    Opciones avanzadas
                    {isAdminRole && <span className="block text-xs text-muted-foreground">Siempre aprobadas para admin</span>}
                  </span>
                </label>

                <div className="flex items-center sm:mt-[22px]">
                  <button
                    type="button"
                    disabled={busyId === u.id || (isMe && u.active)}
                    title={isMe && u.active ? "No puedes suspender tu propia cuenta." : undefined}
                    onClick={() => {
                      if (window.confirm(u.active ? `¿Suspender a ${u.email}? No podrá iniciar sesión hasta que lo reactives.` : `¿Reactivar a ${u.email}?`)) {
                        void patch(u.id, { active: !u.active });
                      }
                    }}
                    className={`${secondaryBtn} w-full`}
                  >
                    {u.active ? "Suspender cuenta" : "Reactivar cuenta"}
                  </button>
                </div>
              </div>
            </Card>
          );
        })
      )}
    </div>
  );
}
