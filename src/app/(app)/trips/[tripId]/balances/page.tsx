"use client";

import * as React from "react";
import Link from "next/link";
import { HandCoins, Plus, Scale } from "lucide-react";
import { useExpenses, useSummary, useTrip } from "@/lib/client/hooks";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/page-container";
import { BalanceRanking, PaidVsShare, PositionHero, balancesWithMembers } from "@/components/money/balance-views";
import { PaymentsList } from "@/components/money/payments-list";
import { RecordPaymentSheet, type PaymentDraft } from "@/components/money/record-payment-sheet";
import { SettlementPlan } from "@/components/money/settlement-plan";
import { useMemberLookup } from "@/components/money/use-member-lookup";

export default function BalancesPage({ params }: { params: { tripId: string } }) {
  const tripId = decodeURIComponent(params.tripId);
  const tripQ = useTrip(tripId);
  const summaryQ = useSummary(tripId);
  const expensesQ = useExpenses(tripId);
  const detail = tripQ.data;
  const lookup = useMemberLookup(detail?.members, detail?.me.userId);
  const [draft, setDraft] = React.useState<PaymentDraft | null>(null);
  const planRef = React.useRef<HTMLDivElement>(null);

  const error = tripQ.error ?? summaryQ.error;
  if (error && (!detail || !summaryQ.data)) {
    return (
      <PageContainer className="pb-bottom-nav">
        <ErrorState
          error={error}
          title="Couldn't load balances"
          onRetry={() => Promise.all([tripQ.mutate(), summaryQ.mutate()])}
        />
      </PageContainer>
    );
  }
  if (!detail || !summaryQ.data) return <BalancesSkeleton />;

  const { summary, payments } = summaryQ.data;
  const currency = summary.currency;
  const balances = balancesWithMembers(
    summary,
    detail.members.map((m) => m.userId),
  );
  const nothingYet = summary.expenseCount === 0 && payments.length === 0;
  const canAdd = detail.trip.status === "active" && detail.me.status === "active";

  return (
    <PageContainer size="wide" className="pb-bottom-nav">
      <div className="flex flex-col gap-6 sm:gap-8">
        <PageHeader
          title="Balances"
          description="Live for everyone on the trip — who's ahead, who's behind, and the fewest payments to settle up."
          actions={
            nothingYet ? null : (
              <Button
                variant="outline"
                onClick={() =>
                  setDraft({
                    fromUserId: detail.me.userId,
                    toUserId: detail.members.find((m) => m.userId !== detail.me.userId)?.userId ?? "",
                    amountMinor: 0,
                  })
                }
              >
                <HandCoins aria-hidden />
                Record a payment
              </Button>
            )
          }
        />

        {nothingYet ? (
          <Card>
            <EmptyState
              image={{ src: "/images/empty-expenses.png" }}
              title="No balances yet"
              description="Balances appear as soon as the first expense is added. Everyone sees them update live."
              action={
                canAdd ? (
                  <Button asChild>
                    <Link href={`/trips/${encodeURIComponent(tripId)}/expenses?add=1`}>
                      <Plus aria-hidden />
                      Add an expense
                    </Link>
                  </Button>
                ) : null
              }
            />
          </Card>
        ) : (
          <>
            <PositionHero
              summary={summary}
              lookup={lookup}
              onSettleUp={() => planRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            />
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start sm:gap-8">
              <div className="flex flex-col gap-6 sm:gap-8" data-tour="balances">
                <BalanceRanking balances={balances} currency={currency} lookup={lookup} />
                <PaidVsShare
                  balances={balances}
                  currency={currency}
                  lookup={lookup}
                  expenses={expensesQ.data?.expenses}
                />
              </div>
              <div className="flex scroll-mt-32 flex-col gap-6 sm:gap-8" ref={planRef} data-tour="settle-up">
                <SettlementPlan
                  tripId={tripId}
                  detail={detail}
                  summary={summary}
                  payments={payments}
                  lookup={lookup}
                />
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Recorded payments</CardTitle>
                    <CardDescription>
                      Money already paid back. Deleting one puts the balance back.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-2 sm:pt-3">
                    {payments.length > 0 ? (
                      <PaymentsList
                        tripId={tripId}
                        currency={currency}
                        payments={payments}
                        detail={detail}
                        lookup={lookup}
                      />
                    ) : (
                      <EmptyState
                        compact
                        icon={Scale}
                        title="No payments yet"
                        description="When someone pays a friend back, tap “Mark as paid” on their suggested payment."
                      />
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          </>
        )}
      </div>

      <RecordPaymentSheet
        tripId={tripId}
        currency={currency}
        members={detail.members}
        lookup={lookup}
        draft={draft}
        editableParties
        onOpenChange={(o) => !o && setDraft(null)}
      />
    </PageContainer>
  );
}

function BalancesSkeleton() {
  return (
    <PageContainer size="wide" className="pb-bottom-nav">
      <SkeletonRegion label="Loading balances" className="flex flex-col gap-6 sm:gap-8">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-28 rounded-lg" />
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-4 rounded-lg border bg-card p-5">
            <Skeleton className="h-5 w-40" />
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex flex-col gap-2">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="size-8 rounded-full" />
                  <Skeleton className="h-4 flex-1" />
                  <Skeleton className="h-4 w-20" />
                </div>
                <Skeleton className="h-2.5 rounded-full" />
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-3 rounded-lg border bg-card p-5">
            <Skeleton className="h-5 w-44" />
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-24 rounded-lg" />
            ))}
          </div>
        </div>
      </SkeletonRegion>
    </PageContainer>
  );
}
