/**
 * The single source of truth for the uniform names shared between the GLSL
 * fragment shader and the TypeScript harness. The test suite parses the GLSL
 * source and asserts exact parity with this list, so a renamed or forgotten
 * uniform fails fast at test time instead of silently rendering garbage.
 */
export const UNIFORM_NAMES = [
  "uResolution",
  "uCamPos",
  "uCamRight",
  "uCamUp",
  "uCamForward",
  "uFovY",
  "uM",
  "uDiskEnabled",
  "uSteps",
  "uStepPhi",
  "uExposure",
  "uDiskRamp",
] as const;

export type UniformName = (typeof UNIFORM_NAMES)[number];
