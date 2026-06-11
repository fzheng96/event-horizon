/**
 * Orbit camera math for the geodesic renderer. The harness computes the
 * camera position and an orthonormal view basis on the CPU each frame from
 * the SPEC's orbit parameters (azimuth, elevation, distance) and passes them
 * to the shader as uniforms; keeping this in TypeScript makes the convention
 * unit-testable, which a GLSL-side derivation would not be.
 *
 * Conventions: the black hole sits at the origin, the accretion disk lies in
 * the world x-z plane, and the disk axis is +y. Azimuth 0 with elevation 0
 * places the camera on +z looking down -z; positive elevation raises the
 * camera above the disk plane.
 */

export type Vec3 = readonly [number, number, number];

export interface CameraBasis {
  readonly position: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly forward: Vec3;
}

/** Elevation is kept just shy of the poles so the world-up cross product below never degenerates. */
export const MAX_ELEVATION = Math.PI / 2 - 1e-3;

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / len, v[1] / len, v[2] / len];
}

/**
 * Builds the camera basis for the given orbit parameters. The camera always
 * looks at the origin, so the disk inclination seen on screen is set entirely
 * by the elevation, exactly as the SPEC prescribes ("disk inclination via
 * camera").
 */
export function orbitCamera(
  azimuth: number,
  elevation: number,
  distance: number,
): CameraBasis {
  const el = Math.min(Math.max(elevation, -MAX_ELEVATION), MAX_ELEVATION);
  const position: Vec3 = [
    distance * Math.cos(el) * Math.sin(azimuth),
    distance * Math.sin(el),
    distance * Math.cos(el) * Math.cos(azimuth),
  ];
  const forward = normalize([-position[0], -position[1], -position[2]]);
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  return { position, right, up, forward };
}
