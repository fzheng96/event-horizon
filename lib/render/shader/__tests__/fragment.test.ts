/**
 * Static checks on the assembled GLSL. WebGL is unavailable under node, so
 * these tests guard the contract that can drift silently: uniform parity with
 * the harness, version directives, injected constants, and the presence of
 * the orbit-equation term the shader must mirror from lib/physics. Actual
 * compilation is verified through RendererHarness.compileCheck on a real
 * WebGL2 context by the integration check.
 */
import { describe, expect, it } from "vitest";
import { buildFragmentSource, FRAGMENT_SOURCE } from "../fragment";
import { VERTEX_SOURCE } from "../vertex";
import { UNIFORM_NAMES } from "../uniforms";
import { MAX_STEPS, QUALITY_PRESETS } from "../presets";

describe("fragment shader source", () => {
  const source = buildFragmentSource();

  it("starts with the GLSL ES 3.00 version directive on the very first line", () => {
    expect(source.startsWith("#version 300 es\n")).toBe(true);
    expect(VERTEX_SOURCE.startsWith("#version 300 es\n")).toBe(true);
  });

  it("is deterministic, so the exported constant matches a fresh build", () => {
    expect(FRAGMENT_SOURCE).toBe(source);
  });

  it("declares exactly the uniforms the harness knows about", () => {
    const declared = new Set<string>();
    for (const match of source.matchAll(/^uniform\s+\w+\s+(\w+)\s*;/gm)) {
      declared.add(match[1] as string);
    }
    expect([...declared].sort()).toEqual([...UNIFORM_NAMES].sort());
  });

  it("contains the GR term of the photon orbit equation d2u/dphi2 + u = 3Mu^2", () => {
    expect(source).toMatch(/3\.0\s*\*\s*uM\s*\*\s*uk\s*\*\s*uk/);
  });

  it("uses only GLSL ES 3.00 constructs, not WebGL1 leftovers", () => {
    expect(source).not.toContain("texture2D(");
    expect(source).not.toContain("gl_FragColor");
    expect(source).toContain("out vec4 outColor;");
  });

  it("has balanced braces and parentheses", () => {
    const count = (re: RegExp): number => (source.match(re) ?? []).length;
    expect(count(/\{/g)).toBe(count(/\}/g));
    expect(count(/\(/g)).toBe(count(/\)/g));
  });

  it("injects the loop bound so every quality preset fits under it", () => {
    expect(source).toContain(`const int MAX_STEPS = ${MAX_STEPS};`);
    for (const preset of Object.values(QUALITY_PRESETS)) {
      expect(preset.steps).toBeLessThanOrEqual(MAX_STEPS);
    }
  });

  it("applies the static-frame factor to both launch conditions, matching the CPU's exact initial b", () => {
    // The CPU reference launches with b = r sin(psi) / sqrt(1 - 2M/r); the
    // shader reproduces that by scaling the radial slope by sqrt(1 - 2M/rCam)
    // and dividing the flat-space angular momentum by the same factor. If
    // either factor disappears, the rendered shadow grows like M/rCam at
    // finite camera distances.
    expect(source).toMatch(/staticFrame\s*=\s*sqrt\(\s*max\(\s*1\.0\s*-\s*2\.0\s*\*\s*uM\s*\/\s*rCam/);
    expect(source).toMatch(/cross\(uCamPos,\s*rayDir\)\.y\s*\/\s*staticFrame/);
    expect(source).toMatch(/-u\s*\*\s*dRad\s*\*\s*staticFrame\s*\/\s*dTan/);
  });

  it("injects every shared float constant with a decimal point or exponent", () => {
    for (const name of [
      "DISK_INNER",
      "DISK_OUTER",
      "RAMP_G_MIN",
      "RAMP_G_MAX",
      "RAMP_HDR_SCALE",
      "DISK_RADIANCE_SCALE",
    ]) {
      const match = source.match(
        new RegExp(`const float ${name} = ([^;]+);`),
      );
      expect(match, `missing injected constant ${name}`).not.toBeNull();
      const literal = (match as RegExpMatchArray)[1] as string;
      expect(literal).toMatch(/[.eE]/);
      expect(Number.isFinite(Number(literal))).toBe(true);
    }
  });
});
