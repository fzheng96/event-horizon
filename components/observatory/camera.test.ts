import { describe, expect, it } from "vitest";

import {
  MAX_ELEVATION,
  MAX_RENDER_DISTANCE,
  MAX_VIEW_DISTANCE,
  MIN_ELEVATION,
  MIN_RENDER_DISTANCE,
  MIN_VIEW_DISTANCE,
  PHOTON_RING_DISTANCE,
  applyZoom,
  clampElevation,
  easeInOutCubic,
  effectiveDistance,
  ringDistance,
  stopsToExposure,
} from "./camera";

describe("clampElevation", () => {
  it("passes interior values through unchanged", () => {
    expect(clampElevation(0.3)).toBe(0.3);
    expect(clampElevation(-0.7)).toBe(-0.7);
  });

  it("clamps at both poles", () => {
    expect(clampElevation(10)).toBe(MAX_ELEVATION);
    expect(clampElevation(-10)).toBe(MIN_ELEVATION);
  });
});

describe("applyZoom", () => {
  it("moves the camera out on positive wheel delta and in on negative", () => {
    expect(applyZoom(40, 120)).toBeGreaterThan(40);
    expect(applyZoom(40, -120)).toBeLessThan(40);
  });

  it("is proportional: the same delta scales any distance by the same factor", () => {
    const factorNear = applyZoom(10, 120) / 10;
    const factorFar = applyZoom(100, 120) / 100;
    expect(factorNear).toBeCloseTo(factorFar, 12);
  });

  it("clamps to the view-distance range", () => {
    expect(applyZoom(MAX_VIEW_DISTANCE, 5000)).toBe(MAX_VIEW_DISTANCE);
    expect(applyZoom(MIN_VIEW_DISTANCE, -5000)).toBe(MIN_VIEW_DISTANCE);
  });
});

describe("effectiveDistance", () => {
  it("realizes mass as inverse camera distance", () => {
    expect(effectiveDistance(40, 2)).toBe(20);
    expect(effectiveDistance(40, 0.5)).toBe(80);
  });

  it("never lets the camera inside the photon-sphere safety margin", () => {
    expect(effectiveDistance(8, 4)).toBe(MIN_RENDER_DISTANCE);
  });

  it("caps the far distance", () => {
    expect(effectiveDistance(400, 0.5)).toBe(MAX_RENDER_DISTANCE);
  });
});

describe("easeInOutCubic", () => {
  it("hits the endpoints and midpoint exactly", () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
  });

  it("is monotonic on a sample grid", () => {
    let previous = -Infinity;
    for (let i = 0; i <= 20; i += 1) {
      const value = easeInOutCubic(i / 20);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it("clamps inputs outside [0, 1]", () => {
    expect(easeInOutCubic(-1)).toBe(0);
    expect(easeInOutCubic(2)).toBe(1);
  });
});

describe("ringDistance", () => {
  it("returns the free camera distance at blend 0", () => {
    expect(ringDistance(60, 0)).toBe(60);
  });

  it("returns the photon-ring framing at blend 1", () => {
    expect(ringDistance(60, 1)).toBe(PHOTON_RING_DISTANCE);
  });
});

describe("stopsToExposure", () => {
  it("maps stops to powers of two", () => {
    expect(stopsToExposure(0)).toBe(1);
    expect(stopsToExposure(1)).toBe(2);
    expect(stopsToExposure(-1)).toBe(0.5);
  });

  it("clamps to the supported stop range", () => {
    expect(stopsToExposure(10)).toBe(4);
    expect(stopsToExposure(-10)).toBe(0.25);
  });
});
