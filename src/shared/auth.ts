/** Tipos y constantes de autenticación y roles compartidos entre el Worker y la app web. */
import type { AccentColor } from "./appearance";

export const ROLES = ["admin", "editor", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrador",
  editor: "Editor",
  viewer: "Solo lectura",
};

export const ROLE_HINT: Record<Role, string> = {
  admin: "Control total: gestiona usuarios, roles y opciones avanzadas.",
  editor: "Puede usar la app y editar su presupuesto.",
  viewer: "Solo puede consultar su presupuesto; no puede modificarlo.",
};

export type AuthProvider = "password" | "google";

/** Usuario autenticado tal como lo expone la API (nunca incluye contraseña ni tokens). */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  picture: string | null;
  role: Role;
  provider: AuthProvider;
  /** true si un administrador aprobó las opciones avanzadas (los admin siempre pueden). */
  advancedApproved: boolean;
  /** Color de acento elegido por el usuario (se guarda en su cuenta). */
  accentColor: AccentColor;
  createdAt: string;
}

export interface AdminUser extends AuthUser {
  active: boolean;
  lastLoginAt: string | null;
}

export interface AuthConfig {
  googleClientId: string | null;
  turnstileSiteKey: string | null;
  hasUsers: boolean;
}

export interface McpTokenInfo {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/** Opciones avanzadas (MCP/IA): aprobadas por el admin o por ser administrador. */
export const canUseAdvanced = (u: Pick<AuthUser, "role" | "advancedApproved"> | null | undefined): boolean =>
  Boolean(u && (u.role === "admin" || u.advancedApproved));

export const canEditBudget = (u: Pick<AuthUser, "role"> | null | undefined): boolean => Boolean(u && u.role !== "viewer");
