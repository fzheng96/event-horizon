# Event Horizon

A relativistic black hole observatory in the browser: real-time WebGL2 ray
tracing of null geodesics around a Schwarzschild black hole, with the physics
verified against analytic general relativity — live, in the page you are
looking at.

Everything on screen is computed from the geodesic equation. There are no
textures, no recorded footage, and no network requests; the starfield, the
accretion disk, and the lensing all come out of integrating

```
d²u/dφ² + u = 3Mu²            (photons, u = 1/r)
d²u/dφ² + u = M/L² + 3Mu²     (massive particles)
```

in the Schwarzschild equatorial plane (geometric units G = c = 1).

## Pages

| Route      | What it shows |
|------------|---------------|
| `/`        | The Observatory: full-screen GPU renderer, orbit-drag camera, disk toggle, photon-ring zoom, exposure control, live fps and step-count readout. |
| `/proofs`  | The verification spectacle: the analytic checks below run live in your tab against the same physics library, filling in a table of analytic value vs computed value vs error. |
| `/orbiter` | ISCO playground: place a test particle with radius and velocity sliders and watch its integrated orbit draw, with the horizon, photon sphere, and ISCO marked. Presets for a stable orbit, a precessing rosette, the ISCO knife-edge, and a plunge. |
| `/time`    | The dilation room: two clocks ticking at the true ratio √(1 − 2M/r), with a slider for r. |
| `/about`   | The honest ledger: what is real, what is approximated, what is left out. |

## What is computed vs approximated

**Computed, for real:**

- Null and timelike geodesics integrated with RK4 on the u = 1/r orbit
  equation (adaptive step near the hole on the CPU; fixed-step with a quality
  preset on the GPU, divergence documented in the shader source).
- Disk redshift factor g = √(1 − 3M/r) / (1 − Ωλ) for circular-orbit emitters,
  following Luminet (1979) — gravitational redshift, transverse Doppler, and
  line-of-sight Doppler combined. The bright/dim asymmetry of the disk is this
  factor, not an artistic choice.
- Static-observer time dilation √(1 − 2M/r), exact.
- Perihelion precession measured from integrated orbits; the same code path
  reproduces Mercury's 43 arcseconds per century.
- Einstein arcs: background stars smear as they pass behind the hole because
  the rays are actually bent, not because of a lens shader.

**Approximated, stated honestly:**

- Schwarzschild, not Kerr — the hole does not spin.
- The disk is razor-thin, in the equatorial plane, from the ISCO at 6M to 18M,
  with a Page–Thorne-shaped temperature profile (zero at the ISCO, peak at
  49M/6).
- Doppler beaming scales intensity by g³ with the color shifted by one factor
  of g through the observed temperature. The fully bolometric factor would be
  g⁴; this split is the standard rendering compromise and is noted in the code.
- The starfield and galactic band are procedural hash noise, deterministic and
  seedable, not a star catalog.
- No polarization, no camera-motion aberration; the camera is a static
  observer.

## Verification

`npx vitest run` executes the analytic suite (113 tests), including an
end-to-end run of every `/proofs` row through the page's own adapter and a
fate check of every `/orbiter` preset through the real integrator. The
headline checks, with the errors actually measured by the suite:

| Check | Analytic target | Measured | Tolerance |
|-------|-----------------|----------|-----------|
| Weak-field deflection at b = 1000M | 4M/b | 0.30% high — of which 0.295% is the genuine second-order term 15πM/4b, not integrator error | 0.5% |
| Critical capture | b_crit = 3√3 M | rays at 0.99 b_crit captured, 1.01 b_crit escape | exact classification |
| Photon sphere, two full turns at r = 3M | r stays at 3M | max radial deviation 3.3 × 10⁻¹⁶ | 1% |
| ISCO stability | boundary at 6M | perturbed orbit at 6.5M oscillates within [6.3M, 6.75M]; the same perturbation at 5.5M plunges | qualitative, both sides |
| Perihelion advance, a = 400M, e = 0.2 | 6πM / (a(1 − e²)) | 1.19% above the leading-order formula — the truncation error of the formula itself | 2% |
| Perihelion advance, a = 100M, e = 0.2 | exact elliptic-integral quadrature | relative difference 1.3 × 10⁻¹¹ | 10⁻⁴ |
| Mercury, same code path | ≈ 43″/century | 42.937 arcseconds per century | 42.9–43.1 |
| Conservation along geodesics | b = L/E and E constant | photon b drift 9.3 × 10⁻¹², orbit energy drift 1.1 × 10⁻¹⁶ | 10⁻⁶ |
| CPU-rendered shadow radius at D = 500M | θ = asin(b_crit / D) | 0.21% pixel-radius error | 3% |

The last row ties the whole renderer to analytic GR: the black shadow in a
rendered frame is measured in pixels and compared against the angular size of
the critical impact parameter. A CPU reference frame is written to the system
temp directory by `npx vitest run tests/render.test.ts` for eyeballing.

A note on the a = 100M precession row: the textbook formula
6πM / (a(1 − e²)) is only the leading term of an expansion in M/p. At
a = 100M the true advance exceeds it by about 5%, so the suite anchors the
leading-order comparison at a = 400M and pins the strong-field case against an
independent quadrature of the exact radial phase integral instead. An
integrator that matched the leading-order formula to 2% at a = 100M would be
wrong.

## Controls

- **Drag** to orbit the camera; **scroll** or **+ / −** to zoom; **arrow
  keys** also orbit.
- **Mass** slider: rescales the scene (M is fixed at 1 in the integrator; mass
  is a visual scale, which is exact for Schwarzschild).
- **Exposure** slider: tone-mapping exposure in stops.
- **Disk** toggle: accretion disk on or off.
- **Photon ring**: moves the camera in close, frames the shadow with a field
  of view derived from its angular size, and forces maximum integration
  quality to resolve the first-order ring — the lensed second image of the
  disk.
- **Quality**: low / medium / high / ultra integration step presets; the
  renderer steps down automatically if the frame rate falls below 30 fps.

## Local development

```sh
npm install
npm run dev        # http://localhost:3000
npm test           # vitest: physics verification + renderer + UI math
npm run typecheck  # tsc --noEmit, strict
npm run build      # production build
```

No runtime network requests; everything is procedural or committed. The GLSL
ships as TypeScript strings, so there is no loader configuration.

## References

- J.-P. Luminet, “Image of a spherical black hole with thin accretion disk,”
  *Astronomy & Astrophysics* **75**, 228 (1979).
- C. W. Misner, K. S. Thorne, J. A. Wheeler, *Gravitation*, W. H. Freeman
  (1973), ch. 25.
- S. Chandrasekhar, *The Mathematical Theory of Black Holes*, Oxford (1983),
  ch. 3.
- C. T. Cunningham, “The effects of redshifts and focusing on the spectrum of
  an accretion disk around a Kerr black hole,” *ApJ* **202**, 788 (1975).

## License

MIT — see [LICENSE](LICENSE).
