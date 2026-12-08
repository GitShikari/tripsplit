"use client";

import Link from "next/link";
import { ArrowRight, Plus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { tripTimingLabel } from "../dates";
import { InviteSheet } from "../invite-sheet";
import { useTripContext } from "../trip-context";

/** Trip timing plus the primary actions: add an expense (or view the report once closed) and invite. */
export function OverviewActions() {
  const { trip, tripId, isAdmin, isClosed, canContribute } = useTripContext();
  const base = `/trips/${encodeURIComponent(tripId)}`;
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">{tripTimingLabel(trip.startDate, trip.endDate)}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        {canContribute ? (
          <Button asChild>
            <Link href={`${base}/expenses?add=1`}>
              <Plus aria-hidden />
              Add expense
            </Link>
          </Button>
        ) : (
          <Button asChild>
            <Link href={`${base}/analysis`}>
              View the report
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        )}
        <InviteSheet>
          <Button variant="outline" disabled={isClosed && !isAdmin}>
            <UserPlus aria-hidden />
            Invite friends
          </Button>
        </InviteSheet>
      </div>
    </div>
  );
}
