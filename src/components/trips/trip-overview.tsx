"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CircleCheck,
  LockOpen,
  Lock,
  MapPin,
  Plus,
  Receipt,
  Scale,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import type { ExpenseDTO, SummaryDTO } from "@/lib/contracts";
import { useActivity, useExpenses, useSummary } from "@/lib/client/hooks";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CategoryIcon } from "@/components/ui/category-icon";
import { CopyButton } from "@/components/ui/copy-button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { cn } from "@/lib/utils";
import { ActivityList } from "./activity-feed";
import { formatDateStr, tripTimingLabel } from "./dates";
import { InviteSheet } from "./invite-sheet";
import { RouteStrip } from "./route-strip";
import { useTripContext } from "./trip-context";
import { useTripLifecycle } from "./trip-lifecycle";

export function TripOverview() {
  const { trip, tripId, me, isAdmin, isClosed, canContribute, members } = useTripContext();
  const base = `/trips/${encodeURIComponent(tripId)}`;
  const expenses = useExpenses(tripId);
  const summary = useSummary(tripId);
  const activity = useActivity(tripId, 5);

  const expenseCount = expenses.data?.expenses.length;
  const brandNew = expenseCount === 0 && !isClosed;

  return (
    <PageContainer size="wide" className="pb-bottom-nav flex flex-col gap-6 sm:gap-8">
      <h1 className="sr-only">{trip.name} overview</h1>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">{tripTimingLabel(trip.startDate, trip.endDate)}</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          {canContribute ? (
            <Button asChild>
              <Link href={`${base}/expenses?add=1`}>
                <Plus aria-hidden />
                Add expense
              </Link>
            </Button>
          ) : (
            <Button asChild>
              <Link href={`${base}/analysis`}>
                View the report
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          )}
          <InviteSheet>
            <Button variant="outline" disabled={isClosed && !isAdmin}>
              <UserPlus aria-hidden />
              Invite friends
            </Button>
          </InviteSheet>
        </div>
      </div>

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
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
              <CardTitle className="text-lg">Recent activity</CardTitle>
              <Link href={`${base}/activity`} className="text-sm font-semibold text-primary hover:underline">
                See all
              </Link>
            </CardHeader>
            <CardContent className="pt-0">
              {activity.isLoading && !activity.data ? (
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
              ) : activity.error && !activity.data ? (
                <ErrorState compact error={activity.error} onRetry={() => activity.mutate()} />
              ) : (activity.data?.activity.length ?? 0) === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">Nothing yet. Changes by you and your group show up here.</p>
              ) : (
                <ActivityList items={(activity.data?.activity ?? []).slice(0, 5)} />
              )}
            </CardContent>
          </Card>
          <InviteCard />
          {isAdmin ? <LifecycleCard /> : null}
        </div>
      </div>
    </PageContainer>
  );
}

function myNet(balances: { userId: string; netMinor: number }[], userId: string): number {
  return balances.find((b) => b.userId === userId)?.netMinor ?? 0;
}

// ───────────────────────── stats ─────────────────────────

function StatsRow({
  total,
  expenseCount,
  net,
  loading,
  failed,
  members,
  activeMembers,
  stops,
}: {
  total?: number;
  expenseCount?: number;
  net?: number;
  loading: boolean;
  failed: boolean;
  members: number;
  activeMembers: number;
  stops: number;
}) {
  const { trip } = useTripContext();
  const currency = trip.baseCurrency;
  const dash = <span className="text-muted-foreground">–</span>;
  const tone = net === undefined || net === 0 ? "neutral" : net > 0 ? "success" : "danger";
  const balanceLabel =
    net === undefined ? undefined : net > 0 ? "You get back" : net < 0 ? "You owe" : "You're all settled up";

  return (
    <section aria-label="Trip at a glance" data-tour="overview-stats" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatCard
        label="Total spend"
        icon={Wallet}
        tone="primary"
        value={loading ? <Skeleton className="h-7 w-24" /> : total === undefined || failed ? dash : <Money minor={total} currency={currency} />}
        hint={expenseCount === undefined ? undefined : `${expenseCount} ${expenseCount === 1 ? "expense" : "expenses"}`}
      />
      <StatCard
        label="Your balance"
        icon={net !== undefined && net < 0 ? TrendingDown : TrendingUp}
        tone={tone}
        value={
          loading ? (
            <Skeleton className="h-7 w-24" />
          ) : net === undefined || failed ? (
            dash
          ) : (
            <Money
              minor={Math.abs(net)}
              currency={currency}
              className={cn(net > 0 && "text-success", net < 0 && "text-danger")}
            />
          )
        }
        hint={balanceLabel}
      />
      <StatCard
        label="Members"
        icon={Users}
        tone="info"
        value={members}
        hint={activeMembers === members ? "All active" : `${activeMembers} active`}
      />
      <StatCard label="Stops" icon={MapPin} tone="accent" value={stops} hint={`${trip.origin} to ${trip.destination}`} />
    </section>
  );
}

// ───────────────────────── route ─────────────────────────

function RouteCard() {
  const { trip, tripId, canContribute } = useTripContext();
  const base = `/trips/${encodeURIComponent(tripId)}`;
  const onlyEnds = trip.stops.length <= 2;
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
        <CardTitle className="text-lg">Route</CardTitle>
        <Link href={`${base}/route`} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
          {canContribute ? "Plan route" : "View route"}
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 pt-0">
        <RouteStrip stops={trip.stops} />
        {onlyEnds && canContribute ? (
          <p className="text-sm text-muted-foreground">
            Just the start and end so far.{" "}
            <Link href={`${base}/route`} className="font-semibold text-primary hover:underline">
              Add the stops in between
            </Link>
            .
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

// ───────────────────────── expenses ─────────────────────────

function LatestExpensesCard({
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

// ───────────────────────── balance ─────────────────────────

function BalanceCard({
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

// ───────────────────────── invite + lifecycle ─────────────────────────

function InviteCard() {
  const { trip, isClosed } = useTripContext();
  return (
    <Card variant="muted">
      <CardContent className="flex flex-col gap-4 p-5">
        <div>
          <h3 className="text-lg font-bold">Invite your group</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {isClosed
              ? "This trip is closed, so new people can't join."
              : "Share the code or link. Friends who join later share costs from the day they join."}
          </p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-md border bg-card px-4 py-3">
          <span className="font-mono text-2xl font-extrabold tracking-[0.18em] text-primary">{trip.joinCode}</span>
          <CopyButton value={trip.joinCode} aria-label="Copy invite code" successMessage="Code copied" variant="ghost" />
        </div>
        <InviteSheet>
          <Button variant="outline" block>
            <UserPlus aria-hidden />
            Share link or QR code
          </Button>
        </InviteSheet>
      </CardContent>
    </Card>
  );
}

function LifecycleCard() {
  const { isClosed } = useTripContext();
  const { closeTrip, reopenTrip, pending } = useTripLifecycle();
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-5">
        <h3 className="text-lg font-bold">{isClosed ? "Trip is closed" : "Wrapping up?"}</h3>
        <p className="text-sm text-muted-foreground">
          {isClosed
            ? "Expenses and the route are locked. Reopen the trip if something still needs changing."
            : "Close the trip once everyone has settled. Expenses and the route get locked so the final balances can't shift."}
        </p>
        {isClosed ? (
          <Button variant="outline" onClick={reopenTrip} loading={pending === "reopen"} className="self-start">
            {pending === "reopen" ? null : <LockOpen aria-hidden />}
            Reopen trip
          </Button>
        ) : (
          <Button variant="outline" onClick={closeTrip} loading={pending === "close"} className="self-start">
            {pending === "close" ? null : <Lock aria-hidden />}
            Close trip
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

// ───────────────────────── first-run guidance ─────────────────────────

function GettingStarted() {
  const { trip, tripId, members } = useTripContext();
  const base = `/trips/${encodeURIComponent(tripId)}`;
  const steps = [
    {
      done: trip.stops.length > 2,
      icon: MapPin,
      title: "Add your stops",
      body: "Fill in the cities between start and end and pick how you travel each leg.",
      href: `${base}/route`,
      cta: "Plan route",
    },
    {
      done: members.length > 1,
      icon: UserPlus,
      title: "Invite your friends",
      body: "Share the code or link so everyone can follow the plan and log expenses.",
      invite: true,
      cta: "Invite",
    },
    {
      done: false,
      icon: Receipt,
      title: "Add the first expense",
      body: "Log who paid and who it's for. Balances update for everyone instantly.",
      href: `${base}/expenses?add=1`,
      cta: "Add expense",
    },
  ] as const;
  return (
    <section aria-label="Get started" className="rounded-xl border bg-gradient-to-br from-primary/10 via-card to-accent/10 p-5 sm:p-6">
      <h2 className="text-lg font-bold">Your trip is ready. What&apos;s next?</h2>
      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-soft">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full",
                  s.done ? "bg-success/10 text-success" : "bg-primary/10 text-primary",
                )}
              >
                {s.done ? <Check aria-hidden className="size-4" /> : <s.icon aria-hidden className="size-4" />}
              </span>
              <h3 className="text-sm font-bold">
                <span className="sr-only">Step {i + 1}: </span>
                {s.title}
                {s.done ? <span className="sr-only"> (done)</span> : null}
              </h3>
            </div>
            <p className="text-sm text-muted-foreground">{s.body}</p>
            <div className="mt-auto">
              {"invite" in s ? (
                <InviteSheet>
                  <Button variant={s.done ? "ghost" : "outline"} size="sm">
                    {s.cta}
                  </Button>
                </InviteSheet>
              ) : (
                <Button asChild variant={s.done ? "ghost" : "outline"} size="sm">
                  <Link href={s.href}>{s.cta}</Link>
                </Button>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
