import * as React from "react";
import { Bike, Bus, Car, Footprints, Plane, Route, Ship, TrainFront, type LucideIcon } from "lucide-react";
import { TRAVEL_MODES, TRAVEL_MODE_LABELS, type TravelMode } from "@/lib/contracts";
import { cn } from "@/lib/utils";

export interface TravelModeMeta {
  label: string;
  /** Short label for chips ("Car" rather than "Car / Cab"). */
  shortLabel: string;
  icon: LucideIcon;
  /** CSS colour usable in SVG/inline styles: `hsl(var(--mode-car))`. */
  color: string;
  /** Token name without `--`, for `cssVarColor()` (e.g. Leaflet canvas). */
  cssVar: string;
  /**
   * Dash pattern for map polylines so modes differ by shape as well as colour.
   * `undefined` = solid.
   */
  dashArray?: string;
  className: { text: string; softBg: string; solidBg: string; border: string };
}

// Literal class strings so Tailwind's JIT picks them up.
const MODE_CLASSES: Record<TravelMode, TravelModeMeta["className"]> = {
  car: { text: "text-mode-car", softBg: "bg-mode-car/15", solidBg: "bg-mode-car", border: "border-mode-car" },
  bus: { text: "text-mode-bus", softBg: "bg-mode-bus/15", solidBg: "bg-mode-bus", border: "border-mode-bus" },
  train: { text: "text-mode-train", softBg: "bg-mode-train/15", solidBg: "bg-mode-train", border: "border-mode-train" },
  flight: {
    text: "text-mode-flight",
    softBg: "bg-mode-flight/15",
    solidBg: "bg-mode-flight",
    border: "border-mode-flight",
  },
  bike: { text: "text-mode-bike", softBg: "bg-mode-bike/15", solidBg: "bg-mode-bike", border: "border-mode-bike" },
  walk: { text: "text-mode-walk", softBg: "bg-mode-walk/15", solidBg: "bg-mode-walk", border: "border-mode-walk" },
  ferry: { text: "text-mode-ferry", softBg: "bg-mode-ferry/15", solidBg: "bg-mode-ferry", border: "border-mode-ferry" },
  other: { text: "text-mode-other", softBg: "bg-mode-other/15", solidBg: "bg-mode-other", border: "border-mode-other" },
};

const meta = (
  mode: TravelMode,
  shortLabel: string,
  icon: LucideIcon,
  dashArray?: string,
): TravelModeMeta => ({
  label: TRAVEL_MODE_LABELS[mode],
  shortLabel,
  icon,
  color: `hsl(var(--mode-${mode}))`,
  cssVar: `mode-${mode}`,
  dashArray,
  className: MODE_CLASSES[mode],
});

export const TRAVEL_MODE_META: Record<TravelMode, TravelModeMeta> = {
  car: meta("car", "Car", Car),
  bus: meta("bus", "Bus", Bus, "10 6"),
  train: meta("train", "Train", TrainFront, "2 6"),
  flight: meta("flight", "Flight", Plane, "1 10"),
  bike: meta("bike", "Bike", Bike, "8 4 2 4"),
  walk: meta("walk", "Walk", Footprints, "1 6"),
  ferry: meta("ferry", "Ferry", Ship, "14 6"),
  other: meta("other", "Other", Route, "4 4"),
};

export const TRAVEL_MODE_OPTIONS = TRAVEL_MODES.map((value) => ({ value, ...TRAVEL_MODE_META[value] }));

const sizes = {
  sm: "size-7 rounded-full [&_svg]:size-3.5",
  md: "size-9 rounded-full [&_svg]:size-4",
  lg: "size-11 rounded-full [&_svg]:size-5",
} as const;

export interface TravelModeIconProps {
  mode: TravelMode;
  size?: keyof typeof sizes;
  variant?: "tile" | "plain";
  decorative?: boolean;
  className?: string;
}

export function TravelModeIcon({ mode, size = "md", variant = "tile", decorative, className }: TravelModeIconProps) {
  const m = TRAVEL_MODE_META[mode] ?? TRAVEL_MODE_META.other;
  const Icon = m.icon;
  const a11y = decorative ? { "aria-hidden": true } : { role: "img", "aria-label": m.label };
  if (variant === "plain") {
    return (
      <span {...a11y} className={cn("inline-flex", m.className.text, className)}>
        <Icon aria-hidden className="size-[1.1em]" />
      </span>
    );
  }
  return (
    <span
      {...a11y}
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        sizes[size],
        m.className.softBg,
        m.className.text,
        className,
      )}
    >
      <Icon aria-hidden />
    </span>
  );
}

/** Pill with icon + short label for a route leg, e.g. [train icon] Train. */
export function TravelModeChip({ mode, className }: { mode: TravelMode; className?: string }) {
  const m = TRAVEL_MODE_META[mode] ?? TRAVEL_MODE_META.other;
  const Icon = m.icon;
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold",
        m.className.softBg,
        m.className.text,
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      <span className="text-foreground/85">{m.shortLabel}</span>
    </span>
  );
}
