import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

export const metadata: Metadata = {
  title: "About — Event Horizon",
  description:
    "What is physically exact and what is approximated in this black hole observatory: Schwarzschild geodesics, the thin-disk model, beaming, and the rendering shortcuts — with references.",
};

const muted = "#8a8578";
const faint = "#5c574c";
const amber = "#b08d4f";

const sectionTitle: CSSProperties = {
  fontWeight: 200,
  letterSpacing: "0.22em",
  textTransform: "uppercase",
  fontSize: "0.85rem",
  color: amber,
  margin: "3rem 0 1rem",
};

const body: CSSProperties = {
  color: "#e8e4da",
  fontWeight: 300,
  lineHeight: 1.7,
  fontSize: "0.95rem",
  maxWidth: "46rem",
};

const listItem: CSSProperties = {
  ...body,
  marginBottom: "0.85rem",
};

function Item({ term, children }: { term: string; children: ReactNode }) {
  return (
    <li style={listItem}>
      <span style={{ color: amber }}>{term}</span>{" "}
      <span style={{ color: muted }}>{children}</span>
    </li>
  );
}

export default function AboutPage() {
  return (
    <main
      style={{
        maxWidth: "1000px",
        margin: "0 auto",
        padding: "3rem 1.25rem 4rem",
        fontWeight: 300,
      }}
    >
      <nav
        style={{
          display: "flex",
          gap: "1.5rem",
          fontSize: "0.75rem",
          letterSpacing: "0.2em",
          textTransform: "uppercase",
          marginBottom: "3rem",
        }}
      >
        <Link href="/" style={{ color: muted, textDecoration: "none" }}>
          ← Observatory
        </Link>
        <Link href="/proofs" style={{ color: muted, textDecoration: "none" }}>
          Proofs
        </Link>
      </nav>

      <h1
        style={{
          fontWeight: 200,
          letterSpacing: "0.3em",
          fontSize: "1.6rem",
          margin: "0 0 1rem",
        }}
      >
        ABOUT
      </h1>
      <p style={{ ...body, color: amber }}>
        This site renders a Schwarzschild black hole by numerically integrating
        the geodesic equation — the actual equation light obeys in curved
        spacetime — not by warping an image with a lens filter. This page is
        the honest ledger: what is exact, what is approximated, and what is
        left out entirely.
      </p>

      <h2 style={sectionTitle}>What is real</h2>
      <ul style={{ paddingLeft: "1.1rem", margin: 0 }}>
        <Item term="The light bending.">
          Photon paths are integrated from the Schwarzschild null geodesic
          equation, d²u/dφ² + u = 3Mu² with u = 1/r. The shadow, the Einstein
          arcs of background stars, and the photon ring are not drawn — they
          emerge from the integration.
        </Item>
        <Item term="The orbits.">
          Massive test particles follow the timelike version of the same
          equation, d²u/dφ² + u = M/L² + 3Mu². Perihelion precession and the
          instability inside the ISCO come out of the integrator, not out of
          scripted animation.
        </Item>
        <Item term="The disk redshift.">
          Each visible disk element is shaded by a redshift factor g that
          combines gravitational redshift with the Doppler shift of its
          orbital motion relative to the traced ray, following Luminet (1979).
          The bright approaching side and dim receding side are that physics,
          visible.
        </Item>
        <Item term="The time dilation.">
          The clock ratio on the dilation page is the exact static-observer
          factor √(1 − 2M/r).
        </Item>
        <Item term="The verification.">
          The <Link href="/proofs" style={{ color: amber }}>proofs page</Link>{" "}
          runs analytic checks in your browser against the same physics
          module the renderer uses, including the 43″/century of Mercury's
          perihelion. An automated test suite runs the identical checks.
        </Item>
      </ul>

      <h2 style={sectionTitle}>What is approximated</h2>
      <ul style={{ paddingLeft: "1.1rem", margin: 0 }}>
        <Item term="Schwarzschild, not Kerr.">
          The hole here does not spin. Real astrophysical black holes
          generally do, which drags spacetime around with them, moves the
          ISCO inward, and makes the shadow asymmetric. None of that is
          modeled.
        </Item>
        <Item term="A razor-thin disk.">
          The accretion disk is an infinitesimally thin, equatorial sheet
          from the ISCO at 6M out to 18M, on circular orbits with
          Ω = √(M/r³). There is no disk thickness, turbulence, magnetic
          field, or radiative transfer.
        </Item>
        <Item term="Bolometric beaming, ad-hoc color.">
          Doppler beaming scales intensity by g³, a common approximation;
          a fully bolometric treatment scales as g⁴ and a spectral one would
          shift colors through the band. The color ramp itself is a designed
          blackbody-ish gradient parameterized by g and radius, not a
          physical spectrum.
        </Item>
        <Item term="Fixed steps on the GPU.">
          The CPU reference integrator uses adaptive RK4 steps near the hole;
          the real-time shader mirrors the same scheme with a fixed step
          count and early termination for speed. The verification suite ties
          the CPU renderer to the analytic results; the shader mirrors the
          CPU scheme and shares its injected constants and color table,
          enforced by source-level tests rather than a pixel-for-pixel
          comparison.
        </Item>
        <Item term="A procedural sky.">
          The starfield and galactic band are deterministic hash noise, not a
          star catalog. The stars exist to make the lensing visible, not to
          be astrometrically correct.
        </Item>
      </ul>

      <h2 style={sectionTitle}>What is left out</h2>
      <ul style={{ paddingLeft: "1.1rem", margin: 0 }}>
        <Item term="Polarization.">
          Light is traced as intensity only.
        </Item>
        <Item term="Camera motion physics.">
          The camera is a static pinhole at each frame; aberration and
          Doppler from the observer's own motion are not applied.
        </Item>
        <Item term="Observer subtleties.">
          The dilation page compares a static observer with one at infinity.
          A static observer hovering near the horizon is not the same as an
          orbiting one — orbital motion adds its own time dilation — and the
          page says so where it matters.
        </Item>
      </ul>

      <h2 style={sectionTitle}>References</h2>
      <ul style={{ paddingLeft: "1.1rem", margin: 0 }}>
        <Item term="Misner, Thorne & Wheeler,">
          <em>Gravitation</em> (W. H. Freeman, 1973) — Schwarzschild
          geodesics, effective potentials, the photon sphere, ISCO, and
          perihelion precession.
        </Item>
        <Item term="J.-P. Luminet,">
          “Image of a spherical black hole with thin accretion disk,”
          <em> Astronomy &amp; Astrophysics</em> 75, 228–235 (1979) — the
          disk redshift factor and the canonical lensed-disk appearance this
          renderer reproduces.
        </Item>
        <Item term="S. Chandrasekhar,">
          <em>The Mathematical Theory of Black Holes</em> (Oxford, 1983) —
          photon orbits and the critical impact parameter 3√3 M.
        </Item>
      </ul>

      <h2 style={sectionTitle}>Stack</h2>
      <p style={{ ...body, color: muted }}>
        Next.js (App Router) with strict TypeScript. The hero renderer is a
        raw WebGL2 full-screen-quad fragment shader — no three.js. The physics
        lives in plain TypeScript, shared between the test suite, a CPU
        reference renderer, and the pages you are reading. The site makes
        zero network requests at runtime; everything is procedural or
        committed to the repository.
      </p>

      <h2 style={sectionTitle}>License</h2>
      <p style={{ ...body, color: muted }}>
        MIT. The code is free to read, run, and reuse;{" "}
        <span style={{ color: faint }}>
          the physics belongs to everyone already.
        </span>
      </p>
    </main>
  );
}
