"use client";

import Link from "next/link";
import { ArrowRight, Lock, LogOut } from "lucide-react";
import { formatDateStr } from "./dates";
import { useTripContext } from "./trip-context";

/** Banner shown on every trip page once the trip is closed. */
export function ClosedNotice() {
  const { tripId } = useTripContext();
  return (
    <div role="status" className="border-b bg-warning/10">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 sm:px-6 lg:px-8">
        <p className="flex min-w-0 items-center gap-2 text-sm">
          <Lock aria-hidden className="size-4 shrink-0 text-warning" />
          <span>
            <span className="font-semibold">Trip closed</span> — expenses and route are locked.
          </span>
        </p>
        <Link
          href={`/trips/${encodeURIComponent(tripId)}/analysis`}
          className="inline-flex items-center gap-1 rounded-sm text-sm font-semibold text-primary hover:underline"
        >
          View the report
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}

/** Banner for a member who has left: they keep read access but can't add expenses. */
export function LeftNotice() {
  const { meMember } = useTripContext();
  if (!meMember || meMember.status !== "left") return null;
  return (
    <div role="status" className="border-b bg-muted/70">
      <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2.5 text-sm sm:px-6 lg:px-8">
        <LogOut aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <p>
          You left this trip{meMember.effectiveTo ? ` after ${formatDateStr(meMember.effectiveTo)}` : ""}. You can still see
          everything and record payments, but not add expenses or edit the route.
        </p>
      </div>
    </div>
  );
}
