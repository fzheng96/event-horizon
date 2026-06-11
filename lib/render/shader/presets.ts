/**
 * Tunable constants for the GPU geodesic renderer: integration quality
 * presets, disk geometry, and default camera parameters.
 *
 * The disk radii mirror the SPEC contract for lib/physics/disk.ts: a thin
 * equatorial disk from the ISCO at 6M out to 18M. They are duplicated here as
 * plain numbers (rather than imported) so this module compiles independently
 * of the physics module; the values are fixed by the SPEC, not by either
 * implementation.
 */

export type QualityPreset = "low" | "medium" | "high" | "ultra";

export interface QualitySettings {
  /** Number of fixed RK4 steps each ray may take before it is declared captured. */
  readonly steps: number;
  /** Azimuthal step size dphi in radians for the u(phi) orbit integration. */
  readonly stepPhi: number;
}

/**
 * Step-count tradeoff: the integration budget in phi is steps * stepPhi.
 * A photon that escapes after one pass needs roughly pi + 4M/b radians, while
 * rays near the critical impact parameter wind several times around the
 * photon sphere before escaping, so the budget sets how thin an annulus
 * around the shadow edge gets misclassified as captured. The "ultra" preset
 * (about 30 radians, nearly five windings) resolves the first-order photon
 * ring; "low" (about 15 radians) fattens the shadow edge by a subpixel-to-
 * pixel amount at typical viewing distances, which is the accepted cost of
 * staying interactive on weak GPUs.
 */
export const QUALITY_PRESETS: Record<QualityPreset, QualitySettings> = {
  low: { steps: 192, stepPhi: 0.08 },
  medium: { steps: 384, stepPhi: 0.05 },
  high: { steps: 768, stepPhi: 0.032 },
  ultra: { steps: 1536, stepPhi: 0.02 },
};

/** Quality presets ordered from cheapest to most expensive, used by the automatic stepdown. */
export const QUALITY_ORDER: readonly QualityPreset[] = [
  "low",
  "medium",
  "high",
  "ultra",
];

/**
 * Compile-time upper bound for the GLSL integration loop. WebGL2 allows
 * dynamic loop conditions, but bounding the loop by a constant and breaking
 * early keeps weaker drivers from rejecting or unrolling the shader badly.
 */
export const MAX_STEPS = 2048;

/** Inner disk edge in units of M; this is the ISCO radius 6M for Schwarzschild. */
export const DISK_INNER_R_OVER_M = 6;

/** Outer disk edge in units of M, fixed at 18M by the SPEC. */
export const DISK_OUTER_R_OVER_M = 18;

/**
 * The camera is not allowed inside r = 2.1M: the horizon sits at 2M and the
 * coordinates used by the integrator degenerate there.
 */
export const MIN_CAMERA_DISTANCE_M = 2.1;

/**
 * Apparent angular radius of the shadow for a static observer at the given
 * distance: sin(theta) = (b_crit / r) * sqrt(1 - 2M/r) with b_crit = 3√3 M,
 * the standard escape-cone result. Outside the photon sphere theta is the
 * acute branch; inside it the escape cone is the small one, so the shadow
 * fills more than half the sky and the obtuse branch applies. Duplicating
 * the constant rather than importing lib/physics keeps this module compiling
 * independently, matching the disk radii above.
 */
export function shadowAngularRadius(distanceM: number, M: number = 1): number {
  const bCrit = 3 * Math.sqrt(3) * M;
  if (!(distanceM > 2 * M)) {
    return Math.PI;
  }
  const s = (bCrit / distanceM) * Math.sqrt(1 - (2 * M) / distanceM);
  const acute = s >= 1 ? Math.PI / 2 : Math.asin(s);
  return distanceM >= 3 * M ? acute : Math.PI - acute;
}

/**
 * Margin factor between the shadow's angular diameter and the photon-ring
 * field of view: the shadow fills 1 / PHOTON_RING_FOV_MARGIN of the frame
 * height, leaving the first-order ring — which hugs the shadow edge just
 * outside it — and a band of lensed disk and stars in view.
 */
export const PHOTON_RING_FOV_MARGIN = 1.3;

/**
 * Vertical field of view while photon-ring mode is active, derived from the
 * shadow's angular size at the current camera distance instead of a fixed
 * zoom factor. A fixed narrowing factor fails close in: near the hole the
 * shadow subtends tens of degrees and a narrowed view can fall entirely
 * inside it, rendering pure black. The clamp range matches the harness's
 * fovY parameter clamp.
 */
export function photonRingFovY(distanceM: number, M: number = 1): number {
  const fov = 2 * PHOTON_RING_FOV_MARGIN * shadowAngularRadius(distanceM, M);
  return Math.min(Math.max(fov, 0.15), 2.6);
}

export interface RendererParams {
  /** Camera azimuth around the disk axis, in radians. */
  azimuth: number;
  /** Camera elevation above the equatorial plane, in radians; clamped just shy of the poles. */
  elevation: number;
  /** Camera distance from the hole in units of M; the SPEC fixes M = 1 and expresses scale through this. */
  distance: number;
  diskEnabled: boolean;
  quality: QualityPreset;
  /** Exposure for the filmic tone map applied after the relativistic shading. */
  exposure: number;
  /** Vertical field of view in radians. */
  fovY: number;
  /** Photon-ring zoom: narrows the field of view and forces maximum integration quality. */
  photonRing: boolean;
}

/**
 * The default view: slightly above the disk plane so the far side of the disk
 * lenses over and under the shadow, which is the canonical first impression.
 */
export const DEFAULT_PARAMS: RendererParams = {
  azimuth: 0.6,
  elevation: 0.15,
  distance: 30,
  diskEnabled: true,
  quality: "medium",
  exposure: 1.2,
  fovY: Math.PI / 3,
  photonRing: false,
};
