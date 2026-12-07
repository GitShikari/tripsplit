"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { revalidateTrip } from "./hooks";
import { ApiClientError } from "./http";

export type SyncStatus = "live" | "syncing" | "offline";

const POLL_MS = 3_000;
const MAX_BACKOFF_MS = 30_000;

/**
 * Near-real-time sync: polls the trip's `rev` every 3 s while the tab is
 * visible (and immediately on focus / coming back online), and revalidates
 * every SWR key for the trip when it changes. Backs off exponentially on errors.
 */
export function useTripSync(tripId: string | null | undefined): {
  status: SyncStatus;
  lastSyncedAt: Date | null;
} {
  const [status, setStatus] = useState<SyncStatus>("syncing");
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const revRef = useRef<number | null>(null);

  useEffect(() => {
    if (!tripId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight: AbortController | null = null;
    let failures = 0;
    revRef.current = null;

    const schedule = (ms: number) => {
      clearTimeout(timer);
      if (cancelled || document.visibilityState !== "visible") return;
      timer = setTimeout(poll, ms);
    };

    async function poll() {
      if (cancelled || inFlight) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setStatus("offline");
        return; // the `online` event restarts polling
      }
      const ctrl = new AbortController();
      inFlight = ctrl;
      try {
        const { rev } = await api.getRev(tripId as string, ctrl.signal);
        if (cancelled) return;
        failures = 0;
        const previous = revRef.current;
        revRef.current = rev;
        if (previous !== null && previous !== rev) {
          setStatus("syncing");
          await revalidateTrip(tripId as string);
          if (cancelled) return;
        }
        setStatus("live");
        setLastSyncedAt(new Date());
        schedule(POLL_MS);
      } catch (e) {
        if (cancelled || (e instanceof DOMException && e.name === "AbortError")) return;
        failures += 1;
        setStatus("offline");
        // Lost access or the trip is gone: keep checking, but rarely.
        const permanent = e instanceof ApiClientError && e.status >= 400 && e.status < 500;
        schedule(permanent ? MAX_BACKOFF_MS : Math.min(POLL_MS * 2 ** failures, MAX_BACKOFF_MS));
      } finally {
        if (inFlight === ctrl) inFlight = null;
      }
    }

    const pollNow = () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") void poll();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") pollNow();
      else {
        clearTimeout(timer);
        inFlight?.abort();
      }
    };
    const onOffline = () => {
      clearTimeout(timer);
      setStatus("offline");
    };

    pollNow();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", pollNow);
    window.addEventListener("online", pollNow);
    window.addEventListener("offline", onOffline);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      inFlight?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", pollNow);
      window.removeEventListener("online", pollNow);
      window.removeEventListener("offline", onOffline);
    };
  }, [tripId]);

  return { status, lastSyncedAt };
}
