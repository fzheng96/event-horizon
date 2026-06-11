"use client";

import { useEffect, useRef, useState } from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react";

import { ObservatoryRenderer } from "./renderer-bridge";
import type { ObservatoryParams, ObservatoryStats } from "./renderer-bridge";

const ORBIT_RADIANS_PER_PIXEL = 0.005;
const KEY_ORBIT_STEP = 0.06;
const KEY_ZOOM_DELTA = 120;
const STATS_POLL_MS = 500;

interface ObservatoryCanvasProps {
  params: ObservatoryParams;
  onStats: (stats: ObservatoryStats) => void;
  onOrbit: (dAzimuth: number, dElevation: number) => void;
  onZoom: (wheelDeltaY: number) => void;
}

export default function ObservatoryCanvas({
  params,
  onStats,
  onOrbit,
  onZoom,
}: ObservatoryCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<ObservatoryRenderer | null>(null);
  const paramsRef = useRef(params);
  const onStatsRef = useRef(onStats);
  const onZoomRef = useRef(onZoom);
  const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(
    null,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onStatsRef.current = onStats;
  }, [onStats]);

  useEffect(() => {
    onZoomRef.current = onZoom;
  }, [onZoom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: ObservatoryRenderer;
    try {
      renderer = new ObservatoryRenderer(canvas);
    } catch {
      // WebGL2 context creation or shader compilation failed; show the notice.
      setFailed(true);
      return;
    }
    rendererRef.current = renderer;
    renderer.setParams(paramsRef.current);
    renderer.start();
    const statsTimer = window.setInterval(() => {
      onStatsRef.current(renderer.getStats());
    }, STATS_POLL_MS);
    return () => {
      window.clearInterval(statsTimer);
      rendererRef.current = null;
      renderer.stop();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    paramsRef.current = params;
    rendererRef.current?.setParams(params);
  }, [params]);

  // React registers wheel listeners passively, which makes preventDefault a
  // no-op, so the zoom handler is attached natively to stop page scrolling.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      onZoomRef.current(event.deltaY);
    };
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    // Dragging upward raises the camera above the disk plane.
    onOrbit(dx * ORBIT_RADIANS_PER_PIXEL, -dy * ORBIT_RADIANS_PER_PIXEL);
  };

  const endDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case "ArrowLeft":
        onOrbit(-KEY_ORBIT_STEP, 0);
        break;
      case "ArrowRight":
        onOrbit(KEY_ORBIT_STEP, 0);
        break;
      case "ArrowUp":
        onOrbit(0, KEY_ORBIT_STEP);
        break;
      case "ArrowDown":
        onOrbit(0, -KEY_ORBIT_STEP);
        break;
      case "+":
      case "=":
        onZoomRef.current(-KEY_ZOOM_DELTA);
        break;
      case "-":
      case "_":
        onZoomRef.current(KEY_ZOOM_DELTA);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <div
      className="observatory-canvas"
      tabIndex={0}
      role="application"
      aria-label="Black hole view. Drag to orbit, scroll to zoom, arrow keys to orbit."
      onKeyDown={handleKeyDown}
    >
      <canvas
        ref={canvasRef}
        className="render-surface"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      />
      {failed ? (
        <div className="hud-panel canvas-fallback">
          <p className="hud-label">Renderer unavailable</p>
          <p className="fallback-copy">
            This observatory traces light through curved spacetime on the GPU
            and needs a browser with WebGL2 enabled.
          </p>
        </div>
      ) : null}
    </div>
  );
}
