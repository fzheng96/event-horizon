import { MONO, palette } from "./guide-theme";

/*
 * A labeled schematic of the observatory image: shadow, photon ring, the
 * near side of the disk crossing in front, and the far side lensed over the
 * top. This is a hand-drawn map for orientation only — the observatory page
 * computes the real shape live from the geodesic equation.
 */

const LABEL = {
  fontFamily: MONO,
  fontSize: 10,
  letterSpacing: "0.15em",
  fill: palette.muted,
} as const;

const LEADER = {
  stroke: "rgba(232, 228, 218, 0.28)",
  strokeWidth: 1,
} as const;

export function AnatomySchematic() {
  return (
    <figure style={{ margin: "1.5rem 0 0", maxWidth: "46rem" }}>
      <div style={{ border: `1px solid ${palette.hairline}` }}>
        <svg
          viewBox="0 0 680 420"
          role="img"
          aria-label="Schematic of the black hole image: central shadow, thin photon ring around it, the near side of the accretion disk crossing in front, and the far side of the disk lensed into an arc over the top. The left side of the disk, orbiting toward the viewer, is drawn brighter."
          style={{ display: "block", width: "100%", height: "auto" }}
        >
          <defs>
            {/* Approaching side bright and whitish on the left, receding side
                dim and ember-colored on the right: the headlight effect. */}
            <linearGradient id="guide-disk-front" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#fff3dd" />
              <stop offset="0.45" stopColor="#e3b56a" />
              <stop offset="1" stopColor="#5f3a20" />
            </linearGradient>
            <linearGradient id="guide-disk-arch" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#f0d3a0" />
              <stop offset="0.5" stopColor="#c08f4d" />
              <stop offset="1" stopColor="#54331d" />
            </linearGradient>
          </defs>

          <rect width="680" height="420" fill="#000000" />

          {/* Far side of the disk, lensed over the top of the shadow. */}
          <path
            d="M 130 207 Q 340 40 550 207"
            fill="none"
            stroke="url(#guide-disk-arch)"
            strokeWidth="14"
            strokeLinecap="round"
            opacity="0.85"
          />
          {/* A fainter sliver of the far side, lensed under the bottom. */}
          <path
            d="M 240 288 Q 340 312 440 288"
            fill="none"
            stroke="url(#guide-disk-arch)"
            strokeWidth="7"
            strokeLinecap="round"
            opacity="0.5"
          />

          {/* The shadow: no light comes out of this region. */}
          <circle
            cx="340"
            cy="215"
            r="78"
            fill="#000000"
            stroke="rgba(232, 228, 218, 0.18)"
            strokeWidth="1"
          />
          {/* The photon ring hugs the shadow edge just outside it. */}
          <circle
            cx="340"
            cy="215"
            r="84"
            fill="none"
            stroke="#ffe9c4"
            strokeWidth="1.3"
            opacity="0.9"
          />

          {/* Near side of the disk, passing in front of everything. */}
          <path
            d="M 100 215 A 240 66 0 0 0 580 215"
            fill="none"
            stroke="url(#guide-disk-front)"
            strokeWidth="30"
            strokeLinecap="round"
          />

          {/* Labels and leader lines. */}
          <text x="340" y="219" textAnchor="middle" style={{ ...LABEL, fill: palette.faint }}>
            SHADOW
          </text>

          <text x="60" y="56" style={LABEL}>
            FAR SIDE OF THE DISK,
          </text>
          <text x="60" y="70" style={LABEL}>
            LENSED OVER THE TOP
          </text>
          <line x1="178" y1="78" x2="248" y2="112" {...LEADER} />

          <text x="468" y="98" style={LABEL}>
            PHOTON RING
          </text>
          <line x1="466" y1="104" x2="402" y2="156" {...LEADER} />

          <text x="392" y="372" style={LABEL}>
            NEAR SIDE OF THE DISK (IN FRONT)
          </text>
          <line x1="470" y1="358" x2="472" y2="288" {...LEADER} />

          <text x="16" y="330" style={LABEL}>
            BRIGHTER: GAS COMING
          </text>
          <text x="16" y="344" style={LABEL}>
            TOWARD YOU
          </text>
          <line x1="98" y1="318" x2="142" y2="258" {...LEADER} />

          <text x="664" y="148" textAnchor="end" style={LABEL}>
            DIMMER: GAS
          </text>
          <text x="664" y="162" textAnchor="end" style={LABEL}>
            MOVING AWAY
          </text>
          <line x1="640" y1="170" x2="576" y2="204" {...LEADER} />
        </svg>
      </div>
      <figcaption
        style={{
          color: palette.faint,
          fontSize: "0.78rem",
          lineHeight: 1.6,
          marginTop: "0.6rem",
        }}
      >
        A schematic map, not a render. The observatory computes the real shape
        live by tracing light through curved spacetime — this drawing only
        names the parts so you know what to look for.
      </figcaption>
    </figure>
  );
}
