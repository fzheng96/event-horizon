import type { CSSProperties } from "react";
import { MONO, palette } from "./guide-theme";

/*
 * The controls-reference tables. Every row corresponds to an interaction
 * that actually exists in the components:
 *
 * - Observatory: ObservatoryCanvas (drag / wheel / keys), ControlPanel
 *   (sliders, toggles, quality picker), InstrumentReadout, FirstVisitOverlay.
 * - Orbiter: OrbiterExhibit (presets, sliders, buttons).
 * - Time: TimeDilationExhibit (radius slider, reset button).
 * - Proofs: ProofsTable (no inputs; runs on load).
 */

interface ControlRow {
  control: string;
  range: string;
  effect: string;
}

interface ControlGroup {
  room: string;
  rows: ControlRow[];
}

const GROUPS: ControlGroup[] = [
  {
    room: "Observatory ( / )",
    rows: [
      {
        control: "Drag on the view",
        range: "mouse or touch",
        effect:
          "Orbits the camera around the hole. Dragging up raises you above the disk plane.",
      },
      {
        control: "Scroll wheel",
        range: "camera r stays ≥ 3.5 M",
        effect:
          "Zooms in and out. Steps are proportional to distance, so the feel is uniform near and far.",
      },
      {
        control: "Arrow keys",
        range: "view must be focused",
        effect: "Orbit in small steps — the keyboard version of dragging.",
      },
      {
        control: "+ / − keys",
        range: "view must be focused",
        effect: "Zoom in / zoom out.",
      },
      {
        control: "Mass scale",
        range: "×0.50 – ×4.00",
        effect:
          "Makes the hole heavier or lighter. Visually identical to standing closer or farther, so the image scales.",
      },
      {
        control: "Exposure",
        range: "−2.0 to +2.0 EV",
        effect:
          "Camera brightness in photographic stops; each +1.0 EV doubles the light.",
      },
      {
        control: "Accretion disk",
        range: "toggle",
        effect:
          "Shows or hides the glowing gas disk. Off leaves the lensed starfield.",
      },
      {
        control: "Photon ring",
        range: "toggle",
        effect:
          "Glides the camera in to 7.5 M and reframes on the shadow edge to resolve the thin ring. Forces Integration to ultra and locks the picker while active.",
      },
      {
        control: "Integration",
        range: "low / medium / high / ultra",
        effect:
          "Steps each light ray may take: 192 / 384 / 768 / 1536. Higher is sharper at the shadow edge and slower. Below 30 fps the renderer steps itself down.",
      },
      {
        control: "Readout panel",
        range: "top right",
        effect:
          "Camera r (your distance in M), frame rate, and the integration step count actually in use.",
      },
      {
        control: "Welcome card",
        range: "first visit only",
        effect:
          "Click “Begin observing”, click outside the card, or press Escape to dismiss it.",
      },
    ],
  },
  {
    room: "Orbiter ( /orbiter )",
    rows: [
      {
        control: "Preset buttons",
        range:
          "Stable orbit · Precessing rosette · ISCO knife-edge · Plunge",
        effect:
          "Load a launch radius and speed, then replay the orbit from the start.",
      },
      {
        control: "Radius r",
        range: "2.50 – 40.00 M",
        effect: "Where the particle is released.",
      },
      {
        control: "Tangential v",
        range: "0.010 – 0.990 c",
        effect:
          "Sideways launch speed, as measured by an observer hovering at that radius, in units of the speed of light.",
      },
      {
        control: "Set circular v",
        range: "disabled at r ≤ 3 M",
        effect:
          "Sets the speed to the exact circular-orbit value for the current radius. No circular orbit exists at or inside the photon sphere, so the button greys out there.",
      },
      {
        control: "Replay",
        range: "button",
        effect: "Redraws the current orbit from the beginning.",
      },
    ],
  },
  {
    room: "Time ( /time )",
    rows: [
      {
        control: "Radius r",
        range: "1.0001 – 10.00 rs",
        effect:
          "Where the near clock hovers, in horizon radii. The scale is logarithmic, so most of the travel is spent in the interesting zone just above the horizon.",
      },
      {
        control: "Reset clocks",
        range: "button",
        effect: "Zeros both dials so the gap starts accumulating fresh.",
      },
    ],
  },
  {
    room: "Proofs ( /proofs )",
    rows: [
      {
        control: "None",
        range: "runs on load",
        effect:
          "The checks run automatically, top to bottom, in your browser tab. A ✓ means the live computation landed within the row's stated tolerance.",
      },
    ],
  },
];

const th: CSSProperties = {
  padding: "0.6rem 0.9rem",
  textAlign: "left",
  color: palette.muted,
  fontWeight: 300,
  fontSize: "0.7rem",
  letterSpacing: "0.18em",
  textTransform: "uppercase",
  borderBottom: `1px solid ${palette.rule}`,
  whiteSpace: "nowrap",
};

const td: CSSProperties = {
  padding: "0.65rem 0.9rem",
  verticalAlign: "top",
  borderBottom: `1px solid ${palette.rule}`,
  fontWeight: 300,
  fontSize: "0.85rem",
  lineHeight: 1.55,
};

export function ControlsReference() {
  return (
    <div>
      {GROUPS.map((group) => (
        <div key={group.room} style={{ margin: "0 0 2.2rem" }}>
          <h3
            style={{
              fontWeight: 300,
              fontSize: "0.8rem",
              letterSpacing: "0.2em",
              textTransform: "uppercase",
              color: palette.ink,
              margin: "0 0 0.4rem",
            }}
          >
            {group.room}
          </h3>
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                borderCollapse: "collapse",
                width: "100%",
                minWidth: "640px",
              }}
            >
              <thead>
                <tr>
                  <th style={th}>Control</th>
                  <th style={th}>Range / keys</th>
                  <th style={th}>What it does</th>
                </tr>
              </thead>
              <tbody>
                {group.rows.map((row) => (
                  <tr key={row.control}>
                    <td style={{ ...td, color: palette.amber, whiteSpace: "nowrap" }}>
                      {row.control}
                    </td>
                    <td
                      style={{
                        ...td,
                        color: palette.faint,
                        fontFamily: MONO,
                        fontSize: "0.78rem",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {row.range}
                    </td>
                    <td style={{ ...td, color: palette.muted }}>{row.effect}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
