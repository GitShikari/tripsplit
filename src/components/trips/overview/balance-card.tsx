"use client";

import Link from "next/link";
import { CircleCheck, Scale } from "lucide-react";
import type { SummaryDTO } from "@/lib/contracts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { useTripContext } from "../trip-context";
import { myNet } from "./my-net";

export function BalanceCard({
  data,
  loading,
  error,
  retry,
}: {
  data?: SummaryDTO;
  loading: boolean;
  error?: unknown;
  retry: () => void;
}) {
  const { trip, tripId, me, memberById } = useTripContext();
  const base = `/trips/${encodeURIComponent(tripId)}`;
  const net = data ? myNet(data.balances, me.userId) : 0;
  const myTransfers = (data?.settlementPlan ?? []).filter((t) => t.fromUserId === me.userId || t.toUserId === me.userId);

  return (
    <Card>
      <CardHeader className="space-y-0">
        <CardTitle className="text-lg">Your balance</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 pt-0">
        {loading ? (
          <SkeletonRegion label="Loading balance" className="space-y-3">
            <Skeleton className="h-9 w-40" />
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-11 w-full" />
          </SkeletonRegion>
        ) : error ? (
          <ErrorState compact error={error} onRetry={retry} />
        ) : (
          <>
            <div>
              <Money
                minor={net}
                currency={trip.baseCurrency}
                balance
                labelLayout="stacked"
                labels={{ positive: "you get back", negative: "you owe", zero: "settled up" }}
                className="items-start text-2xl [&>span:first-child]:text-3xl [&>span:first-child]:font-extrabold"
              />
            </div>
            {myTransfers.length > 0 ? (
              <ul className="flex flex-col gap-1.5 text-sm">
                {myTransfers.slice(0, 3).map((t) => {
                  const pays = t.fromUserId === me.userId;
                  const other = memberById(pays ? t.toUserId : t.fromUserId)?.displayName ?? "someone";
                  return (
                    <li key={`${t.fromUserId}-${t.toUserId}`} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate text-muted-foreground">
                        {pays ? `You pay ${other}` : `${other} pays you`}
                      </span>
                      <Money minor={t.amountMinor} currency={trip.baseCurrency} className="font-semibold" />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                {net === 0 ? <CircleCheck aria-hidden className="size-4 text-success" /> : null}
                {data && data.expenseCount === 0
                  ? "Balances appear once expenses are added."
                  : "Nothing to pay right now."}
              </p>
            )}
            <Button asChild variant={net < 0 ? "primary" : "outline"} block>
              <Link href={`${base}/balances`}>
                <Scale aria-hidden />
                Settle up
              </Link>
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
