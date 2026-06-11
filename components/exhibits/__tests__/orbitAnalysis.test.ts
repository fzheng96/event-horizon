import { describe, expect, it } from "vitest";
import { analyzeOrbit, circularOrbitSpeed, normalizeOrbit } from "../orbitAnalysis";

// A synthetic precessing ellipse r(phi) = p / (1 + e cos(k phi)) has a radial
// period of 2 pi / k in phi, so the apsidal advance per radial period is
// exactly 2 pi (1/k - 1). This exercises the analysis code without depending
// on the geodesic integrator.
function rosettePolar(p: number, e: number, k: number, phiMax: number, dPhi: number) {
  const out: Array<{ r: number; phi: number }> = [];
  for (let phi = 0; phi <= phiMax; phi += dPhi) {
    out.push({ r: p / (1 + e * Math.cos(k * phi)), phi });
  }
  return out;
}

function circleCartesian(radius: number, tMax: number, dT: number) {
  const out: Array<{ x: number; y: number }> = [];
  for (let t = 0; t <= tMax; t += dT) {
    out.push({ x: radius * Math.cos(t), y: radius * Math.sin(t) });
  }
  return out;
}

describe("normalizeOrbit", () => {
  it("decodes polar record samples and unwraps phi", () => {
    const samples = normalizeOrbit(rosettePolar(10, 0.3, 0.9, 6 * Math.PI, 0.002));
    expect(samples.length).toBeGreaterThan(1000);
    const first = samples[0];
    const last = samples[samples.length - 1];
    expect(first).toBeDefined();
    expect(last).toBeDefined();
    if (!first || !last) return;
    expect(last.phi - first.phi).toBeCloseTo(6 * Math.PI, 1);
  });

  it("decodes samples wrapped in a container object", () => {
    const points = rosettePolar(10, 0.3, 0.9, 2 * Math.PI, 0.01);
    const direct = normalizeOrbit(points);
    const wrapped = normalizeOrbit({ path: points });
    expect(wrapped.length).toBe(direct.length);
  });

  it("decodes Cartesian record samples", () => {
    const samples = normalizeOrbit(circleCartesian(5, 4 * Math.PI, 0.01));
    expect(samples.length).toBeGreaterThan(100);
    for (const s of samples) {
      expect(s.r).toBeCloseTo(5, 6);
    }
    const first = samples[0];
    const last = samples[samples.length - 1];
    if (!first || !last) throw new Error("expected samples");
    expect(Math.abs(last.phi - first.phi)).toBeCloseTo(4 * Math.PI, 1);
  });

  it("recognizes polar numeric pairs by positivity and monotonic angle", () => {
    const pairs = rosettePolar(10, 0.3, 0.9, 6 * Math.PI, 0.002).map(
      (p) => [p.r, p.phi] as [number, number],
    );
    const samples = normalizeOrbit(pairs);
    const analysis = analyzeOrbit(samples, 1);
    expect(analysis).not.toBeNull();
    expect(analysis?.rMin).toBeCloseTo(10 / 1.3, 2);
    expect(analysis?.rMax).toBeCloseTo(10 / 0.7, 2);
  });

  it("falls back to Cartesian for numeric pairs with sign changes", () => {
    const pairs = circleCartesian(5, 4 * Math.PI, 0.01).map((p) => [p.x, p.y] as [number, number]);
    const samples = normalizeOrbit(pairs);
    expect(samples.length).toBeGreaterThan(100);
    for (const s of samples) {
      expect(s.r).toBeCloseTo(5, 6);
    }
  });

  it("returns an empty array for unusable input", () => {
    expect(normalizeOrbit(null)).toEqual([]);
    expect(normalizeOrbit(42)).toEqual([]);
    expect(normalizeOrbit({ unrelated: true })).toEqual([]);
    expect(normalizeOrbit([{ unrelated: true }])).toEqual([]);
  });
});

describe("analyzeOrbit", () => {
  it("measures the periapsis advance of a synthetic rosette", () => {
    const k = 0.9;
    const samples = normalizeOrbit(rosettePolar(10, 0.3, k, 6 * Math.PI, 0.002));
    const analysis = analyzeOrbit(samples, 1);
    expect(analysis).not.toBeNull();
    if (!analysis) return;
    expect(analysis.fate).toBe("orbiting");
    const expectedAdvance = 2 * Math.PI * (1 / k - 1);
    expect(analysis.periapsisAdvance).toBeDefined();
    expect(Math.abs((analysis.periapsisAdvance ?? 0) - expectedAdvance)).toBeLessThan(0.02);
    expect(analysis.e).toBeCloseTo(0.3, 2);
    expect(analysis.a).toBeCloseTo((10 / 1.3 + 10 / 0.7) / 2, 1);
  });

  it("treats a tiny radial spread as circular with no apsides", () => {
    const samples = normalizeOrbit(circleCartesian(5, 4 * Math.PI, 0.01));
    const analysis = analyzeOrbit(samples, 1);
    expect(analysis?.fate).toBe("orbiting");
    expect(analysis?.periapsisAdvance).toBeUndefined();
  });

  it("classifies a horizon crossing as plunged", () => {
    const points: Array<{ r: number; phi: number }> = [];
    for (let i = 0; i <= 1000; i++) {
      const t = i / 1000;
      points.push({ r: 10 - 8.2 * t, phi: 3 * Math.PI * t });
    }
    const analysis = analyzeOrbit(normalizeOrbit(points), 1);
    expect(analysis?.fate).toBe("plunged");
  });

  it("classifies a receding distant particle as escaped", () => {
    const points: Array<{ r: number; phi: number }> = [];
    for (let i = 0; i <= 1000; i++) {
      const t = i / 1000;
      points.push({ r: 10 + 290 * t, phi: Math.PI * t });
    }
    const analysis = analyzeOrbit(normalizeOrbit(points), 1);
    expect(analysis?.fate).toBe("escaped");
  });
});

describe("circularOrbitSpeed", () => {
  it("is exactly half the speed of light at the ISCO", () => {
    expect(circularOrbitSpeed(6, 1)).toBe(0.5);
  });

  it("approaches the speed of light at the photon sphere", () => {
    expect(circularOrbitSpeed(3.0001, 1)).toBeGreaterThan(0.999);
    expect(circularOrbitSpeed(3.0001, 1)).toBeLessThanOrEqual(1);
  });

  it("scales with the mass parameter", () => {
    expect(circularOrbitSpeed(12, 2)).toBeCloseTo(circularOrbitSpeed(6, 1), 12);
  });
});
