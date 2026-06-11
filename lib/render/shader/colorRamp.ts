/**
 * Disk color ramp shared with the fragment shader.
 *
 * SPEC contract: lib/physics/disk.ts owns the canonical blackbody-ish color
 * ramp parameterized by the observed redshift factor g and the disk radius.
 * The renderer does not import that module directly (the export name is not
 * pinned by the SPEC and the modules are built concurrently); instead the
 * harness accepts any function of the DiskColorRamp shape through
 * RendererOptions.colorRamp and bakes it into a small RGBA8 lookup texture
 * that the shader samples. The default implementation below follows the same
 * parameterization (hotter inward, redshift-dependent hue) so the renderer is
 * correct standalone, and the Observatory page swaps in the physics module's
 * table for exact CPU/GPU agreement.
 */
import { DISK_INNER_R_OVER_M, DISK_OUTER_R_OVER_M } from "./presets";

/**
 * Maps an observed redshift factor g and a normalized disk radius
 * (0 at the ISCO, 1 at the outer edge) to linear RGB radiance.
 * Values must lie in [0, RAMP_HDR_SCALE]; the lookup texture stores them
 * divided by RAMP_HDR_SCALE and the shader multiplies the scale back in,
 * which keeps mild HDR headroom inside an 8-bit texture.
 */
export type DiskColorRamp = (
  g: number,
  rNorm: number,
) => readonly [number, number, number];

/**
 * The g range covered by the lookup texture. For a Schwarzschild disk between
 * 6M and 18M seen from moderate inclinations, g spans roughly 0.4 to 1.4
 * (Luminet 1979, figure 11 region); the extra headroom covers near-edge-on
 * views without clipping the ramp.
 */
export const RAMP_G_MIN = 0.25;
export const RAMP_G_MAX = 1.75;

/** Lookup texture resolution: g along x, radius along y. */
export const RAMP_G_SAMPLES = 64;
export const RAMP_R_SAMPLES = 32;

/** HDR headroom factor for storing the ramp in an 8-bit texture; see DiskColorRamp. */
export const RAMP_HDR_SCALE = 3.0;

/**
 * Scales the disk's linear radiance after the g^3 beaming factor, shared by
 * the GPU shader and the CPU reference renderer. Without it the approaching
 * side lands around 2-3 in linear units and the 1 - exp(-x) tone map at the
 * default exposure crushes both disk wings to white, hiding the Doppler
 * asymmetry the disk shading exists to show. The value keeps the bright wing
 * below tone-map saturation at the default exposure while the dim wing stays
 * clearly visible; it is applied after the lookup-texture sampling so it
 * costs no 8-bit quantization headroom.
 */
export const DISK_RADIANCE_SCALE = 0.35;

const RADIUS_RATIO = DISK_OUTER_R_OVER_M / DISK_INNER_R_OVER_M;

/**
 * Relative effective temperature of a steady thin disk as a function of
 * r/rInner, following the Shakura-Sunyaev profile shape
 * T proportional to [ (1 - sqrt(rInner/r)) / (r/rInner)^3 ]^(1/4),
 * which vanishes at the inner edge and peaks just outside it.
 */
function temperatureShape(rOverInner: number): number {
  const f =
    (1 - Math.sqrt(1 / rOverInner)) / (rOverInner * rOverInner * rOverInner);
  return Math.pow(Math.max(f, 0), 0.25);
}

/** Peak of temperatureShape over the disk, found numerically so the profile normalizes to 1. */
const TEMPERATURE_PEAK = (() => {
  let peak = 0;
  const samples = 512;
  for (let i = 0; i <= samples; i++) {
    const r = 1 + (i / samples) * (RADIUS_RATIO - 1);
    peak = Math.max(peak, temperatureShape(r));
  }
  return peak;
})();

function clamp01(x: number): number {
  return Math.min(Math.max(x, 0), 1);
}

/**
 * Maps a normalized observed temperature to linear RGB. This is a hand fit to
 * the visual progression of a heated body (dim red, amber, white, pale blue)
 * rather than a colorimetric Planckian integration; the chromaticity channels
 * and the luminance factor are each monotone in t, so hotter always reads
 * brighter and bluer. The luminance exponent compresses the Stefan-Boltzmann
 * T^4 law to keep the visible dynamic range usable on screen.
 */
function thermalColor(t: number): readonly [number, number, number] {
  const r = clamp01(2.4 * t);
  const g = clamp01(1.9 * t - 0.25);
  const b = clamp01(2.2 * t - 0.8);
  const luminance = Math.pow(Math.min(t, 1.6), 2.2);
  return [r * luminance, g * luminance, b * luminance];
}

/**
 * Default ramp: the local disk temperature follows the thin-disk profile, the
 * observed temperature is scaled by g (a blackbody spectrum redshifts into a
 * cooler blackbody), and the result maps through the thermal palette. The g^3
 * relativistic beaming factor is intentionally NOT included here; the shader
 * applies it separately so the ramp stays a pure color table.
 */
export const defaultDiskRamp: DiskColorRamp = (g, rNorm) => {
  const rOverInner = 1 + clamp01(rNorm) * (RADIUS_RATIO - 1);
  const t = temperatureShape(rOverInner) / TEMPERATURE_PEAK;
  return thermalColor(g * t);
};

/**
 * Samples a ramp function into tightly packed RGBA8 pixel data for upload as
 * a WebGL texture: x indexes g from RAMP_G_MIN to RAMP_G_MAX, y indexes the
 * normalized radius from 0 (ISCO) to 1 (outer edge). Samples are taken at
 * texel centers to match GL_LINEAR filtering with CLAMP_TO_EDGE.
 */
export function buildRampLut(
  ramp: DiskColorRamp = defaultDiskRamp,
  width: number = RAMP_G_SAMPLES,
  height: number = RAMP_R_SAMPLES,
): Uint8Array {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const rNorm = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const g = RAMP_G_MIN + ((x + 0.5) / width) * (RAMP_G_MAX - RAMP_G_MIN);
      const [cr, cg, cb] = ramp(g, rNorm);
      const i = (y * width + x) * 4;
      data[i] = Math.round(clamp01(cr / RAMP_HDR_SCALE) * 255);
      data[i + 1] = Math.round(clamp01(cg / RAMP_HDR_SCALE) * 255);
      data[i + 2] = Math.round(clamp01(cb / RAMP_HDR_SCALE) * 255);
      data[i + 3] = 255;
    }
  }
  return data;
}
