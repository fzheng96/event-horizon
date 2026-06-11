// Pure view-state helpers for the Observatory camera. All distances are in
// units of M with G = c = 1, matching lib/physics conventions.

export const MIN_VIEW_DISTANCE = 2;
export const MAX_VIEW_DISTANCE = 400;

// The rendered camera radius stays outside the photon sphere at r = 3M, where
// the integrator is best behaved and the shadow remains a resolvable disk.
export const MIN_RENDER_DISTANCE = 3.5;
export const MAX_RENDER_DISTANCE = 200;

// Close-in camera distance for photon-ring mode: near enough that the
// first-order ring subtends several degrees. The renderer derives the
// photon-ring field of view from the shadow's angular size at the current
// distance, so the shadow and the ring around it stay in frame here.
export const PHOTON_RING_DISTANCE = 7.5;

// The elevation clamp stops just short of the poles so orbit-drag never
// gimbal-locks.
export const MIN_ELEVATION = -1.48;
export const MAX_ELEVATION = 1.48;

export const MIN_MASS_SCALE = 0.5;
export const MAX_MASS_SCALE = 4;

export const MIN_EXPOSURE_STOPS = -2;
export const MAX_EXPOSURE_STOPS = 2;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampElevation(elevation: number): number {
  return clamp(elevation, MIN_ELEVATION, MAX_ELEVATION);
}

// Exponential zoom keeps a wheel step proportional to the current distance, so
// zooming feels uniform whether the camera is at 5M or 300M.
export function applyZoom(viewDistance: number, wheelDeltaY: number): number {
  return clamp(
    viewDistance * Math.exp(wheelDeltaY * 0.0012),
    MIN_VIEW_DISTANCE,
    MAX_VIEW_DISTANCE,
  );
}

// The shader fixes M = 1, so the mass slider is realized purely as visual
// scale: doubling the mass moves the camera to half the distance in units of M.
export function effectiveDistance(
  viewDistance: number,
  massScale: number,
): number {
  return clamp(
    viewDistance / massScale,
    MIN_RENDER_DISTANCE,
    MAX_RENDER_DISTANCE,
  );
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

// Blends the free camera distance toward the close-in photon-ring framing.
export function ringDistance(baseDistance: number, ringBlend: number): number {
  const eased = easeInOutCubic(ringBlend);
  return baseDistance + (PHOTON_RING_DISTANCE - baseDistance) * eased;
}

// Exposure is presented to the user in photographic stops; the renderer
// expects a linear multiplier.
export function stopsToExposure(stops: number): number {
  return 2 ** clamp(stops, MIN_EXPOSURE_STOPS, MAX_EXPOSURE_STOPS);
}
