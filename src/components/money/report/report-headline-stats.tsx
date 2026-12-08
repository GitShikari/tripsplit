"use client";

import { CalendarRange, Crown, Pin, Receipt, Trophy, Users, Wallet } from "lucide-react";
import type { ExpenseDTO, SummaryDTO, TripDetailResponse } from "@/lib/contracts";
import { daysBetween } from "@/lib/domain";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Money } from "@/components/ui/money";
import { StatCard } from "@/components/ui/stat-card";
import { formatPercent, plural } from "../format";
import type { MemberLookup } from "../use-member-lookup";

export function HeadlineStats({
  detail,
  summary,
  expenses,
  lookup,
}: {
  detail: TripDetailResponse;
  summary: SummaryDTO;
  expenses: ExpenseDTO[];
  lookup: MemberLookup;
}) {
  const { trip, members } = detail;
  const currency = summary.currency;
  const people = Math.max(1, members.length);
  const tripDays = Math.max(1, daysBetween(trip.startDate, trip.endDate) + 1);
  // Averages are display statistics only (rounded to the nearest minor unit), never used for settling.
  const perPerson = Math.round(summary.totalMinor / people);
  const perDay = Math.round(summary.totalMinor / tripDays);
  const biggest = expenses.reduce<ExpenseDTO | null>((best, e) => (!best || e.amountMinor > best.amountMinor ? e : best), null);
  const topSpender = summary.balances.reduce<SummaryDTO["balances"][number] | null>(
    (best, b) => (!best || b.paidMinor > best.paidMinor ? b : best),
    null,
  );
  const fixedPct = summary.totalMinor > 0 ? (summary.fixedMinor / summary.totalMinor) * 100 : 0;

  return (
    <section aria-labelledby="stats-heading" className="flex flex-col gap-3">
      <h2 id="stats-heading" className="sr-only">
        Headline numbers
      </h2>
      <div className="report-grid grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="Total trip cost"
          icon={Wallet}
          tone="primary"
          value={<Money minor={summary.totalMinor} currency={currency} compact />}
          hint={`across ${plural(summary.expenseCount, "expense")}`}
          className="print-avoid-break"
        />
        <StatCard
          label="Per person"
          icon={Users}
          value={<Money minor={perPerson} currency={currency} compact />}
          hint={`average across ${plural(people, "person", "people")}`}
          className="print-avoid-break"
        />
        <StatCard
          label="Per day"
          icon={CalendarRange}
          value={<Money minor={perDay} currency={currency} compact />}
          hint={`average over ${plural(tripDays, "day")}`}
          className="print-avoid-break"
        />
        <StatCard
          label="Expenses"
          icon={Receipt}
          value={summary.expenseCount}
          hint={`${plural(summary.byCategory.length, "category", "categories")} · ${plural(summary.byDay.filter((d) => d.amountMinor > 0).length, "day")} with spending`}
          className="print-avoid-break"
        />
        <div className="print-avoid-break col-span-2 flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-muted-foreground">Fixed vs variable</span>
            <span className="flex size-8 items-center justify-center rounded-[10px] bg-info/10 text-info [&_svg]:size-4">
              <Pin aria-hidden />
            </span>
          </div>
          <div aria-hidden className="flex h-2.5 overflow-hidden rounded-full bg-muted">
            <span className="h-full bg-info" style={{ width: `${fixedPct}%` }} />
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="flex items-center gap-1.5 text-muted-foreground">
                <span aria-hidden className="size-2 rounded-full bg-info" />
                Fixed / pre-booked
              </dt>
              <dd className="mt-0.5 text-lg font-bold tabular-nums">
                <Money minor={summary.fixedMinor} currency={currency} />
                <span className="ml-1.5 text-xs font-medium text-muted-foreground">
                  {formatPercent(summary.fixedMinor, summary.totalMinor)}
                </span>
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-muted-foreground">
                <span aria-hidden className="size-2 rounded-full bg-muted-foreground/40" />
                Variable
              </dt>
              <dd className="mt-0.5 text-lg font-bold tabular-nums">
                <Money minor={summary.variableMinor} currency={currency} />
                <span className="ml-1.5 text-xs font-medium text-muted-foreground">
                  {formatPercent(summary.variableMinor, summary.totalMinor)}
                </span>
              </dd>
            </div>
          </dl>
        </div>
        {biggest ? (
          <StatCard
            label="Biggest expense"
            icon={Trophy}
            tone="accent"
            value={<Money minor={biggest.amountMinor} currency={currency} compact />}
            hint={
              <span className="flex items-center gap-1.5">
                <CategoryIcon category={biggest.category} variant="plain" decorative />
                <span className="truncate">
                  {biggest.title} · {lookup.label(biggest.paidBy)} paid
                </span>
              </span>
            }
            className="print-avoid-break"
          />
        ) : null}
        {topSpender && topSpender.paidMinor > 0 ? (
          <StatCard
            label="Top spender"
            icon={Crown}
            tone="success"
            value={<span className="block truncate">{lookup.label(topSpender.userId)}</span>}
            hint={
              <>
                paid <Money minor={topSpender.paidMinor} currency={currency} /> ({formatPercent(topSpender.paidMinor, summary.totalMinor)} of
                the total)
              </>
            }
            className="print-avoid-break"
          />
        ) : null}
      </div>
    </section>
  );
}
