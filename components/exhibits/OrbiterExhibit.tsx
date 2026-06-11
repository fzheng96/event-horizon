"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { iscoRadius, photonSphereRadius, precessionPerOrbit } from "@/lib/physics/constants";
import { integrateOrbit } from "@/lib/physics/geodesic";
import ExhibitShell from "./ExhibitShell";
import {
  analyzeOrbit,
  circularOrbitSpeed,
  normalizeOrbit,
  properAngularVelocityFromLocalSpeed,
  type OrbitAnalysis,
  type OrbitSample,
} from "./orbitAnalysis";
import { clampSpeed, ORBITER_PRESETS as PRESETS } from "./orbiterPresets";

const M = 1;
const STEPS = 50_000;
const REVEAL_SECONDS = 12;
const ACCENT = "#b08d4f";
const INK = "#e8e4da";
const MUTED = "#6f6a60";
const MONO = "ui-monospace, Menlo, monospace";

interface ViewTransform {
  scale: number;
  cx: number;
  cy: number;
}

interface Ring {
  radius: number;
  label: string;
  stroke: string;
  dash: number[];
  fill?: string;
}

function drawBackdrop(ctx: CanvasRenderingContext2D, view: ViewTransform, size: number): void {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, size, size);

  const rings: Ring[] = [
    { radius: 2 * M, label: "HORIZON 2M", stroke: "rgba(255,255,255,0.35)", dash: [], fill: "#0a0908" },
    { radius: photonSphereRadius(M), label: "PHOTON SPHERE 3M", stroke: "rgba(255,255,255,0.30)", dash: [3, 5] },
    { radius: iscoRadius(M), label: "ISCO 6M", stroke: "rgba(176,141,79,0.6)", dash: [3, 5] },
  ];

  ctx.font = `10px ${MONO}`;
  ctx.textBaseline = "middle";
  for (const ring of rings) {
    const rr = ring.radius * view.scale;
    ctx.beginPath();
    ctx.arc(view.cx, view.cy, rr, 0, Math.PI * 2);
    if (ring.fill) {
      ctx.fillStyle = ring.fill;
      ctx.fill();
    }
    ctx.setLineDash(ring.dash);
    ctx.strokeStyle = ring.stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = ring.stroke;
    ctx.fillText(ring.label, view.cx + rr * Math.SQRT1_2 + 5, view.cy - rr * Math.SQRT1_2 - 5);
  }
}

interface OrbitState {
  samples: OrbitSample[];
  analysis: OrbitAnalysis | null;
  error: string | null;
}

function SliderRow({
  label,
  min,
  max,
  value,
  display,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
      <span
        style={{
          width: 150,
          fontSize: 11,
          letterSpacing: "0.15em",
          textTransform: "uppercase",
          color: MUTED,
        }}
      >
        {label}
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step="any"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        style={{ flex: 1, accentColor: ACCENT }}
      />
      <span style={{ fontFamily: MONO, fontSize: 12, color: INK, width: 84, textAlign: "right" }}>
        {display}
      </span>
    </label>
  );
}

function PanelButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        background: "transparent",
        border: `1px solid ${disabled ? "rgba(176,141,79,0.25)" : "rgba(176,141,79,0.6)"}`,
        color: disabled ? MUTED : INK,
        padding: "6px 12px",
        fontSize: 11,
        letterSpacing: "0.15em",
        textTransform: "uppercase",
        cursor: disabled ? "default" : "pointer",
      }}
    >
      {children}
    </button>
  );
}

export default function OrbiterExhibit() {
  const [r, setR] = useState(PRESETS[0]?.r ?? 10);
  const [v, setV] = useState(PRESETS[0]?.v ?? 0.354);
  const [runId, setRunId] = useState(0);
  const [resizeTick, setResizeTick] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const orbit = useMemo<OrbitState>(() => {
    try {
      // The slider speed is the local static-observer value; the integrator
      // takes the proper angular velocity dphi/dtau, so convert before launch.
      const vPhi0 = properAngularVelocityFromLocalSpeed(v, r);
      const result = integrateOrbit(r, vPhi0, M, STEPS) as unknown;
      const samples = normalizeOrbit(result);
      return {
        samples,
        analysis: analyzeOrbit(samples, M),
        error: samples.length < 2 ? "The integrator returned no usable samples." : null,
      };
    } catch (err) {
      return {
        samples: [],
        analysis: null,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }, [r, v]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setResizeTick((t) => t + 1));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const cssSize = Math.max(280, Math.min(620, container.clientWidth));
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);
    canvas.style.width = `${cssSize}px`;
    canvas.style.height = `${cssSize}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const samples = orbit.samples;
    const maxR = samples.reduce((acc, s) => Math.max(acc, s.r), 8 * M);
    const view: ViewTransform = {
      scale: (cssSize / 2 - 22) / maxR,
      cx: cssSize / 2,
      cy: cssSize / 2,
    };

    drawBackdrop(ctx, view, cssSize);
    if (samples.length < 2) return;

    const trail = document.createElement("canvas");
    trail.width = canvas.width;
    trail.height = canvas.height;
    const trailCtx = trail.getContext("2d");
    if (!trailCtx) return;
    trailCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    trailCtx.strokeStyle = "rgba(232,228,218,0.65)";
    trailCtx.lineWidth = 1;

    // The reveal pace assumes roughly sixty frames per second; precise timing
    // does not matter, only that long integrations finish in about
    // REVEAL_SECONDS seconds.
    const perFrame = Math.max(1, Math.ceil(samples.length / (REVEAL_SECONDS * 60)));
    let index = 0;
    let raf = 0;
    const firstPhi = samples[0]?.phi ?? 0;

    const drawFrame = () => {
      const target = Math.min(samples.length - 1, index + perFrame);
      const start = samples[index];
      if (start) {
        trailCtx.beginPath();
        trailCtx.moveTo(view.cx + start.x * view.scale, view.cy - start.y * view.scale);
        for (let i = index + 1; i <= target; i++) {
          const s = samples[i];
          if (s) trailCtx.lineTo(view.cx + s.x * view.scale, view.cy - s.y * view.scale);
        }
        trailCtx.stroke();
      }
      index = target;

      drawBackdrop(ctx, view, cssSize);
      ctx.drawImage(trail, 0, 0, cssSize, cssSize);

      const head = samples[index];
      if (head) {
        const hx = view.cx + head.x * view.scale;
        const hy = view.cy - head.y * view.scale;
        ctx.save();
        ctx.shadowColor = ACCENT;
        ctx.shadowBlur = 10;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(hx, hy, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.font = `11px ${MONO}`;
        ctx.fillStyle = ACCENT;
        ctx.textBaseline = "alphabetic";
        ctx.fillText(`r = ${head.r.toFixed(2)} M`, 12, cssSize - 28);
        ctx.fillText(`turns = ${(Math.abs(head.phi - firstPhi) / (2 * Math.PI)).toFixed(1)}`, 12, cssSize - 12);
      }

      if (index < samples.length - 1) raf = requestAnimationFrame(drawFrame);
    };

    raf = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(raf);
  }, [orbit, runId, resizeTick]);

  const vCirc = r > 3 * M ? circularOrbitSpeed(r, M) : null;

  const fateText = (() => {
    const a = orbit.analysis;
    if (!a) return "—";
    switch (a.fate) {
      case "plunged":
        return "CAPTURED — the particle crossed the horizon";
      case "escaped":
        return "ESCAPED — the trajectory is unbound";
      case "orbiting":
        return "BOUND ORBIT";
    }
  })();

  const precession = (() => {
    const a = orbit.analysis;
    if (!a || a.fate !== "orbiting") return null;
    if (a.periapsisAdvance === undefined || a.a === undefined || a.e === undefined) return null;
    return {
      measuredDeg: (a.periapsisAdvance * 180) / Math.PI,
      predictedDeg: (precessionPerOrbit(a.a, a.e, M) * 180) / Math.PI,
      a: a.a,
      e: a.e,
    };
  })();

  return (
    <ExhibitShell
      title="Orbiter"
      subtitle="Place a test particle and watch its geodesic. Every path here is integrated from the orbit equation d²u/dφ² + u = M/L² + 3Mu², the same code the proofs page checks against Mercury."
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: "2rem", alignItems: "flex-start" }}>
        <div ref={containerRef} style={{ flex: "1 1 380px", minWidth: 280, maxWidth: 620 }}>
          <canvas ref={canvasRef} style={{ display: "block", border: "1px solid rgba(232,228,218,0.12)" }} />
        </div>

        <div style={{ flex: "1 1 280px", minWidth: 260 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 20 }}>
            {PRESETS.map((preset) => (
              <PanelButton
                key={preset.name}
                onClick={() => {
                  setR(preset.r);
                  setV(preset.v);
                  setRunId((id) => id + 1);
                }}
              >
                {preset.name}
              </PanelButton>
            ))}
          </div>

          <SliderRow
            label="Radius r"
            min={2.5}
            max={40}
            value={r}
            display={`${r.toFixed(2)} M`}
            onChange={setR}
          />
          <SliderRow
            label="Tangential v"
            min={0.01}
            max={0.99}
            value={v}
            display={`${v.toFixed(3)} c`}
            onChange={setV}
          />

          <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
            <PanelButton
              disabled={vCirc === null}
              onClick={() => {
                if (vCirc !== null) setV(clampSpeed(vCirc));
              }}
            >
              Set circular v{vCirc !== null ? ` = ${clampSpeed(vCirc).toFixed(3)}` : ""}
            </PanelButton>
            <PanelButton onClick={() => setRunId((id) => id + 1)}>Replay</PanelButton>
          </div>

          <div
            style={{
              border: "1px solid rgba(176,141,79,0.35)",
              padding: "12px 14px",
              fontFamily: MONO,
              fontSize: 12,
              lineHeight: 1.7,
              color: INK,
            }}
          >
            <div style={{ color: ACCENT }}>{fateText}</div>
            {orbit.analysis && (
              <div>
                r range: {orbit.analysis.rMin.toFixed(2)} – {orbit.analysis.rMax.toFixed(2)} M
              </div>
            )}
            {precession && (
              <>
                <div>
                  a = {precession.a.toFixed(2)} M · e = {precession.e.toFixed(3)}
                </div>
                <div>
                  periapsis advance: {precession.measuredDeg.toFixed(1)}° measured ·{" "}
                  {precession.predictedDeg.toFixed(1)}° from 6πM/a(1−e²)
                </div>
              </>
            )}
            {orbit.error && <div style={{ color: ACCENT }}>{orbit.error}</div>}
          </div>

          <p style={{ fontSize: 12, color: MUTED, lineHeight: 1.6, marginTop: 16 }}>
            The velocity slider is the tangential speed measured by a local static observer, in
            units of c. The circular value is √(M/(r−2M)), which reaches the speed of light at the
            photon sphere and 0.5c at the ISCO. The 6πM/a(1−e²) prediction is the leading-order
            precession; close to the hole the exact advance runs larger.
          </p>
        </div>
      </div>
    </ExhibitShell>
  );
}
