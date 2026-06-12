"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Observatory" },
  { href: "/guide", label: "How to use" },
  { href: "/proofs", label: "Proofs" },
  { href: "/orbiter", label: "Orbiter" },
  { href: "/time", label: "Time" },
  { href: "/about", label: "About" },
] as const;

export function SiteNav() {
  const pathname = usePathname();
  return (
    <header className="site-nav">
      <Link href="/" className="site-nav-title">
        EVENT HORIZON
      </Link>
      <nav className="site-nav-links" aria-label="Primary">
        {LINKS.map(({ href, label }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              data-active={active}
              aria-current={active ? "page" : undefined}
            >
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
