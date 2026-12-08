"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartPie, LayoutDashboard, Receipt, Route, Scale, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface TripTab {
  /** Path under /trips/[tripId]; "" is the overview. */
  segment: string;
  label: string;
  icon: LucideIcon;
}

export const TRIP_TABS: readonly TripTab[] = [
  { segment: "", label: "Overview", icon: LayoutDashboard },
  { segment: "/route", label: "Route", icon: Route },
  { segment: "/expenses", label: "Expenses", icon: Receipt },
  { segment: "/balances", label: "Balances", icon: Scale },
  { segment: "/analysis", label: "Report", icon: ChartPie },
];

function useActiveSegment(tripId: string): string | null {
  const pathname = usePathname() ?? "";
  const base = `/trips/${encodeURIComponent(tripId)}`;
  const rest = pathname.startsWith(base) ? pathname.slice(base.length).replace(/\/+$/, "") : null;
  if (rest === null) return null;
  const match = TRIP_TABS.find((t) => t.segment !== "" && (rest === t.segment || rest.startsWith(`${t.segment}/`)));
  if (match) return match.segment;
  return rest === "" ? "" : null; // members / activity / settings highlight nothing
}

/** Horizontal tab row for md and up. */
export function TripTabsDesktop({ tripId }: { tripId: string }) {
  const active = useActiveSegment(tripId);
  const base = `/trips/${encodeURIComponent(tripId)}`;
  return (
    <nav
      aria-label="Trip sections"
      data-tour="trip-nav"
      className="sticky top-16 z-30 hidden border-b bg-card/90 backdrop-blur-lg md:block supports-[backdrop-filter]:bg-card/80"
    >
      <ul className="mx-auto flex max-w-7xl gap-1 px-6 lg:px-8">
        {TRIP_TABS.map(({ segment, label, icon: Icon }) => {
          const isActive = active === segment;
          return (
            <li key={label}>
              <Link
                href={`${base}${segment}`}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative inline-flex h-12 items-center gap-2 px-3.5 text-sm font-semibold transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  isActive ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon aria-hidden className="size-4" />
                {label}
                {isActive ? <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-primary" /> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Fixed bottom tab bar for phones; pages above it use `pb-bottom-nav`. */
export function TripTabsMobile({ tripId }: { tripId: string }) {
  const active = useActiveSegment(tripId);
  const base = `/trips/${encodeURIComponent(tripId)}`;
  return (
    <nav
      aria-label="Trip sections"
      data-tour="trip-nav"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 shadow-elevated backdrop-blur-lg md:hidden supports-[backdrop-filter]:bg-card/90"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 px-1">
        {TRIP_TABS.map(({ segment, label, icon: Icon }) => {
          const isActive = active === segment;
          return (
            <li key={label}>
              <Link
                href={`${base}${segment}`}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 rounded-md text-[11px] font-semibold transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  isActive ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                    isActive && "bg-primary/10",
                  )}
                >
                  <Icon aria-hidden className="size-5" strokeWidth={isActive ? 2.4 : 2} />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
