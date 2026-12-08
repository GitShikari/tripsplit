"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { SearchX } from "lucide-react";
import { useTrip } from "@/lib/client/hooks";
import { useTripSync } from "@/lib/client/sync";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/page-container";
import { DemoBanner } from "@/components/trips/demo-banner";
import { TripHeader, TripHeaderSkeleton } from "@/components/trips/trip-header";
import { TripTabsDesktop, TripTabsMobile } from "@/components/trips/trip-nav";
import { ClosedNotice, LeftNotice } from "@/components/trips/trip-notices";
import { TripProvider } from "@/components/trips/trip-context";
import { TourProvider } from "@/components/tour/tour-provider";

/**
 * Trip shell: loads the trip once, keeps it live, renders the header, notices and navigation,
 * and only renders the page below once the trip is known (so pages can call useTripContext()).
 */
export default function TripLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ tripId: string }>();
  const tripId = decodeURIComponent(params.tripId);
  const { data } = useTrip(tripId);
  const isDemo = Boolean(data && data.trip.id === tripId && data.trip.isDemo);
  // Outside the trip shell's loading branches so a running tour isn't torn down by a refetch.
  return (
    <TourProvider tripId={tripId} autoStart={isDemo}>
      <TripShell>{children}</TripShell>
    </TourProvider>
  );
}

function TripShell({ children }: { children: React.ReactNode }) {
  const params = useParams<{ tripId: string }>();
  const tripId = decodeURIComponent(params.tripId);
  const { data, error, mutate } = useTrip(tripId);
  const sync = useTripSync(tripId);

  // `keepPreviousData` can hand back another trip's data for a moment when navigating between trips.
  const detail = data && data.trip.id === tripId ? data : undefined;
  // Deleted or removed while the page was open: stale data must not linger.
  const gone = Boolean(error && (error.status === 403 || error.status === 404));

  if (!detail || gone) {
    if (error) {
      return (
        <PageContainer size="narrow" className="py-10">
          {gone ? (
            <EmptyState
              icon={SearchX}
              title="This trip doesn't exist or you're not a member"
              description="The link may be wrong, the trip may have been deleted, or you haven't joined yet. If a friend invited you, ask them for the invite link."
              action={
                <Button asChild>
                  <Link href="/trips">Back to your trips</Link>
                </Button>
              }
            />
          ) : (
            <ErrorState error={error} title="Couldn't load this trip" onRetry={() => mutate()} />
          )}
        </PageContainer>
      );
    }
    return (
      <>
        <TripHeaderSkeleton />
        <SkeletonRegion label="Loading trip" className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-28 rounded-lg" />
            ))}
          </div>
          <Skeleton className="mt-6 h-48 rounded-lg" />
        </SkeletonRegion>
      </>
    );
  }

  return (
    <TripProvider data={detail}>
      <TripHeader sync={sync} />
      <TripTabsDesktop tripId={tripId} />
      {detail.trip.isDemo ? <DemoBanner /> : null}
      {detail.trip.status === "closed" ? <ClosedNotice /> : null}
      <LeftNotice />
      <div className="flex flex-1 flex-col">{children}</div>
      <TripTabsMobile tripId={tripId} />
    </TripProvider>
  );
}
