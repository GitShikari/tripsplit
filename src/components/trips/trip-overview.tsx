"use client";

import { useActivity, useExpenses, useSummary } from "@/lib/client/hooks";
import { PageContainer } from "@/components/layout/page-container";
import { BalanceCard } from "./overview/balance-card";
import { GettingStarted } from "./overview/getting-started";
import { InviteCard } from "./overview/invite-card";
import { LatestExpensesCard } from "./overview/latest-expenses-card";
import { LifecycleCard } from "./overview/lifecycle-card";
import { myNet } from "./overview/my-net";
import { OverviewActions } from "./overview/overview-actions";
import { RecentActivityCard } from "./overview/recent-activity-card";
import { RouteCard } from "./overview/route-card";
import { StatsRow } from "./overview/stats-row";
import { useTripContext } from "./trip-context";

export function TripOverview() {
  const { trip, tripId, me, isAdmin, isClosed, members } = useTripContext();
  const expenses = useExpenses(tripId);
  const summary = useSummary(tripId);
  const activity = useActivity(tripId, 5);

  const expenseCount = expenses.data?.expenses.length;
  const brandNew = expenseCount === 0 && !isClosed;

  return (
    <PageContainer size="wide" className="pb-bottom-nav flex flex-col gap-6 sm:gap-8">
      <h1 className="sr-only">{trip.name} overview</h1>

      <OverviewActions />

      {brandNew ? <GettingStarted /> : null}

      <StatsRow
        total={summary.data?.summary.totalMinor}
        expenseCount={summary.data?.summary.expenseCount}
        net={summary.data ? myNet(summary.data.summary.balances, me.userId) : undefined}
        loading={summary.isLoading && !summary.data}
        failed={Boolean(summary.error && !summary.data)}
        members={members.length}
        activeMembers={members.filter((m) => m.status === "active").length}
        stops={trip.stops.length}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
          <RouteCard />
          <LatestExpensesCard
            loading={expenses.isLoading && !expenses.data}
            error={expenses.error && !expenses.data ? expenses.error : undefined}
            retry={() => expenses.mutate()}
            expenses={expenses.data?.expenses ?? []}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
          <BalanceCard
            data={summary.data?.summary}
            loading={summary.isLoading && !summary.data}
            error={summary.error && !summary.data ? summary.error : undefined}
            retry={() => summary.mutate()}
          />
          <RecentActivityCard
            loading={activity.isLoading && !activity.data}
            error={activity.error && !activity.data ? activity.error : undefined}
            retry={() => activity.mutate()}
            items={activity.data?.activity ?? []}
          />
          <InviteCard />
          {isAdmin ? <LifecycleCard /> : null}
        </div>
      </div>
    </PageContainer>
  );
}
