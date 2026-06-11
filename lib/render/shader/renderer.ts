/**
 * TypeScript harness for the GPU geodesic renderer: compiles the shaders,
 * drives a full-screen triangle, tracks canvas resizes, measures FPS, and
 * steps the integration quality down automatically when the frame rate drops
 * below 30fps, per the SPEC's renderer-harness contract.
 */
import { buildFragmentSource } from "./fragment";
import { VERTEX_SOURCE } from "./vertex";
import { UNIFORM_NAMES, type UniformName } from "./uniforms";
import {
  DEFAULT_PARAMS,
  MIN_CAMERA_DISTANCE_M,
  photonRingFovY,
  QUALITY_ORDER,
  QUALITY_PRESETS,
  type QualityPreset,
  type QualitySettings,
  type RendererParams,
} from "./presets";
import {
  buildRampLut,
  defaultDiskRamp,
  RAMP_G_SAMPLES,
  RAMP_R_SAMPLES,
  type DiskColorRamp,
} from "./colorRamp";
import { MAX_ELEVATION, orbitCamera } from "./camera";

export interface RenderStats {
  /** Smoothed frames per second. */
  fps: number;
  /** RK4 steps per ray at the currently effective quality. */
  steps: number;
  /** The currently effective quality preset (may be lower than requested). */
  quality: QualityPreset;
  /** True when the harness lowered the quality below what was requested. */
  autoStepped: boolean;
  /** Camera distance in units of M, for the instrument readout. */
  cameraDistanceM: number;
}

export interface RendererOptions {
  /**
   * Disk color ramp to bake into the lookup texture. The Observatory page
   * should pass the table from lib/physics/disk.ts here so the GPU and CPU
   * renderers share one color authority; the built-in default is used
   * otherwise.
   */
  colorRamp?: DiskColorRamp;
  /** Called roughly twice per second with fresh stats while the loop runs. */
  onStats?: (stats: RenderStats) => void;
  /**
   * Cap on devicePixelRatio. The shader cost scales with physical pixels, so
   * rendering at full 3x retina density buys little and costs a lot; 1.5 is a
   * good balance.
   */
  maxPixelRatio?: number;
}

/** Frame-rate floor under which the harness lowers the quality preset. */
const STEPDOWN_FPS = 30;
/** Number of frames between automatic-quality evaluations, long enough to ride out one-frame hitches. */
const STEPDOWN_CHECK_FRAMES = 60;
/** Milliseconds between onStats callbacks. */
const STATS_INTERVAL_MS = 500;

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(Math.max(x, lo), hi);
}

export class RendererHarness {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly colorRamp: DiskColorRamp;
  private readonly onStats: ((stats: RenderStats) => void) | undefined;
  private readonly maxPixelRatio: number;

  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private rampTexture: WebGLTexture | null = null;
  private uniformLocations: Record<
    UniformName,
    WebGLUniformLocation | null
  > | null = null;

  private currentParams: RendererParams = { ...DEFAULT_PARAMS };
  private effectiveQuality: QualityPreset = DEFAULT_PARAMS.quality;
  private autoStepped = false;

  private rafHandle: number | null = null;
  private lastFrameTime: number | null = null;
  private smoothedFrameMs: number | null = null;
  private framesSinceQualityCheck = 0;
  private msSinceStats = 0;
  private contextLost = false;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  private readonly handleContextLost = (event: Event): void => {
    // Preventing the default keeps the context restorable, after which the
    // restored handler rebuilds every GPU object.
    event.preventDefault();
    this.contextLost = true;
  };

  private readonly handleContextRestored = (): void => {
    this.contextLost = false;
    this.initGpuObjects();
  };

  constructor(canvas: HTMLCanvasElement, options: RendererOptions = {}) {
    this.canvas = canvas;
    this.colorRamp = options.colorRamp ?? defaultDiskRamp;
    this.onStats = options.onStats;
    this.maxPixelRatio = options.maxPixelRatio ?? 1.5;

    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    });
    if (!gl) {
      throw new Error(
        "WebGL2 is required for the geodesic renderer but is not available on this canvas.",
      );
    }
    this.gl = gl;

    canvas.addEventListener("webglcontextlost", this.handleContextLost);
    canvas.addEventListener("webglcontextrestored", this.handleContextRestored);

    this.initGpuObjects();

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.syncSize());
      this.resizeObserver.observe(canvas);
    }
    this.syncSize();
  }

  /** A defensive copy of the current parameters (quality is the requested preset, not the effective one). */
  get params(): RendererParams {
    return { ...this.currentParams };
  }

  /** The quality actually in use, which the automatic stepdown may have lowered. */
  get activeQuality(): QualityPreset {
    return this.effectiveQuality;
  }

  /**
   * Merges new parameters with clamping. Setting quality explicitly resets
   * the automatic stepdown, so a user choice always wins until the frame rate
   * forces the issue again.
   */
  setParams(partial: Partial<RendererParams>): void {
    const next = { ...this.currentParams, ...partial };
    next.elevation = clamp(next.elevation, -MAX_ELEVATION, MAX_ELEVATION);
    next.distance = Math.max(next.distance, MIN_CAMERA_DISTANCE_M);
    next.fovY = clamp(next.fovY, 0.15, 2.6);
    next.exposure = clamp(next.exposure, 0.01, 20);
    this.currentParams = next;
    if (partial.quality !== undefined) {
      this.effectiveQuality = partial.quality;
      this.autoStepped = false;
    }
  }

  /** Starts the continuous render loop; safe to call when already running. */
  start(): void {
    if (this.rafHandle !== null || this.disposed) {
      return;
    }
    const loop = (timestamp: number): void => {
      this.rafHandle = requestAnimationFrame(loop);
      this.tick(timestamp);
    };
    this.rafHandle = requestAnimationFrame(loop);
  }

  /** Stops the loop without releasing any GPU resources. */
  stop(): void {
    if (this.rafHandle !== null) {
      cancelAnimationFrame(this.rafHandle);
      this.rafHandle = null;
    }
    this.lastFrameTime = null;
  }

  /** Renders a single frame outside the loop, e.g. after a parameter change while paused. */
  renderOnce(): void {
    this.syncSize();
    this.render();
  }

  /** Stops the loop and releases every GPU and DOM resource this instance owns. */
  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.stop();
    this.disposed = true;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    this.canvas.removeEventListener(
      "webglcontextrestored",
      this.handleContextRestored,
    );
    const { gl } = this;
    if (this.program) gl.deleteProgram(this.program);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.rampTexture) gl.deleteTexture(this.rampTexture);
    this.program = null;
    this.vao = null;
    this.rampTexture = null;
    this.uniformLocations = null;
  }

  /**
   * Compiles and links the program against the given context and reports the
   * outcome without keeping any resources. This exists so an integration
   * check (headless or manual) can verify that the GLSL actually compiles on
   * a real WebGL2 implementation, per the SPEC quality bar.
   */
  static compileCheck(gl: WebGL2RenderingContext): { ok: boolean; log: string } {
    try {
      const program = RendererHarness.createProgram(gl);
      gl.deleteProgram(program);
      return { ok: true, log: "Shader program compiled and linked cleanly." };
    } catch (error) {
      return { ok: false, log: error instanceof Error ? error.message : String(error) };
    }
  }

  private static compileShader(
    gl: WebGL2RenderingContext,
    type: number,
    source: string,
    label: string,
  ): WebGLShader {
    const shader = gl.createShader(type);
    if (!shader) {
      throw new Error(`Failed to allocate the ${label} shader object.`);
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) ?? "(no info log)";
      gl.deleteShader(shader);
      throw new Error(`The ${label} shader failed to compile:\n${log}`);
    }
    return shader;
  }

  private static createProgram(gl: WebGL2RenderingContext): WebGLProgram {
    const vertex = RendererHarness.compileShader(
      gl,
      gl.VERTEX_SHADER,
      VERTEX_SOURCE,
      "vertex",
    );
    const fragment = RendererHarness.compileShader(
      gl,
      gl.FRAGMENT_SHADER,
      buildFragmentSource(),
      "fragment",
    );
    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      throw new Error("Failed to allocate the shader program object.");
    }
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    // The shader objects are no longer needed once the program links; flag
    // them for deletion regardless of the outcome.
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) ?? "(no info log)";
      gl.deleteProgram(program);
      throw new Error(`The shader program failed to link:\n${log}`);
    }
    return program;
  }

  /** Builds (or rebuilds, after context restoration) the program, VAO, uniform table, and ramp texture. */
  private initGpuObjects(): void {
    const { gl } = this;
    this.program = RendererHarness.createProgram(gl);

    const locations = {} as Record<UniformName, WebGLUniformLocation | null>;
    for (const name of UNIFORM_NAMES) {
      locations[name] = gl.getUniformLocation(this.program, name);
    }
    this.uniformLocations = locations;

    // The full-screen triangle reads no attributes, but binding a VAO keeps
    // this pass from disturbing or depending on external attribute state.
    this.vao = gl.createVertexArray();

    this.rampTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.rampTexture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      RAMP_G_SAMPLES,
      RAMP_R_SAMPLES,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      buildRampLut(this.colorRamp),
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** Matches the drawing buffer to the canvas layout size times the capped pixel ratio. */
  private syncSize(): void {
    const dpr = Math.min(
      typeof window !== "undefined" ? window.devicePixelRatio : 1,
      this.maxPixelRatio,
    );
    const width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  private tick(timestamp: number): void {
    if (this.lastFrameTime !== null) {
      const dt = timestamp - this.lastFrameTime;
      // An exponential moving average smooths scheduler jitter without going
      // stale the way a long fixed window would.
      this.smoothedFrameMs =
        this.smoothedFrameMs === null
          ? dt
          : this.smoothedFrameMs * 0.9 + dt * 0.1;
      this.msSinceStats += dt;
      this.framesSinceQualityCheck += 1;

      if (this.framesSinceQualityCheck >= STEPDOWN_CHECK_FRAMES) {
        this.framesSinceQualityCheck = 0;
        const fps = 1000 / this.smoothedFrameMs;
        // Photon-ring mode is an explicit request for maximum quality, so the
        // automatic stepdown stands aside while it is active.
        if (fps < STEPDOWN_FPS && !this.currentParams.photonRing) {
          this.stepDownQuality();
        }
      }

      if (this.msSinceStats >= STATS_INTERVAL_MS) {
        this.msSinceStats = 0;
        this.emitStats();
      }
    }
    this.lastFrameTime = timestamp;
    this.render();
  }

  /**
   * Lowers the effective quality one notch. The harness never steps back up
   * on its own, because oscillating between presets is far more distracting
   * than a steady lower quality; an explicit setParams quality choice resets.
   */
  private stepDownQuality(): void {
    const index = QUALITY_ORDER.indexOf(this.effectiveQuality);
    if (index > 0) {
      const lower = QUALITY_ORDER[index - 1];
      if (lower !== undefined) {
        this.effectiveQuality = lower;
        this.autoStepped = true;
      }
    }
  }

  /** The integration settings actually in use; photon-ring mode forces the top preset. */
  private activePreset(): QualitySettings {
    return this.currentParams.photonRing
      ? QUALITY_PRESETS.ultra
      : QUALITY_PRESETS[this.effectiveQuality];
  }

  /** Current stats, also available synchronously for instrument readouts that poll. */
  getStats(): RenderStats {
    return {
      fps: this.smoothedFrameMs === null ? 0 : 1000 / this.smoothedFrameMs,
      steps: this.activePreset().steps,
      quality: this.currentParams.photonRing ? "ultra" : this.effectiveQuality,
      autoStepped: this.autoStepped,
      cameraDistanceM: this.currentParams.distance,
    };
  }

  private emitStats(): void {
    if (!this.onStats || this.smoothedFrameMs === null) {
      return;
    }
    this.onStats(this.getStats());
  }

  private render(): void {
    if (this.disposed || this.contextLost) {
      return;
    }
    const { gl } = this;
    const u = this.uniformLocations;
    if (!this.program || !u) {
      return;
    }

    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    const p = this.currentParams;
    const preset = this.activePreset();
    const cam = orbitCamera(p.azimuth, p.elevation, p.distance);
    // Photon-ring mode frames the shadow edge with a field of view derived
    // from the shadow's angular size at the current distance, so the ring
    // stays in frame whether the camera is far out or diving in; leaving the
    // mode restores the exact previous composition.
    const fovY = p.photonRing ? photonRingFovY(p.distance) : p.fovY;

    gl.uniform2f(u.uResolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform3f(u.uCamPos, ...cam.position);
    gl.uniform3f(u.uCamRight, ...cam.right);
    gl.uniform3f(u.uCamUp, ...cam.up);
    gl.uniform3f(u.uCamForward, ...cam.forward);
    gl.uniform1f(u.uFovY, fovY);
    // The SPEC fixes M = 1; apparent scale comes from the camera distance.
    gl.uniform1f(u.uM, 1.0);
    gl.uniform1i(u.uDiskEnabled, p.diskEnabled ? 1 : 0);
    gl.uniform1i(u.uSteps, preset.steps);
    gl.uniform1f(u.uStepPhi, preset.stepPhi);
    gl.uniform1f(u.uExposure, p.exposure);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.rampTexture);
    gl.uniform1i(u.uDiskRamp, 0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }
}
