/** Símbolo «Anillo»: el presupuesto como aro con una porción que se separa. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 256 256" width={size} height={size} role="img" aria-label="Finanzas">
      <path fill="var(--fy-700)" d="M134.00 39.00A92 92 0 1 1 57.73 182.45L94.21 157.84A48 48 0 1 0 134.00 83.00Z" />
      <path fill="var(--good)" d="M38.95 164.76A92 92 0 0 1 108.83 33.32L114.96 76.89A48 48 0 0 0 78.50 145.47Z" />
    </svg>
  );
}
