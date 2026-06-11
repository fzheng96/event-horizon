/**
 * Null and timelike geodesic integration in the Schwarzschild geometry,
 * geometric units G = c = 1.
 *
 * Spherical symmetry confines every geodesic to the plane spanned by the
 * initial position and velocity, so 3D rays are reduced to the planar orbit
 * equations in u = 1/r (Misner, Thorne & Wheeler, "Gravitation", ch. 25):
 *
 *   photons:           d2u/dphi2 + u = 3 M u^2
 *   massive particles: d2u/dphi2 + u = M / L^2 + 3 M u^2
 *
 * and the planar solution is rotated back into 3D. Integration is classical
 * RK4 with a step size that shrinks near the hole, where the right-hand side
 * stiffens.
 *
 * Conventions shared with the rest of the app: the accretion disk lies in the
 * global z = 0 plane and rotates counterclockwise when viewed from +z, i.e.
 * its angular momentum points along +z.
 */

export type Vec3 = readonly [number, number, number];

export type PhotonFate = "escaped" | "captured" | "disk-hit";

export interface DiskGeometry {
  innerRadius: number;
  outerRadius: number;
}

export interface TracePhotonOptions {
  /** Maximum RK4 steps before the ray is classified as captured. */
  maxSteps?: number;
  /**
   * Maximum total swept angle phi. Rays that exhaust this budget are
   * classified as captured, which is the correct rendering choice because
   * only rays asymptotic to the photon sphere wind that long.
   */
  maxPhi?: number;
  /** Radius beyond which an outward-moving ray counts as escaped. */
  escapeRadius?: number;
  /** Base phi step; it is divided by 1 + 64 (M u)^2 near the hole. */
  baseStepPhi?: number;
  /** Equatorial disk to test for crossings, if any. */
  disk?: DiskGeometry;
  recordPath?: boolean;
  /** Record every n-th integration point when recordPath is set. */
  pathStride?: number;
}

export interface PhotonTraceResult {
  fate: PhotonFate;
  /** Impact parameter b = L/E inferred from the launch conditions. */
  impactParameter: number;
  /**
   * Signed z-component of the photon's angular momentum per unit energy,
   * L_z / E. This is the quantity the disk redshift factor needs: positive
   * values co-rotate with the disk.
   */
  azimuthalImpactParameter: number;
  /** Total bending angle, present only for escaped rays. */
  deflection?: number;
  /** Unit direction of the outgoing ray, present only for escaped rays. */
  escapeDirection?: Vec3;
  /** Equatorial-plane intersection point, present only for disk hits. */
  hitPoint?: Vec3;
  hitRadius?: number;
  path?: Vec3[];
  totalPhi: number;
  stepsTaken: number;
  /**
   * Largest relative drift of the reconstructed impact parameter along the
   * trajectory. The first integral (du/dphi)^2 + u^2 - 2Mu^3 = 1/b^2 is exact
   * for the continuous equation, so this measures pure integrator error.
   */
  maxImpactParameterDrift: number;
}

export type OrbitFate = "orbiting" | "plunged" | "escaped";

export interface OrbitPoint {
  phi: number;
  r: number;
  /** Proper time along the orbit, integrated via dtau/dphi = r^2 / L. */
  tau: number;
}

export interface OrbitOptions {
  /** Base phi step; it is divided by 1 + 64 (M u)^2 near the hole. */
  dphi?: number;
  /** Radius beyond which the particle counts as escaped. */
  escapeRadius?: number;
  /** Record every n-th integration point. */
  sampleStride?: number;
}

export interface OrbitResult {
  points: OrbitPoint[];
  /** Conserved energy per unit rest mass, fixed by the tangential launch. */
  E: number;
  /** Conserved angular momentum per unit rest mass, L = r0^2 * |vPhi0|. */
  L: number;
  fate: OrbitFate;
  totalPhi: number;
  /**
   * Largest relative drift of the energy reconstructed from the first
   * integral of the orbit equation. L itself is conserved identically by the
   * planar reduction, so this is the conservation statement with teeth.
   */
  maxEnergyDrift: number;
}

const TWO_PI = 2 * Math.PI;

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function length(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

/** Step-size shrink factor near the hole; equals 1 in the weak field. */
function stepScale(M: number, u: number): number {
  const x = M * u;
  return 1 + 64 * x * x;
}

/** Cubic Hermite interpolation on [0, 1] with endpoint slopes already scaled by the step. */
function hermite(u0: number, m0: number, u1: number, m1: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * u0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * u1 + (t3 - t2) * m1;
}

/** Vertex abscissa of the parabola through three (not necessarily equispaced) points. */
function parabolaVertex(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): number {
  const d1 = (y2 - y1) / (x2 - x1);
  const d2 = (y3 - y2) / (x3 - x2);
  const curvature = (d2 - d1) / (x3 - x1);
  if (curvature === 0) {
    return x2;
  }
  return (x1 + x2) / 2 - d1 / (2 * curvature);
}

/**
 * Build launch conditions for a photon coming in from far away with an exact
 * impact parameter b. The ray starts on the -x side travelling along +x,
 * offset along +y, in the z = 0 plane.
 *
 * The offset uses the static-observer relation b = h / sqrt(1 - 2M/r0), which
 * is exact for this geometry because the launch point satisfies x^2 + h^2 = r0^2.
 */
export function aimPhotonFromInfinity(
  b: number,
  M: number,
  startRadius: number = 1e6 * M,
): { origin: Vec3; direction: Vec3 } {
  if (!(M > 0) || !(b >= 0) || !(startRadius > 2 * M)) {
    throw new RangeError("aimPhotonFromInfinity requires M > 0, b >= 0 and a start radius outside the horizon.");
  }
  const h = b * Math.sqrt(1 - (2 * M) / startRadius);
  if (h >= startRadius) {
    throw new RangeError("aimPhotonFromInfinity requires the impact parameter to be smaller than the start radius.");
  }
  const x = -Math.sqrt(startRadius * startRadius - h * h);
  return { origin: [x, h, 0], direction: [1, 0, 0] };
}

/**
 * Trace a photon through the Schwarzschild geometry.
 *
 * The direction is interpreted in the local orthonormal frame of a static
 * observer at the origin point; far from the hole this coincides with the
 * naive Euclidean direction. The impact parameter then follows the standard
 * relation b = r sin(psi) / sqrt(1 - 2M/r) with psi the angle to the radial
 * direction.
 */
export function tracePhoton(
  origin: Vec3,
  direction: Vec3,
  M: number,
  opts: TracePhotonOptions = {},
): PhotonTraceResult {
  if (!(M > 0)) {
    throw new RangeError("tracePhoton requires M > 0.");
  }
  const r0 = length(origin);
  if (!(r0 > 0)) {
    throw new RangeError("tracePhoton requires a nonzero origin; the coordinate chart breaks down at r = 0.");
  }
  const dLen = length(direction);
  if (!(dLen > 0)) {
    throw new RangeError("tracePhoton requires a nonzero direction.");
  }
  const d: Vec3 = [direction[0] / dLen, direction[1] / dLen, direction[2] / dLen];
  const recordPath = opts.recordPath ?? false;
  const pathStride = Math.max(1, Math.floor(opts.pathStride ?? 4));

  if (r0 <= 2 * M) {
    // Starting at or inside the horizon: nothing launched here reaches infinity.
    return {
      fate: "captured",
      impactParameter: 0,
      azimuthalImpactParameter: 0,
      totalPhi: 0,
      stepsTaken: 0,
      maxImpactParameterDrift: 0,
      ...(recordPath ? { path: [origin] } : {}),
    };
  }

  const e1: Vec3 = [origin[0] / r0, origin[1] / r0, origin[2] / r0];
  const cosPsi = dot(d, e1);
  const perp: Vec3 = [d[0] - cosPsi * e1[0], d[1] - cosPsi * e1[1], d[2] - cosPsi * e1[2]];
  const sinPsi = length(perp);

  if (sinPsi < 1e-12) {
    // Purely radial ray: phi never advances, so the planar chart is unusable,
    // but the outcome is known exactly. Inward radial photons always reach the
    // horizon; outward ones always escape with zero deflection.
    const escaped = cosPsi > 0;
    return {
      fate: escaped ? "escaped" : "captured",
      impactParameter: 0,
      azimuthalImpactParameter: 0,
      ...(escaped ? { deflection: 0, escapeDirection: d } : {}),
      totalPhi: 0,
      stepsTaken: 0,
      maxImpactParameterDrift: 0,
      ...(recordPath ? { path: [origin] } : {}),
    };
  }

  const e2: Vec3 = [perp[0] / sinPsi, perp[1] / sinPsi, perp[2] / sinPsi];
  const b = (r0 * sinPsi) / Math.sqrt(1 - (2 * M) / r0);
  // L_z / E = b times the z-component of the orbital-plane normal e1 x e2.
  const planeNormalZ = e1[0] * e2[1] - e1[1] * e2[0];
  const lz = b * planeNormalZ;

  const uHorizon = 1 / (2 * M);
  const escapeRadius = opts.escapeRadius ?? Math.max(1000 * M, 2 * r0);
  const uEscape = 1 / escapeRadius;
  const hBase = opts.baseStepPhi ?? 1 / 128;
  const maxSteps = opts.maxSteps ?? 50_000;
  const maxPhi = opts.maxPhi ?? 20 * Math.PI;
  const invB2 = 1 / (b * b);

  let u = 1 / r0;
  // The first integral (du/dphi)^2 = 1/b^2 - u^2 + 2Mu^3 fixes the slope
  // magnitude; the sign is opposite to the radial motion since u = 1/r.
  const f0 = Math.max(0, invB2 - u * u + 2 * M * u * u * u);
  let w = -Math.sign(cosPsi) * Math.sqrt(f0);
  let phi = 0;
  const beta0 = Math.atan2(u, -w);

  const disk = opts.disk;
  const planeTiltZ = Math.hypot(e1[2], e2[2]);
  const diskInOrbitPlane = planeTiltZ < 1e-12;
  // The path's z-coordinate is proportional to sin(phi + delta), so plane
  // crossings sit at phi = k * pi - delta and can be enumerated analytically.
  const crossDelta = diskInOrbitPlane ? 0 : Math.atan2(e1[2], e2[2]);
  let nextCrossK = Math.floor((crossDelta + 1e-9) / Math.PI) + 1;

  const path: Vec3[] | undefined = recordPath ? [origin] : undefined;
  const pointAt = (phiHere: number, uHere: number): Vec3 => {
    const r = 1 / uHere;
    const c = Math.cos(phiHere);
    const s = Math.sin(phiHere);
    return [r * (c * e1[0] + s * e2[0]), r * (c * e1[1] + s * e2[1]), r * (c * e1[2] + s * e2[2])];
  };

  const accel = (uu: number): number => 3 * M * uu * uu - uu;

  let fate: PhotonFate = "captured";
  let deflection: number | undefined;
  let escapeDirection: Vec3 | undefined;
  let hitPoint: Vec3 | undefined;
  let hitRadius: number | undefined;
  let maxDrift = 0;
  let steps = 0;

  while (steps < maxSteps && phi < maxPhi) {
    const h = hBase / stepScale(M, u);
    const k1u = w;
    const k1w = accel(u);
    const k2u = w + 0.5 * h * k1w;
    const k2w = accel(u + 0.5 * h * k1u);
    const k3u = w + 0.5 * h * k2w;
    const k3w = accel(u + 0.5 * h * k2u);
    const k4u = w + h * k3w;
    const k4w = accel(u + h * k3u);
    const uNew = u + (h / 6) * (k1u + 2 * k2u + 2 * k3u + k4u);
    const wNew = w + (h / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);
    const phiNew = phi + h;
    steps++;

    const firstIntegral = wNew * wNew + uNew * uNew - 2 * M * uNew * uNew * uNew;
    if (firstIntegral > 0) {
      const drift = Math.abs(1 / Math.sqrt(firstIntegral) - b) / b;
      if (drift > maxDrift) {
        maxDrift = drift;
      }
    }

    if (disk) {
      if (diskInOrbitPlane) {
        // Degenerate case: the ray travels inside the disk plane itself, so a
        // hit is a radial-interval crossing rather than a plane crossing.
        const rOld = 1 / u;
        const rNew = 1 / uNew;
        const inside = rNew >= disk.innerRadius && rNew <= disk.outerRadius;
        const crossedInner = (rOld - disk.innerRadius) * (rNew - disk.innerRadius) < 0;
        const crossedOuter = (rOld - disk.outerRadius) * (rNew - disk.outerRadius) < 0;
        if (inside || crossedInner || crossedOuter) {
          fate = "disk-hit";
          hitRadius = Math.min(disk.outerRadius, Math.max(disk.innerRadius, rNew));
          hitPoint = pointAt(phiNew, 1 / hitRadius);
          phi = phiNew;
          break;
        }
      } else {
        let crossing = nextCrossK * Math.PI - crossDelta;
        let hit = false;
        while (crossing <= phiNew + 1e-15) {
          if (crossing >= phi) {
            const t = (crossing - phi) / h;
            const uCross = hermite(u, w * h, uNew, wNew * h, t);
            if (uCross > 0) {
              const rCross = 1 / uCross;
              if (rCross >= disk.innerRadius && rCross <= disk.outerRadius) {
                fate = "disk-hit";
                hitRadius = rCross;
                hitPoint = pointAt(crossing, uCross);
                phi = crossing;
                hit = true;
                break;
              }
            }
          }
          nextCrossK++;
          crossing = nextCrossK * Math.PI - crossDelta;
        }
        if (hit) {
          break;
        }
      }
    }

    if (uNew >= uHorizon) {
      fate = "captured";
      u = uNew;
      w = wNew;
      phi = phiNew;
      break;
    }

    if (wNew < 0 && uNew <= uEscape) {
      fate = "escaped";
      const betaEnd = Math.atan2(uNew, -wNew);
      deflection = phiNew + betaEnd - beta0;
      const thetaOut = phiNew + betaEnd;
      const c = Math.cos(thetaOut);
      const s = Math.sin(thetaOut);
      escapeDirection = [c * e1[0] + s * e2[0], c * e1[1] + s * e2[1], c * e1[2] + s * e2[2]];
      u = uNew;
      w = wNew;
      phi = phiNew;
      break;
    }

    u = uNew;
    w = wNew;
    phi = phiNew;
    if (path && steps % pathStride === 0) {
      path.push(pointAt(phi, u));
    }
  }

  if (path) {
    path.push(hitPoint ?? pointAt(phi, u));
  }

  return {
    fate,
    impactParameter: b,
    azimuthalImpactParameter: lz,
    ...(deflection !== undefined ? { deflection } : {}),
    ...(escapeDirection !== undefined ? { escapeDirection } : {}),
    ...(hitPoint !== undefined ? { hitPoint } : {}),
    ...(hitRadius !== undefined ? { hitRadius } : {}),
    ...(path ? { path } : {}),
    totalPhi: phi,
    stepsTaken: steps,
    maxImpactParameterDrift: maxDrift,
  };
}

/**
 * Conserved quantities and angular velocities of a circular timelike orbit at
 * radius r. Circular orbits exist only for r > 3M; they are unstable between
 * 3M and the ISCO at 6M and stable beyond it.
 */
export function circularOrbit(
  r: number,
  M: number,
): { E: number; L: number; properAngularVelocity: number; omega: number } {
  if (!(M > 0) || !(r > 3 * M)) {
    throw new RangeError("circularOrbit requires M > 0 and r > 3M; no circular timelike orbits exist at or inside the photon sphere.");
  }
  const L = r * Math.sqrt(M / (r - 3 * M));
  const E = (1 - (2 * M) / r) / Math.sqrt(1 - (3 * M) / r);
  return {
    E,
    L,
    properAngularVelocity: L / (r * r),
    // The coordinate angular velocity dphi/dt keeps the Keplerian form exactly
    // in Schwarzschild coordinates.
    omega: Math.sqrt(M / (r * r * r)),
  };
}

/**
 * Integrate a timelike orbit launched tangentially: the particle starts at
 * radius r0 with proper angular velocity vPhi0 = dphi/dtau and dr/dtau = 0,
 * so L = r0^2 * |vPhi0| and E follows from the four-velocity normalization.
 * The sense of rotation is not represented in the planar chart; the orbit is
 * mirror-symmetric under vPhi0 -> -vPhi0.
 */
export function integrateOrbit(
  r0: number,
  vPhi0: number,
  M: number,
  steps: number,
  opts: OrbitOptions = {},
): OrbitResult {
  if (!(M > 0)) {
    throw new RangeError("integrateOrbit requires M > 0.");
  }
  if (!(r0 > 2 * M)) {
    throw new RangeError("integrateOrbit requires a launch radius outside the horizon.");
  }
  if (!(steps >= 1)) {
    throw new RangeError("integrateOrbit requires at least one step.");
  }
  if (!(Math.abs(vPhi0) > 0)) {
    throw new RangeError("integrateOrbit requires a nonzero tangential velocity because the u(phi) chart degenerates for purely radial motion.");
  }

  const L = r0 * r0 * Math.abs(vPhi0);
  const E = Math.sqrt((1 - (2 * M) / r0) * (1 + (L * L) / (r0 * r0)));
  const dphi = opts.dphi ?? TWO_PI / 2048;
  const escapeRadius = opts.escapeRadius ?? 50 * r0;
  const sampleStride = Math.max(1, Math.floor(opts.sampleStride ?? 1));
  const uHorizon = 1 / (2 * M);
  const uEscape = 1 / escapeRadius;
  const invL2 = 1 / (L * L);

  const accel = (uu: number): number => M * invL2 + 3 * M * uu * uu - uu;
  const tauRate = (uu: number): number => 1 / (L * uu * uu);

  let u = 1 / r0;
  let w = 0;
  let tau = 0;
  let phi = 0;
  let fate: OrbitFate = "orbiting";
  let maxEnergyDrift = 0;
  const points: OrbitPoint[] = [{ phi: 0, r: r0, tau: 0 }];

  for (let i = 0; i < steps; i++) {
    const h = dphi / stepScale(M, u);
    const k1u = w;
    const k1w = accel(u);
    const k1t = tauRate(u);
    const u2 = u + 0.5 * h * k1u;
    const k2u = w + 0.5 * h * k1w;
    const k2w = accel(u2);
    const k2t = tauRate(u2);
    const u3 = u + 0.5 * h * k2u;
    const k3u = w + 0.5 * h * k2w;
    const k3w = accel(u3);
    const k3t = tauRate(u3);
    const u4 = u + h * k3u;
    const k4u = w + h * k3w;
    const k4w = accel(u4);
    const k4t = tauRate(u4);
    u = u + (h / 6) * (k1u + 2 * k2u + 2 * k3u + k4u);
    w = w + (h / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);
    tau = tau + (h / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
    phi = phi + h;

    // First integral of the massive orbit equation: w^2 + u^2 - 2Mu/L^2 - 2Mu^3
    // is conserved and equals (E^2 - 1)/L^2, which lets E be reconstructed and
    // its numerical drift monitored along the way.
    const C = w * w + u * u - 2 * M * u * invL2 - 2 * M * u * u * u;
    const eSquared = 1 + L * L * C;
    if (eSquared > 0) {
      const drift = Math.abs(Math.sqrt(eSquared) - E) / E;
      if (drift > maxEnergyDrift) {
        maxEnergyDrift = drift;
      }
    }

    if (u >= uHorizon) {
      fate = "plunged";
      points.push({ phi, r: 1 / u, tau });
      break;
    }
    if (u <= uEscape) {
      fate = "escaped";
      points.push({ phi, r: 1 / u, tau });
      break;
    }
    if ((i + 1) % sampleStride === 0) {
      points.push({ phi, r: 1 / u, tau });
    }
  }

  if (fate === "orbiting") {
    const last = points[points.length - 1];
    if (!last || last.phi !== phi) {
      points.push({ phi, r: 1 / u, tau });
    }
  }

  return { points, E, L, fate, totalPhi: phi, maxEnergyDrift };
}

export interface PrecessionMeasurementOptions {
  /** Number of full radial cycles to integrate over. More cycles average out the perihelion-detection error. */
  orbits?: number;
  /** Base phi step for the underlying integration. */
  dphi?: number;
}

/**
 * Numerically measure the perihelion advance per orbit for a bound orbit with
 * Keplerian elements (a, e), defined through the turning points
 * r_peri = a(1 - e) and r_apo = a(1 + e).
 *
 * The conserved L follows from requiring du/dphi = 0 at both turning points of
 * the radial first integral, the particle is launched tangentially at
 * perihelion (so phi = 0 is itself an exact perihelion), and subsequent
 * perihelia are located as interpolated maxima of u(phi). The same code path
 * serves both the strong-field test orbits and Mercury.
 */
export function measurePerihelionPrecession(
  a: number,
  e: number,
  M: number,
  opts: PrecessionMeasurementOptions = {},
): number {
  if (!(M > 0) || !(a > 0) || !(e > 0) || !(e < 1)) {
    throw new RangeError("measurePerihelionPrecession requires M > 0, a > 0 and 0 < e < 1.");
  }
  const p = a * (1 - e * e);
  const uPeri = (1 + e) / p;
  const uApo = (1 - e) / p;
  // Eliminating (E^2 - 1)/L^2 between the two turning-point conditions of the
  // radial first integral gives 1/L^2 in closed form.
  const invL2 = (uPeri + uApo - 2 * M * (uPeri * uPeri + uPeri * uApo + uApo * uApo)) / (2 * M);
  if (!(invL2 > 0)) {
    throw new RangeError("No bound orbit exists for these elements: the turning-point conditions give a non-positive 1/L^2.");
  }
  const L = 1 / Math.sqrt(invL2);
  const rPeri = 1 / uPeri;
  const orbits = Math.max(1, Math.floor(opts.orbits ?? 6));
  const dphi = opts.dphi ?? TWO_PI / 4096;
  const expectedAdvance = (6 * Math.PI * M) / p;
  const totalPhi = orbits * (TWO_PI + 2 * expectedAdvance) + Math.PI / 2;
  const steps = Math.ceil((totalPhi * stepScale(M, uPeri)) / dphi) + 16;

  const orbit = integrateOrbit(rPeri, L / (rPeri * rPeri), M, steps, { dphi, sampleStride: 1 });
  const pts = orbit.points;

  let lastVertexPhi = 0;
  let cycles = 0;
  for (let i = 1; i + 1 < pts.length; i++) {
    const prev = pts[i - 1];
    const here = pts[i];
    const next = pts[i + 1];
    if (!prev || !here || !next) {
      continue;
    }
    const uPrev = 1 / prev.r;
    const uHere = 1 / here.r;
    const uNext = 1 / next.r;
    if (uHere > uPrev && uHere >= uNext) {
      lastVertexPhi = parabolaVertex(prev.phi, uPrev, here.phi, uHere, next.phi, uNext);
      cycles++;
    }
  }
  if (cycles === 0) {
    throw new RangeError("The integration did not complete a radial cycle; increase the orbit count or step budget.");
  }
  // The launch at phi = 0 is an exact perihelion, so the advance per orbit is
  // the angle of the last detected perihelion divided by the cycle count.
  return lastVertexPhi / cycles - TWO_PI;
}
