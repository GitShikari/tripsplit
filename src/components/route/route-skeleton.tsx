import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { RouteSummarySkeleton } from "./route-summary";

/** Mirrors the route page: header, summary, timeline of cards with leg connectors, map. */
export function RouteSkeleton() {
  return (
    <SkeletonRegion label="Loading route" className="flex flex-col gap-5 sm:gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-11 w-full rounded-md sm:w-32" />
      </div>
      <RouteSummarySkeleton />
      <Skeleton className="h-12 w-full rounded-md lg:hidden" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-8">
        <div className="flex flex-col">
          {[0, 1, 2].map((i) => (
            <div key={i}>
              <div className="flex gap-3">
                <Skeleton className="size-10 shrink-0 rounded-full" />
                <div className="flex-1 rounded-lg border bg-card p-4 shadow-card">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="mt-2 h-4 w-56 max-w-full" />
                  <Skeleton className="mt-3 h-8 w-32" />
                </div>
              </div>
              {i < 2 ? (
                <div className="flex gap-3 py-3">
                  <div className="flex w-10 justify-center">
                    <Skeleton className="h-9 w-[3px] rounded-none" />
                  </div>
                  <Skeleton className="h-9 w-24 rounded-full" />
                  <Skeleton className="h-9 w-28" />
                </div>
              ) : null}
            </div>
          ))}
        </div>
        <Skeleton className="hidden h-[calc(100dvh-11rem)] max-h-[48rem] rounded-lg lg:block" />
      </div>
    </SkeletonRegion>
  );
}
