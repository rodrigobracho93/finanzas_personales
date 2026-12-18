/** Paleta de colores de acento disponibles y utilidades compartidas. */

export const ACCENT_HEXES = [
  "#1d4f91",
  "#1f4fa8",
  "#0369a1",
  "#0f766e",
  "#1d7347",
  "#4d7c0f",
  "#b45309",
  "#c2410c",
  "#be185d",
  "#7e22ce",
  "#4338ca",
  "#334155",
] as const;

export type AccentColor = (typeof ACCENT_HEXES)[number];

export const DEFAULT_ACCENT: AccentColor = ACCENT_HEXES[0];

export const ACCENT_COLORS: { hex: AccentColor; name: string }[] = [
  { hex: "#1d4f91", name: "Azul ejecutivo" },
  { hex: "#1f4fa8", name: "Océano" },
  { hex: "#0369a1", name: "Cielo" },
  { hex: "#0f766e", name: "Turquesa" },
  { hex: "#1d7347", name: "Bosque" },
  { hex: "#4d7c0f", name: "Oliva" },
  { hex: "#b45309", name: "Ámbar" },
  { hex: "#c2410c", name: "Terracota" },
  { hex: "#be185d", name: "Fucsia" },
  { hex: "#7e22ce", name: "Orquídea" },
  { hex: "#4338ca", name: "Índigo" },
  { hex: "#334155", name: "Grafito" },
];

/** Devuelve un color de la paleta o el predeterminado si el valor no es válido. */
export function normalizeAccent(value: string | null | undefined): AccentColor {
  const v = (value ?? "").toLowerCase();
  return (ACCENT_HEXES as readonly string[]).includes(v) ? (v as AccentColor) : DEFAULT_ACCENT;
}
