"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ControlPanel } from "./ControlPanel";
import { FirstVisitOverlay } from "./FirstVisitOverlay";
import { InstrumentReadout } from "./InstrumentReadout";
import {
  applyZoom,
  clampElevation,
  effectiveDistance,
  ringDistance,
  stopsToExposure,
} from "./camera";
import type {
  ObservatoryParams,
  ObservatoryStats,
  QualityPreset,
} from "./renderer-bridge";

// The canvas component constructs the WebGL harness, so it loads client-only.
const ObservatoryCanvas = dynamic(() => import("./ObservatoryCanvas"), {
  ssr: false,
});

const RING_TRANSITION_MS = 700;

interface ViewState {
  azimuth: number;
  elevation: number;
  distance: number;
}

export function Observatory() {
  // The default view sits slightly above the disk plane so the far side of
  // the disk appears lensed over the top of the shadow.
  const [view, setView] = useState<ViewState>({
    azimuth: 0.65,
    elevation: 0.14,
    distance: 40,
  });
  const [massScale, setMassScale] = useState(1);
  const [exposureStops, setExposureStops] = useState(0);
  const [diskEnabled, setDiskEnabled] = useState(true);
  const [photonRing, setPhotonRing] = useState(false);
  const [quality, setQuality] = useState<QualityPreset>("high");
  const [stats, setStats] = useState<ObservatoryStats>({ fps: 0, steps: 0 });
  const [ringBlend, setRingBlend] = useState(0);
  const ringBlendRef = useRef(0);

  // Toggling photon-ring mode animates the camera between the free distance
  // and the close-in framing instead of jump-cutting.
  useEffect(() => {
    const target = photonRing ? 1 : 0;
    const start = ringBlendRef.current;
    if (start === target) return;
    const t0 = performance.now();
    let raf = requestAnimationFrame(function step(now: number) {
      const t = Math.min(1, (now - t0) / RING_TRANSITION_MS);
      const value = start + (target - start) * t;
      ringBlendRef.current = value;
      setRingBlend(value);
      if (t < 1) raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [photonRing]);

  const handleOrbit = useCallback((dAzimuth: number, dElevation: number) => {
    setView((v) => ({
      ...v,
      azimuth: v.azimuth + dAzimuth,
      elevation: clampElevation(v.elevation + dElevation),
    }));
  }, []);

  const handleZoom = useCallback((wheelDeltaY: number) => {
    setView((v) => ({ ...v, distance: applyZoom(v.distance, wheelDeltaY) }));
  }, []);

  const handleStats = useCallback((next: ObservatoryStats) => {
    setStats(next);
  }, []);

  const distance = ringDistance(
    effectiveDistance(view.distance, massScale),
    ringBlend,
  );

  const params = useMemo<ObservatoryParams>(
    () => ({
      azimuth: view.azimuth,
      elevation: view.elevation,
      distance,
      diskEnabled,
      exposure: stopsToExposure(exposureStops),
      quality: photonRing ? "ultra" : quality,
      photonRing,
    }),
    [
      view.azimuth,
      view.elevation,
      distance,
      diskEnabled,
      exposureStops,
      quality,
      photonRing,
    ],
  );

  return (
    <main className="observatory-root">
      <ObservatoryCanvas
        params={params}
        onStats={handleStats}
        onOrbit={handleOrbit}
        onZoom={handleZoom}
      />
      <InstrumentReadout
        cameraR={distance}
        fps={stats.fps}
        steps={stats.steps}
      />
      <ControlPanel
        massScale={massScale}
        onMassScaleChange={setMassScale}
        exposureStops={exposureStops}
        onExposureStopsChange={setExposureStops}
        diskEnabled={diskEnabled}
        onDiskToggle={() => setDiskEnabled((value) => !value)}
        photonRing={photonRing}
        onPhotonRingToggle={() => setPhotonRing((value) => !value)}
        quality={quality}
        onQualityChange={setQuality}
      />
      <FirstVisitOverlay />
    </main>
  );
}
