"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "event-horizon:observatory-visited";

export function FirstVisitOverlay() {
  const [visible, setVisible] = useState(false);

  // Visibility is decided after mount so the server render and the first
  // client render agree regardless of localStorage state.
  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === null) {
        setVisible(true);
      }
    } catch {
      // Storage can be unavailable in private browsing; showing the hint
      // again on a later visit is harmless.
      setVisible(true);
    }
  }, []);

  const dismiss = useCallback(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // If the flag cannot persist, the overlay simply reappears next visit.
    }
    setVisible(false);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [visible, dismiss]);

  if (!visible) return null;
  return (
    <div className="first-visit-overlay" onClick={dismiss}>
      <div
        className="first-visit-card"
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to the observatory"
        onClick={(event) => event.stopPropagation()}
      >
        <p>
          Drag to orbit — everything you see is computed from the geodesic
          equation.
        </p>
        <button type="button" autoFocus onClick={dismiss}>
          Begin observing
        </button>
      </div>
    </div>
  );
}
