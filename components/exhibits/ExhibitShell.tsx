import Link from "next/link";
import type { ReactNode } from "react";

const NAV = [
  { href: "/", label: "Observatory" },
  { href: "/guide", label: "How to use" },
  { href: "/proofs", label: "Proofs" },
  { href: "/orbiter", label: "Orbiter" },
  { href: "/time", label: "Time" },
  { href: "/about", label: "About" },
];

export default function ExhibitShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <main
      style={{
        maxWidth: 960,
        margin: "0 auto",
        padding: "2.5rem 1.25rem 4rem",
      }}
    >
      <nav style={{ display: "flex", flexWrap: "wrap", gap: "1.25rem", marginBottom: "2.5rem" }}>
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            style={{
              color: "#6f6a60",
              textDecoration: "none",
              fontSize: 11,
              letterSpacing: "0.2em",
              textTransform: "uppercase",
            }}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <header style={{ marginBottom: "2rem" }}>
        <h1
          style={{
            fontWeight: 200,
            letterSpacing: "0.3em",
            fontSize: "1.5rem",
            margin: 0,
            textTransform: "uppercase",
          }}
        >
          {title}
        </h1>
        <p style={{ color: "#b08d4f", fontWeight: 300, marginTop: "0.6rem", maxWidth: 640 }}>
          {subtitle}
        </p>
      </header>
      {children}
    </main>
  );
}
