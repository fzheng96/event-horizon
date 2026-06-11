/*
 * Pure geometry and numerics helpers for the live verification page.
 * Nothing in this file imports lib/physics, so it can be unit-tested on its
 * own while the physics module is developed in parallel.
 */

export interface PolarPath {
  /** Radial coordinate at each sample, in the same units as the input. */
  r: number[];
  /** Cumulative angle swept since the first sample, in radians. */
  phi: number[];
}

export interface ExtremumSample {
  /** Cumulative angle at which the extremum occurs. */
  phi: number;
  /** Radial coordinate at the extremum. */
  r: number;
}

/** Wraps an angle to the interval (-pi, pi]. */
export function wrapToPi(angle: number): number {
  const twoPi = 2 * Math.PI;
  let a = angle % twoPi;
  if (a > Math.PI) a -= twoPi;
  if (a <= -Math.PI) a += twoPi;
  return a;
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Normalizes a sampled trajectory into radius plus cumulative swept angle.
 * Accepts the point shapes a geodesic integrator is likely to emit: numeric
 * tuples [x, y] or [x, y, z], objects { x, y, z? }, or objects { r, phi }.
 * Returns null when the input is not a recognizable path of at least two
 * points, so callers can fail with a readable message instead of crashing.
 */
export function toPolarPath(points: unknown): PolarPath | null {
  if (!Array.isArray(points) || points.length < 2) return null;

  const first: unknown = points[0];

  // Polar form: objects carrying r and phi directly.
  if (
    typeof first === "object" &&
    first !== null &&
    !Array.isArray(first) &&
    isFiniteNumber((first as Record<string, unknown>)["r"]) &&
    isFiniteNumber((first as Record<string, unknown>)["phi"])
  ) {
    const r: number[] = [];
    const phi: number[] = [];
    let cumulative = 0;
    let previousPhi: number | null = null;
    for (const p of points as unknown[]) {
      if (typeof p !== "object" || p === null) return null;
      const rec = p as Record<string, unknown>;
      const rv = rec["r"];
      const pv = rec["phi"];
      if (!isFiniteNumber(rv) || !isFiniteNumber(pv)) return null;
      if (previousPhi !== null) {
        // The shortest signed difference makes this robust to phi values
        // that are either wrapped to (-pi, pi] or already cumulative.
        cumulative += Math.abs(wrapToPi(pv - previousPhi));
      }
      previousPhi = pv;
      r.push(rv);
      phi.push(cumulative);
    }
    return { r, phi };
  }

  // Cartesian form: tuples or { x, y, z? } objects.
  const toXyz = (p: unknown): [number, number, number] | null => {
    if (Array.isArray(p) && p.length >= 2) {
      const x = p[0];
      const y = p[1];
      const z = p.length >= 3 ? p[2] : 0;
      if (isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z)) {
        return [x, y, z];
      }
      return null;
    }
    if (typeof p === "object" && p !== null) {
      const rec = p as Record<string, unknown>;
      const x = rec["x"];
      const y = rec["y"];
      const z = rec["z"] ?? 0;
      if (isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(z)) {
        return [x, y, z];
      }
    }
    return null;
  };

  const r: number[] = [];
  const phi: number[] = [];
  let cumulative = 0;
  let previous: [number, number, number] | null = null;
  for (const p of points as unknown[]) {
    const v = toXyz(p);
    if (v === null) return null;
    const radius = Math.hypot(v[0], v[1], v[2]);
    if (previous !== null) {
      const prevRadius = Math.hypot(previous[0], previous[1], previous[2]);
      if (radius > 0 && prevRadius > 0) {
        // The unsigned angle between successive position vectors works in
        // any orbital plane; atan2 of the cross and dot magnitudes is more
        // stable than acos for nearly parallel vectors.
        const cx = previous[1] * v[2] - previous[2] * v[1];
        const cy = previous[2] * v[0] - previous[0] * v[2];
        const cz = previous[0] * v[1] - previous[1] * v[0];
        const cross = Math.hypot(cx, cy, cz);
        const dot = previous[0] * v[0] + previous[1] * v[1] + previous[2] * v[2];
        cumulative += Math.atan2(cross, dot);
      }
    }
    previous = v;
    r.push(radius);
    phi.push(cumulative);
  }
  return { r, phi };
}

/**
 * Finds local radial minima or maxima along a path, refining each one with a
 * quadratic fit through the three bracketing samples. Extrema closer than
 * half a turn to the previous one are merged, keeping the more extreme value,
 * which suppresses duplicates from integrator noise near a flat turning point.
 */
export function findExtrema(path: PolarPath, kind: "min" | "max"): ExtremumSample[] {
  const out: ExtremumSample[] = [];
  const n = path.r.length;
  for (let i = 1; i < n - 1; i++) {
    const y1 = path.r[i - 1];
    const y2 = path.r[i];
    const y3 = path.r[i + 1];
    const x1 = path.phi[i - 1];
    const x2 = path.phi[i];
    const x3 = path.phi[i + 1];
    if (
      y1 === undefined || y2 === undefined || y3 === undefined ||
      x1 === undefined || x2 === undefined || x3 === undefined
    ) {
      continue;
    }
    const isExtremum =
      kind === "min"
        ? y2 <= y1 && y2 <= y3 && (y2 < y1 || y2 < y3)
        : y2 >= y1 && y2 >= y3 && (y2 > y1 || y2 > y3);
    if (!isExtremum) continue;
    if (x2 - x1 <= 0 || x3 - x2 <= 0) continue;

    // Newton-form quadratic through the three samples; its stationary point
    // refines the extremum location between grid samples.
    const d1 = (y2 - y1) / (x2 - x1);
    const d2 = (y3 - y2) / (x3 - x2);
    const curvature = (d2 - d1) / (x3 - x1);
    let phiStar = x2;
    let rStar = y2;
    if (Math.abs(curvature) > 1e-300) {
      phiStar = (x1 + x2) / 2 - d1 / (2 * curvature);
      phiStar = Math.min(Math.max(phiStar, x1), x3);
      rStar = y1 + d1 * (phiStar - x1) + curvature * (phiStar - x1) * (phiStar - x2);
    }

    const last = out[out.length - 1];
    if (last !== undefined && phiStar - last.phi < Math.PI) {
      const moreExtreme = kind === "min" ? rStar < last.r : rStar > last.r;
      if (moreExtreme) out[out.length - 1] = { phi: phiStar, r: rStar };
      continue;
    }
    out.push({ phi: phiStar, r: rStar });
  }
  return out;
}

/** Mean of the successive differences of a sequence; null if fewer than two values. */
export function meanDiff(values: number[]): number | null {
  if (values.length < 2) return null;
  const firstValue = values[0];
  const lastValue = values[values.length - 1];
  if (firstValue === undefined || lastValue === undefined) return null;
  return (lastValue - firstValue) / (values.length - 1);
}

/**
 * Asynchronous bisection. The predicate must be false at lo and true at hi;
 * the caller is expected to have verified that bracket before calling.
 * Returns the midpoint of the final bracket.
 */
export async function bisectAsync(
  lo: number,
  hi: number,
  predicate: (x: number) => Promise<boolean>,
  iterations: number,
): Promise<number> {
  let a = lo;
  let b = hi;
  for (let i = 0; i < iterations; i++) {
    const mid = (a + b) / 2;
    if (await predicate(mid)) {
      b = mid;
    } else {
      a = mid;
    }
  }
  return (a + b) / 2;
}

/**
 * Conserved energy and angular momentum (per unit rest mass) of the bound
 * Schwarzschild orbit with the given turning points, from requiring dr/dtau
 * to vanish at both radii in the effective-potential equation
 * (dr/dtau)^2 = E^2 - (1 - 2M/r)(1 + L^2/r^2); see Misner, Thorne & Wheeler
 * chapter 25.
 */
export function boundOrbitConstants(
  rPeri: number,
  rApo: number,
  M: number,
): { E: number; L: number } {
  if (!(rApo > rPeri) || !(rPeri > 2 * M)) {
    throw new Error(
      `Turning points must satisfy rApo > rPeri > 2M; got rPeri = ${rPeri}, rApo = ${rApo}.`,
    );
  }
  const fp = 1 - (2 * M) / rPeri;
  const fa = 1 - (2 * M) / rApo;
  const denominator = fp / (rPeri * rPeri) - fa / (rApo * rApo);
  const numerator = fa - fp;
  if (denominator <= 0 || numerator <= 0) {
    throw new Error(
      `No bound orbit exists with turning points rPeri = ${rPeri}, rApo = ${rApo} for M = ${M}.`,
    );
  }
  const L2 = numerator / denominator;
  const E2 = fp * (1 + L2 / (rPeri * rPeri));
  return { E: Math.sqrt(E2), L: Math.sqrt(L2) };
}
