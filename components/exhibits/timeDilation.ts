// Pure formatting helpers for the time-dilation room. The physical clock rate
// itself comes from lib/physics; these functions only turn it into prose.

export function dilationFactor(clockRate: number): number {
  return 1 / clockRate;
}

export function formatRadiusInRs(rOverRs: number): string {
  return rOverRs < 1.01 ? rOverRs.toFixed(4) : rOverRs.toFixed(2);
}

export function dilationReadout(rOverRs: number, clockRate: number): string {
  const years = dilationFactor(clockRate).toPrecision(4);
  return `At r = ${formatRadiusInRs(rOverRs)} rs, one year here is ${years} years outside.`;
}

export function formatElapsed(seconds: number): string {
  const total = Math.floor(Math.max(0, seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
