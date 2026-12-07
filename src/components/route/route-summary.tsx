import * as React from "react";
import { Clock, MapPin, Route as RouteIcon } from "lucide-react";
import type { StopDTO, TravelMode } from "@/lib/contracts";
import { formatDistance, formatDuration, routeTotals } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { TRAVEL_MODE_META } from "@/components/ui/travel-mode-icon";

/** Stop count, estimated totals and the mix of travel modes. */
export function RouteSummary({ stops, className }: { stops: StopDTO[]; className?: string }) {
  const totals = routeTotals(stops);
  const legCount = Math.max(0, stops.length - 1);
  const partial = totals.legs > 0 && totals.legs < legCount;

  const mix = new Map<TravelMode, number>();
  for (const s of stops.slice(0, -1)) mix.set(s.modeToNext, (mix.get(s.modeToNext) ?? 0) + 1);
  const modes = [...mix.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <section aria-label="Route summary" className={cn("rounded-lg border bg-card p-4 shadow-card sm:p-5", className)}>
      <dl className="grid grid-cols-3 gap-3">
        <Stat icon={MapPin} label="Stops" value={String(stops.length)} />
        <Stat
          icon={RouteIcon}
          label="Distance"
          value={totals.legs > 0 ? `≈ ${formatDistance(totals.distanceKm)}` : "—"}
          srValue={totals.legs > 0 ? `about ${formatDistance(totals.distanceKm)}` : "not available yet"}
        />
        <Stat
          icon={Clock}
          label="Travel time"
          value={totals.legs > 0 ? `≈ ${formatDuration(totals.durationMinutes)}` : "—"}
          srValue={totals.legs > 0 ? `about ${formatDuration(totals.durationMinutes)}` : "not available yet"}
        />
      </dl>
      <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t pt-3.5">
        <span className="mr-1 text-xs font-medium text-muted-foreground">Getting around</span>
        {modes.map(([mode, n]) => {
          const m = TRAVEL_MODE_META[mode] ?? TRAVEL_MODE_META.other;
          const Icon = m.icon;
          return (
            <span
              key={mode}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold",
                m.className.softBg,
                m.className.text,
              )}
            >
              <Icon aria-hidden className="size-3.5" />
              <span className="text-foreground/85">
                {m.shortLabel}
                {n > 1 ? <span className="tabular-nums"> ×{n}</span> : null}
              </span>
            </span>
          );
        })}
      </div>
      {totals.legs === 0 ? (
        <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
          Pick places from the search suggestions to see distances and travel times.
        </p>
      ) : (
        <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
          {partial ? `Covers ${totals.legs} of ${legCount} legs — the rest need a location. ` : null}
          Estimates from straight-line distance and typical speeds; real journeys vary.
        </p>
      )}
    </section>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  srValue,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  srValue?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon aria-hidden className="size-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </dt>
      <dd className="text-base font-extrabold tabular-nums tracking-tight min-[400px]:text-lg sm:text-xl">
        <span aria-hidden={srValue ? true : undefined}>{value}</span>
        {srValue ? <span className="sr-only">{srValue}</span> : null}
      </dd>
    </div>
  );
}

export function RouteSummarySkeleton() {
  return (
    <div className="rounded-lg border bg-card p-4 shadow-card sm:p-5">
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-6 w-20" />
          </div>
        ))}
      </div>
      <div className="mt-4 flex gap-2 border-t pt-3.5">
        <Skeleton className="h-7 w-20 rounded-full" />
        <Skeleton className="h-7 w-16 rounded-full" />
      </div>
    </div>
  );
}
