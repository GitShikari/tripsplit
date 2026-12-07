"use client";

import * as React from "react";
import Link from "next/link";
import { Activity, ArrowLeft, ArrowRight, Ellipsis, Settings, UserPlus, Users } from "lucide-react";
import type { TripDTO } from "@/lib/contracts";
import { LiveIndicator } from "@/components/layout/live-indicator";
import type { SyncStatus } from "@/lib/client/sync";
import { AvatarStack } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { formatDateRange } from "./dates";
import { InviteSheet } from "./invite-sheet";
import { useTripContext } from "./trip-context";
import { TripStatusBadge } from "./trip-status-badge";

const BAND = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";

export function TripHeader({ sync }: { sync: { status: SyncStatus; lastSyncedAt: Date | null } }) {
  const { trip, members, tripId, meMember } = useTripContext();
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const base = `/trips/${encodeURIComponent(tripId)}`;

  return (
    <header className="border-b bg-card md:border-b-0">
      <div className={`${BAND} py-3 sm:py-5`}>
        <div className="flex items-start gap-2">
          <Button asChild variant="ghost" size="icon-sm" className="-ml-2 mt-0.5 shrink-0">
            <Link href="/trips" aria-label="Back to your trips">
              <ArrowLeft aria-hidden />
            </Link>
          </Button>
          <div className="min-w-0 flex-1">
            {/* A paragraph, not a heading: every page below renders its own <h1> (PageHeader). */}
            <p className="truncate text-xl font-extrabold leading-tight tracking-tight sm:text-2xl">{trip.name}</p>
            <RouteAndDates trip={trip} />
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <LiveIndicator {...sync} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Trip menu" className="-mr-2">
                  <Ellipsis aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-52">
                <DropdownMenuItem asChild>
                  <Link href={`${base}/members`}>
                    <Users aria-hidden />
                    Members
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={`${base}/activity`}>
                    <Activity aria-hidden />
                    Activity
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={`${base}/settings`}>
                    <Settings aria-hidden />
                    Settings
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setInviteOpen(true)}>
                  <UserPlus aria-hidden />
                  Invite friends
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 pl-8">
          <TripStatusBadge status={trip.status} />
          {meMember?.status === "left" ? <Badge variant="neutral">You left</Badge> : null}
          <Link
            href={`${base}/members`}
            className="-my-1 inline-flex items-center gap-2 rounded-full py-1 pr-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <AvatarStack
              people={members.map((m) => ({
                id: m.userId,
                name: m.displayName,
                color: m.avatarColor,
                muted: m.status === "left",
              }))}
              max={5}
              size="xs"
            />
            <span>
              {members.length} {members.length === 1 ? "member" : "members"}
            </span>
          </Link>
        </div>
      </div>
      <InviteSheet open={inviteOpen} onOpenChange={setInviteOpen} />
    </header>
  );
}

function RouteAndDates({ trip }: { trip: TripDTO }) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
      <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
        <span className="truncate">{trip.origin}</span>
        <ArrowRight aria-hidden className="size-3.5 shrink-0" />
        <span className="truncate">{trip.destination}</span>
      </span>
      <span aria-hidden>·</span>
      <span>{formatDateRange(trip.startDate, trip.endDate)}</span>
    </p>
  );
}

export function TripHeaderSkeleton() {
  return (
    <SkeletonRegion label="Loading trip" className="border-b bg-card">
      <div className={`${BAND} py-3 sm:py-5`}>
        <div className="flex items-start gap-2">
          <Skeleton className="size-9 shrink-0 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-7 w-56 max-w-full" />
            <Skeleton className="h-4 w-64 max-w-full" />
          </div>
          <Skeleton className="h-7 w-16 rounded-full" />
        </div>
        <div className="mt-3 flex items-center gap-3 pl-8">
          <Skeleton className="h-6 w-16 rounded-full" />
          <Skeleton className="h-6 w-28 rounded-full" />
        </div>
      </div>
    </SkeletonRegion>
  );
}
