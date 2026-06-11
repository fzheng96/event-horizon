"use client";

import { Segmented } from "@/components/ui/Segmented";
import { Slider } from "@/components/ui/Slider";
import { Toggle } from "@/components/ui/Toggle";

import {
  MAX_EXPOSURE_STOPS,
  MAX_MASS_SCALE,
  MIN_EXPOSURE_STOPS,
  MIN_MASS_SCALE,
} from "./camera";
import type { QualityPreset } from "./renderer-bridge";

const QUALITY_OPTIONS = [
  "low",
  "medium",
  "high",
  "ultra",
] as const satisfies readonly QualityPreset[];

interface ControlPanelProps {
  massScale: number;
  onMassScaleChange: (value: number) => void;
  exposureStops: number;
  onExposureStopsChange: (value: number) => void;
  diskEnabled: boolean;
  onDiskToggle: () => void;
  photonRing: boolean;
  onPhotonRingToggle: () => void;
  quality: QualityPreset;
  onQualityChange: (value: QualityPreset) => void;
}

export function ControlPanel({
  massScale,
  onMassScaleChange,
  exposureStops,
  onExposureStopsChange,
  diskEnabled,
  onDiskToggle,
  photonRing,
  onPhotonRingToggle,
  quality,
  onQualityChange,
}: ControlPanelProps) {
  const exposureDisplay = `${exposureStops >= 0 ? "+" : ""}${exposureStops.toFixed(1)} EV`;
  return (
    <div className="hud hud-panel control-panel">
      <Slider
        label="Mass scale"
        value={massScale}
        min={MIN_MASS_SCALE}
        max={MAX_MASS_SCALE}
        step={0.05}
        display={`×${massScale.toFixed(2)}`}
        onChange={onMassScaleChange}
      />
      <Slider
        label="Exposure"
        value={exposureStops}
        min={MIN_EXPOSURE_STOPS}
        max={MAX_EXPOSURE_STOPS}
        step={0.1}
        display={exposureDisplay}
        onChange={onExposureStopsChange}
      />
      <Toggle label="Accretion disk" active={diskEnabled} onToggle={onDiskToggle} />
      <Toggle
        label="Photon ring"
        active={photonRing}
        onToggle={onPhotonRingToggle}
      />
      <div className="quality-field">
        <span className="hud-label">Integration</span>
        {/* Photon-ring mode forces the highest preset, so the picker locks. */}
        <Segmented
          options={QUALITY_OPTIONS}
          value={photonRing ? "ultra" : quality}
          onChange={onQualityChange}
          disabled={photonRing}
        />
      </div>
    </div>
  );
}
