/**
 * Public surface of the WebGL2 geodesic renderer module.
 *
 * Typical use from the Observatory page:
 *
 *   const renderer = new RendererHarness(canvas, {
 *     colorRamp: diskColorRamp, // from lib/physics/disk.ts, for CPU/GPU parity
 *     onStats: (s) => updateReadout(s),
 *   });
 *   renderer.setParams({ azimuth, elevation, distance, diskEnabled, quality, exposure });
 *   renderer.start();
 *
 * The photon-ring zoom is driven by setParams({ photonRing: true }), which
 * frames the shadow edge with a field of view derived from its angular size
 * and forces the "ultra" preset, whose step budget resolves the first-order
 * ring.
 */
export { RendererHarness } from "./renderer";
export type { RendererOptions, RenderStats } from "./renderer";
export {
  DEFAULT_PARAMS,
  DISK_INNER_R_OVER_M,
  DISK_OUTER_R_OVER_M,
  MAX_STEPS,
  MIN_CAMERA_DISTANCE_M,
  PHOTON_RING_FOV_MARGIN,
  photonRingFovY,
  shadowAngularRadius,
  QUALITY_ORDER,
  QUALITY_PRESETS,
} from "./presets";
export type { QualityPreset, QualitySettings, RendererParams } from "./presets";
export {
  buildRampLut,
  defaultDiskRamp,
  DISK_RADIANCE_SCALE,
  RAMP_G_MAX,
  RAMP_G_MIN,
  RAMP_G_SAMPLES,
  RAMP_HDR_SCALE,
  RAMP_R_SAMPLES,
} from "./colorRamp";
export type { DiskColorRamp } from "./colorRamp";
export { MAX_ELEVATION, orbitCamera } from "./camera";
export type { CameraBasis, Vec3 } from "./camera";
export { buildFragmentSource, FRAGMENT_SOURCE } from "./fragment";
export { VERTEX_SOURCE } from "./vertex";
export { UNIFORM_NAMES } from "./uniforms";
export type { UniformName } from "./uniforms";
