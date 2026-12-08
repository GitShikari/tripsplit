"use client";

import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/page-container";

export function ReportSkeleton() {
  return (
    <PageContainer size="wide" className="pb-bottom-nav">
      <SkeletonRegion label="Loading report" className="flex flex-col gap-6 sm:gap-8">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-8 w-72 max-w-full" />
          <Skeleton className="h-4 w-48" />
        </div>
        <Skeleton className="h-16 rounded-lg" />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-lg" />
        <Skeleton className="h-72 rounded-lg" />
      </SkeletonRegion>
    </PageContainer>
  );
}
