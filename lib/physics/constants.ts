/**
 * Closed-form Schwarzschild results used as analytic anchors throughout the app.
 *
 * Geometric units G = c = 1 are used everywhere; M is the mass parameter, so the
 * Schwarzschild radius is rs = 2M and all lengths are expressed in units of M.
 * The formulas below are the standard textbook results (Misner, Thorne & Wheeler,
 * "Gravitation", ch. 25; Wald, "General Relativity", ch. 6).
 */

/** Radius of the event horizon, rs = 2M. */
export function schwarzschildRadius(M: number): number {
  return 2 * M;
}

/** Radius of the unstable circular photon orbit, r = 3M. */
export function photonSphereRadius(M: number): number {
  return 3 * M;
}

/**
 * Critical impact parameter b_crit = 3 * sqrt(3) * M. Photons arriving from
 * infinity with b below this value are captured; above it they escape.
 */
export function criticalImpactParameter(M: number): number {
  return 3 * Math.sqrt(3) * M;
}

/** Innermost stable circular orbit for massive particles, r = 6M. */
export function iscoRadius(M: number): number {
  return 6 * M;
}

/**
 * Redshift factor sqrt(1 - 2M/r) for a static observer at radius r relative to
 * infinity. Only defined outside the horizon.
 */
export function gravitationalRedshift(r: number, M: number): number {
  if (!(r > 2 * M)) {
    throw new RangeError("gravitationalRedshift is only defined for r > 2M; a static observer cannot exist at or inside the horizon.");
  }
  return Math.sqrt(1 - (2 * M) / r);
}

/**
 * Leading-order perihelion advance per orbit, 6 * PI * M / (a * (1 - e^2)),
 * for a bound orbit with semi-major axis a and eccentricity e. This is the
 * first term of an expansion in M/p with p = a * (1 - e^2); the next term is
 * smaller by a factor of roughly (9/2) * M / p, which matters in the strong field.
 */
export function precessionPerOrbit(a: number, e: number, M: number): number {
  return (6 * Math.PI * M) / (a * (1 - e * e));
}

/**
 * Perihelion advance per orbit evaluated exactly, without the weak-field
 * truncation of precessionPerOrbit.
 *
 * The radial phase integral is dphi = du / sqrt(2M (u - ua)(up - u)(u3 - u)),
 * where ua = (1 - e)/p and up = (1 + e)/p are the apoapsis and periapsis roots
 * and u3 = 1/(2M) - ua - up is the third root of the radial cubic (the three
 * roots of a cubic sum to minus the quadratic coefficient over the leading one).
 * The substitution u = ua + (up - ua) sin^2(theta) removes both square-root
 * endpoints, leaving a smooth integrand evaluated here with Simpson's rule.
 * This is the complete-elliptic-integral form of the bound-orbit advance
 * (Chandrasekhar, "The Mathematical Theory of Black Holes", ch. 3).
 */
export function exactPrecessionPerOrbit(a: number, e: number, M: number): number {
  if (!(M > 0) || !(a > 0) || !(e >= 0) || !(e < 1)) {
    throw new RangeError("exactPrecessionPerOrbit requires M > 0, a > 0 and 0 <= e < 1.");
  }
  const p = a * (1 - e * e);
  const uPeri = (1 + e) / p;
  const uApo = (1 - e) / p;
  const uThird = 1 / (2 * M) - uPeri - uApo;
  if (uThird <= uPeri) {
    throw new RangeError("No bound orbit exists this deep in the potential: the turning points merge with the third root of the radial cubic.");
  }
  // The integrand is smooth and gently varying, so this sample count puts the
  // quadrature error far below every tolerance used in the verification suite.
  const n = 4096;
  const h = Math.PI / 2 / n;
  let sum = 0;
  for (let i = 0; i <= n; i++) {
    const s = Math.sin(i * h);
    const u = uApo + (uPeri - uApo) * s * s;
    const f = 4 / Math.sqrt(2 * M * (uThird - u));
    const weight = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sum += weight * f;
  }
  return (sum * h) / 3 - 2 * Math.PI;
}

/** Number of arcseconds in one radian, 648000 / PI. */
export const ARCSECONDS_PER_RADIAN = 648000 / Math.PI;

/** Mass of the Sun expressed as a length in kilometers, G * M_sun / c^2. */
export const SOLAR_MASS_KM = 1.476;

/** Mercury's orbital elements, used for the 43 arcsec/century verification row. */
export const MERCURY = {
  semiMajorAxisKm: 5.79e7,
  eccentricity: 0.2056,
  orbitsPerCentury: 414.9,
} as const;
