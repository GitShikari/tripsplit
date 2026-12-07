"use client";

import * as React from "react";
import { mutate } from "swr";
import { toast } from "sonner";
import type { StopDTO, TripDetailResponse, TripDTO, TripResponse } from "@/lib/contracts";
import { api, type CreateStopBody, type UpdateStopBody } from "@/lib/client/api";
import { keys, revalidateTrip } from "@/lib/client/hooks";
import { ApiClientError } from "@/lib/client/http";
import { toastError } from "@/lib/client/errors";

type Detail = TripDetailResponse | undefined;

/**
 * Route mutations with SWR optimistic updates. SWR's mutate() discards revalidations that
 * started before the mutation, so the live-sync poller can't flash stale data over an
 * in-flight edit; on failure the cache rolls back to the pre-edit snapshot.
 */
export function useRouteActions(tripId: string) {
  const key = keys.trip(tripId);

  const run = React.useCallback(
    async (
      request: () => Promise<TripResponse>,
      optimistic?: (trip: TripDTO) => TripDTO,
    ): Promise<TripDTO> => {
      let fresh: TripDTO | null = null;
      try {
        await mutate<TripDetailResponse, TripResponse>(
          key,
          async () => {
            const res = await request();
            fresh = res.trip;
            return res;
          },
          {
            optimisticData: optimistic
              ? (current: Detail) => (current ? { ...current, trip: optimistic(current.trip) } : (current as never))
              : undefined,
            populateCache: (res, current) => (current ? { ...current, trip: res.trip } : (current as never)),
            rollbackOnError: true,
            revalidate: false,
          },
        );
      } finally {
        // Activity, summaries (stop names on expenses) and the trip list all depend on the route.
        void revalidateTrip(tripId);
      }
      if (!fresh) throw new Error("No trip returned");
      return fresh;
    },
    [key, tripId],
  );

  const updateStop = React.useCallback(
    (stopId: string, patch: UpdateStopBody) =>
      run(
        () => api.updateStop(tripId, stopId, patch),
        (trip) => ({ ...trip, stops: trip.stops.map((s) => (s.id === stopId ? { ...s, ...patch } : s)) }),
      ),
    [run, tripId],
  );

  const createStop = React.useCallback((body: CreateStopBody) => run(() => api.createStop(tripId, body)), [run, tripId]);

  const deleteStop = React.useCallback(
    (stopId: string) =>
      run(
        () => api.deleteStop(tripId, stopId),
        (trip) => ({ ...trip, stops: trip.stops.filter((s) => s.id !== stopId) }),
      ),
    [run, tripId],
  );

  // Reorders are compare-and-set on routeVersion. Two quick moves (e.g. "Move up" twice) would
  // otherwise both send the version the user saw and the second would 409, so they run one at a
  // time and a queued one builds on the version its predecessor returned.
  const reorderQueue = React.useRef<Promise<unknown>>(Promise.resolve());
  const inFlight = React.useRef(0);
  const lastVersion = React.useRef<number | null>(null);

  const reorderNow = React.useCallback(
    async (orderedIds: string[], routeVersion: number): Promise<boolean> => {
      try {
        const trip = await run(
          () => api.reorderStops(tripId, { orderedIds, routeVersion }),
          (trip) => {
            const byId = new Map(trip.stops.map((s) => [s.id, s]));
            const stops = orderedIds.map((id) => byId.get(id)).filter((s): s is StopDTO => Boolean(s));
            return stops.length === trip.stops.length ? { ...trip, stops } : trip;
          },
        );
        lastVersion.current = trip.routeVersion;
        return true;
      } catch (e) {
        lastVersion.current = null;
        if (e instanceof ApiClientError && e.code === "CONFLICT") {
          toast.error("The route was changed by someone else — showing the latest. Try again.");
        } else {
          toastError(e, "Couldn't reorder stops");
        }
        return false;
      }
    },
    [run, tripId],
  );

  /** Returns false (after toasting) when the reorder didn't go through. */
  const reorder = React.useCallback(
    (orderedIds: string[], routeVersion: number): Promise<boolean> => {
      const queued = inFlight.current > 0;
      inFlight.current += 1;
      const task = reorderQueue.current.then(() =>
        reorderNow(orderedIds, queued && lastVersion.current !== null ? lastVersion.current : routeVersion),
      );
      reorderQueue.current = task;
      return task.finally(() => {
        inFlight.current -= 1;
        if (inFlight.current === 0) lastVersion.current = null;
      });
    },
    [reorderNow],
  );

  return { updateStop, createStop, deleteStop, reorder };
}

export type RouteActions = ReturnType<typeof useRouteActions>;
