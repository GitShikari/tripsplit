"use client";

import * as React from "react";
import { History } from "lucide-react";
import { useActivity } from "@/lib/client/hooks";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { ActivityRow, groupActivityByDay } from "./activity-feed";
import { useTripContext } from "./trip-context";

const PAGE = 50;
const MAX = 200; // server cap

export function ActivityView() {
  const { tripId } = useTripContext();
  const [limit, setLimit] = React.useState(PAGE);
  const { data, error, isLoading, isValidating, mutate } = useActivity(tripId, limit);

  const items = data?.activity ?? [];
  const days = groupActivityByDay(items);
  // A full page means there may be more; at the server cap there's nothing further to ask for.
  const canLoadMore = items.length >= limit && limit < MAX;
  const loadingMore = isValidating && items.length > 0 && items.length < limit && limit > PAGE;

  return (
    <PageContainer size="narrow" className="pb-bottom-nav flex flex-col gap-6">
      <PageHeader
        back={{ href: `/trips/${encodeURIComponent(tripId)}`, label: "Overview" }}
        title="Activity"
        description="Everything that changed on this trip, newest first."
      />

      {isLoading && !data ? (
        <SkeletonRegion label="Loading activity" className="flex flex-col gap-6">
          {Array.from({ length: 2 }, (_, d) => (
            <div key={d} className="flex flex-col gap-2">
              <Skeleton className="h-4 w-24" />
              <Card className="divide-y px-4">
                {Array.from({ length: 3 }, (_, i) => (
                  <div key={i} className="flex gap-3 py-3">
                    <Skeleton className="size-8 shrink-0 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-11/12" />
                      <Skeleton className="h-3 w-16" />
                    </div>
                  </div>
                ))}
              </Card>
            </div>
          ))}
        </SkeletonRegion>
      ) : error && !data ? (
        <ErrorState error={error} onRetry={() => mutate()} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={History}
            title="No activity yet"
            description="Adding stops, expenses and members shows up here, so everyone can see who changed what."
          />
        </Card>
      ) : (
        <>
          {days.map((day) => (
            <section key={day.key} aria-label={day.heading} className="flex flex-col gap-2">
              <h2 className="px-1 text-sm font-bold text-muted-foreground">{day.heading}</h2>
              <Card className="px-4">
                <ul className="divide-y">
                  {day.items.map((a) => (
                    <ActivityRow key={a.id} item={a} showClock />
                  ))}
                </ul>
              </Card>
            </section>
          ))}
          {canLoadMore ? (
            <Button variant="outline" className="self-center" loading={loadingMore} onClick={() => setLimit((l) => Math.min(MAX, l + PAGE))}>
              Show earlier activity
            </Button>
          ) : items.length >= MAX ? (
            <p className="text-center text-sm text-muted-foreground">Showing the latest {MAX} entries.</p>
          ) : null}
        </>
      )}
    </PageContainer>
  );
}
