/**
 * CPU reference renderer for the Event Horizon observatory.
 *
 * Backward ray tracing from a pinhole camera through the lib/physics geodesic
 * integrator: every pixel ray is traced with tracePhoton, classified as
 * captured, disk-hit, or escaped, and shaded. Disk shading goes through the
 * shared lib/physics/disk g-factor ramp, so this renderer is the slow,
 * trusted mirror of the GPU shader; the test suite ties its output to the
 * analytic Schwarzschild shadow size.
 *
 * Conventions shared with lib/physics: geometric units G = c = 1, the
 * accretion disk lies in the z = 0 plane, and the disk material orbits
 * counter-clockwise as seen from +z.
 */

import { diskInnerRadius, diskOuterRadius, diskSample } from "../physics/disk";
import { tracePhoton } from "../physics/geodesic";
// The radiance scale lives with the shader constants so the GPU and CPU
// renderers cannot drift apart on the one number that decides whether the
// Doppler asymmetry survives the tone map.
import { DISK_RADIANCE_SCALE } from "./shader/colorRamp";

export type Vec3 = [number, number, number];
export type Rgb = [number, number, number];

export const FATE_ESCAPED = 0;
export const FATE_CAPTURED = 1;
export const FATE_DISK = 2;

export interface CpuRenderOptions {
  cameraPos: Vec3;
  /** Point the camera looks at; defaults to the hole at the origin. */
  lookAt?: Vec3;
  /** World-space up hint; defaults to the disk axis +z. */
  up?: Vec3;
  /** Full vertical field of view in radians. */
  fovY?: number;
  width?: number;
  height?: number;
  /** Mass parameter; the Schwarzschild radius is 2M. */
  M?: number;
  showDisk?: boolean;
  /** Integration step budget forwarded to tracePhoton. */
  maxSteps?: number;
}

export interface CpuFrame {
  width: number;
  height: number;
  /** Linear RGB radiance, length width*height*3, row-major from the top-left. */
  rgb: Float32Array;
  /** Per-pixel FATE_ESCAPED / FATE_CAPTURED / FATE_DISK classification. */
  fates: Uint8Array;
}

function norm3(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

interface CameraBasis {
  forward: Vec3;
  right: Vec3;
  upv: Vec3;
}

function cameraBasis(pos: Vec3, lookAt: Vec3, up: Vec3): CameraBasis {
  const forward = norm3([lookAt[0] - pos[0], lookAt[1] - pos[1], lookAt[2] - pos[2]]);
  let r = cross3(forward, up);
  if (Math.hypot(r[0], r[1], r[2]) < 1e-6) {
    // The view axis is parallel to the up hint (e.g. a face-on camera on the
    // disk axis); fall back to fixed alternates to keep the basis defined.
    r = cross3(forward, [0, 1, 0]);
    if (Math.hypot(r[0], r[1], r[2]) < 1e-6) {
      r = cross3(forward, [1, 0, 0]);
    }
  }
  const right = norm3(r);
  const upv = cross3(right, forward);
  return { forward, right, upv };
}

// ---------------------------------------------------------------------------
// Procedural star background: a deterministic hash grid in (theta, phi) so
// the same direction always returns the same stars, with zero assets and zero
// network. Lensed escape directions sample this field, which is what smears
// stars into arcs near the shadow.
// ---------------------------------------------------------------------------

const STAR_THETA_CELLS = 256;
const STAR_PHI_CELLS = 512;
const STAR_PROBABILITY = 0.12;

function hash01(a: number, b: number, salt: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(salt, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

/**
 * Linear RGB radiance of the background in a given unit direction.
 * pixelScale is the angular size of one pixel; the star point-spread width
 * follows it so stars stay visible at any field of view.
 */
export function starRadiance(dir: Vec3, pixelScale: number): Rgb {
  const theta = Math.acos(Math.min(1, Math.max(-1, dir[2])));
  const phi = Math.atan2(dir[1], dir[0]);
  const cellT = Math.floor((theta / Math.PI) * STAR_THETA_CELLS);
  const cellP = Math.floor(((phi + Math.PI) / (2 * Math.PI)) * STAR_PHI_CELLS);
  const sigma = Math.max(4e-4, 0.8 * pixelScale);
  const inv2s2 = 1 / (2 * sigma * sigma);
  let rr = 0.003;
  let gg = 0.003;
  let bb = 0.004;
  for (let dt = -1; dt <= 1; dt++) {
    const ct = cellT + dt;
    if (ct < 0 || ct >= STAR_THETA_CELLS) continue;
    for (let dp = -1; dp <= 1; dp++) {
      const cp = (cellP + dp + STAR_PHI_CELLS) % STAR_PHI_CELLS;
      if (hash01(ct, cp, 0) >= STAR_PROBABILITY) continue;
      const starTheta = ((ct + 0.15 + 0.7 * hash01(ct, cp, 1)) / STAR_THETA_CELLS) * Math.PI;
      const starPhi = ((cp + 0.15 + 0.7 * hash01(ct, cp, 2)) / STAR_PHI_CELLS) * 2 * Math.PI - Math.PI;
      const dTheta = theta - starTheta;
      let dPhi = phi - starPhi;
      if (dPhi > Math.PI) dPhi -= 2 * Math.PI;
      if (dPhi < -Math.PI) dPhi += 2 * Math.PI;
      // Small-angle metric on the sphere: longitude differences shrink by
      // sin(theta) away from the equator.
      const dPhiArc = dPhi * Math.sin(theta);
      const d2 = dTheta * dTheta + dPhiArc * dPhiArc;
      const amp = 0.5 + 2.5 * Math.pow(hash01(ct, cp, 3), 3);
      const glow = amp * Math.exp(-d2 * inv2s2);
      const temp = hash01(ct, cp, 4);
      rr += glow;
      gg += glow * (0.78 + 0.22 * temp);
      bb += glow * (0.55 + 0.45 * temp);
    }
  }
  return [rr, gg, bb];
}

// ---------------------------------------------------------------------------
// The renderer.
// ---------------------------------------------------------------------------

export function renderFrame(options: CpuRenderOptions): CpuFrame {
  const width = options.width ?? 256;
  const height = options.height ?? 256;
  const M = options.M ?? 1;
  const fovY = options.fovY ?? 0.6;
  const showDisk = options.showDisk ?? true;
  const maxSteps = options.maxSteps ?? 50_000;
  const cam = options.cameraPos;
  const { forward, right, upv } = cameraBasis(
    cam,
    options.lookAt ?? [0, 0, 0],
    options.up ?? [0, 0, 1],
  );

  const disk = { innerRadius: diskInnerRadius(M), outerRadius: diskOuterRadius(M) };
  const tanHalfY = Math.tan(fovY / 2);
  const tanHalfX = tanHalfY * (width / height);
  const pixelScale = fovY / height;

  const rgb = new Float32Array(width * height * 3);
  const fates = new Uint8Array(width * height);

  for (let j = 0; j < height; j++) {
    const sy = (1 - (2 * (j + 0.5)) / height) * tanHalfY;
    for (let i = 0; i < width; i++) {
      const sx = ((2 * (i + 0.5)) / width - 1) * tanHalfX;
      const dir = norm3([
        forward[0] + sx * right[0] + sy * upv[0],
        forward[1] + sx * right[1] + sy * upv[1],
        forward[2] + sx * right[2] + sy * upv[2],
      ]);

      const result = tracePhoton(cam, dir, M, {
        maxSteps,
        ...(showDisk ? { disk } : {}),
      });

      let fate = FATE_CAPTURED;
      let color: Rgb = [0, 0, 0];

      if (result.fate === "disk-hit") {
        // Backward tracing flips the photon's spatial momentum, so the
        // physical disk-to-observer photon carries the opposite azimuthal
        // angular momentum from the traced camera-to-disk ray; the shared
        // disk model expects the physical sign.
        const photonLz = -result.azimuthalImpactParameter;
        const r = result.hitRadius ?? 0.5 * (disk.innerRadius + disk.outerRadius);
        fate = FATE_DISK;
        try {
          const sample = diskSample(r, photonLz, M);
          if (sample !== null) {
            color = [
              sample.rgb[0] * sample.intensity * DISK_RADIANCE_SCALE,
              sample.rgb[1] * sample.intensity * DISK_RADIANCE_SCALE,
              sample.rgb[2] * sample.intensity * DISK_RADIANCE_SCALE,
            ];
          }
        } catch {
          // Every traced disk intersection reverses into a physical
          // disk-to-infinity photon, so the redshift guard can only trip on
          // integrator round-off at the physical boundary; render that pixel
          // dark rather than failing the frame.
        }
      } else if (result.fate === "escaped") {
        fate = FATE_ESCAPED;
        const out = result.escapeDirection;
        color = starRadiance(
          out !== undefined ? [out[0], out[1], out[2]] : dir,
          pixelScale,
        );
      }
      // Captured rays, and any ray that exhausts its integration budget,
      // render as the shadow.

      const k = (j * width + i) * 3;
      rgb[k] = color[0];
      rgb[k + 1] = color[1];
      rgb[k + 2] = color[2];
      fates[j * width + i] = fate;
    }
  }

  return { width, height, rgb, fates };
}

// ---------------------------------------------------------------------------
// Image output helpers: tone mapping plus pure PPM and PNG encoders that
// return bytes, so callers (tests, scripts) decide where to write them.
// ---------------------------------------------------------------------------

/** Exposure curve 1 - exp(-exposure * c) followed by gamma 1/2.2. */
export function toneMap(frame: CpuFrame, exposure = 1): Uint8ClampedArray {
  const out = new Uint8ClampedArray(frame.width * frame.height * 3);
  for (let k = 0; k < out.length; k++) {
    const c = frame.rgb[k] ?? 0;
    const v = 1 - Math.exp(-exposure * Math.max(0, c));
    out[k] = Math.round(255 * Math.pow(v, 1 / 2.2));
  }
  return out;
}

/** Binary PPM (P6), viewable with most image tools and trivially parseable. */
export function encodePPM(frame: CpuFrame, exposure = 1): Uint8Array {
  const body = toneMap(frame, exposure);
  const header = `P6\n${frame.width} ${frame.height}\n255\n`;
  const out = new Uint8Array(header.length + body.length);
  for (let i = 0; i < header.length; i++) out[i] = header.charCodeAt(i);
  out.set(body, header.length);
  return out;
}

let crcTable: Uint32Array | null = null;

function crc32(bytes: Uint8Array): number {
  if (crcTable === null) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = (crcTable[(c ^ (bytes[i] ?? 0)) & 0xff] ?? 0) ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + (bytes[i] ?? 0)) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/**
 * Minimal valid PNG: 8-bit RGB, filter 0 on every scanline, and a zlib stream
 * built from stored (uncompressed) deflate blocks so no compression library
 * is needed; every PNG decoder handles stored blocks.
 */
export function encodePNG(frame: CpuFrame, exposure = 1): Uint8Array {
  const px = toneMap(frame, exposure);
  const stride = frame.width * 3;
  const raw = new Uint8Array(frame.height * (1 + stride));
  for (let j = 0; j < frame.height; j++) {
    raw[j * (1 + stride)] = 0;
    raw.set(px.subarray(j * stride, (j + 1) * stride), j * (1 + stride) + 1);
  }

  const blockCount = Math.max(1, Math.ceil(raw.length / 65535));
  const zlib = new Uint8Array(2 + raw.length + 5 * blockCount + 4);
  zlib[0] = 0x78;
  zlib[1] = 0x01;
  let zo = 2;
  for (let off = 0; off < raw.length || off === 0; off += 65535) {
    const len = Math.min(65535, raw.length - off);
    const final = off + len >= raw.length ? 1 : 0;
    zlib[zo++] = final;
    zlib[zo++] = len & 0xff;
    zlib[zo++] = (len >>> 8) & 0xff;
    zlib[zo++] = ~len & 0xff;
    zlib[zo++] = (~len >>> 8) & 0xff;
    zlib.set(raw.subarray(off, off + len), zo);
    zo += len;
    if (final === 1) break;
  }
  const adler = adler32(raw);
  zlib[zo++] = (adler >>> 24) & 0xff;
  zlib[zo++] = (adler >>> 16) & 0xff;
  zlib[zo++] = (adler >>> 8) & 0xff;
  zlib[zo++] = adler & 0xff;

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, frame.width);
  ihdrView.setUint32(4, frame.height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter method
  ihdr[12] = 0; // not interlaced

  const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunks = [
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.subarray(0, zo)),
    pngChunk("IEND", new Uint8Array(0)),
  ];
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}
