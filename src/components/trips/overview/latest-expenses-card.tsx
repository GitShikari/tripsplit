"use client";

import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import type { ExpenseDTO } from "@/lib/contracts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CategoryIcon } from "@/components/ui/category-icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { formatDateStr } from "../dates";
import { useTripContext } from "../trip-context";

export function LatestExpensesCard({
  expenses,
  loading,
  error,
  retry,
}: {
  expenses: ExpenseDTO[];
  loading: boolean;
  error?: unknown;
  retry: () => void;
}) {
  const { trip, tripId, canContribute, memberById } = useTripContext();
  const base = `/trips/${encodeURIComponent(tripId)}`;
  const latest = expenses.slice(0, 4);
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
        <CardTitle className="text-lg">Latest expenses</CardTitle>
        <Link href={`${base}/expenses`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
          See all
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      </CardHeader>
      <CardContent className="pt-0">
        {loading ? (
          <SkeletonRegion label="Loading expenses" className="divide-y">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex items-center gap-3 py-3">
                <Skeleton className="size-10 shrink-0 rounded-md" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
                <Skeleton className="h-5 w-16" />
              </div>
            ))}
          </SkeletonRegion>
        ) : error ? (
          <ErrorState compact error={error} onRetry={retry} />
        ) : latest.length === 0 ? (
          <EmptyState
            compact
            image={{ src: "/images/empty-expenses.png", alt: "" }}
            title="No expenses yet"
            description={
              canContribute
                ? "Add the first one — who paid and who it's for. Everyone's balance updates straight away."
                : "Expenses added by members will show up here."
            }
            action={
              canContribute ? (
                <Button asChild size="sm">
                  <Link href={`${base}/expenses?add=1`}>
                    <Plus aria-hidden />
                    Add the first expense
                  </Link>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className="divide-y">
            {latest.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-3">
                <CategoryIcon category={e.category} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{e.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {memberById(e.paidBy)?.displayName ?? "Someone"} paid · {formatDateStr(e.date)}
                  </p>
                </div>
                <Money minor={e.amountMinor} currency={trip.baseCurrency} className="text-sm font-bold" />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
