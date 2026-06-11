// Pure helpers for interpreting integrated timelike orbits produced by
// lib/physics. The orbit result is accepted as `unknown` so the exhibit stays
// tolerant of the exact sample encoding the integrator emits: objects with
// r/phi, objects with x/y, or bare numeric pairs.

export interface OrbitSample {
  x: number;
  y: number;
  r: number;
  /** Unwrapped azimuthal angle in radians, continuous across full turns. */
  phi: number;
}

export type OrbitFate = "orbiting" | "plunged" | "escaped";

export interface OrbitAnalysis {
  fate: OrbitFate;
  rMin: number;
  rMax: number;
  /** Semi-major axis (rMin + rMax) / 2, present for bound non-circular orbits. */
  a?: number;
  /** Eccentricity (rMax - rMin) / (rMax + rMin), present for bound non-circular orbits. */
  e?: number;
  /** Mean measured periapsis advance per radial period, in radians. */
  periapsisAdvance?: number;
}

// The tangential speed of a circular orbit as measured locally by a static
// observer is sqrt(M / (r - 2M)), a standard Schwarzschild result (Misner,
// Thorne & Wheeler); it reaches the speed of light at the photon sphere
// r = 3M and equals 0.5c at the ISCO r = 6M.
export function circularOrbitSpeed(r: number, M: number): number {
  return Math.sqrt(M / (r - 2 * M));
}

/**
 * Converts a tangential speed v measured by a local static observer (in units
 * of c) into the proper angular velocity dphi/dtau that integrateOrbit takes.
 * For a tangential launch the four-velocity normalization gives
 * dphi/dtau = v / (r sqrt(1 - v^2)); the static observer's gravitational
 * factor cancels between the proper-distance and proper-time conversions, so
 * no mass parameter appears. At the circular speed sqrt(M / (r - 2M)) this
 * reproduces the exact circular-orbit angular momentum L = r sqrt(M / (r - 3M)).
 */
export function properAngularVelocityFromLocalSpeed(v: number, r: number): number {
  return v / (r * Math.sqrt(1 - v * v));
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function wrapToPi(angle: number): number {
  let a = angle % (2 * Math.PI);
  if (a > Math.PI) a -= 2 * Math.PI;
  if (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function extractSampleArray(result: unknown): readonly unknown[] | null {
  if (Array.isArray(result)) return result;
  if (typeof result === "object" && result !== null) {
    const record = result as Record<string, unknown>;
    for (const key of ["path", "points", "samples", "orbit", "trajectory"]) {
      const candidate = record[key];
      if (Array.isArray(candidate)) return candidate;
    }
  }
  return null;
}

interface NumberPair {
  first: number;
  second: number;
}

function readPair(entry: unknown): NumberPair | null {
  if (Array.isArray(entry)) {
    const first = finiteNumber(entry[0]);
    const second = finiteNumber(entry[1]);
    if (first === null || second === null) return null;
    return { first, second };
  }
  return null;
}

// Bare numeric pairs are ambiguous between [r, phi] and [x, y]. A polar series
// has a strictly positive first component and a near-monotonic second
// component, while a Cartesian y-coordinate oscillates over a full turn; the
// span requirement keeps very short arcs (where both readings are plausible)
// on the Cartesian default.
function pairsLookPolar(pairs: NumberPair[]): boolean {
  if (pairs.length < 3) return false;
  if (pairs.some((p) => p.first <= 0)) return false;
  let increases = 0;
  let decreases = 0;
  for (let i = 1; i < pairs.length; i++) {
    const prev = pairs[i - 1];
    const cur = pairs[i];
    if (!prev || !cur) continue;
    const d = cur.second - prev.second;
    if (d > 0) increases++;
    else if (d < 0) decreases++;
  }
  const total = increases + decreases;
  if (total === 0) return false;
  const monotonicFraction = Math.max(increases, decreases) / total;
  const firstPair = pairs[0];
  const lastPair = pairs[pairs.length - 1];
  if (!firstPair || !lastPair) return false;
  const span = Math.abs(lastPair.second - firstPair.second);
  return monotonicFraction >= 0.98 && span >= Math.PI;
}

function buildFromPolar(points: Array<{ r: number; phi: number }>): OrbitSample[] {
  const out: OrbitSample[] = [];
  let prevPhi = 0;
  let unwrapped = 0;
  for (const p of points) {
    if (out.length === 0) {
      unwrapped = p.phi;
    } else {
      unwrapped += wrapToPi(p.phi - prevPhi);
    }
    prevPhi = p.phi;
    out.push({
      r: p.r,
      phi: unwrapped,
      x: p.r * Math.cos(p.phi),
      y: p.r * Math.sin(p.phi),
    });
  }
  return out;
}

function buildFromCartesian(points: Array<{ x: number; y: number }>): OrbitSample[] {
  const out: OrbitSample[] = [];
  let prevPhi = 0;
  let unwrapped = 0;
  for (const p of points) {
    const r = Math.hypot(p.x, p.y);
    const phi = Math.atan2(p.y, p.x);
    if (out.length === 0) {
      unwrapped = phi;
    } else {
      unwrapped += wrapToPi(phi - prevPhi);
    }
    prevPhi = phi;
    out.push({ r, phi: unwrapped, x: p.x, y: p.y });
  }
  return out;
}

export function normalizeOrbit(result: unknown): OrbitSample[] {
  const raw = extractSampleArray(result);
  if (!raw || raw.length === 0) return [];
  const first = raw[0];

  if (typeof first === "object" && first !== null && !Array.isArray(first)) {
    const record = first as Record<string, unknown>;
    if (finiteNumber(record["r"]) !== null && finiteNumber(record["phi"]) !== null) {
      const points: Array<{ r: number; phi: number }> = [];
      for (const entry of raw) {
        if (typeof entry !== "object" || entry === null) continue;
        const e = entry as Record<string, unknown>;
        const r = finiteNumber(e["r"]);
        const phi = finiteNumber(e["phi"]);
        if (r === null || phi === null) continue;
        points.push({ r, phi });
      }
      return buildFromPolar(points);
    }
    if (finiteNumber(record["x"]) !== null && finiteNumber(record["y"]) !== null) {
      const points: Array<{ x: number; y: number }> = [];
      for (const entry of raw) {
        if (typeof entry !== "object" || entry === null) continue;
        const e = entry as Record<string, unknown>;
        const x = finiteNumber(e["x"]);
        const y = finiteNumber(e["y"]);
        if (x === null || y === null) continue;
        points.push({ x, y });
      }
      return buildFromCartesian(points);
    }
    return [];
  }

  if (Array.isArray(first)) {
    const pairs: NumberPair[] = [];
    for (const entry of raw) {
      const pair = readPair(entry);
      if (pair) pairs.push(pair);
    }
    if (pairs.length === 0) return [];
    if (pairsLookPolar(pairs)) {
      return buildFromPolar(pairs.map((p) => ({ r: p.first, phi: p.second })));
    }
    return buildFromCartesian(pairs.map((p) => ({ x: p.first, y: p.second })));
  }

  return [];
}

function interiorMinima(samples: OrbitSample[]): OrbitSample[] {
  const out: OrbitSample[] = [];
  for (let i = 1; i < samples.length - 1; i++) {
    const prev = samples[i - 1];
    const cur = samples[i];
    const next = samples[i + 1];
    if (!prev || !cur || !next) continue;
    if (cur.r < prev.r && cur.r <= next.r) out.push(cur);
  }
  return out;
}

function movingOutward(samples: OrbitSample[]): boolean {
  const last = samples[samples.length - 1];
  const ref = samples[Math.floor(samples.length * 0.9)];
  if (!last || !ref) return false;
  return last.r > ref.r;
}

export function analyzeOrbit(samples: OrbitSample[], M: number): OrbitAnalysis | null {
  if (samples.length < 2) return null;
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last) return null;

  let rMin = Infinity;
  let rMax = -Infinity;
  for (const s of samples) {
    if (s.r < rMin) rMin = s.r;
    if (s.r > rMax) rMax = s.r;
  }

  let fate: OrbitFate = "orbiting";
  // A timelike geodesic that reaches the horizon cannot return, so any sample
  // at or inside r = 2M (with a 1% numerical pad) counts as a plunge.
  if (rMin <= 2 * M * 1.01) {
    fate = "plunged";
  } else if (last.r >= Math.max(60 * M, 3 * first.r) && movingOutward(samples)) {
    fate = "escaped";
  }

  const analysis: OrbitAnalysis = { fate, rMin, rMax };
  if (fate !== "orbiting") return analysis;
  // A radial spread this small is numerically indistinguishable from a
  // circular orbit, where apsides and precession are undefined.
  if (rMax - rMin < 1e-3 * rMax) return analysis;

  analysis.a = (rMin + rMax) / 2;
  analysis.e = (rMax - rMin) / (rMax + rMin);

  const minima = interiorMinima(samples);
  if (minima.length >= 2) {
    let total = 0;
    let count = 0;
    for (let i = 1; i < minima.length; i++) {
      const a0 = minima[i - 1];
      const a1 = minima[i];
      if (!a0 || !a1) continue;
      total += Math.abs(a1.phi - a0.phi) - 2 * Math.PI;
      count++;
    }
    if (count > 0) analysis.periapsisAdvance = total / count;
  }
  return analysis;
}
