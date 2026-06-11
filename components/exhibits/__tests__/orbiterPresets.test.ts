/**
 * Runs every Orbiter preset through the real lib/physics integrator and
 * asserts the fate its button advertises. The exhibit converts the local
 * static-observer speed into the proper angular velocity dphi/dtau before
 * launching; these tests pin both the conversion and the preset tuning, so a
 * convention change in either place fails loudly instead of rendering four
 * wrong trajectories.
 */
import { describe, expect, it } from "vitest";
import { circularOrbit, integrateOrbit } from "../../../lib/physics/geodesic";
import { properAngularVelocityFromLocalSpeed, circularOrbitSpeed } from "../orbitAnalysis";
import { ORBITER_PRESETS } from "../orbiterPresets";

const M = 1;
const STEPS = 50_000;

function presetNamed(name: string) {
  const preset = ORBITER_PRESETS.find((p) => p.name === name);
  expect(preset, `missing preset "${name}"`).toBeDefined();
  if (!preset) throw new Error("unreachable");
  return preset;
}

function integratePreset(name: string) {
  const { r, v } = presetNamed(name);
  return integrateOrbit(r, properAngularVelocityFromLocalSpeed(v, r), M, STEPS);
}

describe("local-speed to proper-angular-velocity conversion", () => {
  it("reproduces the exact circular-orbit angular momentum at every preset radius", () => {
    for (const { r } of ORBITER_PRESETS) {
      if (r <= 3 * M) continue;
      const v = circularOrbitSpeed(r, M);
      const vPhi0 = properAngularVelocityFromLocalSpeed(v, r);
      const L = r * r * vPhi0;
      expect(Math.abs(L - circularOrbit(r, M).L) / circularOrbit(r, M).L).toBeLessThan(1e-12);
    }
  });
});

describe("orbiter presets through the real integrator", () => {
  it("keeps the stable-orbit preset on a tight circle", () => {
    const orbit = integratePreset("Stable orbit");
    expect(orbit.fate).toBe("orbiting");
    let rMin = Infinity;
    let rMax = -Infinity;
    for (const p of orbit.points) {
      rMin = Math.min(rMin, p.r);
      rMax = Math.max(rMax, p.r);
    }
    expect(rMin).toBeGreaterThan(9.9);
    expect(rMax).toBeLessThan(10.1);
  });

  it("keeps the rosette preset bound, eccentric, and clear of the horizon", () => {
    const orbit = integratePreset("Precessing rosette");
    expect(orbit.fate).toBe("orbiting");
    // The slowed launch must stay above the L = 2 sqrt(3) M floor, under
    // which no angular-momentum barrier exists and every orbit plunges.
    expect(orbit.L).toBeGreaterThan(2 * Math.sqrt(3));
    let rMin = Infinity;
    let rMax = -Infinity;
    for (const p of orbit.points) {
      rMin = Math.min(rMin, p.r);
      rMax = Math.max(rMax, p.r);
    }
    expect(rMin).toBeGreaterThan(3);
    // A visible rosette needs real eccentricity, not a near-circle.
    expect((rMax - rMin) / (rMax + rMin)).toBeGreaterThan(0.1);
  });

  it("lets the ISCO knife-edge preset hug the circle or tip, but never escape", () => {
    const orbit = integratePreset("ISCO knife-edge");
    expect(["orbiting", "plunged"]).toContain(orbit.fate);
  });

  it("drops the plunge preset through the horizon", () => {
    const orbit = integratePreset("Plunge");
    expect(orbit.fate).toBe("plunged");
  });
});
