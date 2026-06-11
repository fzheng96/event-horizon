import { describe, expect, it } from "vitest";
import {
  dilationFactor,
  dilationReadout,
  formatElapsed,
  formatRadiusInRs,
} from "../timeDilation";

// The static-observer clock rate in Schwarzschild geometry is
// sqrt(1 - rs/r); with the radius expressed in Schwarzschild radii this is
// sqrt(1 - 1/(r/rs)).
function clockRate(rOverRs: number): number {
  return Math.sqrt(1 - 1 / rOverRs);
}

describe("dilationFactor", () => {
  it("inverts the clock rate", () => {
    expect(dilationFactor(0.5)).toBe(2);
  });

  it("is about one hundred at r = 1.0001 rs", () => {
    expect(dilationFactor(clockRate(1.0001))).toBeCloseTo(100.005, 2);
  });

  it("decreases monotonically with radius", () => {
    expect(dilationFactor(clockRate(1.5))).toBeGreaterThan(dilationFactor(clockRate(3)));
    expect(dilationFactor(clockRate(3))).toBeGreaterThan(dilationFactor(clockRate(10)));
  });
});

describe("formatRadiusInRs", () => {
  it("keeps four decimals near the horizon", () => {
    expect(formatRadiusInRs(1.0001)).toBe("1.0001");
  });

  it("uses two decimals farther out", () => {
    expect(formatRadiusInRs(3)).toBe("3.00");
    expect(formatRadiusInRs(10)).toBe("10.00");
  });
});

describe("dilationReadout", () => {
  it("renders the canonical near-horizon sentence", () => {
    const sentence = dilationReadout(1.0001, clockRate(1.0001));
    expect(sentence).toContain("r = 1.0001 rs");
    expect(sentence).toContain("100.0 years outside");
  });

  it("renders a modest factor at the ISCO", () => {
    const sentence = dilationReadout(3, clockRate(3));
    expect(sentence).toContain("r = 3.00 rs");
    expect(sentence).toContain("1.225 years outside");
  });
});

describe("formatElapsed", () => {
  it("formats whole seconds as h:mm:ss", () => {
    expect(formatElapsed(0)).toBe("0:00:00");
    expect(formatElapsed(61.9)).toBe("0:01:01");
    expect(formatElapsed(3661)).toBe("1:01:01");
  });

  it("clamps negative input to zero", () => {
    expect(formatElapsed(-5)).toBe("0:00:00");
  });
});
