/**
 * Geometry checks for the photon-ring framing. The failure mode being pinned:
 * a field of view narrower than the shadow's angular diameter renders a fully
 * black frame, because every on-screen ray falls inside the capture cone.
 */
import { describe, expect, it } from "vitest";
import {
  MIN_CAMERA_DISTANCE_M,
  PHOTON_RING_FOV_MARGIN,
  photonRingFovY,
  shadowAngularRadius,
} from "../presets";
import { PHOTON_RING_DISTANCE } from "../../../../components/observatory/camera";

describe("shadowAngularRadius", () => {
  it("matches asin((b_crit / r) sqrt(1 - 2M/r)) in the exterior region", () => {
    const bCrit = 3 * Math.sqrt(3);
    for (const r of [7.5, 10, 30, 100]) {
      const expected = Math.asin((bCrit / r) * Math.sqrt(1 - 2 / r));
      expect(shadowAngularRadius(r)).toBeCloseTo(expected, 12);
    }
  });

  it("crosses half the sky at the photon sphere and keeps growing inside it", () => {
    expect(shadowAngularRadius(3)).toBeCloseTo(Math.PI / 2, 12);
    expect(shadowAngularRadius(MIN_CAMERA_DISTANCE_M)).toBeGreaterThan(Math.PI / 2);
  });
});

describe("photonRingFovY", () => {
  it("keeps the shadow and the ring inside the frame at the photon-ring distance", () => {
    const shadow = shadowAngularRadius(PHOTON_RING_DISTANCE);
    const halfFov = photonRingFovY(PHOTON_RING_DISTANCE) / 2;
    // The first-order ring hugs the shadow edge from just outside, so framing
    // the shadow with margin frames the ring too.
    expect(shadow).toBeLessThan(halfFov);
    expect(halfFov).toBeCloseTo(shadow * PHOTON_RING_FOV_MARGIN, 12);
  });

  it("fills a fixed fraction of the frame with the shadow where the fovY clamp is inactive", () => {
    for (const r of [7.5, 15, 30, 60]) {
      const ratio = shadowAngularRadius(r) / (photonRingFovY(r) / 2);
      expect(ratio).toBeCloseTo(1 / PHOTON_RING_FOV_MARGIN, 12);
    }
  });

  it("stays inside the harness's fovY clamp range everywhere the camera can go", () => {
    for (let r = MIN_CAMERA_DISTANCE_M; r <= 400; r += 0.5) {
      const fov = photonRingFovY(r);
      expect(fov).toBeGreaterThanOrEqual(0.15);
      expect(fov).toBeLessThanOrEqual(2.6);
    }
  });
});
