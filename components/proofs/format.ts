/* Number formatting for the verification table. */

/** Formats a value to the given significant digits, switching to exponential notation outside a readable range. */
export function fmtValue(value: number, digits: number): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 1e5 || abs < 1e-3)) {
    return value.toExponential(Math.max(0, digits - 1));
  }
  return value.toPrecision(digits);
}

/** Formats a relative error as a percentage with two significant digits. */
export function fmtPercent(relativeError: number): string {
  if (!Number.isFinite(relativeError)) return "—";
  const pct = Math.abs(relativeError) * 100;
  if (pct === 0) return "0%";
  if (pct < 0.001) return "<0.001%";
  return `${pct.toPrecision(2)}%`;
}
