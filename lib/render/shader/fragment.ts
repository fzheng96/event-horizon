/**
 * The fragment shader: a backward null-geodesic ray tracer for a
 * Schwarzschild black hole, mirroring the CPU reference implementation in
 * lib/physics (geodesic.ts for the orbit integration, constants.ts for the
 * characteristic radii, disk.ts for the redshift factor and color ramp).
 *
 * The GLSL is assembled from a template so that the handful of constants
 * shared with the TypeScript side (loop bound, disk radii, ramp range) have a
 * single source of truth and cannot drift silently.
 */
import {
  DISK_INNER_R_OVER_M,
  DISK_OUTER_R_OVER_M,
  MAX_STEPS,
} from "./presets";
import {
  DISK_RADIANCE_SCALE,
  RAMP_G_MAX,
  RAMP_G_MIN,
  RAMP_HDR_SCALE,
} from "./colorRamp";

/**
 * Formats a number as a GLSL float literal. GLSL ES has no implicit
 * int-to-float conversion, so an injected "6" instead of "6.0" would be a
 * compile error; this helper makes that mistake impossible.
 */
function glslFloat(x: number): string {
  if (!Number.isFinite(x)) {
    throw new Error(`Cannot inject non-finite value ${x} into GLSL source.`);
  }
  const s = x.toString();
  return s.includes(".") || s.includes("e") || s.includes("E") ? s : `${s}.0`;
}

export function buildFragmentSource(): string {
  return `#version 300 es
/*
 * Backward ray tracer for null geodesics in the Schwarzschild geometry,
 * in geometric units G = c = 1. Each fragment shoots one ray from a pinhole
 * camera, integrates the photon orbit equation, and classifies the ray as
 * captured by the hole, absorbed by the thin accretion disk, or escaped to
 * the procedural starfield. This mirrors lib/physics/geodesic.ts; the one
 * deliberate divergence is the integration scheme: the CPU uses adaptive-step
 * RK4 near the hole, while the GPU uses fixed-step RK4 in the azimuthal angle
 * with early termination, which is branch-friendly and, because the step is
 * taken in angle rather than arc length, naturally spends its budget on the
 * strongly curved region near the photon sphere. The step-count tradeoff is
 * documented with the quality presets in presets.ts.
 */
precision highp float;
precision highp int;

out vec4 outColor;

// Framebuffer size in physical pixels.
uniform vec2 uResolution;
// Camera position and orthonormal view basis in units of M, computed each
// frame by camera.ts from the orbit parameters (azimuth, elevation, distance).
uniform vec3 uCamPos;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamForward;
// Vertical field of view in radians.
uniform float uFovY;
// Mass parameter. The SPEC fixes M = 1 and expresses scale through the
// camera distance; M is kept explicit so every formula below reads like the
// textbook version it implements.
uniform float uM;
// Disk toggle (1 on, 0 off) and integration quality.
uniform int uDiskEnabled;
uniform int uSteps;
uniform float uStepPhi;
// Exposure for the filmic tone map at the end of main().
uniform float uExposure;
// Lookup texture baked from the disk color ramp shared with lib/physics/disk.ts:
// x indexes the observed redshift factor g, y indexes the disk radius.
uniform sampler2D uDiskRamp;

// Constants injected from the TypeScript side; see presets.ts and colorRamp.ts.
const int MAX_STEPS = ${MAX_STEPS};
const float DISK_INNER = ${glslFloat(DISK_INNER_R_OVER_M)};
const float DISK_OUTER = ${glslFloat(DISK_OUTER_R_OVER_M)};
const float RAMP_G_MIN = ${glslFloat(RAMP_G_MIN)};
const float RAMP_G_MAX = ${glslFloat(RAMP_G_MAX)};
const float RAMP_HDR_SCALE = ${glslFloat(RAMP_HDR_SCALE)};
const float DISK_RADIANCE_SCALE = ${glslFloat(DISK_RADIANCE_SCALE)};

/*
 * ------------------------------------------------------------------
 * Deterministic hashing for the procedural background. Integer bit-mixing
 * (a finalizer in the murmur/lowbias style) is used instead of the common
 * fract(sin(...)) trick because trigonometric precision varies across GPUs
 * and the SPEC requires a deterministic, seedable starfield.
 * ------------------------------------------------------------------
 */
float hashCell(ivec3 cell) {
  // Conversions from negative int to uint are bit-pattern preserving in
  // GLSL ES 3.00, so negative cell indices hash fine.
  uint h = uint(cell.x) * 0x9E3779B1u ^ uint(cell.y) * 0x85EBCA77u ^ uint(cell.z) * 0xC2B2AE3Du;
  h ^= h >> 16;
  h *= 0x7FEB352Du;
  h ^= h >> 15;
  h *= 0x846CA68Bu;
  h ^= h >> 16;
  return float(h) * 2.3283064365386963e-10; // Exactly 1 / 2^32.
}

// Smooth value noise over a hashed integer lattice, used to give the galactic
// band its patchy structure.
float valueNoise(vec2 p, int seed) {
  vec2 cell = floor(p);
  vec2 frac = p - cell;
  vec2 s = frac * frac * (3.0 - 2.0 * frac);
  ivec2 c = ivec2(cell);
  float a = hashCell(ivec3(c, seed));
  float b = hashCell(ivec3(c + ivec2(1, 0), seed));
  float d = hashCell(ivec3(c + ivec2(0, 1), seed));
  float e = hashCell(ivec3(c + ivec2(1, 1), seed));
  return mix(mix(a, b, s.x), mix(d, e, s.x), s.y);
}

/*
 * ------------------------------------------------------------------
 * Procedural background: a starfield plus a faint galactic band, evaluated
 * from the asymptotic escape direction of the ray. Because the direction is
 * the output of the geodesic integration, stars near the shadow edge smear
 * into Einstein arcs with no extra code; that distortion is the point.
 * ------------------------------------------------------------------
 */
vec3 starfield(vec3 dir) {
  // Cube-face cell mapping: pick the dominant axis and hash cells in that
  // face's uv square. This avoids the polar pinching of a lat-long mapping;
  // the slight density seam along cube edges is accepted for a backdrop.
  vec3 a = abs(dir);
  int face;
  vec2 uv;
  if (a.x >= a.y && a.x >= a.z) {
    face = dir.x > 0.0 ? 0 : 1;
    uv = dir.zy / a.x;
  } else if (a.y >= a.z) {
    face = dir.y > 0.0 ? 2 : 3;
    uv = dir.xz / a.y;
  } else {
    face = dir.z > 0.0 ? 4 : 5;
    uv = dir.xy / a.z;
  }

  vec3 color = vec3(0.0);

  // Two cell scales: a sparse layer of bright stars and a denser layer of
  // faint ones. Each cell rolls for a star; the 3x3 neighborhood scan lets
  // stars near cell borders render whole instead of clipping.
  for (int layer = 0; layer < 2; ++layer) {
    float cells = layer == 0 ? 24.0 : 64.0;
    float density = layer == 0 ? 0.22 : 0.35;
    float sigma = layer == 0 ? 0.11 : 0.08;
    vec2 g = (uv * 0.5 + 0.5) * cells;
    ivec2 base = ivec2(floor(g));
    int seed = face * 2 + layer;
    for (int dy = -1; dy <= 1; ++dy) {
      for (int dx = -1; dx <= 1; ++dx) {
        ivec2 c = base + ivec2(dx, dy);
        float roll = hashCell(ivec3(c, seed));
        if (roll > density) {
          continue;
        }
        vec2 starPos = vec2(c) + vec2(
          hashCell(ivec3(c, seed + 16)),
          hashCell(ivec3(c, seed + 32))
        );
        float dist = length(g - starPos);
        // A few stars are much brighter than the rest, following a steep
        // power law so the field reads as depth rather than noise.
        float magnitudeRoll = hashCell(ivec3(c, seed + 48));
        float brightness = 0.25 + 2.6 * pow(magnitudeRoll, 12.0);
        if (layer == 1) {
          brightness *= 0.4;
        }
        // Star temperature tint, from amber to blue-white.
        float tintRoll = hashCell(ivec3(c, seed + 64));
        vec3 tint = mix(vec3(1.0, 0.82, 0.62), vec3(0.72, 0.82, 1.0), tintRoll);
        color += tint * brightness * exp(-(dist * dist) / (2.0 * sigma * sigma));
      }
    }
  }

  // A faint galactic band: a great circle of glow around a tilted axis,
  // modulated by value noise so it reads as patchy dust and unresolved stars.
  // The three vectors form a precomputed orthonormal frame for the band.
  const vec3 bandNormal = vec3(0.1801, 0.9705, 0.1601);
  const vec3 bandU = vec3(0.9833, -0.1825, 0.0);
  const vec3 bandV = vec3(0.0292, 0.1574, -0.9872);
  float heightAboveBand = dot(dir, bandNormal);
  float glow = exp(-(heightAboveBand * heightAboveBand) / 0.018);
  vec2 bandCoord = vec2(dot(dir, bandU), dot(dir, bandV)) * 6.0;
  float patchiness = valueNoise(bandCoord, 77);
  color += vec3(0.85, 0.78, 0.70) * 0.06 * glow * (0.35 + 0.65 * patchiness);

  return color;
}

/*
 * ------------------------------------------------------------------
 * Disk shading, mirroring lib/physics/disk.ts.
 * ------------------------------------------------------------------
 */
vec3 shadeDisk(float rHit, float lambda, float rCam) {
  // Observed redshift factor for an emitter on a circular geodesic orbit,
  // following Luminet (1979): g = sqrt(1 - 3M/r) / (1 - Omega * lambda),
  // where Omega = sqrt(M / r^3) is the Keplerian angular velocity and
  // lambda = L_z / E is the photon's conserved azimuthal angular momentum
  // per unit energy about the disk axis. The sqrt(1 - 3M/r) factor combines
  // the gravitational redshift with the transverse Doppler effect of the
  // orbital motion; the denominator is the line-of-sight Doppler term that
  // brightens the approaching side and dims the receding side.
  float gGrav = sqrt(max(1.0 - 3.0 * uM / rHit, 0.0));
  float omega = sqrt(uM / (rHit * rHit * rHit));
  float denom = 1.0 - omega * lambda;
  // A static camera at finite radius sits inside the potential well and sees
  // everything slightly blueshifted relative to an observer at infinity, so
  // the observed g picks up a 1 / sqrt(1 - 2M/rCam) factor. It is a 1.7%
  // correction at the default 30M distance but matters in photon-ring zoom.
  float camWell = sqrt(max(1.0 - 2.0 * uM / rCam, 0.0));
  // The denominator E - Omega * L_z is positive for any physical photon, so
  // the clamps below only guard numerical round-off, never real physics.
  float g = gGrav / max(camWell * max(denom, 1e-3), 1e-3);
  g = clamp(g, 0.05, 2.5);

  // Sample the shared g-by-radius color ramp baked into the lookup texture.
  float gN = clamp((g - RAMP_G_MIN) / (RAMP_G_MAX - RAMP_G_MIN), 0.0, 1.0);
  float rN = clamp((rHit - DISK_INNER * uM) / ((DISK_OUTER - DISK_INNER) * uM), 0.0, 1.0);
  vec3 emitted = texture(uDiskRamp, vec2(gN, rN)).rgb * RAMP_HDR_SCALE;

  // Relativistic beaming: specific intensity transforms as I_nu = g^3 I_nu,em
  // because I_nu / nu^3 is Lorentz invariant. Applying g^3 to the whole RGB
  // triple treats the ramp color as if it were measured at one fixed observed
  // frequency; an honest bolometric treatment would integrate the shifted
  // spectrum (giving g^4 for total flux), so this is an approximation chosen
  // to keep the shared ramp table the single color authority. The trailing
  // radiance scale keeps the tone map from clipping the Doppler contrast and
  // is shared with the CPU reference renderer.
  return emitted * (g * g * g) * DISK_RADIANCE_SCALE;
}

/*
 * ------------------------------------------------------------------
 * Geodesic integration, mirroring lib/physics/geodesic.ts.
 * ------------------------------------------------------------------
 */

// Right-hand side of the photon orbit equation in u = 1/r:
// d2u/dphi2 + u = 3 M u^2, the standard null-geodesic equation in the
// Schwarzschild equatorial plane (the 3Mu^2 term is the GR correction that
// vanishes in Newtonian light propagation).
float geodesicRhs(float uk) {
  return 3.0 * uM * uk * uk - uk;
}

vec3 traceGeodesic(float rCam, vec3 e1, vec3 e2, float dRad, float dTan, vec3 rayDir) {
  // Spherical symmetry confines the photon to the plane spanned by the
  // camera's radius vector e1 and the in-plane tangential direction e2, so a
  // 3D ray reduces to the 2D orbit equation plus a rotation back into world
  // space; this is the same reduction the CPU tracer uses.

  // The ray direction is interpreted in the local orthonormal frame of a
  // static observer at the camera, exactly as the CPU reference does: the
  // metric factor sqrt(1 - 2M/r) relates that frame's radial leg to the
  // coordinate radius, which is what makes the launch reproduce the exact
  // impact parameter b = r sin(psi) / sqrt(1 - 2M/r) at any camera distance
  // instead of only in the far-camera limit.
  float staticFrame = sqrt(max(1.0 - 2.0 * uM / rCam, 1e-6));

  // Conserved azimuthal angular momentum per unit energy (lambda = L_z / E)
  // of the physical photon traveling scene-to-camera, evaluated once here
  // because it is a constant of motion. The backward-traced ray direction is
  // the reverse of the photon's momentum, hence the leading minus sign; the
  // flat-space cross product gives r sin(psi) times the plane normal, so the
  // static-frame factor converts it to the conserved b.
  float lambda = -cross(uCamPos, rayDir).y / staticFrame;

  float u = 1.0 / rCam;
  // Initial slope from the ray direction split into radial and tangential
  // parts in the static frame: du/dphi = -u * dRad * sqrt(1 - 2M/r) / dTan,
  // which makes the first integral of the orbit equation reproduce the exact
  // b above (substitute and simplify; the CPU integrator does the same).
  float v = -u * dRad * staticFrame / dTan;
  float phi = 0.0;
  // Height of the photon above the disk plane is r * f(phi) with
  // f(phi) = cos(phi) * e1.y + sin(phi) * e2.y; since r > 0, a sign change of
  // f alone marks an equatorial crossing, with no division needed.
  float f = e1.y;

  float uHorizon = 1.0 / (2.0 * uM);
  // Escape radius: beyond max(1.5 r_camera, 60M) the residual bending is
  // negligible and the current tangent is a faithful asymptotic direction.
  float uEscape = 1.0 / max(1.5 * rCam, 60.0 * uM);
  float h = uStepPhi;

  for (int i = 0; i < MAX_STEPS; ++i) {
    if (i >= uSteps) {
      break;
    }
    float prevU = u;
    float prevV = v;
    float prevPhi = phi;
    float prevF = f;

    // One classical RK4 step on the system (u' = v, v' = 3Mu^2 - u), the
    // same tableau as the CPU integrator but with a fixed step in phi.
    float k1u = v;
    float k1v = geodesicRhs(u);
    float u2 = u + 0.5 * h * k1u;
    float v2 = v + 0.5 * h * k1v;
    float k2u = v2;
    float k2v = geodesicRhs(u2);
    float u3 = u + 0.5 * h * k2u;
    float v3 = v + 0.5 * h * k2v;
    float k3u = v3;
    float k3v = geodesicRhs(u3);
    float u4 = u + h * k3u;
    float v4 = v + h * k3v;
    float k4u = v4;
    float k4v = geodesicRhs(u4);
    u += h * (k1u + 2.0 * k2u + 2.0 * k3u + k4u) / 6.0;
    v += h * (k1v + 2.0 * k2v + 2.0 * k3v + k4v) / 6.0;
    phi += h;
    f = cos(phi) * e1.y + sin(phi) * e2.y;

    // Numerical blowup deep inside the horizon can produce NaN; render it as
    // captured rather than letting NaN poison the tone map.
    if (isnan(u)) {
      return vec3(0.0);
    }

    if (u <= uEscape) {
      // Escaped. Reconstruct the world-space tangent of the orbit,
      // d/dphi [ r (cos(phi) e1 + sin(phi) e2) ], and hand it to the
      // starfield as the asymptotic direction. If the step overshot to a
      // tiny or negative u the previous state is used; it was still outside
      // the escape radius and points the same way to first order.
      float ue = u;
      float ve = v;
      float pe = phi;
      if (ue < 1e-7) {
        ue = prevU;
        ve = prevV;
        pe = prevPhi;
      }
      vec3 radial = cos(pe) * e1 + sin(pe) * e2;
      vec3 tangential = -sin(pe) * e1 + cos(pe) * e2;
      float drdphi = -ve / (ue * ue);
      vec3 outDir = normalize(drdphi * radial + (1.0 / ue) * tangential);
      return starfield(outDir);
    }

    // Disk test before the capture test: a photon can cross the disk plane
    // and plunge within the same step, and the crossing happened first along
    // the path. The crossing radius comes from linear interpolation of u over
    // the step, which is accurate at these step sizes because u varies slowly
    // within one step by construction.
    if (uDiskEnabled == 1 && prevF * f < 0.0) {
      float t = prevF / (prevF - f);
      float uHit = mix(prevU, u, t);
      float rHit = 1.0 / uHit;
      if (rHit >= DISK_INNER * uM && rHit <= DISK_OUTER * uM) {
        return shadeDisk(rHit, lambda, rCam);
      }
    }

    // Captured: inside the horizon nothing returns, so the fragment is black.
    if (u >= uHorizon) {
      return vec3(0.0);
    }
  }

  // Step budget exhausted without a verdict. Only rays straddling the
  // critical impact parameter b_crit = 3 sqrt(3) M wind this long, and they
  // sit within a hair of the shadow edge, so painting them black slightly
  // thickens the shadow rather than producing a visible artifact; the quality
  // presets size this annulus (see presets.ts).
  return vec3(0.0);
}

void main() {
  // Pinhole camera: map the fragment to a normalized image-plane coordinate
  // and build the ray direction from the orthonormal basis uniforms.
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  float aspect = uResolution.x / uResolution.y;
  float tanHalf = tan(0.5 * uFovY);
  vec3 dir = normalize(
    uCamForward + tanHalf * (ndc.x * aspect * uCamRight + ndc.y * uCamUp)
  );

  float rCam = length(uCamPos);
  vec3 e1 = uCamPos / rCam;
  float dRad = dot(dir, e1);
  vec3 offRadial = dir - dRad * e1;
  float dTan = length(offRadial);

  vec3 hdr;
  if (dTan < 1e-5) {
    // Degenerate purely radial ray: the orbit plane is undefined, but the
    // physics is trivial. Inward means impact parameter b = 0, far below
    // b_crit, so the photon is captured; outward escapes along itself.
    hdr = dRad < 0.0 ? vec3(0.0) : starfield(dir);
  } else {
    hdr = traceGeodesic(rCam, e1, offRadial / dTan, dRad, dTan, dir);
  }

  // Filmic exposure followed by gamma encoding for display.
  vec3 mapped = vec3(1.0) - exp(-uExposure * hdr);
  outColor = vec4(pow(mapped, vec3(1.0 / 2.2)), 1.0);
}
`;
}

/** The assembled fragment source; building it is pure, so a shared constant is provided too. */
export const FRAGMENT_SOURCE = buildFragmentSource();
