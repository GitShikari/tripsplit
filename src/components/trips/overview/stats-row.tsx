"use client";

import { MapPin, TrendingDown, TrendingUp, Users, Wallet } from "lucide-react";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { cn } from "@/lib/utils";
import { useTripContext } from "../trip-context";

export function StatsRow({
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
