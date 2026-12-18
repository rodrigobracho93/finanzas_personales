/**
 * Tipo de cambio de referencia del Banco Central de Costa Rica.
 * Se consulta la API pública del Ministerio de Hacienda, que publica el mismo tipo de cambio
 * de referencia del BCCR en JSON, sin registro ni token. (El servicio web propio del BCCR exige
 * suscripción con token y no respondía al integrarlo.)
 */
export interface OfficialRate {
  compra: number;
  venta: number;
  /** Fecha de vigencia, AAAA-MM-DD. */
  fecha: string;
  fuente: string;
}

const SOURCE_URL = "https://api.hacienda.go.cr/indicadores/tc";

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

// Caché por isolate: un valor bueno vale 10 min; si el proveedor falla se reintenta cada 60 s
// (y mientras tanto se sirve el último valor bueno), para no amplificar errores.
let good: { at: number; rate: OfficialRate } | null = null;
let failedAt = 0;

/** Con caché en memoria. Las pruebas usan `fetchOfficialRate` directamente. */
export async function getOfficialRate(now = Date.now(), fetcher?: Fetcher): Promise<OfficialRate> {
  if (good && now - good.at < 600_000) return good.rate;
  if (now - failedAt < 60_000) {
    if (good) return good.rate;
    throw new Error("proveedor en pausa");
  }
  try {
    const rate = await fetchOfficialRate(fetcher);
    good = { at: now, rate };
    return rate;
  } catch (e) {
    failedAt = now;
    if (good) return good.rate;
    throw e;
  }
}

export async function fetchOfficialRate(fetcher: Fetcher = (u, i) => fetch(u, i)): Promise<OfficialRate> {
  const res = await fetcher(SOURCE_URL, {
    signal: AbortSignal.timeout(5000),
    // Caché en el borde de Cloudflare: una sola consulta cada 30 min para todos los usuarios.
    cf: { cacheTtl: 1800, cacheEverything: true },
  } as RequestInit);
  if (!res.ok) throw new Error("upstream");
  const j = (await res.json()) as { dolar?: { venta?: { valor?: unknown; fecha?: unknown }; compra?: { valor?: unknown } } };
  const venta = Number(j.dolar?.venta?.valor);
  const compra = Number(j.dolar?.compra?.valor);
  const fecha = String(j.dolar?.venta?.fecha ?? "");
  const sane = (n: number) => Number.isFinite(n) && n >= 100 && n <= 2000;
  if (!sane(venta) || !sane(compra) || compra > venta * 1.1 || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error("datos inválidos");
  return { compra, venta, fecha, fuente: "Banco Central de Costa Rica (publicado por el Ministerio de Hacienda)" };
}
