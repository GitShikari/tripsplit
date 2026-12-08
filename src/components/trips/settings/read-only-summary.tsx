"use client";

import * as React from "react";
import { Card } from "@/components/ui/card";
import { formatDateRange } from "../dates";
import { currencyLabel } from "../new-trip-form";
import { useTripContext } from "../trip-context";
import { TripStatusBadge } from "../trip-status-badge";

export function ReadOnlySummary() {
  const { trip } = useTripContext();
  const rows: [string, React.ReactNode][] = [
    ["Name", trip.name],
    ["Route", `${trip.origin} to ${trip.destination}`],
    ["Dates", formatDateRange(trip.startDate, trip.endDate)],
    ["Currency", currencyLabel(trip.baseCurrency)],
    ["Status", <TripStatusBadge key="s" status={trip.status} />],
  ];
  return (
    <Card className="p-5 sm:p-6">
      <dl className="divide-y">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
            <dt className="text-sm text-muted-foreground">{k}</dt>
            <dd className="min-w-0 truncate text-right text-sm font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
