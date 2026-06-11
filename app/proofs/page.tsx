import type { Metadata } from "next";
import Link from "next/link";
import { ProofsTable } from "@/components/proofs/ProofsTable";

export const metadata: Metadata = {
  title: "Proofs — Event Horizon",
  description:
    "Live verification: the geodesic integrator behind the renderer is checked in your browser against analytic general relativity — photon sphere, shadow size, light deflection, ISCO, and Mercury's perihelion.",
};

export default function ProofsPage() {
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
        <Link href="/" style={{ color: "#8a8578", textDecoration: "none" }}>
          ← Observatory
        </Link>
        <Link href="/about" style={{ color: "#8a8578", textDecoration: "none" }}>
          About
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
        PROOFS
      </h1>
      <p
        style={{
          color: "#b08d4f",
          maxWidth: "46rem",
          lineHeight: 1.6,
          margin: "0 0 0.75rem",
        }}
      >
        Every number in the Computed column is being produced in this browser
        tab, right now, by the same geodesic integrator that draws the
        observatory — then compared against the analytic results of general
        relativity.
      </p>
      <p
        style={{
          color: "#8a8578",
          maxWidth: "46rem",
          fontSize: "0.85rem",
          lineHeight: 1.6,
          margin: "0 0 2.5rem",
        }}
      >
        Nothing here is precomputed or hard-coded. If the integrator were
        wrong, these rows would say so. Tolerances are stated per row: they
        reflect integrator step error and, for the weak-field rows, the
        truncation of the analytic series itself.
      </p>

      <ProofsTable />

      <p
        style={{
          color: "#5c574c",
          fontSize: "0.78rem",
          lineHeight: 1.6,
          maxWidth: "46rem",
          marginTop: "2.5rem",
        }}
      >
        The same checks run as an automated test suite against the identical
        code paths. Standard results throughout: Misner, Thorne &amp; Wheeler,
        <em> Gravitation</em>; the disk shading elsewhere on this site follows
        Luminet (1979). See <Link href="/about" style={{ color: "#8a8578" }}>about</Link>{" "}
        for what is exact and what is approximated.
      </p>
    </main>
  );
}
