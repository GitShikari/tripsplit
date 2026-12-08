"use client";

import { Lock, Plus } from "lucide-react";
import type { StopDTO } from "@/lib/contracts";
import { useTrip } from "@/lib/client/hooks";
import { cn } from "@/lib/utils";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { ModePickerSheet } from "./mode-picker";
import { RouteMapPanel, RouteViewSwitch } from "./route-map-panel";
import { RouteSkeleton } from "./route-skeleton";
import { RouteSummary } from "./route-summary";
import { RouteTimeline } from "./route-timeline";
import { StopSheet } from "./stop-sheet";
import { SuggestionsSheet } from "./suggestions-sheet";
import { useRoutePlanner } from "./use-route-planner";

export function RoutePlanner({ tripId }: { tripId: string }) {
  const { data, error, mutate } = useTrip(tripId);
  const detail = data && data.trip.id === tripId ? data : undefined;

  if (!detail) {
    if (error) {
      return (
        <PageContainer size="wide" className="pb-bottom-nav">
          <ErrorState error={error} title="Couldn't load the route" onRetry={() => mutate()} />
        </PageContainer>
      );
    }
    return (
      <PageContainer size="wide" className="pb-bottom-nav">
        <RouteSkeleton />
      </PageContainer>
    );
  }

  const canEdit = detail.me.status === "active" && detail.trip.status === "active";
  const readOnlyReason =
    detail.trip.status !== "active"
      ? "This trip is closed, so the route can't be changed. An admin can reopen it."
      : detail.me.status !== "active"
        ? "You've left this trip, so you can view the route but not change it."
        : null;

  return (
    <RoutePlannerView
      tripId={tripId}
      stops={detail.trip.stops}
      routeVersion={detail.trip.routeVersion}
      canEdit={canEdit}
      readOnlyReason={readOnlyReason}
    />
  );
}

function RoutePlannerView({
  tripId,
  stops,
  routeVersion,
  canEdit,
  readOnlyReason,
}: {
  tripId: string;
  stops: StopDTO[];
  routeVersion: number;
  canEdit: boolean;
  readOnlyReason: string | null;
}) {
  const {
    actions,
    view,
    setView,
    selectedId,
    setSelectedId,
    sheet,
    setSheet,
    leg,
    legOpen,
    setLegOpen,
    legFrom,
    legTo,
    openLegPicker,
    mapVisible,
    mapWanted,
    mapRef,
    ideasStop,
    setIdeasFor,
    suggestionsCache,
    reorder,
    deleteStop,
    changeMode,
    select,
    stopActions,
  } = useRoutePlanner({ tripId, stops, routeVersion });

  return (
    <PageContainer size="wide" className="pb-bottom-nav flex flex-col gap-5 sm:gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-bold sm:text-xl">Route</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {canEdit
              ? "Drag stops to reorder, tap a travel mode to change it. Everyone sees edits live."
              : "The stops and legs of this trip, in order."}
          </p>
        </div>
        {canEdit ? (
          <Button onClick={() => setSheet({ kind: "add" })} className="w-full sm:w-auto">
            <Plus aria-hidden />
            Add stop
          </Button>
        ) : null}
      </div>

      {readOnlyReason ? (
        <p className="flex items-start gap-2.5 rounded-lg border bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
          <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
          {readOnlyReason}
        </p>
      ) : null}

      <RouteSummary stops={stops} />

      <RouteViewSwitch view={view} onViewChange={setView} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start lg:gap-8">
        <section aria-label="Timeline" data-tour="route-timeline" className={cn(view === "timeline" ? "block" : "hidden", "lg:block")}>
          <RouteTimeline
            stops={stops}
            canEdit={canEdit}
            selectedId={selectedId}
            onReorder={reorder}
            onChangeMode={openLegPicker}
            onAddAfter={(afterStopId) => setSheet({ kind: "add", afterStopId })}
            stopActions={stopActions}
          />
        </section>

        <section
          aria-label="Map"
          data-tour="route-map"
          ref={mapRef}
          className={cn(
            view === "map" ? "flex" : "hidden",
            "scroll-mt-32 flex-col gap-3 lg:sticky lg:top-32 lg:flex",
          )}
        >
          <RouteMapPanel
            stops={stops}
            canEdit={canEdit}
            selectedId={selectedId}
            mapVisible={mapVisible}
            mapWanted={mapWanted}
            onSelect={(id) => select(id, "map")}
            onFindLocation={(stopId) => setSheet({ kind: "edit", stopId, focusPlace: true })}
          />
        </section>
      </div>

      <StopSheet
        target={sheet}
        onClose={() => setSheet(null)}
        stops={stops}
        actions={actions}
        onDelete={deleteStop}
        onSaved={(id) => setSelectedId(id)}
      />
      <ModePickerSheet
        open={legOpen && Boolean(legFrom && legTo)}
        onOpenChange={setLegOpen}
        fromName={legFrom?.name ?? ""}
        toName={legTo?.name ?? ""}
        value={legFrom?.modeToNext ?? "car"}
        onSelect={(mode) => leg && changeMode(leg.fromId, mode)}
      />
      <SuggestionsSheet
        tripId={tripId}
        stop={ideasStop}
        onClose={() => setIdeasFor(null)}
        cache={suggestionsCache}
      />
    </PageContainer>
  );
}
