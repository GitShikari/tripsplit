"use client";

import * as React from "react";
import { toast } from "sonner";
import type { StopDTO, TravelMode } from "@/lib/contracts";
import { toastError } from "@/lib/client/errors";
import { useConfirm } from "@/components/ui/alert-dialog";
import { TRAVEL_MODE_META } from "@/components/ui/travel-mode-icon";
import type { StopSheetTarget } from "./stop-sheet";
import type { StopCardActions } from "./stop-card";
import type { SuggestionsCache } from "./suggestions-sheet";
import { useRouteActions } from "./use-route-actions";

export type RouteView = "timeline" | "map";

/** Selection, sheet/picker state and the route actions wired to them, for the planner page. */
export function useRoutePlanner({ tripId, stops, routeVersion }: { tripId: string; stops: StopDTO[]; routeVersion: number }) {
  const actions = useRouteActions(tripId);
  const confirm = useConfirm();
  const [view, setView] = React.useState<RouteView>("timeline");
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

  const openLegPicker = (from: StopDTO, to: StopDTO) => {
    setLeg({ fromId: from.id, toId: to.id });
    setLegOpen(true);
  };

  const legFrom = leg ? byId.get(leg.fromId) : undefined;
  const legTo = leg ? byId.get(leg.toId) : undefined;
  const ideasStop = ideasFor ? (byId.get(ideasFor) ?? null) : null;

  return {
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
  };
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
