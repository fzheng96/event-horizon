// Launch presets for the Orbiter exhibit, kept in a pure module so the test
// suite can run each one through the real integrator and assert that it
// produces the behavior its button advertises.

import { circularOrbitSpeed } from "./orbitAnalysis";

const M = 1;

/** Keeps slider and preset speeds strictly inside (0, c). */
export function clampSpeed(v: number): number {
  return Math.min(0.99, Math.max(0.01, v));
}

export interface OrbiterPreset {
  name: string;
  /** Launch radius in units of M. */
  r: number;
  /** Tangential speed measured by a local static observer, in units of c. */
  v: number;
}

export const ORBITER_PRESETS: OrbiterPreset[] = [
  { name: "Stable orbit", r: 10, v: clampSpeed(circularOrbitSpeed(10, M)) },
  // Slowing the launch below the circular speed lowers L toward the
  // 2 sqrt(3) M floor under which no angular-momentum barrier exists, so the
  // factor cannot drop far before the rosette becomes a plunge; 0.9 at r = 14M
  // keeps a barrier while opening the orbit into a visibly precessing ellipse.
  { name: "Precessing rosette", r: 14, v: clampSpeed(0.9 * circularOrbitSpeed(14, M)) },
  // Just inside the ISCO every circular orbit is unstable, so launching at the
  // local circular speed produces a knife-edge path that hugs r near 6M until
  // integration error tips it one way or the other.
  { name: "ISCO knife-edge", r: 5.98, v: clampSpeed(circularOrbitSpeed(5.98, M)) },
  { name: "Plunge", r: 8, v: clampSpeed(0.3 * circularOrbitSpeed(8, M)) },
];
