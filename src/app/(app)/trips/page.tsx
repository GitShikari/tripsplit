"use client";

import Link from "next/link";
import { KeyRound, Plus } from "lucide-react";
import { useTrips } from "@/lib/client/hooks";
import { useCurrentUser } from "@/components/layout/app-shell";
import { DemoButton } from "@/components/layout/demo-button";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { SkeletonRegion } from "@/components/ui/skeleton";
import { JoinCodeDialog } from "@/components/trips/join-code-dialog";
import { TripCard, TripCardSkeleton } from "@/components/trips/trip-card";

export default function TripsPage() {
  const user = useCurrentUser();
  const { data, error, isLoading, mutate } = useTrips();

  const trips = data?.trips ?? [];
  const sorted = [...trips].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const active = sorted.filter((t) => t.status === "active");
  const closed = sorted.filter((t) => t.status === "closed");
  const empty = !isLoading && !error && trips.length === 0;

  const actions = (
    <>
      <JoinCodeDialog>
        <Button variant="outline">
          <KeyRound aria-hidden />
          Join with code
        </Button>
      </JoinCodeDialog>
      <Button asChild>
        <Link href="/trips/new">
          <Plus aria-hidden />
          New trip
        </Link>
      </Button>
    </>
  );

  return (
    <PageContainer className="flex flex-col gap-6 sm:gap-8">
      <PageHeader
        eyebrow={`Hi, ${user.displayName}`}
        title="Your trips"
        description={empty ? undefined : "Everything you're planning or splitting, in one place."}
        actions={empty ? undefined : actions}
      />

      {isLoading && !data ? (
        <SkeletonRegion label="Loading your trips" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <TripCardSkeleton key={i} />
          ))}
        </SkeletonRegion>
      ) : error && !data ? (
        <ErrorState error={error} onRetry={() => mutate()} />
      ) : empty ? (
        <div className="rounded-xl border border-dashed bg-card/60">
          <EmptyState
            image={{ src: "/images/empty-trips.png", alt: "" }}
            title="No trips yet"
            description="Start a trip and invite your group, or join one with a code. Want to look around first? The demo is a ready-made sample trip."
            action={
              <Button asChild size="lg">
                <Link href="/trips/new">
                  <Plus aria-hidden />
                  Create your first trip
                </Link>
              </Button>
            }
            secondaryAction={
              <div className="flex flex-col gap-2 sm:flex-row">
                <JoinCodeDialog>
                  <Button variant="outline" size="lg">
                    <KeyRound aria-hidden />
                    Join with code
                  </Button>
                </JoinCodeDialog>
                <DemoButton variant="ghost" size="lg">
                  Try the demo
                </DemoButton>
              </div>
            }
          />
        </div>
      ) : (
        <>
          {active.length > 0 ? (
            <section aria-label="Active trips" className="flex flex-col gap-3">
              {closed.length > 0 ? <h2 className="text-lg font-bold">Active</h2> : null}
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {active.map((t) => (
                  <li key={t.id}>
                    <TripCard trip={t} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {closed.length > 0 ? (
            <section aria-label="Closed trips" className="flex flex-col gap-3">
              <h2 className="text-lg font-bold">{active.length > 0 ? "Closed" : "Closed trips"}</h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {closed.map((t) => (
                  <li key={t.id}>
                    <TripCard trip={t} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </PageContainer>
  );
}
