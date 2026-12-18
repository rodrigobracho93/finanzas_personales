/**
 * Utilidades de autenticación para el Worker: contraseñas (PBKDF2-SHA256 con WebCrypto),
 * tokens de sesión, verificación de Google ID tokens y de Cloudflare Turnstile.
 */
import { createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import { ACCENT_HEXES } from "../src/shared/appearance";
import { ROLES } from "../src/shared/auth";

export const SESSION_COOKIE = "fy_session";
/** 30 días. */
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

const PBKDF2_ITERATIONS = 100_000;
const enc = new TextEncoder();

/* ───────────── Base64url helpers ───────────── */

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomToken(bytes = 32): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

/* ───────────── Contraseñas ───────────── */

async function derivePassword(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt as unknown as BufferSource, iterations, hash: "SHA-256" },
    key,
    256,
  );
  return new Uint8Array(bits);
}

/** Devuelve `pbkdf2_sha256$iteraciones$sal$hash` (sal y hash en base64url). */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePassword(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(hash)}`;
}

/** Verifica una contraseña; si no hay hash válido igual hace el cálculo para no filtrar tiempos. */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const fallbackSalt = new Uint8Array(16);
  if (!stored) {
    await derivePassword(password, fallbackSalt, PBKDF2_ITERATIONS);
    return false;
  }
  const [alg, iterStr, saltStr, hashStr] = stored.split("$");
  const iterations = Number(iterStr);
  if (alg !== "pbkdf2_sha256" || !saltStr || !hashStr || !Number.isInteger(iterations) || iterations < 10_000 || iterations > 1_000_000) {
    await derivePassword(password, fallbackSalt, PBKDF2_ITERATIONS);
    return false;
  }
  try {
    const actual = await derivePassword(password, fromBase64Url(saltStr), iterations);
    return timingSafeEqual(actual, fromBase64Url(hashStr));
  } catch {
    return false;
  }
}

/* ───────────── Google ID token ───────────── */

const googleJwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
}

/**
 * Verifica un ID token de Google Identity Services contra las llaves públicas de Google.
 * Comprueba emisor, audiencia (tu Client ID), expiración y que el correo esté verificado.
 */
export async function verifyGoogleIdToken(
  credential: string,
  clientId: string,
  jwks: Parameters<typeof jwtVerify>[1] = googleJwks,
): Promise<GoogleIdentity> {
  const { payload } = await jwtVerify(credential, jwks, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: clientId,
  });
  const email = typeof payload.email === "string" ? normalizeEmail(payload.email) : "";
  const verified = payload.email_verified === true || payload.email_verified === "true";
  if (!email || !verified) throw new Error("El correo de Google no está verificado.");
  if (typeof payload.sub !== "string" || !payload.sub) throw new Error("Token de Google sin identificador.");
  return {
    sub: payload.sub,
    email,
    name: typeof payload.name === "string" ? payload.name.trim().slice(0, 80) : "",
    picture: typeof payload.picture === "string" ? payload.picture.slice(0, 500) : null,
  };
}

/* ───────────── Cloudflare Turnstile (anti-bots) ───────────── */

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

export async function verifyTurnstile(
  secret: string,
  token: string,
  remoteIp: string | undefined,
  fetcher: Fetcher = (input, init) => fetch(input, init),
): Promise<boolean> {
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (remoteIp) body.set("remoteip", remoteIp);
    const res = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { success?: unknown };
    return json.success === true;
  } catch {
    return false;
  }
}

/* ───────────── Validación de entradas ───────────── */

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function parseAdminEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((e) => normalizeEmail(e))
    .filter(Boolean);
}

export function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

/* ───────────── Reto matemático anti-bots ───────────── */

export const CAPTCHA_TTL_MS = 10 * 60 * 1000;

export interface CaptchaChallenge {
  id: string;
  /** Pregunta visible, p. ej. «¿Cuánto es 2 + 8?». */
  question: string;
  answer: number;
}

/** Genera una suma o resta sencilla con resultado no negativo. */
export function makeCaptcha(): CaptchaChallenge {
  const rnd = (max: number) => crypto.getRandomValues(new Uint32Array(1))[0]! % max;
  const a = 2 + rnd(14); // 2..15
  const b = 1 + rnd(9); // 1..9
  const id = crypto.randomUUID();
  if (rnd(2) === 0) return { id, question: `¿Cuánto es ${a} + ${b}?`, answer: a + b };
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return { id, question: `¿Cuánto es ${hi} − ${lo}?`, answer: hi - lo };
}

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Escribe tu nombre.").max(80),
  email: z.email("Correo no válido.").max(254),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(200),
  captchaId: z.string().min(1, "Completa el código de seguridad.").max(100),
  captchaAnswer: z.number().int("Responde el código de seguridad con un número entero.").min(0).max(1000),
  turnstileToken: z.string().max(4096).optional(),
  /** Honeypot: los humanos lo dejan vacío; los bots suelen rellenarlo. */
  website: z.string().max(200).optional(),
});

export const loginSchema = z.object({
  email: z.email("Correo no válido.").max(254),
  password: z.string().min(1, "Escribe tu contraseña.").max(200),
  captchaId: z.string().min(1, "Completa el código de seguridad.").max(100),
  captchaAnswer: z.number().int("Responde el código de seguridad con un número entero.").min(0).max(1000),
  turnstileToken: z.string().max(4096).optional(),
  website: z.string().max(200).optional(),
});

export const googleAuthSchema = z.object({
  credential: z.string().min(20, "Credencial de Google no válida.").max(8192),
});

export const adminUserPatchSchema = z
  .object({
    role: z.enum(ROLES).optional(),
    advancedApproved: z.boolean().optional(),
    active: z.boolean().optional(),
  })
  .refine((v) => v.role !== undefined || v.advancedApproved !== undefined || v.active !== undefined, "Indica al menos un campo para actualizar.");

export const mcpTokenCreateSchema = z.object({
  label: z.string().trim().max(60).optional(),
});

export const preferencesSchema = z.object({
  accentColor: z.enum(ACCENT_HEXES, { message: "Elige un color de la paleta." }),
});

export const MCP_TOKEN_PREFIX = "fy_mcp_";
export const MAX_MCP_TOKENS_PER_USER = 5;
