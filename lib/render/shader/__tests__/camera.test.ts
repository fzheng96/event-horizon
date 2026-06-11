/**
 * Tests for the orbit camera convention. The shader trusts these vectors
 * blindly, so the basis must be orthonormal and the look-at-origin and
 * disk-axis conventions must hold exactly as documented in camera.ts.
 */
import { describe, expect, it } from "vitest";
import { MAX_ELEVATION, orbitCamera, type Vec3 } from "../camera";

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function len(v: Vec3): number {
  return Math.hypot(v[0], v[1], v[2]);
}

describe("orbitCamera", () => {
  it("places azimuth 0, elevation 0 on the +z axis at the requested distance", () => {
    const cam = orbitCamera(0, 0, 30);
    expect(cam.position[0]).toBeCloseTo(0, 10);
    expect(cam.position[1]).toBeCloseTo(0, 10);
    expect(cam.position[2]).toBeCloseTo(30, 10);
  });

  it("moves to the +x axis at azimuth pi/2", () => {
    const cam = orbitCamera(Math.PI / 2, 0, 10);
    expect(cam.position[0]).toBeCloseTo(10, 10);
    expect(cam.position[2]).toBeCloseTo(0, 9);
  });

  it("always looks at the origin", () => {
    for (const [az, el, d] of [
      [0.3, 0.2, 25],
      [-1.7, -0.9, 8],
      [2.9, 1.2, 100],
    ] as const) {
      const cam = orbitCamera(az, el, d);
      // The forward vector must be exactly opposite the position direction.
      const toOrigin: Vec3 = [
        -cam.position[0] / d,
        -cam.position[1] / d,
        -cam.position[2] / d,
      ];
      expect(dot(cam.forward, toOrigin)).toBeCloseTo(1, 8);
      expect(len(cam.position)).toBeCloseTo(d, 8);
    }
  });

  it("returns an orthonormal right/up/forward basis for arbitrary orbits", () => {
    for (const [az, el, d] of [
      [0, 0, 30],
      [1.1, 0.7, 12],
      [-2.4, -1.4, 60],
      [4.0, 1.5707, 9],
    ] as const) {
      const cam = orbitCamera(az, el, d);
      expect(len(cam.right)).toBeCloseTo(1, 6);
      expect(len(cam.up)).toBeCloseTo(1, 6);
      expect(len(cam.forward)).toBeCloseTo(1, 6);
      expect(dot(cam.right, cam.up)).toBeCloseTo(0, 6);
      expect(dot(cam.right, cam.forward)).toBeCloseTo(0, 6);
      expect(dot(cam.up, cam.forward)).toBeCloseTo(0, 6);
    }
  });

  it("clamps the elevation so the pole singularity never produces NaN", () => {
    const cam = orbitCamera(0.5, Math.PI / 2, 20);
    for (const v of [cam.position, cam.right, cam.up, cam.forward]) {
      for (const c of v) {
        expect(Number.isFinite(c)).toBe(true);
      }
    }
    // The clamped elevation keeps the camera fractionally below the pole.
    expect(cam.position[1]).toBeLessThan(20);
    expect(cam.position[1]).toBeCloseTo(20 * Math.sin(MAX_ELEVATION), 6);
  });

  it("keeps screen-up pointing away from the disk plane for a camera above it", () => {
    const cam = orbitCamera(0.8, 0.4, 30);
    expect(cam.up[1]).toBeGreaterThan(0);
  });
});
