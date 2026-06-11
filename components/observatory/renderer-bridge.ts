import { RendererHarness } from "@/lib/render/shader";
import type { DiskColorRamp } from "@/lib/render/shader";
import {
  diskInnerRadius,
  diskOuterRadius,
  diskTemperature,
  sampleDiskColor,
} from "@/lib/physics/disk";

// This file is the single point of coupling between the Observatory UI and the
// WebGL renderer harness in lib/render/shader. The UI expects the harness to
// expose a constructor taking the target canvas, start/stop/dispose lifecycle
// methods, setParams accepting the fields of ObservatoryParams below, and
// getStats reporting the measured fps plus the integration step count actually
// in use (the harness owns automatic quality stepdown, so only it knows the
// true step count). If the harness API differs, reconcile it here rather than
// in the components.

/**
 * Disk color ramp built from the canonical physics tables so the GPU shader
 * and the CPU reference renderer share one color authority. The harness bakes
 * this function into its lookup texture; rNorm spans the disk band linearly
 * from the ISCO (0) to the outer edge (1), and the shader fixes M = 1.
 *
 * The ramp carries chromaticity times the emitted T^4 surface brightness only.
 * The g^3 relativistic beaming factor is applied separately by the shader,
 * matching the intensity = g^3 * T^4 split in lib/physics/disk.ts.
 */
const physicsDiskRamp: DiskColorRamp = (g, rNorm) => {
  const inner = diskInnerRadius(1);
  const r = inner + rNorm * (diskOuterRadius(1) - inner);
  const temperature = diskTemperature(r, 1);
  const [red, green, blue] = sampleDiskColor(g * temperature);
  const brightness = Math.pow(temperature, 4);
  return [red * brightness, green * brightness, blue * brightness];
};

export type QualityPreset = "low" | "medium" | "high" | "ultra";

export interface ObservatoryParams {
  /** Camera azimuth around the disk axis, in radians. */
  azimuth: number;
  /** Camera elevation above the equatorial plane, in radians. */
  elevation: number;
  /** Camera Schwarzschild radius in units of M; the shader fixes M = 1. */
  distance: number;
  diskEnabled: boolean;
  /** Linear exposure multiplier applied before tonemapping. */
  exposure: number;
  quality: QualityPreset;
  /** Photon-ring zoom mode: close framing plus maximum integration quality. */
  photonRing: boolean;
}

export interface ObservatoryStats {
  fps: number;
  steps: number;
}

export class ObservatoryRenderer {
  private readonly harness: RendererHarness;

  constructor(canvas: HTMLCanvasElement) {
    this.harness = new RendererHarness(canvas, { colorRamp: physicsDiskRamp });
  }

  start(): void {
    this.harness.start();
  }

  stop(): void {
    this.harness.stop();
  }

  dispose(): void {
    this.harness.dispose();
  }

  setParams(params: ObservatoryParams): void {
    this.harness.setParams(params);
  }

  getStats(): ObservatoryStats {
    const stats = this.harness.getStats();
    return {
      fps: Number.isFinite(stats.fps) ? stats.fps : 0,
      steps: Number.isFinite(stats.steps) ? Math.round(stats.steps) : 0,
    };
  }
}
