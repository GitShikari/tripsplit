"use client";

import "leaflet/dist/leaflet.css";
import * as React from "react";
import L from "leaflet";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import { CloudOff } from "lucide-react";
import type { StopDTO } from "@/lib/contracts";
import { cssVarColor } from "@/lib/utils";
import { useTheme } from "@/components/layout/theme-provider";
import { TRAVEL_MODE_META } from "@/components/ui/travel-mode-icon";
import { formatLocalDateTime } from "./format";

type Located = StopDTO & { lat: number; lng: number };
const isLocated = (s: StopDTO): s is Located =>
  typeof s.lat === "number" && typeof s.lng === "number" && Number.isFinite(s.lat) && Number.isFinite(s.lng);

export interface RouteMapProps {
  stops: StopDTO[];
  selectedId: string | null;
  /** False while the map sits behind the Timeline tab on phones (zero size, nothing to fit). */
  visible: boolean;
  onSelect: (stopId: string) => void;
}

/**
 * Leaflet map of the route. Client-only (Leaflet touches `window` at import), so the page
 * loads it through next/dynamic with ssr:false. Markers are divIcons styled with the design
 * tokens; Leaflet's default image markers break under bundlers.
 */
export default function RouteMap({ stops, selectedId, visible, onSelect }: RouteMapProps) {
  const { resolvedTheme } = useTheme();
  const [tilesFailed, setTilesFailed] = React.useState(false);
  const tileStats = React.useRef({ ok: 0, failed: 0 });

  const indexed = React.useMemo(() => stops.map((s, i) => ({ stop: s, index: i })), [stops]);
  const located = indexed.filter((x): x is { stop: Located; index: number } => isLocated(x.stop));

  // Polylines are SVG attributes, which can't use CSS variables — resolve them per theme.
  const colors = React.useMemo(() => {
    void resolvedTheme;
    return {
      halo: cssVarColor("card", 0.9),
      mode: Object.fromEntries(
        Object.entries(TRAVEL_MODE_META).map(([k, m]) => [k, cssVarColor(m.cssVar)]),
      ) as Record<string, string>,
    };
  }, [resolvedTheme]);

  const legs: { id: string; points: [number, number][]; color: string; dash?: string; label: string }[] = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (!a || !b || !isLocated(a) || !isLocated(b)) continue;
    const m = TRAVEL_MODE_META[a.modeToNext] ?? TRAVEL_MODE_META.other;
    legs.push({
      id: `${a.id}-${b.id}`,
      points: a.modeToNext === "flight" ? arc(a, b) : [
        [a.lat, a.lng],
        [b.lat, b.lng],
      ],
      color: colors.mode[a.modeToNext] ?? colors.mode.other ?? "currentColor",
      dash: m.dashArray,
      label: `${m.label}: ${a.name} to ${b.name}`,
    });
  }

  const first = located[0]?.stop;
  const center: [number, number] = first ? [first.lat, first.lng] : [22.5, 78.9];

  return (
    <div
      className={[
        "relative size-full",
        // Theme Leaflet's own chrome with the design tokens (it ships white-on-black defaults).
        "[&_.leaflet-popup-content-wrapper]:rounded-md [&_.leaflet-popup-content-wrapper]:bg-popover [&_.leaflet-popup-content-wrapper]:text-popover-foreground [&_.leaflet-popup-content-wrapper]:shadow-elevated",
        "[&_.leaflet-popup-tip]:bg-popover [&_.leaflet-container_a.leaflet-popup-close-button]:text-muted-foreground",
        "[&_.leaflet-control-attribution]:bg-card/80 [&_.leaflet-control-attribution]:text-muted-foreground [&_.leaflet-control-attribution_a]:text-primary",
        "[&_.leaflet-bar_a]:bg-card [&_.leaflet-bar_a]:text-foreground [&_.leaflet-bar_a:hover]:bg-muted [&_.leaflet-bar]:border-border",
        "dark:[&_.leaflet-tile-pane]:[filter:invert(1)_hue-rotate(180deg)_brightness(0.9)_contrast(0.9)_saturate(0.6)]",
      ].join(" ")}
    >
      <MapContainer
        center={center}
        zoom={6}
        scrollWheelZoom
        className="size-full bg-muted"
        attributionControl
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={18}
          eventHandlers={{
            tileload: () => {
              tileStats.current.ok++;
              if (tilesFailed) setTilesFailed(false);
            },
            tileerror: () => {
              tileStats.current.failed++;
              if (tileStats.current.ok === 0 && tileStats.current.failed >= 3) setTilesFailed(true);
            },
          }}
        />
        {legs.map((leg) => (
          <React.Fragment key={leg.id}>
            <Polyline
              positions={leg.points}
              pathOptions={{ color: colors.halo, weight: 8, opacity: 1, lineCap: "round", interactive: false }}
            />
            <Polyline
              positions={leg.points}
              pathOptions={{ color: leg.color, weight: 4, opacity: 0.95, dashArray: leg.dash, lineCap: "round" }}
            >
              <Popup>{leg.label}</Popup>
            </Polyline>
          </React.Fragment>
        ))}
        {located.map(({ stop, index }) => (
          <StopMarker
            key={stop.id}
            stop={stop}
            index={index}
            total={stops.length}
            selected={stop.id === selectedId}
            onSelect={onSelect}
          />
        ))}
        <FitToStops stops={located.map((x) => x.stop)} visible={visible} />
        <FlyToSelected stops={located.map((x) => x.stop)} selectedId={selectedId} visible={visible} />
        <ResizeWatcher />
      </MapContainer>
      {tilesFailed ? (
        <div className="pointer-events-none absolute inset-x-3 top-3 z-[1000] flex items-start gap-2 rounded-md border bg-card/95 px-3 py-2 text-xs text-muted-foreground shadow-elevated">
          <CloudOff aria-hidden className="mt-px size-3.5 shrink-0" />
          Map tiles couldn&apos;t load. Your route is all there in the timeline.
        </div>
      ) : null}
    </div>
  );
}

function StopMarker({
  stop,
  index,
  total,
  selected,
  onSelect,
}: {
  stop: Located;
  index: number;
  total: number;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const ref = React.useRef<L.Marker | null>(null);
  const role = index === 0 ? "origin" : index === total - 1 ? "destination" : "stop";
  const icon = React.useMemo(() => markerIcon(index, role, selected), [index, role, selected]);

  React.useEffect(() => {
    if (selected) ref.current?.openPopup();
  }, [selected]);

  const times = [
    stop.arrivalAt ? `Arrive ${formatLocalDateTime(stop.arrivalAt)}` : null,
    stop.departureAt ? `Leave ${formatLocalDateTime(stop.departureAt)}` : null,
  ].filter(Boolean);

  return (
    <Marker
      ref={ref}
      position={[stop.lat, stop.lng]}
      icon={icon}
      title={stop.name}
      alt={`${index + 1}. ${stop.name}`}
      zIndexOffset={selected ? 1000 : 0}
      eventHandlers={{ click: () => onSelect(stop.id) }}
    >
      <Popup>
        <div className="min-w-[10rem] font-sans">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {role === "origin" ? "Start" : role === "destination" ? "Destination" : `Stop ${index + 1}`}
          </p>
          <p className="text-sm font-bold text-foreground">{stop.name}</p>
          {times.map((t) => (
            <p key={t} className="text-xs text-muted-foreground">
              {t}
            </p>
          ))}
        </div>
      </Popup>
    </Marker>
  );
}

// Literal class strings so Tailwind's JIT generates them.
const PIN_BASE =
  "flex size-8 items-center justify-center rounded-full border-2 text-xs font-extrabold tabular-nums shadow-elevated transition-transform";
const PIN_FILLED = "border-card bg-primary text-primary-foreground";
const PIN_OUTLINE = "border-primary bg-card text-primary";
const PIN_SELECTED = "scale-125 ring-4 ring-primary/30";
const FLAG_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/></svg>';

function markerIcon(index: number, role: "origin" | "stop" | "destination", selected: boolean): L.DivIcon {
  const cls = [PIN_BASE, role === "stop" ? PIN_OUTLINE : PIN_FILLED, selected ? PIN_SELECTED : ""].join(" ");
  const inner = role === "destination" ? FLAG_SVG : String(index + 1);
  return L.divIcon({
    // A non-Leaflet class name drops the default white square `.leaflet-div-icon` styling.
    className: "route-stop-pin",
    html: `<div class="${cls}">${inner}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18],
  });
}

/** A gentle curve for flights so they read differently from ground legs. */
function arc(a: { lat: number; lng: number }, b: { lat: number; lng: number }): [number, number][] {
  const dx = b.lng - a.lng;
  const dy = b.lat - a.lat;
  const bend = 0.18;
  const cx = (a.lng + b.lng) / 2 - dy * bend;
  const cy = (a.lat + b.lat) / 2 + dx * bend;
  const pts: [number, number][] = [];
  const N = 24;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const u = 1 - t;
    pts.push([u * u * a.lat + 2 * u * t * cy + t * t * b.lat, u * u * a.lng + 2 * u * t * cx + t * t * b.lng]);
  }
  return pts;
}

/** Fits the view when the set of located stops changes — not on every live-sync refresh. */
function FitToStops({ stops, visible }: { stops: Located[]; visible: boolean }) {
  const map = useMap();
  const signature = stops.map((s) => `${s.id}:${s.lat.toFixed(4)},${s.lng.toFixed(4)}`).join("|");
  React.useEffect(() => {
    if (!visible || stops.length === 0) return;
    map.invalidateSize();
    if (stops.length === 1) {
      const s = stops[0];
      if (s) map.setView([s.lat, s.lng], 10);
      return;
    }
    const bounds = L.latLngBounds(stops.map((s) => [s.lat, s.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 12 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refit only when the coordinates change
  }, [map, signature, visible]);
  return null;
}

function FlyToSelected({
  stops,
  selectedId,
  visible,
}: {
  stops: Located[];
  selectedId: string | null;
  visible: boolean;
}) {
  const map = useMap();
  const target = stops.find((s) => s.id === selectedId);
  const lat = target?.lat;
  const lng = target?.lng;
  React.useEffect(() => {
    if (!visible || lat == null || lng == null) return;
    map.invalidateSize();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const zoom = Math.max(map.getZoom(), 9);
    if (reduce) map.setView([lat, lng], zoom);
    else map.flyTo([lat, lng], zoom, { duration: 0.8 });
  }, [map, selectedId, lat, lng, visible]);
  return null;
}

/** The map is hidden behind a tab on phones; recompute its size whenever it becomes visible. */
function ResizeWatcher() {
  const map = useMap();
  React.useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}
