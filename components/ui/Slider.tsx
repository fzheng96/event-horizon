"use client";

import { useId } from "react";

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** Preformatted value text shown beside the label (e.g. "×1.25", "+0.5 EV"). */
  display: string;
  onChange: (value: number) => void;
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: SliderProps) {
  const id = useId();
  return (
    <div className="slider-field">
      <div className="slider-head">
        <label className="hud-label" htmlFor={id}>
          {label}
        </label>
        <span className="readout-value">{display}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}
