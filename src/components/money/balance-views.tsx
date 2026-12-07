"use client";

import * as React from "react";
import { ChevronDown, CircleCheck, TrendingDown, TrendingUp } from "lucide-react";
import type { BalanceDTO, Currency, ExpenseDTO, SummaryDTO } from "@/lib/contracts";
import { formatMinor } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { plural } from "./format";
import type { MemberLookup } from "./use-member-lookup";

/** Balances for every member: members with no activity get a zero row so nobody is missing. */
export function balancesWithMembers(summary: SummaryDTO, memberIds: string[]): BalanceDTO[] {
  const byId = new Map(summary.balances.map((b) => [b.userId, b] as const));
  const rows = [...summary.balances];
  for (const id of memberIds) {
    if (!byId.has(id)) {
      rows.push({ userId: id, paidMinor: 0, shareMinor: 0, settledSentMinor: 0, settledReceivedMinor: 0, netMinor: 0 });
    }
  }
  return rows;
}

// ───────────────────────── your position ─────────────────────────

export function PositionHero({
  summary,
  lookup,
  onSettleUp,
}: {
  summary: SummaryDTO;
  lookup: MemberLookup;
  onSettleUp?: () => void;
}) {
  const meId = lookup.meId;
  const mine = summary.balances.find((b) => b.userId === meId);
  const net = mine?.netMinor ?? 0;
  const currency = summary.currency;
  const owedBy = summary.settlementPlan.filter((t) => t.toUserId === meId);
  const owesTo = summary.settlementPlan.filter((t) => t.fromUserId === meId);
  const tone = net > 0 ? "positive" : net < 0 ? "negative" : "zero";
  const Icon = tone === "positive" ? TrendingUp : tone === "negative" ? TrendingDown : CircleCheck;

  return (
    <Card
      className={cn(
        "relative overflow-hidden",
        tone === "positive" && "border-success/30",
        tone === "negative" && "border-danger/30",
      )}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0",
          tone === "positive" ? "bg-success/5" : tone === "negative" ? "bg-danger/5" : "bg-muted/40",
        )}
      />
      <CardContent className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <span
            className={cn(
              "flex size-12 shrink-0 items-center justify-center rounded-lg [&_svg]:size-6",
              tone === "positive" ? "bg-success/10 text-success" : tone === "negative" ? "bg-danger/10 text-danger" : "bg-muted text-muted-foreground",
            )}
          >
            <Icon aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-muted-foreground">Your position</p>
            <p className="mt-0.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {tone === "zero" ? (
                "You're all settled"
              ) : (
                <>
                  <span className="text-foreground">{tone === "positive" ? "You get back " : "You owe "}</span>
                  <span className={cn("tabular-nums", tone === "positive" ? "text-success" : "text-danger")}>
                    {formatMinor(Math.abs(net), currency)}
                  </span>
                </>
              )}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {tone === "positive" && owedBy.length > 0
                ? owedBy.map((t) => `${lookup.name(t.fromUserId)} pays you ${formatMinor(t.amountMinor, currency)}`).join(" · ")
                : tone === "negative" && owesTo.length > 0
                  ? owesTo.map((t) => `You pay ${lookup.name(t.toUserId)} ${formatMinor(t.amountMinor, currency)}`).join(" · ")
                  : mine
                    ? `You've paid ${formatMinor(mine.paidMinor, currency)} and your share is ${formatMinor(mine.shareMinor, currency)}.`
                    : "You're not part of any expense yet."}
            </p>
          </div>
        </div>
        {tone !== "zero" && onSettleUp ? (
          <Button variant={tone === "negative" ? "primary" : "outline"} onClick={onSettleUp} className="shrink-0" data-print-hide>
            Settle up
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

// ───────────────────────── ranked diverging bars ─────────────────────────

export function BalanceRanking({
  balances,
  currency,
  lookup,
}: {
  balances: BalanceDTO[];
  currency: Currency;
  lookup: MemberLookup;
}) {
  const rows = React.useMemo(
    () => [...balances].sort((a, b) => b.netMinor - a.netMinor || lookup.name(a.userId).localeCompare(lookup.name(b.userId))),
    [balances, lookup],
  );
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.netMinor)));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Everyone&apos;s balance</CardTitle>
        <CardDescription>Bars to the right get money back; bars to the left owe the group.</CardDescription>
      </CardHeader>
      <CardContent className="pt-4 sm:pt-5">
        <ul className="flex flex-col gap-4">
          {rows.map((b) => {
            const m = lookup.get(b.userId);
            const left = m?.status === "left";
            // Display ratio only; the amounts themselves come from the server.
            const pct = (Math.abs(b.netMinor) / maxAbs) * 50;
            return (
              <li key={b.userId} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2.5">
                  <Avatar name={lookup.name(b.userId)} color={lookup.color(b.userId)} size="sm" muted={left} decorative />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {lookup.label(b.userId)}
                    {left ? (
                      <Badge variant="neutral" size="sm" className="ml-2 align-middle">
                        Left
                      </Badge>
                    ) : null}
                  </span>
                  <Money minor={b.netMinor} currency={currency} balance className="text-sm" />
                </div>
                <div aria-hidden className="relative h-2.5 rounded-full bg-muted">
                  <span className="absolute inset-y-[-3px] left-1/2 w-px bg-border" />
                  {b.netMinor !== 0 ? (
                    <span
                      className={cn(
                        "absolute inset-y-0 min-w-[3px]",
                        b.netMinor > 0 ? "left-1/2 rounded-r-full bg-success" : "right-1/2 rounded-l-full bg-danger",
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

// ───────────────────────── paid vs share ─────────────────────────

export function PaidVsShare({
  balances,
  currency,
  lookup,
  expenses,
}: {
  balances: BalanceDTO[];
  currency: Currency;
  lookup: MemberLookup;
  expenses?: ExpenseDTO[];
}) {
  const [open, setOpen] = React.useState<string | null>(null);
  const rows = React.useMemo(() => [...balances].sort((a, b) => b.paidMinor - a.paidMinor), [balances]);

  const counts = React.useMemo(() => {
    const paid = new Map<string, number>();
    const involved = new Map<string, number>();
    for (const e of expenses ?? []) {
      paid.set(e.paidBy, (paid.get(e.paidBy) ?? 0) + 1);
      for (const s of e.splits) involved.set(s.userId, (involved.get(s.userId) ?? 0) + 1);
    }
    return { paid, involved };
  }, [expenses]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Paid vs share</CardTitle>
        <CardDescription>What each person paid, what they consumed, and the difference.</CardDescription>
      </CardHeader>
      <CardContent className="pt-3 sm:pt-4">
        <ul className="divide-y">
          {rows.map((b) => {
            const expanded = open === b.userId;
            const panelId = `pvs-${b.userId}`;
            return (
              <li key={b.userId}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => setOpen(expanded ? null : b.userId)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-md py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Avatar name={lookup.name(b.userId)} color={lookup.color(b.userId)} size="sm" decorative />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{lookup.label(b.userId)}</p>
                    <p className="text-xs text-muted-foreground">
                      Paid <Money minor={b.paidMinor} currency={currency} /> · Share{" "}
                      <Money minor={b.shareMinor} currency={currency} />
                    </p>
                  </div>
                  <Money minor={b.netMinor} currency={currency} balance labelLayout="stacked" className="text-sm" />
                  <ChevronDown
                    aria-hidden
                    className={cn("size-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")}
                  />
                </button>
                {expanded ? (
                  <div id={panelId} className="mb-3 rounded-md bg-muted/60 p-3 text-sm animate-in fade-in-0">
                    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
                      <dt className="text-muted-foreground">
                        Paid for expenses{expenses ? ` (${plural(counts.paid.get(b.userId) ?? 0, "expense")})` : ""}
                      </dt>
                      <dd className="text-right">
                        <Money minor={b.paidMinor} currency={currency} />
                      </dd>
                      <dt className="text-muted-foreground">
                        − Their share{expenses ? ` (in ${plural(counts.involved.get(b.userId) ?? 0, "expense")})` : ""}
                      </dt>
                      <dd className="text-right">
                        <Money minor={b.shareMinor} currency={currency} />
                      </dd>
                      <dt className="text-muted-foreground">+ Settle-up payments sent</dt>
                      <dd className="text-right">
                        <Money minor={b.settledSentMinor} currency={currency} />
                      </dd>
                      <dt className="text-muted-foreground">− Settle-up payments received</dt>
                      <dd className="text-right">
                        <Money minor={b.settledReceivedMinor} currency={currency} />
                      </dd>
                      <dt className="border-t pt-1.5 font-semibold">Balance</dt>
                      <dd className="border-t pt-1.5 text-right">
                        <Money minor={b.netMinor} currency={currency} balance />
                      </dd>
                    </dl>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
