import { describe, expect, it } from "vitest";
import {
  bisectAsync,
  boundOrbitConstants,
  findExtrema,
  meanDiff,
  toPolarPath,
  wrapToPi,
} from "./orbit-math";
import { fmtPercent, fmtValue } from "./format";

describe("toPolarPath", () => {
  it("accumulates two full turns from a circular cartesian path", () => {
    const points: Array<[number, number, number]> = [];
    for (let t = 0; t <= 4 * Math.PI + 1e-9; t += 0.01) {
      points.push([Math.cos(t), Math.sin(t), 0]);
    }
    const path = toPolarPath(points);
    expect(path).not.toBeNull();
    if (!path) return;
    for (const r of path.r) expect(r).toBeCloseTo(1, 9);
    const last = path.phi[path.phi.length - 1];
    expect(last).toBeDefined();
    expect(last ?? 0).toBeGreaterThan(4 * Math.PI - 0.02);
    expect(last ?? 0).toBeLessThan(4 * Math.PI + 0.02);
  });

  it("handles { x, y } object points and out-of-plane circles", () => {
    const points: Array<{ x: number; y: number; z: number }> = [];
    for (let t = 0; t <= 2 * Math.PI; t += 0.01) {
      points.push({ x: Math.cos(t), y: 0, z: Math.sin(t) });
    }
    const path = toPolarPath(points);
    expect(path).not.toBeNull();
    const last = path?.phi[path.phi.length - 1] ?? 0;
    expect(last).toBeGreaterThan(2 * Math.PI - 0.02);
  });

  it("handles polar points with wrapped phi", () => {
    const points: Array<{ r: number; phi: number }> = [];
    for (let t = 0; t <= 3 * Math.PI; t += 0.01) {
      points.push({ r: 2, phi: wrapToPi(t) });
    }
    const path = toPolarPath(points);
    expect(path).not.toBeNull();
    const last = path?.phi[path.phi.length - 1] ?? 0;
    expect(last).toBeCloseTo(3 * Math.PI, 1);
  });

  it("rejects unrecognizable input", () => {
    expect(toPolarPath(null)).toBeNull();
    expect(toPolarPath([1, 2, 3])).toBeNull();
    expect(toPolarPath([{ a: 1 }, { a: 2 }])).toBeNull();
    expect(toPolarPath([[1, 0, 0]])).toBeNull();
  });
});

describe("findExtrema and meanDiff", () => {
  it("measures the apsidal angle of a synthetic precessing ellipse", () => {
    // A conic with the cosine argument scaled by k has perihelia spaced
    // 2 pi / k apart in angle, mimicking relativistic precession.
    const k = 0.98;
    const p = 96;
    const e = 0.2;
    const points: Array<[number, number]> = [];
    for (let t = 0; t <= 6 * (2 * Math.PI) / k; t += 0.002) {
      const r = p / (1 + e * Math.cos(k * t));
      points.push([r * Math.cos(t), r * Math.sin(t)]);
    }
    const path = toPolarPath(points);
    expect(path).not.toBeNull();
    if (!path) return;
    const minima = findExtrema(path, "min");
    expect(minima.length).toBeGreaterThanOrEqual(5);
    const spacing = meanDiff(minima.map((m) => m.phi));
    expect(spacing).not.toBeNull();
    expect(spacing ?? 0).toBeCloseTo((2 * Math.PI) / k, 3);
    for (const m of minima) {
      expect(m.r).toBeCloseTo(p / (1 + e), 3);
    }
    const maxima = findExtrema(path, "max");
    expect(maxima.length).toBeGreaterThanOrEqual(4);
    for (const m of maxima) {
      expect(m.r).toBeCloseTo(p / (1 - e), 3);
    }
  });

  it("returns null mean spacing for fewer than two values", () => {
    expect(meanDiff([])).toBeNull();
    expect(meanDiff([1])).toBeNull();
  });
});

describe("bisectAsync", () => {
  it("finds sqrt(2) from a monotone predicate", async () => {
    const root = await bisectAsync(1, 2, async (x) => x * x > 2, 40);
    expect(root).toBeCloseTo(Math.SQRT2, 9);
  });
});

describe("boundOrbitConstants", () => {
  it("zeroes the radial potential at both turning points", () => {
    const M = 1;
    const rPeri = 80;
    const rApo = 120;
    const { E, L } = boundOrbitConstants(rPeri, rApo, M);
    for (const r of [rPeri, rApo]) {
      const residual = E * E - (1 - (2 * M) / r) * (1 + (L * L) / (r * r));
      expect(Math.abs(residual)).toBeLessThan(1e-12);
    }
  });

  it("approaches the Newtonian elements in the weak field", () => {
    const M = 1;
    const a = 100;
    const e = 0.2;
    const { E, L } = boundOrbitConstants(a * (1 - e), a * (1 + e), M);
    const lNewton = Math.sqrt(M * a * (1 - e * e));
    expect(Math.abs(L - lNewton) / lNewton).toBeLessThan(0.05);
    const eNewton = 1 - M / (2 * a);
    expect(Math.abs(E - eNewton)).toBeLessThan(1e-3);
  });

  it("rejects non-physical turning points", () => {
    expect(() => boundOrbitConstants(120, 80, 1)).toThrow();
    expect(() => boundOrbitConstants(1.5, 120, 1)).toThrow();
  });
});

describe("format helpers", () => {
  it("formats values at readable precision", () => {
    expect(fmtValue(5.1961524, 6)).toBe("5.19615");
    expect(fmtValue(42.937, 4)).toBe("42.94");
    expect(fmtValue(Number.NaN, 4)).toBe("—");
  });

  it("formats relative errors as percentages", () => {
    expect(fmtPercent(0.0123)).toBe("1.2%");
    expect(fmtPercent(0)).toBe("0%");
    expect(fmtPercent(0.0000001)).toBe("<0.001%");
  });
});
