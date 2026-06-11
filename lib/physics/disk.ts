/**
 * Thin equatorial accretion disk model, shared by the CPU reference renderer
 * and the GPU shader. Geometric units G = c = 1.
 *
 * The disk occupies the global z = 0 plane from the ISCO at 6M out to 18M and
 * rotates counterclockwise viewed from +z, matching the conventions stated in
 * lib/physics/geodesic.ts. Each ring moves on a circular timelike geodesic.
 * The observed redshift factor follows Luminet (1979, Astronomy & Astrophysics
 * 75, 228) and Cunningham (1975), combining gravitational redshift and the
 * Doppler shift from orbital motion.
 */

import { iscoRadius } from "./constants";

/** Inner edge of the disk: matter inside the ISCO plunges, so emission stops there. */
export function diskInnerRadius(M: number): number {
  return iscoRadius(M);
}

/** Outer edge of the disk, a presentation choice fixed by the SPEC. */
export function diskOuterRadius(M: number): number {
  return 18 * M;
}

/**
 * Coordinate angular velocity Omega = dphi/dt = sqrt(M / r^3) of a circular
 * orbit. In Schwarzschild coordinates this keeps the Keplerian form exactly.
 */
export function diskAngularVelocity(r: number, M: number): number {
  if (!(r > 0)) {
    throw new RangeError("diskAngularVelocity requires r > 0.");
  }
  return Math.sqrt(M / (r * r * r));
}

/**
 * Observed frequency ratio g = nu_observed / nu_emitted for a photon emitted
 * by disk matter at radius r and received by a static observer at infinity.
 *
 * For an emitter on a circular orbit with angular velocity Omega and a photon
 * with azimuthal impact parameter l = L_z / E (positive when co-rotating with
 * the disk), the standard result is
 *
 *   g = sqrt(1 - 3M/r) / (1 - Omega * l)
 *
 * following Luminet (1979). The square root combines gravitational redshift
 * with the transverse Doppler effect of the orbital motion; the denominator is
 * the line-of-sight Doppler factor, which brightens and blueshifts the
 * approaching side of the disk.
 */
export function diskRedshiftFactor(r: number, photonLz: number, M: number): number {
  if (!(r > 3 * M)) {
    throw new RangeError("diskRedshiftFactor requires r > 3M; circular orbits do not exist at or inside the photon sphere.");
  }
  const denominator = 1 - diskAngularVelocity(r, M) * photonLz;
  if (!(denominator > 0)) {
    throw new RangeError("diskRedshiftFactor received an azimuthal impact parameter no physical disk-to-infinity photon can carry.");
  }
  return Math.sqrt(1 - (3 * M) / r) / denominator;
}

/**
 * Dimensionless emitted temperature profile, normalized so the peak is 1.
 *
 * The radial shape follows the time-averaged flux of a relativistic thin disk
 * with a zero-torque inner boundary, F proportional to r^-3 (1 - sqrt(6M/r))
 * (the leading factors of the Page-Thorne / Shakura-Sunyaev profile), and
 * T proportional to F^(1/4). Emission vanishes at the ISCO edge and peaks at
 * r = 49M/6. Outside the disk band the function returns 0.
 */
export function diskTemperature(r: number, M: number): number {
  const inner = diskInnerRadius(M);
  if (r < inner || r > diskOuterRadius(M)) {
    return 0;
  }
  const flux = Math.pow(M / r, 3) * (1 - Math.sqrt(inner / r));
  const rPeak = (49 / 36) * inner;
  const fluxPeak = Math.pow(M / rPeak, 3) * (1 / 7);
  return Math.pow(flux / fluxPeak, 0.25);
}

/** Number of RGB entries in the shared color lookup table. */
export const DISK_LUT_SIZE = 64;

/** The lookup table spans observed temperatures from 0 to this value, in units of the emitted peak. */
export const DISK_LUT_MAX_TEMPERATURE = 2;

/**
 * Kelvin assigned to the emitted peak temperature. The value sits low enough
 * on the Planckian locus that the unshifted peak reads amber rather than
 * white, the cooler outer rim reads distinctly orange, and the Doppler
 * blueshift of the approaching side pushes visibly toward white — so both the
 * radial falloff and the rotation direction survive as color on screen.
 */
export const DISK_PEAK_KELVIN = 4800;

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/**
 * Blackbody chromaticity for a color temperature in kelvin, normalized so the
 * largest channel is 1. Uses the widely circulated piecewise log/power fit to
 * the Planckian locus published by Tanner Helland, which is accurate to a few
 * percent across 1000 K to 40000 K; that is plenty for a "blackbody-ish" ramp.
 */
export function blackbodyChromaticity(kelvin: number): [number, number, number] {
  const t = Math.min(40000, Math.max(1000, kelvin)) / 100;
  let red: number;
  let green: number;
  let blue: number;
  if (t <= 66) {
    red = 255;
    green = 99.4708025861 * Math.log(t) - 161.1195681661;
    blue = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    red = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    green = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    blue = 255;
  }
  const r = clamp01(red / 255);
  const g = clamp01(green / 255);
  const b = clamp01(blue / 255);
  const peak = Math.max(r, g, b, 1e-9);
  return [r / peak, g / peak, b / peak];
}

/**
 * Build the shared color lookup table: DISK_LUT_SIZE rows of RGB, where row i
 * corresponds to an observed temperature of i / (DISK_LUT_SIZE - 1) times
 * DISK_LUT_MAX_TEMPERATURE in peak units. The table stores chromaticity only;
 * brightness is carried separately by the g^3-scaled intensity so the GPU can
 * apply exposure on top.
 */
export function buildDiskColorLut(): Float32Array {
  const lut = new Float32Array(DISK_LUT_SIZE * 3);
  for (let i = 0; i < DISK_LUT_SIZE; i++) {
    const tObserved = (i / (DISK_LUT_SIZE - 1)) * DISK_LUT_MAX_TEMPERATURE;
    const [r, g, b] = blackbodyChromaticity(tObserved * DISK_PEAK_KELVIN);
    lut[i * 3] = r;
    lut[i * 3 + 1] = g;
    lut[i * 3 + 2] = b;
  }
  return lut;
}

const SHARED_LUT = buildDiskColorLut();

/** Linearly interpolated chromaticity lookup for an observed temperature in peak units. */
export function sampleDiskColor(observedTemperature: number): [number, number, number] {
  const x = clamp01(observedTemperature / DISK_LUT_MAX_TEMPERATURE) * (DISK_LUT_SIZE - 1);
  const i0 = Math.floor(x);
  const i1 = Math.min(DISK_LUT_SIZE - 1, i0 + 1);
  const f = x - i0;
  const r0 = SHARED_LUT[i0 * 3] ?? 0;
  const g0 = SHARED_LUT[i0 * 3 + 1] ?? 0;
  const b0 = SHARED_LUT[i0 * 3 + 2] ?? 0;
  const r1 = SHARED_LUT[i1 * 3] ?? 0;
  const g1 = SHARED_LUT[i1 * 3 + 1] ?? 0;
  const b1 = SHARED_LUT[i1 * 3 + 2] ?? 0;
  return [r0 + (r1 - r0) * f, g0 + (g1 - g0) * f, b0 + (b1 - b0) * f];
}

export interface DiskSample {
  /** Redshift factor g for this ray-disk intersection. */
  g: number;
  /** Emitted temperature in peak units. */
  temperature: number;
  /** Observed temperature g * T in peak units; this indexes the color ramp. */
  observedTemperature: number;
  /** Chromaticity from the shared lookup table. */
  rgb: [number, number, number];
  /** Relative observed intensity, g^3 times the emitted T^4 surface brightness. */
  intensity: number;
}

/**
 * Full shading sample for a disk intersection at radius r hit by a photon with
 * azimuthal impact parameter photonLz (see diskRedshiftFactor). Returns null
 * outside the disk band.
 *
 * Intensity honesty note: specific intensity transforms as I_nu / nu^3 along a
 * ray, so the fully bolometric factor after integrating over observed
 * frequency is g^4. We deliberately use g^3 and shift the ramp color by one
 * factor of g through the observed temperature, matching the GPU shader so the
 * CPU reference and the hero render agree; this is the bolometric
 * approximation the SPEC asks to be stated.
 */
export function diskSample(r: number, photonLz: number, M: number): DiskSample | null {
  if (r < diskInnerRadius(M) || r > diskOuterRadius(M)) {
    return null;
  }
  const g = diskRedshiftFactor(r, photonLz, M);
  const temperature = diskTemperature(r, M);
  const observedTemperature = g * temperature;
  return {
    g,
    temperature,
    observedTemperature,
    rgb: sampleDiskColor(observedTemperature),
    intensity: g * g * g * Math.pow(temperature, 4),
  };
}
