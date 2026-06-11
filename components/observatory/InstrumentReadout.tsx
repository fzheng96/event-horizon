interface InstrumentReadoutProps {
  /** Camera Schwarzschild radius in units of M. */
  cameraR: number;
  fps: number;
  steps: number;
}

export function InstrumentReadout({
  cameraR,
  fps,
  steps,
}: InstrumentReadoutProps) {
  return (
    <aside
      className="hud hud-panel instrument-readout"
      aria-label="Instrument readout"
    >
      <Row label="Camera r" value={`${cameraR.toFixed(1)} M`} />
      <Row label="Frame rate" value={fps > 0 ? `${Math.round(fps)} fps` : "—"} />
      <Row label="Integration" value={steps > 0 ? `${steps} steps` : "—"} />
    </aside>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="readout-row">
      <span className="hud-label">{label}</span>
      <span className="readout-value">{value}</span>
    </div>
  );
}
