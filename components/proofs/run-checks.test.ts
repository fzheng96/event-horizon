/**
 * End-to-end execution of the /proofs verification rows: buildChecks() is run
 * exactly as the page runs it, through the physics adapter into lib/physics.
 * The vitest physics suite proves the integrator; this file proves the page
 * wiring, so a convention mismatch between the adapter and the geodesic API
 * fails here instead of rendering error rows in the browser.
 */
import { describe, expect, it } from "vitest";
import { buildChecks } from "./run-checks";

describe("/proofs rows, end to end through the adapter", () => {
  const checks = buildChecks();

  it("defines the eight rows the SPEC asks for", () => {
    expect(checks.map((c) => c.id)).toEqual([
      "photon-sphere",
      "bcrit",
      "deflection-50",
      "deflection-200",
      "deflection-1000",
      "isco",
      "precession-100M",
      "mercury",
    ]);
  });

  for (const check of checks) {
    it(
      `passes the "${check.quantity}" row`,
      async () => {
        const outcome = await check.run();
        expect(Number.isFinite(outcome.analytic)).toBe(true);
        expect(Number.isFinite(outcome.computed)).toBe(true);
        expect(outcome.pass, `relative error ${outcome.relativeError}`).toBe(true);
      },
      120_000,
    );
  }
});
