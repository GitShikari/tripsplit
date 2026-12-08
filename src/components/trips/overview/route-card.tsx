"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RouteStrip } from "../route-strip";
import { useTripContext } from "../trip-context";

export function RouteCard() {
  const { trip, tripId, canContribute } = useTripContext();
  const base = `/trips/${encodeURIComponent(tripId)}`;
  const onlyEnds = trip.stops.length <= 2;
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
        <CardTitle className="text-lg">Route</CardTitle>
        <Link href={`${base}/route`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
          {canContribute ? "Plan route" : "View route"}
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 pt-0">
        <RouteStrip stops={trip.stops} />
        {onlyEnds && canContribute ? (
          <p className="text-sm text-muted-foreground">
            Just the start and end so far.{" "}
            <Link href={`${base}/route`} className="font-semibold text-primary hover:underline">
              Add the stops in between
            </Link>
            .
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
