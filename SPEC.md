# Event Horizon SPEC

A relativistic black hole observatory: real-time GPU ray tracing of null geodesics around a Schwarzschild black hole, with the physics verified in-app against analytic general relativity. Next.js 14+ app router, TypeScript strict, raw WebGL2 full-screen-quad renderer (no three.js needed for the hero; keep it lean), React UI. Repo-local .npmrc with registry=https://registry.npmjs.org. Aesthetic: pitch black, thin white/amber typography, instrument-panel restraint — let the lensing be the color.

Geometric units G = c = 1 throughout; M is the mass parameter; Schwarzschild radius rs = 2M. All formulas below are the standard textbook results the implementation must reproduce.

## lib/physics/ (pure TypeScript — the reference implementation)
- geodesic.ts: null and timelike geodesic integration in the Schwarzschild equatorial plane and in 3D (exploit spherical symmetry: integrate in the plane containing the ray and rotate). Use the orbit equation in u = 1/r: d2u/dphi2 + u = 3 M u^2 for photons, and d2u/dphi2 + u = M/L^2 + 3 M u^2 for massive particles (L = conserved angular momentum). RK4 with adaptive step near the hole. API: tracePhoton(origin, direction, M, opts) -> { fate: "escaped" | "captured" | "disk-hit", path?: sampled points, deflection?: number }, and integrateOrbit(r0, vPhi0, M, steps) for timelike orbits.
- constants.ts: photonSphereRadius(M) = 3M; criticalImpactParameter(M) = 3 * sqrt(3) * M; iscoRadius(M) = 6M; gravitationalRedshift(r, M) = sqrt(1 - 2M/r); precessionPerOrbit(a, e, M) = 6 * PI * M / (a * (1 - e^2)).
- disk.ts: thin equatorial accretion disk from ISCO to 18M; circular-orbit angular velocity Omega = sqrt(M / r^3); observed redshift factor g for a disk element following Luminet (1979) combining gravitational redshift and Doppler from orbital motion relative to the incoming ray; blackbody-ish color ramp parameterized by g and radius (hotter inward), implemented as a small lookup shared with the shader.
- VERIFICATION TESTS (vitest, exact or tight-tolerance):
  1. Weak-field deflection: tracePhoton at impact parameter b = 1000M must give deflection within 0.5% of 4M/b.
  2. Critical capture: rays at b = 0.99 * bcrit are captured; rays at b = 1.01 * bcrit escape.
  3. Photon sphere: a photon launched tangentially at exactly r = 3M stays within 1% of r = 3M for at least 2 full turns of phi.
  4. ISCO stability: a circular timelike orbit at r = 6.5M survives small radial perturbation (bounded oscillation); at r = 5.5M the same perturbation plunges.
  5. Precession: integrate a timelike orbit with a ~ 100M, e ~ 0.2; the numerically measured perihelion advance per orbit must match 6 PI M / (a (1 - e^2)) within 2%.
  6. Mercury: plugging Mercury's a, e, and the Sun's M (in geometric units: M_sun = 1.476 km, a = 5.79e7 km, e = 0.2056) into the SAME precession code path must yield 42.9-43.1 arcseconds per century (orbits per century: 414.9).
  7. Energy conservation: along any integrated geodesic the conserved E and L drift by less than 1e-6 relative.

## lib/render/cpu.ts (CPU reference renderer)
- Renders a small frame (256x256) on the CPU using lib/physics: backward ray tracing from a pinhole camera, disk intersection in the equatorial plane, background = procedural star grid, shading via the shared g-factor ramp.
- TEST: in a face-on-ish render at known camera distance D and field of view, the apparent black-shadow radius in pixels must match the angular size of the critical impact parameter, asin-corrected: theta = bcrit / D for D >> M, within 3%. This single test ties the entire renderer to analytic GR.

## lib/render/shader (the hero — WebGL2 GLSL)
- Fragment shader mirroring the SAME integration scheme (document any divergence: fixed-step RK4 with N steps and early termination is acceptable on GPU; state the step count tradeoff in a comment). Uniforms: camera orbit (azimuth/elevation/distance), M (fixed 1, scale via camera), disk on/off, disk inclination via camera, quality preset (integration steps), exposure.
- Disk shading: g-factor -> color ramp identical to the CPU table (pass as a small texture or array uniform). Doppler beaming: intensity scaled by g^3 (state the bolometric approximation honestly in a comment). The approaching side must be visibly brighter/bluer — this asymmetry is the signature.
- Background: procedural starfield + a faint procedural galactic band, generated from a hash noise seeded deterministically — watching stars smear into Einstein arcs as they pass behind the hole is a core wow.
- Photon-ring mode: a zoom toggle that pushes the camera and raises integration quality to resolve at least the first-order ring (the lensed second image of the disk).
- Renderer harness: TypeScript class compiling the shader, driving a full-screen quad, resize-aware, with an FPS meter and automatic quality stepdown if below 30fps.

## Pages and exhibits
- / (the Observatory): full-screen renderer, orbit-drag camera, M slider expressed as visual scale, disk toggle, photon-ring zoom, exposure control, a small instrument readout (camera r in units of M, current fps, integration steps). A first-visit overlay (one sentence: drag to orbit; everything you see is computed from the geodesic equation) that never returns after dismissal.
- /proofs (the verification spectacle): runs the core analytic checks LIVE in the page (same lib/physics code) and renders a table: quantity, analytic value, computed value, error — photon sphere, bcrit, deflection at several b values, ISCO behavior, precession incl. the Mercury 43 arcsec/century row. Each row gets a plain-English sentence of what it means. This page is the soul of the project.
- /orbiter: ISCO playground — place a test particle with sliders (r, tangential velocity), watch the integrated orbit draw (2D canvas top-down view with the photon sphere/ISCO/horizon circles labeled), preset buttons: stable orbit, precessing rosette, ISCO knife-edge, plunge.
- /time (the dilation room): two clocks side by side — one at infinity, one at a slider radius r > rs; their hands tick at the true ratio sqrt(1 - 2M/r); a typed readout (at r = 1.0001 rs, one year here is X years outside). Include the honest caveat that a static observer near the horizon is not the same as an orbiting one.
- /about: what is real vs approximated (Schwarzschild not Kerr — no spin; thin disk; bolometric beaming approximation; no polarization), references (standard GR texts, Luminet 1979), stack, license.

## Quality bars
- npx vitest run green (all analytic checks); npx tsc --noEmit clean; npx next build clean; all routes 200; zero external origins in the bundle; the WebGL shader compiles — verified via a headless node check of shader compilation through the harness if feasible, otherwise the manual check performed is documented.
