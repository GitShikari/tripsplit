"use client";

import * as React from "react";
import { TOUR_STEPS, type TourStep } from "./steps";
import { clampStep } from "./tour-logic";
import { TourOverlay } from "./tour-overlay";

interface TourContextValue {
  active: boolean;
  index: number;
  total: number;
  step: TourStep | null;
  /** Starts (or restarts) from step 1. */
  start: () => void;
  stop: () => void;
}

const TourContext = React.createContext<TourContextValue | null>(null);

export function useTour(): TourContextValue {
  const ctx = React.useContext(TourContext);
  if (!ctx) throw new Error("useTour must be used inside <TourProvider>");
  return ctx;
}

const SEEN_KEY = "ts-tour-demo-seen";
// Lets the trip page paint and its first data requests settle before the spotlight measures anything.
const AUTO_START_DELAY_MS = 900;

function readSeen(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    // Storage blocked (private mode, strict settings): treat as seen so we never nag on every visit.
    return true;
  }
}

function markSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* storage unavailable; nothing to persist */
  }
}

/**
 * Guided tour for a trip. Mounted in the trip layout so it survives navigation between the trip's pages.
 * `autoStart` (demo trips only) opens it once per browser.
 */
export function TourProvider({
  tripId,
  autoStart,
  children,
}: {
  tripId: string;
  autoStart: boolean;
  children: React.ReactNode;
}) {
  const [active, setActive] = React.useState(false);
  const [index, setIndex] = React.useState(0);
  const total = TOUR_STEPS.length;

  const start = React.useCallback(() => {
    markSeen();
    setIndex(0);
    setActive(true);
  }, []);
  const stop = React.useCallback(() => setActive(false), []);
  const go = React.useCallback((delta: number) => setIndex((i) => clampStep(i + delta, total)), [total]);

  React.useEffect(() => {
    if (!autoStart || readSeen()) return;
    const timer = window.setTimeout(start, AUTO_START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [autoStart, start]);

  const step = active ? (TOUR_STEPS[index] ?? null) : null;
  const value = React.useMemo<TourContextValue>(
    () => ({ active, index, total, step, start, stop }),
    [active, index, total, step, start, stop],
  );

  return (
    <TourContext.Provider value={value}>
      {children}
      {step ? (
        <TourOverlay
          tripId={tripId}
          step={step}
          index={index}
          total={total}
          onNext={() => (index >= total - 1 ? stop() : go(1))}
          onBack={() => go(-1)}
          onStop={stop}
        />
      ) : null}
    </TourContext.Provider>
  );
}
