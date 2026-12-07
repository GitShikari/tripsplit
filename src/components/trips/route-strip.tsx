import { Fragment } from "react";
import type { StopDTO } from "@/lib/contracts";
import { TravelModeIcon } from "@/components/ui/travel-mode-icon";
import { cn } from "@/lib/utils";

/**
 * Compact read-only route: stops in order with the travel-mode icon of each leg between them.
 * Scrolls sideways inside its own box on phones; wraps from `md`.
 */
export function RouteStrip({ stops }: { stops: StopDTO[] }) {
  return (
    <ol
      aria-label="Route"
      className="scrollbar-none -mx-1 flex items-center overflow-x-auto px-1 py-1 md:flex-wrap md:gap-y-3 md:overflow-visible"
    >
      {stops.map((stop, i) => {
        const first = i === 0;
        const last = i === stops.length - 1;
        return (
          <Fragment key={stop.id}>
            <li className="flex shrink-0 items-center gap-2">
              <span
                aria-hidden
                className={cn(
                  "flex size-6 items-center justify-center rounded-full text-[11px] font-bold",
                  first || last ? "bg-primary text-primary-foreground" : "border-2 border-primary bg-card text-primary",
                )}
              >
                {i + 1}
              </span>
              <span className="max-w-[9rem] truncate text-sm font-semibold">{stop.name}</span>
            </li>
            {!last ? (
              <li aria-hidden className="flex shrink-0 items-center px-2">
                <span className="h-px w-3 bg-border" />
                <TravelModeIcon mode={stop.modeToNext} size="sm" decorative />
                <span className="h-px w-3 bg-border" />
              </li>
            ) : null}
          </Fragment>
        );
      })}
    </ol>
  );
}
