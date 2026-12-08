"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { toast } from "sonner";
import { ListOrdered, Lock, LocateFixed, Map as MapIcon, MapPinned, Plus } from "lucide-react";
import type { StopDTO, TravelMode } from "@/lib/contracts";
import { useTrip } from "@/lib/client/hooks";
import { toastError } from "@/lib/client/errors";
import { cn } from "@/lib/utils";
import { PageContainer } from "@/components/layout/page-container";
import { useConfirm } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { TRAVEL_MODE_META } from "@/components/ui/travel-mode-icon";
import { ModePickerSheet } from "./mode-picker";
import { RouteSkeleton } from "./route-skeleton";
import { RouteSummary } from "./route-summary";
import { RouteTimeline } from "./route-timeline";
import { StopSheet, type StopSheetTarget } from "./stop-sheet";
import type { StopCardActions } from "./stop-card";
import { SuggestionsSheet, type SuggestionsCache } from "./suggestions-sheet";
import { useRouteActions } from "./use-route-actions";

const RouteMap = dynamic(() => import("./route-map"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
});

type View = "timeline" | "map";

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
  const actions = useRouteActions(tripId);
  const confirm = useConfirm();
  const [view, setView] = React.useState<View>("timeline");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [sheet, setSheet] = React.useState<StopSheetTarget | null>(null);
  // The leg stays set while the picker animates closed, so its title doesn't blank out.
  const [leg, setLeg] = React.useState<{ fromId: string; toId: string } | null>(null);
  const [legOpen, setLegOpen] = React.useState(false);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const mapVisible = isDesktop || view === "map";
  // Phones only download Leaflet and tiles once someone actually opens the map.
  const [mapWanted, setMapWanted] = React.useState(false);
  if (mapVisible && !mapWanted) setMapWanted(true);
  const [ideasFor, setIdeasFor] = React.useState<string | null>(null);
  const suggestionsCache = React.useRef<SuggestionsCache>(new Map());
  const mapRef = React.useRef<HTMLDivElement>(null);

  const byId = React.useMemo(() => new Map(stops.map((s) => [s.id, s])), [stops]);
  const located = stops.filter((s) => s.lat != null && s.lng != null);
  const unlocated = stops.filter((s) => s.lat == null || s.lng == null);

  // Keep the latest values for callbacks handed to memoised children.
  const latest = React.useRef({ stops, routeVersion });
  latest.current = { stops, routeVersion };

  const reorder = React.useCallback(
    (orderedIds: string[]) => {
      void actions.reorder(orderedIds, latest.current.routeVersion);
    },
    [actions],
  );

  const move = React.useCallback(
    (stopId: string, delta: -1 | 1) => {
      const ids = latest.current.stops.map((s) => s.id);
      const i = ids.indexOf(stopId);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= ids.length) return;
      const next = [...ids];
      const a = next[i];
      const b = next[j];
      if (a === undefined || b === undefined) return;
      next[i] = b;
      next[j] = a;
      void actions.reorder(next, latest.current.routeVersion).then((ok) => {
        if (ok) toast.success(delta < 0 ? "Moved up" : "Moved down");
      });
    },
    [actions],
  );

  const deleteStop = React.useCallback(
    async (stop: StopDTO): Promise<boolean> => {
      if (latest.current.stops.length <= 2) {
        toast.error("A route needs at least two stops. Add another stop before deleting this one.");
        return false;
      }
      const ok = await confirm({
        title: `Delete ${stop.name}?`,
        description: "It's removed from the route for everyone in the trip. Expenses linked to it are kept.",
        confirmLabel: "Delete stop",
        tone: "danger",
      });
      if (!ok) return false;
      try {
        await actions.deleteStop(stop.id);
        toast.success(`${stop.name} removed from the route`);
        setSelectedId((id) => (id === stop.id ? null : id));
        return true;
      } catch (e) {
        toastError(e, "Couldn't delete stop");
        return false;
      }
    },
    [actions, confirm],
  );

  const changeMode = (fromId: string, mode: TravelMode) => {
    const from = byId.get(fromId);
    if (!from || from.modeToNext === mode) return;
    actions
      .updateStop(fromId, { modeToNext: mode })
      .then(() => toast.success(`Travel mode set to ${TRAVEL_MODE_META[mode].shortLabel.toLowerCase()}`))
      .catch((e: unknown) => toastError(e, "Couldn't change travel mode"));
  };

  const select = React.useCallback((id: string, from: "list" | "map") => {
    setSelectedId(id);
    if (from === "map" && window.matchMedia("(min-width: 1024px)").matches) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById(`stop-${id}`)?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    }
  }, []);

  const showOnMap = (id: string) => {
    setSelectedId(id);
    setView("map");
    requestAnimationFrame(() => mapRef.current?.scrollIntoView({ block: "nearest" }));
  };

  const stopActions = (stop: StopDTO): StopCardActions => ({
    onSelect: () => select(stop.id, "list"),
    onEdit: () => setSheet({ kind: "edit", stopId: stop.id }),
    onFindLocation: () => setSheet({ kind: "edit", stopId: stop.id, focusPlace: true }),
    onIdeas: () => setIdeasFor(stop.id),
    onShowOnMap: () => showOnMap(stop.id),
    onMoveUp: () => move(stop.id, -1),
    onMoveDown: () => move(stop.id, 1),
    onAddAfter: () => setSheet({ kind: "add", afterStopId: stop.id }),
    onDelete: () => void deleteStop(stop),
  });

  const legFrom = leg ? byId.get(leg.fromId) : undefined;
  const legTo = leg ? byId.get(leg.toId) : undefined;
  const ideasStop = ideasFor ? (byId.get(ideasFor) ?? null) : null;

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

      <SegmentedControl<View>
        aria-label="Route view"
        value={view}
        onValueChange={setView}
        block
        className="lg:hidden"
        options={[
          { value: "timeline", label: "Timeline", icon: <ListOrdered aria-hidden /> },
          { value: "map", label: "Map", icon: <MapIcon aria-hidden /> },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-start lg:gap-8">
        <section aria-label="Timeline" data-tour="route-timeline" className={cn(view === "timeline" ? "block" : "hidden", "lg:block")}>
          <RouteTimeline
            stops={stops}
            canEdit={canEdit}
            selectedId={selectedId}
            onReorder={reorder}
            onChangeMode={(from, to) => {
              setLeg({ fromId: from.id, toId: to.id });
              setLegOpen(true);
            }}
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
          {/* `isolate` keeps Leaflet's internal z-indexes (up to 1000) below sheets, menus and the nav. */}
          <div className="relative isolate z-0 h-[60vh] min-h-[18rem] overflow-hidden rounded-lg border bg-muted shadow-card lg:h-[calc(100dvh-11rem)] lg:max-h-[48rem]">
            {located.length > 0 ? (
              mapWanted ? (
                <RouteMap
                  stops={stops}
                  selectedId={selectedId}
                  visible={mapVisible}
                  onSelect={(id) => select(id, "map")}
                />
              ) : null
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center">
                <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <MapPinned aria-hidden className="size-7" />
                </span>
                <p className="font-bold">Nothing on the map yet</p>
                <p className="max-w-xs text-sm text-muted-foreground">
                  {canEdit
                    ? "Use “Find location” on a stop and pick a place from the suggestions to pin it here."
                    : "Stops appear here once someone pins their locations."}
                </p>
              </div>
            )}
          </div>
          {unlocated.length > 0 && located.length > 0 ? (
            <div className="rounded-lg border bg-card p-3.5 shadow-soft">
              <p className="text-xs font-semibold text-muted-foreground">Not on the map yet</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {unlocated.map((s) => (
                  <li key={s.id}>
                    {canEdit ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSheet({ kind: "edit", stopId: s.id, focusPlace: true })}
                        aria-label={`Find location for ${s.name}`}
                      >
                        <LocateFixed aria-hidden />
                        {s.name}
                      </Button>
                    ) : (
                      <span className="inline-flex h-9 items-center rounded-md bg-muted px-3 text-sm">{s.name}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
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

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = React.useState(false);
  React.useEffect(() => {
    const mql = window.matchMedia(query);
    const update = () => setMatches(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, [query]);
  return matches;
}
