/**
 * Tests for the disk color ramp and its lookup-texture packing. The physical
 * requirement on any ramp implementation is that a larger observed redshift
 * factor g never reads dimmer at the same radius, because the approaching
 * (blueshifted) side of the disk must be the visibly brighter one; the
 * packing tests pin the texel layout the shader's texture() call assumes.
 */
import { describe, expect, it } from "vitest";
import {
  buildRampLut,
  defaultDiskRamp,
  RAMP_G_MAX,
  RAMP_G_MIN,
  RAMP_G_SAMPLES,
  RAMP_HDR_SCALE,
  RAMP_R_SAMPLES,
  type DiskColorRamp,
} from "../colorRamp";

describe("defaultDiskRamp", () => {
  it("returns finite non-negative RGB within the HDR scale across the whole domain", () => {
    for (let gi = 0; gi <= 20; gi++) {
      const g = RAMP_G_MIN + (gi / 20) * (RAMP_G_MAX - RAMP_G_MIN);
      for (let ri = 0; ri <= 20; ri++) {
        const [r, gr, b] = defaultDiskRamp(g, ri / 20);
        for (const c of [r, gr, b]) {
          expect(Number.isFinite(c)).toBe(true);
          expect(c).toBeGreaterThanOrEqual(0);
          expect(c).toBeLessThanOrEqual(RAMP_HDR_SCALE);
        }
      }
    }
  });

  it("never gets dimmer as g increases at fixed radius (the beaming-side asymmetry)", () => {
    for (const rNorm of [0.05, 0.3, 0.6, 0.95]) {
      let previous = -1;
      for (let gi = 0; gi <= 40; gi++) {
        const g = RAMP_G_MIN + (gi / 40) * (RAMP_G_MAX - RAMP_G_MIN);
        const [r, gr, b] = defaultDiskRamp(g, rNorm);
        const brightness = r + gr + b;
        expect(brightness).toBeGreaterThanOrEqual(previous - 1e-12);
        previous = brightness;
      }
    }
  });

  it("is dark at the inner edge where the thin-disk temperature profile vanishes", () => {
    // The Shakura-Sunyaev factor (1 - sqrt(rIn/r)) is zero exactly at the
    // ISCO, so the innermost ring must emit essentially nothing.
    const [r, g, b] = defaultDiskRamp(1.0, 0);
    expect(r + g + b).toBeLessThan(0.05);
  });

  it("peaks somewhere in the inner half of the disk (hotter inward, but not at the edge)", () => {
    let peakR = 0;
    let peakBrightness = -1;
    for (let ri = 0; ri <= 100; ri++) {
      const rNorm = ri / 100;
      const [r, g, b] = defaultDiskRamp(1.0, rNorm);
      const brightness = r + g + b;
      if (brightness > peakBrightness) {
        peakBrightness = brightness;
        peakR = rNorm;
      }
    }
    expect(peakR).toBeGreaterThan(0);
    expect(peakR).toBeLessThan(0.5);
  });
});

describe("buildRampLut", () => {
  it("packs the default ramp into a fully opaque RGBA8 grid of the documented size", () => {
    const lut = buildRampLut();
    expect(lut.length).toBe(RAMP_G_SAMPLES * RAMP_R_SAMPLES * 4);
    for (let i = 3; i < lut.length; i += 4) {
      expect(lut[i]).toBe(255);
    }
  });

  it("samples g along x and radius along y at texel centers", () => {
    // A probe ramp that encodes its own inputs lets the test read back the
    // exact (g, rNorm) each texel was sampled at.
    const probe: DiskColorRamp = (g, rNorm) => [
      ((g - RAMP_G_MIN) / (RAMP_G_MAX - RAMP_G_MIN)) * RAMP_HDR_SCALE,
      rNorm * RAMP_HDR_SCALE,
      0,
    ];
    const width = 8;
    const height = 4;
    const lut = buildRampLut(probe, width, height);
    for (const [x, y] of [
      [0, 0],
      [width - 1, 0],
      [0, height - 1],
      [3, 2],
    ] as const) {
      const i = (y * width + x) * 4;
      const expectedGNorm = (x + 0.5) / width;
      const expectedRNorm = (y + 0.5) / height;
      expect((lut[i] as number) / 255).toBeCloseTo(expectedGNorm, 1.5);
      expect((lut[i + 1] as number) / 255).toBeCloseTo(expectedRNorm, 1.5);
      expect(lut[i + 2]).toBe(0);
    }
  });

  it("clamps ramp values above the HDR scale instead of wrapping", () => {
    const hot: DiskColorRamp = () => [RAMP_HDR_SCALE * 10, -5, 0.5 * RAMP_HDR_SCALE];
    const lut = buildRampLut(hot, 2, 2);
    expect(lut[0]).toBe(255);
    expect(lut[1]).toBe(0);
    expect(lut[2]).toBe(Math.round(0.5 * 255));
  });
});
