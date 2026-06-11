/*
 * The single integration point between the proofs page and lib/physics.
 * Every assumption this module makes about the geodesic API's calling
 * conventions lives in this file, so any signature difference in lib/physics
 * is a one-file fix.
 *
 * Conventions, matching lib/physics/geodesic.ts:
 * - tracePhoton(origin, direction, M, opts) takes Cartesian 3-vectors as
 *   [x, y, z] tuples with the equatorial plane at z = 0, records a sampled
 *   path only when opts.recordPath is set, and reports the deflection angle
 *   in radians for escaped rays.
 * - integrateOrbit(r0, vPhi0, M, steps) starts a timelike orbit at radius r0
 *   with vPhi0 the proper angular velocity dphi/dtau, so the conserved
 *   angular momentum is L = r0^2 * |vPhi0|; the sampled path comes back on
 *   the points property.
 * If a convention drifts, the bracket sanity checks in run-checks.ts fail
 * with explicit messages rather than producing silently wrong rows.
 */

import {
  aimPhotonFromInfinity,
  circularOrbit,
  integrateOrbit,
  measurePerihelionPrecession,
  tracePhoton,
} from "@/lib/physics/geodesic";
import {
  ARCSECONDS_PER_RADIAN,
  MERCURY,
  SOLAR_MASS_KM,
  criticalImpactParameter,
  exactPrecessionPerOrbit,
  gravitationalRedshift,
  iscoRadius,
  photonSphereRadius,
  precessionPerOrbit,
} from "@/lib/physics/constants";
import { boundOrbitConstants, toPolarPath, type PolarPath } from "./orbit-math";

export {
  ARCSECONDS_PER_RADIAN,
  MERCURY,
  SOLAR_MASS_KM,
  criticalImpactParameter,
  exactPrecessionPerOrbit,
  gravitationalRedshift,
  iscoRadius,
  measurePerihelionPrecession,
  photonSphereRadius,
  precessionPerOrbit,
};

export type Fate = "escaped" | "captured" | "disk-hit" | "unknown";

export interface NormalizedTrace {
  fate: Fate;
  /** Asymptotic deflection angle in radians, when the integrator reports one. */
  deflection: number | null;
  path: PolarPath | null;
}

function normalizeTrace(result: unknown): NormalizedTrace {
  const rec = (result ?? {}) as Record<string, unknown>;
  const fateRaw = rec["fate"];
  const fate: Fate =
    fateRaw === "escaped" || fateRaw === "captured" || fateRaw === "disk-hit"
      ? fateRaw
      : "unknown";
  const deflectionRaw = rec["deflection"];
  const deflection =
    typeof deflectionRaw === "number" && Number.isFinite(deflectionRaw)
      ? deflectionRaw
      : null;
  return { fate, deflection, path: toPolarPath(rec["path"]) };
}

/**
 * Traces a photon with impact parameter b, starting far out on the -x side
 * and travelling toward +x. The launch goes through aimPhotonFromInfinity,
 * which applies the exact static-observer offset h = b sqrt(1 - 2M/r0), so
 * the realized impact parameter equals the request even at a finite launch
 * distance; a flat offset would run about M/r0 high. The fate and deflection
 * are all the callers need, so no path is recorded.
 */
export function tracePhotonAtImpactParameter(
  b: number,
  M: number,
  launchDistance: number,
): NormalizedTrace {
  const { origin, direction } = aimPhotonFromInfinity(b, M, launchDistance);
  return normalizeTrace(tracePhoton(origin, direction, M));
}

/**
 * Launches a photon tangentially (purely azimuthally) from radius r in the
 * equatorial plane, recording every integration point for two full turns —
 * the same options the photon-sphere vitest uses.
 */
export function tracePhotonTangentialAt(r: number, M: number): NormalizedTrace {
  const origin: [number, number, number] = [r, 0, 0];
  const direction: [number, number, number] = [0, 1, 0];
  return normalizeTrace(
    tracePhoton(origin, direction, M, {
      recordPath: true,
      pathStride: 1,
      maxPhi: 4 * Math.PI + 0.5,
      maxSteps: 200_000,
    }),
  );
}

/**
 * Conserved angular momentum per unit rest mass of the circular orbit at
 * radius r, L = r sqrt(M / (r - 3M)). Dividing by the launch radius squared
 * turns it into the proper angular velocity integrateOrbit expects.
 */
export function circularOrbitAngularMomentum(r: number, M: number): number {
  return circularOrbit(r, M).L;
}

/**
 * Proper angular velocity dphi/dtau at perihelion for the bound orbit with
 * the given turning points: dphi/dtau = L / rPeri^2 with L fixed by the
 * turning-point conditions of the effective potential.
 */
export function perihelionProperAngularVelocity(
  rPeri: number,
  rApo: number,
  M: number,
): number {
  const { L } = boundOrbitConstants(rPeri, rApo, M);
  return L / (rPeri * rPeri);
}

/** Integrates a timelike orbit and normalizes whatever path shape comes back. */
export function integrateOrbitPath(
  r0: number,
  vPhi0: number,
  M: number,
  steps: number,
): PolarPath | null {
  const result: unknown = integrateOrbit(r0, vPhi0, M, steps);
  if (Array.isArray(result)) return toPolarPath(result);
  const rec = (result ?? {}) as Record<string, unknown>;
  return toPolarPath(rec["points"] ?? rec["path"]);
}
