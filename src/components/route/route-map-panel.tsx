"use client";

import dynamic from "next/dynamic";
import { ListOrdered, LocateFixed, Map as MapIcon, MapPinned } from "lucide-react";
import type { StopDTO } from "@/lib/contracts";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import type { RouteView } from "./use-route-planner";

const RouteMap = dynamic(() => import("./route-map"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
});

/** Phone-only Timeline | Map switch; desktop shows both columns side by side. */
export function RouteViewSwitch({ view, onViewChange }: { view: RouteView; onViewChange: (v: RouteView) => void }) {
  return (
    <SegmentedControl<RouteView>
      aria-label="Route view"
      value={view}
      onValueChange={onViewChange}
      block
      className="lg:hidden"
      options={[
        { value: "timeline", label: "Timeline", icon: <ListOrdered aria-hidden /> },
        { value: "map", label: "Map", icon: <MapIcon aria-hidden /> },
      ]}
    />
  );
}

export interface RouteMapPanelProps {
  stops: StopDTO[];
  canEdit: boolean;
  selectedId: string | null;
  mapVisible: boolean;
  mapWanted: boolean;
  onSelect: (id: string) => void;
  onFindLocation: (stopId: string) => void;
}

/** Contents of the map column: the map (or its empty state) and the list of unpinned stops. */
export function RouteMapPanel({ stops, canEdit, selectedId, mapVisible, mapWanted, onSelect, onFindLocation }: RouteMapPanelProps) {
  const located = stops.filter((s) => s.lat != null && s.lng != null);
  const unlocated = stops.filter((s) => s.lat == null || s.lng == null);

  return (
    <>
      {/* `isolate` keeps Leaflet's internal z-indexes (up to 1000) below sheets, menus and the nav. */}
      <div className="relative isolate z-0 h-[60vh] min-h-[18rem] overflow-hidden rounded-lg border bg-muted shadow-card lg:h-[calc(100dvh-11rem)] lg:max-h-[48rem]">
        {located.length > 0 ? (
          mapWanted ? (
            <RouteMap stops={stops} selectedId={selectedId} visible={mapVisible} onSelect={onSelect} />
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
                    onClick={() => onFindLocation(s.id)}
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
    </>
  );
}
