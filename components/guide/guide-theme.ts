import type { CSSProperties } from "react";

/*
 * Shared palette and type styles for the guide page, matching the inline
 * style conventions the about and proofs pages already use: pitch black,
 * thin weights, amber accents, hairline rules.
 */

export const palette = {
  ink: "#e8e4da",
  muted: "#8a8578",
  faint: "#5c574c",
  amber: "#b08d4f",
  amberBright: "#e3b56a",
  rule: "#1c1a16",
  hairline: "rgba(232, 228, 218, 0.16)",
} as const;

export const MONO =
  "ui-monospace, SFMono-Regular, Menlo, 'Cascadia Mono', monospace";

export const sectionTitle: CSSProperties = {
  fontWeight: 200,
  letterSpacing: "0.22em",
  textTransform: "uppercase",
  fontSize: "0.85rem",
  color: palette.amber,
  margin: "3.2rem 0 1.1rem",
};

export const body: CSSProperties = {
  color: palette.ink,
  fontWeight: 300,
  lineHeight: 1.75,
  fontSize: "0.95rem",
  maxWidth: "46rem",
  margin: "0 0 1rem",
};

export const mutedBody: CSSProperties = {
  ...body,
  color: palette.muted,
};

export const mono: CSSProperties = {
  fontFamily: MONO,
  fontSize: "0.85em",
  color: palette.ink,
};
