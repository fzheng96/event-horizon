/**
 * Verification suite: every test pins the integrator against a closed-form
 * result of Schwarzschild geometry, so a passing run is a statement about
 * general relativity, not just about code coverage. References: Misner,
 * Thorne & Wheeler, "Gravitation", ch. 25; Luminet (1979, Astronomy &
 * Astrophysics 75, 228); Chandrasekhar, "The Mathematical Theory of Black
 * Holes", ch. 3.
 */

import { describe, expect, it } from "vitest";

import {
  ARCSECONDS_PER_RADIAN,
  MERCURY,
  SOLAR_MASS_KM,
  criticalImpactParameter,
  exactPrecessionPerOrbit,
  gravitationalRedshift,
  iscoRadius,
  photonSphereRadius,
  precessionPerOrbit,
  schwarzschildRadius,
} from "../lib/physics/constants";
import {
  aimPhotonFromInfinity,
  circularOrbit,
  integrateOrbit,
  measurePerihelionPrecession,
  tracePhoton,
} from "../lib/physics/geodesic";
import type { OrbitPoint, Vec3 } from "../lib/physics/geodesic";
import {
  diskAngularVelocity,
  diskInnerRadius,
  diskOuterRadius,
  diskRedshiftFactor,
  diskSample,
  diskTemperature,
  buildDiskColorLut,
  DISK_LUT_SIZE,
} from "../lib/physics/disk";

function relativeError(measured: number, expected: number): number {
  return Math.abs(measured - expected) / Math.abs(expected);
}

function radiusOf(p: Vec3): number {
  return Math.hypot(p[0], p[1], p[2]);
}

function radiusRange(points: readonly OrbitPoint[]): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const p of points) {
    if (p.r < min) min = p.r;
    if (p.r > max) max = p.r;
  }
  return { min, max };
}

describe("1. weak-field light deflection", () => {
  it("reproduces the Einstein angle 4M/b at b = 1000M to better than 0.5%", () => {
    const M = 1;
    const b = 1000;
    const { origin, direction } = aimPhotonFromInfinity(b, M, 1e6);
    const result = tracePhoton(origin, direction, M);

    expect(result.fate).toBe("escaped");
    // The launch helper is built around the exact static-frame relation, so
    // the realized impact parameter must match the request to rounding error.
    expect(relativeError(result.impactParameter, b)).toBeLessThan(1e-12);

    const analytic = (4 * M) / b;
    expect(result.deflection).toBeDefined();
    // The residual against 4M/b measures about 0.296% here, and almost all of
    // it is physics rather than integrator error: the next term of the exact
    // expansion contributes 15 pi M / (4 b), a relative 0.295% at b = 1000M.
    expect(relativeError(result.deflection ?? NaN, analytic)).toBeLessThan(0.005);
  });
});

describe("2. critical impact parameter", () => {
  it("captures rays just inside b_crit and releases rays just outside it", () => {
    const M = 1;
    const bCrit = criticalImpactParameter(M);

    const inside = aimPhotonFromInfinity(0.99 * bCrit, M, 1000);
    const captured = tracePhoton(inside.origin, inside.direction, M);
    expect(captured.fate).toBe("captured");

    const outside = aimPhotonFromInfinity(1.01 * bCrit, M, 1000);
    const escaped = tracePhoton(outside.origin, outside.direction, M);
    expect(escaped.fate).toBe("escaped");
  });
});

describe("3. photon sphere", () => {
  it("holds a tangentially launched photon within 1% of r = 3M for at least two full turns", () => {
    const M = 1;
    const r = photonSphereRadius(M);
    const result = tracePhoton([r, 0, 0], [0, 1, 0], M, {
      maxPhi: 4 * Math.PI + 0.5,
      maxSteps: 200_000,
      recordPath: true,
      pathStride: 1,
    });

    // A tangential launch at r = 3M has exactly the critical impact parameter
    // b = 3 sqrt(3) M, so this also cross-checks the launch geometry.
    expect(relativeError(result.impactParameter, criticalImpactParameter(M))).toBeLessThan(1e-12);

    expect(result.totalPhi).toBeGreaterThanOrEqual(4 * Math.PI);
    expect(result.path).toBeDefined();
    expect((result.path ?? []).length).toBeGreaterThan(100);
    for (const point of result.path ?? []) {
      const radius = radiusOf(point);
      expect(radius).toBeGreaterThan(0.99 * r);
      expect(radius).toBeLessThan(1.01 * r);
    }
  });
});

describe("4. ISCO stability", () => {
  const M = 1;

  it("keeps a perturbed circular orbit at r = 6.5M in bounded oscillation", () => {
    const rc = 6.5;
    const { L } = circularOrbit(rc, M);
    // Launch tangentially 1% inside the circular radius while keeping the
    // circular orbit's angular momentum; outside the ISCO the effective
    // potential has a local minimum there, so the radius can only oscillate.
    const r0 = rc * 0.99;
    const orbit = integrateOrbit(r0, L / (r0 * r0), M, 60_000);

    expect(orbit.fate).toBe("orbiting");
    expect(orbit.totalPhi).toBeGreaterThan(4 * Math.PI);
    const { min, max } = radiusRange(orbit.points);
    expect(min).toBeGreaterThan(6.3);
    expect(max).toBeLessThan(6.75);
  });

  it("lets the same perturbation at r = 5.5M plunge through the horizon", () => {
    const rc = 5.5;
    const { L } = circularOrbit(rc, M);
    // Inside the ISCO the circular orbit sits on a local maximum of the
    // effective potential, so the same 1% inward displacement falls in.
    const r0 = rc * 0.99;
    const orbit = integrateOrbit(r0, L / (r0 * r0), M, 60_000);

    expect(orbit.fate).toBe("plunged");
  });

  it("places the stability boundary at the analytic ISCO radius 6M", () => {
    expect(iscoRadius(M)).toBe(6 * M);
  });
});

describe("5. perihelion precession", () => {
  const M = 1;

  it("matches 6 pi M / (a (1 - e^2)) within 2% where the leading-order formula is valid", () => {
    // The leading-order formula is the first term of an expansion in M/p; the
    // next term is larger by a factor of about (9/2 + e^2/4) M/p, which is
    // 4.7% at a = 100M and would dominate a 2% comparison. The leading-order
    // anchor is therefore checked at a = 400M, where the truncation error is
    // about 1.2%, and the strong-field case is pinned exactly below.
    const a = 400;
    const e = 0.2;
    const measured = measurePerihelionPrecession(a, e, M);
    const leading = precessionPerOrbit(a, e, M);
    expect(relativeError(measured, leading)).toBeLessThan(0.02);
  });

  it("matches the exact elliptic-integral advance at a = 100M to 0.01%", () => {
    // This is the stronger anchor: the dynamical RK4 measurement against an
    // independent quadrature of the radial phase integral, with no weak-field
    // truncation on either side.
    const a = 100;
    const e = 0.2;
    const measured = measurePerihelionPrecession(a, e, M);
    const exact = exactPrecessionPerOrbit(a, e, M);
    expect(relativeError(measured, exact)).toBeLessThan(1e-4);

    // The measured strong-field advance must exceed the leading-order formula
    // by the predicted few percent, documenting why the 2% comparison above
    // uses a larger orbit.
    const excess = measured / precessionPerOrbit(a, e, M) - 1;
    expect(excess).toBeGreaterThan(0.03);
    expect(excess).toBeLessThan(0.07);
  });
});

describe("6. Mercury", () => {
  it("yields 42.9 to 43.1 arcseconds per century from the same precession code path", () => {
    // Geometric units make this a pure length calculation: the Sun's mass is
    // 1.476 km, so Mercury's orbit is simply a very wide orbit in units of M.
    const radiansPerOrbit = measurePerihelionPrecession(
      MERCURY.semiMajorAxisKm,
      MERCURY.eccentricity,
      SOLAR_MASS_KM,
    );
    const arcsecPerCentury = radiansPerOrbit * MERCURY.orbitsPerCentury * ARCSECONDS_PER_RADIAN;
    expect(arcsecPerCentury).toBeGreaterThanOrEqual(42.9);
    expect(arcsecPerCentury).toBeLessThanOrEqual(43.1);
  });
});

describe("7. conservation of E and L along geodesics", () => {
  const M = 1;

  it("keeps the photon impact parameter b = L/E constant to 1e-6 through a near-critical passage", () => {
    // For a null geodesic only the ratio L/E is physical; its first integral
    // (du/dphi)^2 + u^2 - 2Mu^3 = 1/b^2 is monitored at every step. A passage
    // at 1.02 b_crit winds deep through the strong field before escaping,
    // which is the harshest test of the integrator.
    const b = 1.02 * criticalImpactParameter(M);
    const { origin, direction } = aimPhotonFromInfinity(b, M, 500);
    const result = tracePhoton(origin, direction, M);

    expect(result.fate).toBe("escaped");
    expect(result.maxImpactParameterDrift).toBeLessThan(1e-6);
  });

  it("keeps the timelike orbit energy constant to 1e-6 and L exact by construction", () => {
    const r0 = 80;
    const vPhi0 = 1.1 * circularOrbit(r0, M).properAngularVelocity;
    const orbit = integrateOrbit(r0, vPhi0, M, 40_000);

    expect(orbit.fate).toBe("orbiting");
    expect(orbit.maxEnergyDrift).toBeLessThan(1e-6);
    // The planar reduction enforces spherical symmetry exactly, so L is an
    // input constant rather than an evolved quantity; its drift is zero by
    // construction and the meaningful numerical statement is the E drift.
    expect(orbit.L).toBe(r0 * r0 * vPhi0);
  });
});

describe("supporting checks: constants and disk model", () => {
  const M = 1;

  it("pins the analytic constants exactly", () => {
    expect(schwarzschildRadius(M)).toBe(2);
    expect(photonSphereRadius(M)).toBe(3);
    expect(criticalImpactParameter(M)).toBe(3 * Math.sqrt(3));
    expect(iscoRadius(M)).toBe(6);
    expect(gravitationalRedshift(4, M)).toBeCloseTo(Math.sqrt(0.5), 15);
    expect(precessionPerOrbit(100, 0.2, M)).toBeCloseTo((6 * Math.PI) / 96, 15);
  });

  it("keeps the circular-orbit relations internally consistent", () => {
    // Omega = dphi/dt must equal L (1 - 2M/r) / (E r^2) when E and L take
    // their circular-orbit values; this ties three independent formulas together.
    const r = 8;
    const { E, L, omega } = circularOrbit(r, M);
    const omegaFromEL = (L * (1 - (2 * M) / r)) / (E * r * r);
    expect(relativeError(omegaFromEL, omega)).toBeLessThan(1e-12);
    expect(omega).toBeCloseTo(Math.sqrt(M / (r * r * r)), 15);
  });

  it("reduces the disk redshift to sqrt(1 - 3M/r) for a face-on ray", () => {
    // A photon reaching the observer with zero azimuthal angular momentum has
    // no line-of-sight Doppler shift, leaving only gravitational redshift and
    // the transverse Doppler factor of the orbital motion.
    for (const r of [6, 8, 12, 18]) {
      expect(diskRedshiftFactor(r, 0, M)).toBeCloseTo(Math.sqrt(1 - 3 / r), 15);
    }
  });

  it("brightens the approaching side: g is larger for co-rotating photons", () => {
    const r = 10;
    const lz = 3;
    const approaching = diskRedshiftFactor(r, lz, M);
    const receding = diskRedshiftFactor(r, -lz, M);
    expect(approaching).toBeGreaterThan(1.05 * receding);
    expect(diskAngularVelocity(r, M)).toBeCloseTo(Math.sqrt(1 / 1000), 15);
  });

  it("shapes the temperature profile with a dark ISCO edge and an interior peak", () => {
    expect(diskTemperature(diskInnerRadius(M), M)).toBe(0);
    expect(diskTemperature(49 / 6, M)).toBeCloseTo(1, 12);
    expect(diskTemperature(5, M)).toBe(0);
    expect(diskTemperature(19, M)).toBe(0);
    expect(diskTemperature(12, M)).toBeGreaterThan(0);
    expect(diskTemperature(12, M)).toBeLessThan(1);
  });

  it("builds a finite color lookup table and sensible disk samples", () => {
    const lut = buildDiskColorLut();
    expect(lut.length).toBe(DISK_LUT_SIZE * 3);
    for (const v of lut) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(diskSample(5, 0, M)).toBeNull();
    const sample = diskSample(10, 0, M);
    expect(sample).not.toBeNull();
    expect(sample?.g).toBeCloseTo(Math.sqrt(0.7), 12);
    expect(sample?.intensity).toBeGreaterThan(0);
  });

  it("registers a disk hit where a near-axis ray crosses the equatorial band", () => {
    // A ray fired from high on the +z axis toward a point in the disk band
    // must intersect the z = 0 plane inside [6M, 18M]; bending only pulls the
    // crossing slightly inward at these radii.
    const result = tracePhoton([0, 0, 60], [10, 0, -60], M, {
      disk: { innerRadius: diskInnerRadius(M), outerRadius: diskOuterRadius(M) },
    });
    expect(result.fate).toBe("disk-hit");
    expect(result.hitRadius).toBeDefined();
    expect(result.hitRadius ?? NaN).toBeGreaterThan(6);
    expect(result.hitRadius ?? NaN).toBeLessThan(18);
    const hit = result.hitPoint;
    expect(hit).toBeDefined();
    if (hit) {
      // The hit point is reconstructed on the crossing azimuth, so its
      // z-coordinate must vanish to interpolation accuracy.
      expect(Math.abs(hit[2])).toBeLessThan(1e-9 * radiusOf(hit));
    }
    // This polar ray carries no azimuthal angular momentum, so it feeds the
    // face-on redshift case of the disk model.
    expect(Math.abs(result.azimuthalImpactParameter)).toBeLessThan(1e-9);
  });

  it("reports strong deflection consistent with the logarithmic divergence near b_crit", () => {
    // Darwin (1959): near the critical impact parameter the bending angle
    // diverges as alpha = -ln(b/b_crit - 1) + ln(216 (7 - 4 sqrt(3))) - pi.
    // The formula itself carries corrections of a few percent at b = 1.02
    // b_crit, so the comparison tolerance is 10%.
    const bCrit = criticalImpactParameter(M);
    const b = 1.02 * bCrit;
    const { origin, direction } = aimPhotonFromInfinity(b, M, 1000);
    const result = tracePhoton(origin, direction, M);
    expect(result.fate).toBe("escaped");
    const strongField = -Math.log(b / bCrit - 1) + Math.log(216 * (7 - 4 * Math.sqrt(3))) - Math.PI;
    expect(result.deflection).toBeDefined();
    expect(relativeError(result.deflection ?? NaN, strongField)).toBeLessThan(0.1);
  });
});
