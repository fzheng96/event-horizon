/*
 * The live verification checks shown on /proofs. Each check compares a
 * quantity computed by lib/physics — running in this browser tab — against
 * the corresponding analytic general-relativity result. The checks mirror
 * the vitest verification suite specified in SPEC.md so the page and the
 * test suite vouch for the same code paths.
 */

import {
  ARCSECONDS_PER_RADIAN,
  MERCURY,
  SOLAR_MASS_KM,
  circularOrbitAngularMomentum,
  criticalImpactParameter,
  exactPrecessionPerOrbit,
  integrateOrbitPath,
  iscoRadius,
  measurePerihelionPrecession,
  perihelionProperAngularVelocity,
  photonSphereRadius,
  precessionPerOrbit,
  tracePhotonAtImpactParameter,
  tracePhotonTangentialAt,
} from "./physics-adapter";
import { bisectAsync, findExtrema, meanDiff } from "./orbit-math";

export interface CheckOutcome {
  /** Analytic prediction, already converted to the row's display unit. */
  analytic: number;
  /** Live-computed value, already converted to the row's display unit. */
  computed: number;
  /** |computed - analytic| / |analytic|. */
  relativeError: number;
  pass: boolean;
  /** One extra sentence of measurement detail for the row. */
  detail?: string;
}

export interface CheckDefinition {
  id: string;
  quantity: string;
  /** Symbolic form of the analytic value, e.g. "3M". */
  analyticLabel: string;
  unit: string;
  /** Significant digits for display. */
  digits: number;
  toleranceLabel: string;
  /** Plain-English sentence about what the row means. */
  explanation: string;
  run: () => Promise<CheckOutcome>;
}

/** Mass parameter used for all geometric-unit checks; the physics is scale-free in r/M. */
const M = 1;

/** Yields to the event loop so the table can repaint between heavy traces. */
const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function relErr(computed: number, analytic: number): number {
  return Math.abs(computed - analytic) / Math.abs(analytic);
}

function photonSphereCheck(): CheckDefinition {
  return {
    id: "photon-sphere",
    quantity: "Photon sphere radius",
    analyticLabel: "3M",
    unit: "M",
    digits: 6,
    toleranceLabel: "1%",
    explanation:
      "At r = 3M gravity bends light into a closed circle: a photon aimed sideways orbits the hole. " +
      "The orbit is unstable, so holding within 1% of 3M for two full revolutions means the integrator is walking a knife edge correctly.",
    run: async () => {
      const analytic = photonSphereRadius(M);
      const trace = tracePhotonTangentialAt(analytic, M);
      if (!trace.path) {
        throw new Error("The integrator returned no sampled path for the tangential launch at r = 3M.");
      }
      // The adapter budgets the trace at just over two full turns, so every
      // recorded point participates in the mean and the deviation bound.
      let sum = 0;
      let count = 0;
      let maxDeviation = 0;
      let lastPhi = 0;
      for (let i = 0; i < trace.path.r.length; i++) {
        const radius = trace.path.r[i];
        const angle = trace.path.phi[i];
        if (radius === undefined || angle === undefined) continue;
        lastPhi = angle;
        sum += radius;
        count += 1;
        maxDeviation = Math.max(maxDeviation, Math.abs(radius - analytic));
      }
      if (count === 0) {
        throw new Error("The sampled path contained no usable points.");
      }
      const turns = lastPhi / (2 * Math.PI);
      const computed = sum / count;
      const worst = maxDeviation / analytic;
      return {
        analytic,
        computed,
        relativeError: relErr(computed, analytic),
        pass: turns >= 2 && worst <= 0.01,
        detail: `The ray completed ${turns.toFixed(2)} turns and strayed at most ${(worst * 100).toFixed(3)}% from r = 3M; the computed value is the mean radius over those turns.`,
      };
    },
  };
}

function criticalImpactCheck(): CheckDefinition {
  return {
    id: "bcrit",
    quantity: "Critical impact parameter",
    analyticLabel: "3√3 M",
    unit: "M",
    digits: 6,
    toleranceLabel: "0.5%",
    explanation:
      "Rays aimed closer than b = 3√3 M ≈ 5.196M spiral into the hole; farther out they escape. " +
      "The boundary, found here by bisecting on the fate of actually traced rays, sets the apparent size of the shadow on the observatory page.",
    run: async () => {
      const analytic = criticalImpactParameter(M);
      const launchDistance = 250;
      let sawDiskHit = false;
      const escapes = (b: number): boolean => {
        const trace = tracePhotonAtImpactParameter(b, M, launchDistance);
        if (trace.fate === "disk-hit") sawDiskHit = true;
        if (trace.fate === "unknown") {
          throw new Error("tracePhoton returned an unrecognized fate.");
        }
        return trace.fate === "escaped";
      };
      const lo = 0.9 * analytic;
      const hi = 1.1 * analytic;
      if (escapes(lo)) {
        throw new Error(`A ray at b = ${lo.toFixed(3)}M escaped; it should be captured.`);
      }
      await tick();
      if (!escapes(hi)) {
        throw new Error(`A ray at b = ${hi.toFixed(3)}M did not escape; it should.`);
      }
      const computed = await bisectAsync(
        lo,
        hi,
        async (b) => {
          await tick();
          return escapes(b);
        },
        18,
      );
      const error = relErr(computed, analytic);
      let detail = `Bisected over 20 traced rays launched from ${launchDistance}M out; the final bracket is about ${(((hi - lo) / 2 ** 18)).toExponential(1)}M wide.`;
      if (sawDiskHit) {
        detail += " Some rays reported a disk hit, which this check treats as not escaping.";
      }
      return { analytic, computed, relativeError: error, pass: error <= 0.005, detail };
    },
  };
}

function deflectionCheck(b: number, tolerance: number, explanation: string): CheckDefinition {
  return {
    id: `deflection-${b}`,
    quantity: `Light deflection at b = ${b}M`,
    analyticLabel: "4M/b",
    unit: "mrad",
    digits: 5,
    toleranceLabel: `${(tolerance * 100).toPrecision(2)}%`,
    explanation,
    run: async () => {
      const analyticRad = (4 * M) / b;
      const trace = tracePhotonAtImpactParameter(b, M, 100 * b);
      if (trace.fate !== "escaped") {
        throw new Error(`The ray at b = ${b}M did not escape (fate: ${trace.fate}).`);
      }
      if (trace.deflection === null) {
        throw new Error("tracePhoton did not report a deflection angle for the escaped ray.");
      }
      const computedRad = trace.deflection;
      const error = relErr(computedRad, analyticRad);
      return {
        analytic: analyticRad * 1000,
        computed: computedRad * 1000,
        relativeError: error,
        pass: error <= tolerance,
        detail: `The ray was launched from ${100 * b}M away and the asymptotic bend of its escape direction was compared with the first-order formula.`,
      };
    },
  };
}

function iscoCheck(): CheckDefinition {
  return {
    id: "isco",
    quantity: "Innermost stable circular orbit",
    analyticLabel: "6M",
    unit: "M",
    digits: 5,
    toleranceLabel: "2%",
    explanation:
      "Inside r = 6M no circular orbit survives a nudge — a perturbed orbit spirals into the hole instead of oscillating. " +
      "That cliff edge is why the accretion disk has an inner rim.",
    run: async () => {
      const analytic = iscoRadius(M);
      const steps = 120_000;
      const plunges = (rc: number): boolean => {
        // The perturbation starts the particle 1% inside the circular radius
        // while keeping the angular momentum of the unperturbed circle — the
        // same probe the vitest ISCO test uses. Outside the ISCO the effective
        // potential has a local minimum, so the radius can only oscillate;
        // inside, the same nudge falls through.
        const r0 = rc * 0.99;
        const path = integrateOrbitPath(
          r0,
          circularOrbitAngularMomentum(rc, M) / (r0 * r0),
          M,
          steps,
        );
        if (!path || path.r.length === 0) {
          throw new Error("integrateOrbit returned no usable path.");
        }
        let minR = Infinity;
        for (const radius of path.r) minR = Math.min(minR, radius);
        return minR < 3 * M;
      };
      if (plunges(6.5)) {
        throw new Error("A perturbed circular orbit at r = 6.5M plunged; it should remain a bounded oscillation.");
      }
      await tick();
      if (!plunges(5.5)) {
        throw new Error("A perturbed circular orbit at r = 5.5M stayed out of the hole; it should plunge.");
      }
      const computed = await bisectAsync(
        5.5,
        6.5,
        async (rc) => {
          await tick();
          return !plunges(rc);
        },
        8,
      );
      const error = relErr(computed, analytic);
      return {
        analytic,
        computed,
        relativeError: error,
        pass: error <= 0.02,
        detail:
          "Each probe nudges a circular orbit 1% inward at fixed angular momentum: at 6.5M it stayed bounded, at 5.5M it plunged, " +
          `and bisection bracketed the stability boundary to about ±${(1 / 2 ** 8 / 2).toFixed(3)}M. A finite nudge places the measured boundary slightly above the true ISCO.`,
      };
    },
  };
}

function precessionCheck(): CheckDefinition {
  return {
    id: "precession-100M",
    quantity: "Perihelion advance (a ≈ 100M, e ≈ 0.2)",
    analyticLabel: "exact radial phase integral",
    unit: "°/orbit",
    digits: 5,
    toleranceLabel: "0.5%",
    explanation:
      "A relativistic orbit does not close; its perihelion creeps forward every revolution. " +
      "The advance measured from the integrated path is compared with an independent quadrature of the exact radial phase integral, " +
      "evaluated at the orbit's own measured a and e so launch imprecision cancels out. The textbook 6πM/(a(1−e²)) is only the leading term " +
      "of a weak-field expansion and already runs about 5% low this close to the hole; the detail line shows it for comparison.",
    run: async () => {
      const rPeri = 80;
      const rApo = 120;
      const vPhi0 = perihelionProperAngularVelocity(rPeri, rApo, M);
      const path = integrateOrbitPath(rPeri, vPhi0, M, 600_000);
      if (!path) {
        throw new Error("integrateOrbit returned no usable path for the eccentric orbit.");
      }
      const minima = findExtrema(path, "min");
      const maxima = findExtrema(path, "max");
      if (minima.length < 3 || maxima.length < 2) {
        throw new Error(
          `Only ${minima.length} perihelion passages were found; the integration needs to cover at least three. More steps may be required.`,
        );
      }
      const meanAdvance = meanDiff(minima.map((m) => m.phi));
      if (meanAdvance === null) {
        throw new Error("Could not measure the angle between perihelion passages.");
      }
      const computedRad = meanAdvance - 2 * Math.PI;
      const rPeriMeasured = minima.reduce((s, m) => s + m.r, 0) / minima.length;
      const rApoMeasured = maxima.reduce((s, m) => s + m.r, 0) / maxima.length;
      const aMeasured = (rPeriMeasured + rApoMeasured) / 2;
      const eMeasured = (rApoMeasured - rPeriMeasured) / (rApoMeasured + rPeriMeasured);
      const analyticRad = exactPrecessionPerOrbit(aMeasured, eMeasured, M);
      const leadingRad = precessionPerOrbit(aMeasured, eMeasured, M);
      const degPerRad = 180 / Math.PI;
      const error = relErr(computedRad, analyticRad);
      return {
        analytic: analyticRad * degPerRad,
        computed: computedRad * degPerRad,
        relativeError: error,
        pass: error <= 0.005,
        detail:
          `Measured orbital elements a = ${aMeasured.toFixed(1)}M, e = ${eMeasured.toFixed(4)}; averaged over ${minima.length - 1} perihelion-to-perihelion intervals. ` +
          `The leading-order formula gives ${(leadingRad * degPerRad).toFixed(4)}°, about ${(((analyticRad - leadingRad) / analyticRad) * 100).toFixed(1)}% below the exact advance at these elements.`,
      };
    },
  };
}

function mercuryCheck(): CheckDefinition {
  return {
    id: "mercury",
    quantity: "Mercury's perihelion advance",
    analyticLabel: "42.98″/century (GR)",
    unit: "″/century",
    digits: 4,
    toleranceLabel: "42.9–43.1″",
    explanation:
      "The same orbit integrator validated in the row above, fed Mercury's orbital elements and the Sun's mass, " +
      "gives the 43 arcseconds per century that Newtonian gravity could not account for — the calculation that first confirmed general relativity in 1915.",
    run: async () => {
      // In geometric units (G = c = 1) a mass is a length: GM/c^2 for the
      // Sun is 1.476 km, so Mercury's orbit is simply a very wide orbit in
      // units of M. The advance is measured from a real integration — tens of
      // thousands of RK4 steps running in this tab — not from the closed-form
      // formula; 42.98 is the published general-relativistic reference value.
      const reference = 42.98;
      const perOrbitRad = measurePerihelionPrecession(
        MERCURY.semiMajorAxisKm,
        MERCURY.eccentricity,
        SOLAR_MASS_KM,
      );
      const computed =
        perOrbitRad * ARCSECONDS_PER_RADIAN * MERCURY.orbitsPerCentury;
      return {
        analytic: reference,
        computed,
        relativeError: relErr(computed, reference),
        pass: computed >= 42.9 && computed <= 43.1,
        detail:
          "Inputs in geometric units: M☉ = 1.476 km, a = 5.79×10⁷ km, e = 0.2056. " +
          `The integrated advance is ${(perOrbitRad * ARCSECONDS_PER_RADIAN).toFixed(4)} arcseconds per orbit, accumulated over 414.9 orbits per century.`,
      };
    },
  };
}

export function buildChecks(): CheckDefinition[] {
  return [
    photonSphereCheck(),
    criticalImpactCheck(),
    deflectionCheck(
      50,
      0.07,
      "Far from the hole, Einstein's light-bending formula α ≈ 4M/b takes over. " +
        "At b = 50M the next term of the series, 15πM²/4b² (about 6% here), is still visible — which is why this row's tolerance is loose.",
    ),
    deflectionCheck(
      200,
      0.02,
      "The same comparison at b = 200M: the residual against 4M/b shrinks to roughly 1.5%, tracking the neglected next-order term as the weak-field limit emerges.",
    ),
    deflectionCheck(
      1000,
      0.005,
      "By b = 1000M the integrated deflection and the textbook formula agree to a fraction of a percent — the same formula that, at the Sun's limb (b ≈ 470,000M), gave the 1.75 arcseconds measured in the 1919 eclipse.",
    ),
    iscoCheck(),
    precessionCheck(),
    mercuryCheck(),
  ];
}
