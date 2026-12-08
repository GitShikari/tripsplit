"use client";

import Link from "next/link";
import type { ActivityDTO } from "@/lib/contracts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { ActivityList } from "../activity-feed";
import { useTripContext } from "../trip-context";

export function RecentActivityCard({
  items,
  loading,
  error,
  retry,
}: {
  items: ActivityDTO[];
  loading: boolean;
  error?: unknown;
  retry: () => void;
}) {
  const { tripId } = useTripContext();
  const base = `/trips/${encodeURIComponent(tripId)}`;
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
        <CardTitle className="text-lg">Recent activity</CardTitle>
        <Link href={`${base}/activity`} className="text-sm font-semibold text-primary hover:underline">
          See all
        </Link>
      </CardHeader>
      <CardContent className="pt-0">
        {loading ? (
          <SkeletonRegion label="Loading activity" className="divide-y">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex gap-3 py-3">
                <Skeleton className="size-8 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-11/12" />
                  <Skeleton className="h-3 w-16" />
                </div>
              </div>
            ))}
          </SkeletonRegion>
        ) : error ? (
          <ErrorState compact error={error} onRetry={retry} />
        ) : items.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">Nothing yet. Changes by you and your group show up here.</p>
        ) : (
          <ActivityList items={items.slice(0, 5)} />
        )}
      </CardContent>
    </Card>
  );
}
