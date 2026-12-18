import type { Currency, NextPayday } from "./calc";
import type { BaseCurrency } from "./schema";

export const CURRENCY_META: Record<BaseCurrency, { symbol: string; label: string; unit: string; decimals: number }> = {
  CRC: { symbol: "₡", label: "Colones costarricenses (CRC)", unit: "colones", decimals: 0 },
  USD: { symbol: "US$", label: "Dólares estadounidenses (USD)", unit: "dólares", decimals: 2 },
  EUR: { symbol: "€", label: "Euros (EUR)", unit: "euros", decimals: 2 },
  MXN: { symbol: "MX$", label: "Pesos mexicanos (MXN)", unit: "pesos mexicanos", decimals: 0 },
  COP: { symbol: "COP", label: "Pesos colombianos (COP)", unit: "pesos colombianos", decimals: 0 },
  CLP: { symbol: "CLP", label: "Pesos chilenos (CLP)", unit: "pesos chilenos", decimals: 0 },
  PEN: { symbol: "S/", label: "Soles peruanos (PEN)", unit: "soles", decimals: 2 },
  ARS: { symbol: "ARS", label: "Pesos argentinos (ARS)", unit: "pesos argentinos", decimals: 0 },
  PYG: { symbol: "Gs", label: "Guaraníes paraguayos (PYG)", unit: "guaraníes", decimals: 0 },
};

const fmtCache = new Map<Currency, Intl.NumberFormat>();
function getFormatter(c: Currency): Intl.NumberFormat {
  let f = fmtCache.get(c);
  if (!f) {
    const decimals = CURRENCY_META[c]?.decimals ?? 2;
    // El guaraní usa el formato paraguayo (Gs. 1.234.567); el resto, el costarricense.
    const locale = c === "PYG" ? "es-PY" : "es-CR";
    f = new Intl.NumberFormat(locale, { style: "currency", currency: c, maximumFractionDigits: decimals });
    fmtCache.set(c, f);
  }
  return f;
}

const pct = new Intl.NumberFormat("es-CR", { style: "percent", maximumFractionDigits: 1 });
const dayMonth = new Intl.DateTimeFormat("es-CR", { day: "numeric", month: "short", timeZone: "UTC" });

export const money = (v: number, c: Currency) => getFormatter(c).format(v);
export const currencySymbol = (c: Currency) => CURRENCY_META[c]?.symbol ?? c;
export const currencyName = (c: Currency) => CURRENCY_META[c]?.unit ?? c;
export const percent = (v: number) => pct.format(v);
export const months = (m: number | null) =>
  m === null ? "sin pago mensual" : m === Infinity ? "No alcanza" : m === 0 ? "Pagada" : m >= 24 ? `${(m / 12).toFixed(1).replace(".", ",")} años` : `${m} meses`;

/** Formato corto para el próximo ingreso: «hoy (15 dic)», «mañana (16 dic)» o «30 dic (en 15 días)». */
export function formatNextPayday(p: NextPayday): string {
  const label = dayMonth.format(new Date(`${p.date}T00:00:00Z`));
  if (p.daysUntil === 0) return `hoy (${label})`;
  if (p.daysUntil === 1) return `mañana (${label})`;
  return `${label} (en ${p.daysUntil} días)`;
}

/** Da formato mientras se escribe: 1234567,5 → 1.234.567,5 (máximo 2 decimales). */
export function formatTyped(raw: string): string {
  const keep = raw.replace(/[^\d,]/g, "");
  const i = keep.indexOf(",");
  const intPart = (i === -1 ? keep : keep.slice(0, i)).replace(/^0+(?=\d)/, "");
  const dec = i === -1 ? null : keep.slice(i + 1).replace(/,/g, "").slice(0, 2);
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return dec === null ? grouped : `${grouped || "0"},${dec}`;
}
