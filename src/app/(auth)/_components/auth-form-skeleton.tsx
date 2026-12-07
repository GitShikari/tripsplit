import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";

export function AuthFormSkeleton() {
  return (
    <SkeletonRegion className="flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="h-4 w-full" />
      </div>
      <div className="flex flex-col gap-5">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    </SkeletonRegion>
  );
}
