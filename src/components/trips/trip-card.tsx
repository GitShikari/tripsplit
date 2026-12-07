import Link from "next/link";
import { ArrowRight, FlaskConical, MapPin, Users } from "lucide-react";
import type { TripListItemDTO } from "@/lib/contracts";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateRange } from "./dates";
import { TripStatusBadge } from "./trip-status-badge";

/** One trip on the "My trips" dashboard. The whole card is the link. */
export function TripCard({ trip }: { trip: TripListItemDTO }) {
  return (
    <Link
      href={`/trips/${encodeURIComponent(trip.id)}`}
      className="group block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <Card variant="interactive" className="flex h-full flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold leading-snug tracking-tight">{trip.name}</h2>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
              <span className="truncate">{trip.origin}</span>
              <ArrowRight aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate">{trip.destination}</span>
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <TripStatusBadge status={trip.status} size="sm" />
            {trip.isDemo ? (
              <Badge variant="accent" size="sm">
                <FlaskConical aria-hidden />
                Demo
              </Badge>
            ) : null}
          </div>
        </div>

        <p className="text-sm font-medium">{formatDateRange(trip.startDate, trip.endDate)}</p>

        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <Users aria-hidden className="size-4" />
            {trip.memberCount} {trip.memberCount === 1 ? "member" : "members"}
          </li>
          <li className="flex items-center gap-1.5">
            <MapPin aria-hidden className="size-4" />
            {trip.stopCount} {trip.stopCount === 1 ? "stop" : "stops"}
          </li>
        </ul>

        <div className="mt-auto flex items-end justify-between gap-3 border-t pt-4">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Total spend</p>
            <Money minor={trip.totalMinor} currency={trip.baseCurrency} className="text-base font-bold" />
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Your balance</p>
            <Money
              minor={trip.myNetMinor}
              currency={trip.baseCurrency}
              balance
              labels={{ positive: "you get back", negative: "you owe", zero: "settled up" }}
              className="text-base"
            />
          </div>
        </div>
      </Card>
    </Link>
  );
}

export function TripCardSkeleton() {
  return (
    <div className="flex flex-col gap-4 rounded-lg border bg-card p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-4 w-44" />
      <div className="mt-2 flex justify-between border-t pt-4">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-28" />
      </div>
    </div>
  );
}
