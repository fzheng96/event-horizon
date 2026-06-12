import type { ReactNode } from "react";
import { MONO, body, mutedBody, palette, sectionTitle } from "./guide-theme";

/* Small server-rendered building blocks for the guide page. */

export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id}>
      <h2 style={sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p style={body}>{children}</p>;
}

export function Pm({ children }: { children: ReactNode }) {
  return <p style={mutedBody}>{children}</p>;
}

/** Inline keyword highlight, used when a term is defined in passing. */
export function K({ children }: { children: ReactNode }) {
  return <span style={{ color: palette.amber }}>{children}</span>;
}

/** Inline monospace, for numbers, ranges, and control names. */
export function M({ children }: { children: ReactNode }) {
  return (
    <span style={{ fontFamily: MONO, fontSize: "0.85em", color: palette.ink }}>
      {children}
    </span>
  );
}

/**
 * One feature of the image in the "reading the picture" section: a name,
 * what you are seeing, and a plain-words "why" line set apart below it.
 */
export function Feature({
  title,
  why,
  children,
}: {
  title: string;
  why: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        border: `1px solid ${palette.hairline}`,
        padding: "1.1rem 1.25rem 1rem",
        marginBottom: "1rem",
        maxWidth: "46rem",
      }}
    >
      <h3
        style={{
          margin: "0 0 0.55rem",
          fontWeight: 300,
          fontSize: "0.95rem",
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: palette.amberBright,
        }}
      >
        {title}
      </h3>
      <p style={{ ...body, margin: "0 0 0.8rem", maxWidth: "none" }}>{children}</p>
      <p
        style={{
          ...mutedBody,
          margin: 0,
          maxWidth: "none",
          fontSize: "0.88rem",
        }}
      >
        <span
          style={{
            color: palette.amber,
            fontSize: "0.7rem",
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            marginRight: "0.6rem",
          }}
        >
          Why
        </span>
        {why}
      </p>
    </div>
  );
}

/** Numbered walkthrough list with instrument-panel numerals. */
export function Steps({ children }: { children: ReactNode }) {
  return (
    <ol
      style={{
        listStyle: "none",
        margin: 0,
        padding: 0,
        maxWidth: "46rem",
      }}
    >
      {children}
    </ol>
  );
}

export function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <li
      style={{
        display: "flex",
        gap: "1.1rem",
        padding: "0.95rem 0",
        borderBottom: `1px solid ${palette.rule}`,
      }}
    >
      <span
        style={{
          fontFamily: MONO,
          fontSize: "0.8rem",
          color: palette.amber,
          minWidth: "1.6rem",
          paddingTop: "0.15rem",
        }}
      >
        {String(n).padStart(2, "0")}
      </span>
      <div>
        <p
          style={{
            margin: "0 0 0.35rem",
            fontWeight: 300,
            fontSize: "0.92rem",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: palette.ink,
          }}
        >
          {title}
        </p>
        <p style={{ ...mutedBody, margin: 0, maxWidth: "none" }}>{children}</p>
      </div>
    </li>
  );
}
