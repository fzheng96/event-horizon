"use client";

import { formatElapsed } from "./timeDilation";

const TICKS = Array.from({ length: 12 }, (_, i) => i * 30);

export default function ClockFace({
  label,
  sublabel,
  seconds,
  accent,
}: {
  label: string;
  sublabel: string;
  seconds: number;
  accent: string;
}) {
  const secondAngle = (seconds % 60) * 6;
  const minuteAngle = ((seconds / 60) % 60) * 6;

  return (
    <figure style={{ margin: 0, textAlign: "center" }}>
      <svg width={180} height={180} viewBox="0 0 200 200" role="img" aria-label={label}>
        <circle cx={100} cy={100} r={90} fill="none" stroke="rgba(232,228,218,0.3)" strokeWidth={1} />
        {TICKS.map((deg) => (
          <g key={deg} transform={`rotate(${deg} 100 100)`}>
            <line x1={100} y1={12} x2={100} y2={20} stroke="rgba(232,228,218,0.45)" strokeWidth={1} />
          </g>
        ))}
        <g transform={`rotate(${minuteAngle} 100 100)`}>
          <line x1={100} y1={106} x2={100} y2={48} stroke="#e8e4da" strokeWidth={2.5} strokeLinecap="round" />
        </g>
        <g transform={`rotate(${secondAngle} 100 100)`}>
          <line x1={100} y1={110} x2={100} y2={28} stroke={accent} strokeWidth={1.2} strokeLinecap="round" />
        </g>
        <circle cx={100} cy={100} r={2.5} fill={accent} />
      </svg>
      <figcaption>
        <div style={{ fontSize: 11, letterSpacing: "0.2em", textTransform: "uppercase", color: "#e8e4da" }}>
          {label}
        </div>
        <div style={{ fontSize: 11, color: "#6f6a60", marginTop: 4 }}>{sublabel}</div>
        <div
          style={{
            fontFamily: "ui-monospace, Menlo, monospace",
            fontSize: 13,
            color: accent,
            marginTop: 6,
          }}
        >
          {formatElapsed(seconds)}
        </div>
      </figcaption>
    </figure>
  );
}
