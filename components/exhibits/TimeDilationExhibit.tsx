"use client";

import { useEffect, useRef, useState } from "react";
import { gravitationalRedshift } from "@/lib/physics/constants";
import ClockFace from "./ClockFace";
import ExhibitShell from "./ExhibitShell";
import { dilationReadout, formatRadiusInRs } from "./timeDilation";

const M = 1;
const ACCENT = "#b08d4f";
const INK = "#e8e4da";
const MUTED = "#6f6a60";
const MONO = "ui-monospace, Menlo, monospace";

// The slider sweeps delta = r/rs - 1 logarithmically from 1e-4 to 9, so the
// interesting near-horizon decades get as much travel as the far field.
const EXP_MIN = -4;
const EXP_MAX = Math.log10(9);

function radiusFromSlider(s: number): number {
  return 1 + Math.pow(10, EXP_MIN + s * (EXP_MAX - EXP_MIN));
}

export default function TimeDilationExhibit() {
  // The default slider position lands on r = 3 rs, the ISCO.
  const [slider, setSlider] = useState(0.868);
  const [typed, setTyped] = useState("");
  const clockRef = useRef({ far: 0, local: 0, last: 0 });
  const rateRef = useRef(1);
  const [, setFrameTick] = useState(0);

  const rOverRs = radiusFromSlider(slider);
  // With M = 1 the Schwarzschild radius is rs = 2M, so the coordinate radius
  // handed to the physics module is 2 * (r / rs). The static-observer clock
  // rate sqrt(1 - 2M/r) is the standard gravitational time dilation result
  // (Misner, Thorne & Wheeler).
  const rate = gravitationalRedshift(2 * rOverRs * M, M);
  rateRef.current = rate;

  useEffect(() => {
    let raf = 0;
    const step = (now: number) => {
      const clocks = clockRef.current;
      if (clocks.last !== 0) {
        // Clamping the frame delta keeps a backgrounded tab from jumping the
        // dials forward when it wakes up.
        const dt = Math.min(0.1, (now - clocks.last) / 1000);
        clocks.far += dt;
        clocks.local += dt * rateRef.current;
      }
      clocks.last = now;
      setFrameTick((t) => t + 1);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const sentence = dilationReadout(rOverRs, rate);

  useEffect(() => {
    setTyped("");
    let revealed = 0;
    let interval = 0;
    // The short delay keeps a slider drag from restarting the typing effect on
    // every intermediate value.
    const delay = window.setTimeout(() => {
      interval = window.setInterval(() => {
        revealed += 2;
        setTyped(sentence.slice(0, revealed));
        if (revealed >= sentence.length) window.clearInterval(interval);
      }, 16);
    }, 180);
    return () => {
      window.clearTimeout(delay);
      window.clearInterval(interval);
    };
  }, [sentence]);

  const clocks = clockRef.current;

  return (
    <ExhibitShell
      title="Time"
      subtitle="Two clocks: one effectively at infinity, one held static at radius r. Their rates differ by the factor √(1 − 2M/r), computed live from the same physics library as everything else here."
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "3rem",
          justifyContent: "center",
          marginBottom: "2.5rem",
        }}
      >
        <ClockFace label="Far observer" sublabel="r → ∞" seconds={clocks.far} accent={INK} />
        <ClockFace
          label="Static observer"
          sublabel={`r = ${formatRadiusInRs(rOverRs)} rs`}
          seconds={clocks.local}
          accent={ACCENT}
        />
      </div>

      <div style={{ maxWidth: 640, margin: "0 auto" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span
            style={{
              fontSize: 11,
              letterSpacing: "0.15em",
              textTransform: "uppercase",
              color: MUTED,
              whiteSpace: "nowrap",
            }}
          >
            Radius r
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step="any"
            value={slider}
            onChange={(event) => setSlider(Number(event.target.value))}
            style={{ flex: 1, accentColor: ACCENT }}
            aria-label="Static observer radius in Schwarzschild radii"
          />
          <span style={{ fontFamily: MONO, fontSize: 12, color: INK, width: 90, textAlign: "right" }}>
            {formatRadiusInRs(rOverRs)} rs
          </span>
        </label>
        <div style={{ fontSize: 11, color: MUTED, marginTop: 6 }}>
          horizon at 1 rs · photon sphere at 1.5 rs · ISCO at 3 rs
        </div>

        <div
          style={{
            border: "1px solid rgba(176,141,79,0.35)",
            padding: "14px 16px",
            marginTop: "1.5rem",
            fontFamily: MONO,
            fontSize: 13,
            color: ACCENT,
            minHeight: "3.2em",
            lineHeight: 1.6,
          }}
        >
          {typed}
          {typed.length < sentence.length ? "▌" : ""}
        </div>

        <div style={{ fontFamily: MONO, fontSize: 12, color: INK, marginTop: 10 }}>
          clock rate ×{rate.toFixed(5)} · r = {(2 * rOverRs).toFixed(4)} M
        </div>

        <div style={{ marginTop: 12 }}>
          <button
            type="button"
            onClick={() => {
              clockRef.current = { far: 0, local: 0, last: 0 };
            }}
            style={{
              background: "transparent",
              border: "1px solid rgba(176,141,79,0.6)",
              color: INK,
              padding: "6px 12px",
              fontSize: 11,
              letterSpacing: "0.15em",
              textTransform: "uppercase",
              cursor: "pointer",
            }}
          >
            Reset clocks
          </button>
        </div>

        <p style={{ fontSize: 12, color: MUTED, lineHeight: 1.7, marginTop: "1.5rem" }}>
          An honest caveat: this ratio applies to an observer hovering at fixed r, which takes
          unbounded thrust as r approaches the horizon — it is not the same as orbiting there. An
          observer on a circular orbit at the same r ticks slower still, at √(1 − 3M/r), and no
          static observer can exist at or below the horizon at all.
        </p>
      </div>
    </ExhibitShell>
  );
}
