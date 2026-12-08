"use client";

import * as React from "react";
import Link from "next/link";
import { Eye, Plus, ShieldCheck } from "lucide-react";
import type { ExpenseDTO, PaymentDTO, SummaryDTO, TripDetailResponse } from "@/lib/contracts";
import { useExpenses, useSummary, useTrip } from "@/lib/client/hooks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageContainer } from "@/components/layout/page-container";
import { balancesWithMembers } from "../balance-views";
import { formatDateRange, plural } from "../format";
import { SettlementPlan } from "../settlement-plan";
import { useMemberLookup, type MemberLookup } from "../use-member-lookup";
import { ReportActions } from "./report-actions";
import { CategorySection } from "./report-categories";
import { DailySection } from "./report-daily";
import { HeadlineStats } from "./report-headline-stats";
import { PaidVsConsumedSection } from "./report-paid-vs-consumed";
import { PerPersonSection } from "./report-per-person";
import { PRINT_CSS, usePrintPreparation } from "./report-print";
import { ReportSkeleton } from "./report-skeleton";
import { StatusBanner } from "./report-status-banner";

export function ReportView({ tripId }: { tripId: string }) {
  const tripQ = useTrip(tripId);
  const summaryQ = useSummary(tripId);
  const expensesQ = useExpenses(tripId);
  const detail = tripQ.data;
  const lookup = useMemberLookup(detail?.members, detail?.me.userId);
  usePrintPreparation();

  const error = tripQ.error ?? summaryQ.error ?? expensesQ.error;
  if (error && (!detail || !summaryQ.data || !expensesQ.data)) {
    return (
      <PageContainer className="pb-bottom-nav">
        <ErrorState
          error={error}
          title="Couldn't load the report"
          onRetry={() => Promise.all([tripQ.mutate(), summaryQ.mutate(), expensesQ.mutate()])}
        />
      </PageContainer>
    );
  }
  if (!detail || !summaryQ.data || !expensesQ.data) return <ReportSkeleton />;

  return (
    <Report
      tripId={tripId}
      detail={detail}
      summary={summaryQ.data.summary}
      payments={summaryQ.data.payments}
      expenses={expensesQ.data.expenses}
      lookup={lookup}
    />
  );
}

function Report({
  tripId,
  detail,
  summary,
  payments,
  expenses,
  lookup,
}: {
  tripId: string;
  detail: TripDetailResponse;
  summary: SummaryDTO;
  payments: PaymentDTO[];
  expenses: ExpenseDTO[];
  lookup: MemberLookup;
}) {
  const { trip, members, me } = detail;
  const currency = summary.currency;
  const closed = trip.status === "closed";
  const balances = React.useMemo(
    () => balancesWithMembers(summary, members.map((m) => m.userId)),
    [summary, members],
  );
  const hasExpenses = summary.expenseCount > 0;

  return (
    <PageContainer size="wide" className="pb-bottom-nav" data-report-root="">
      <style>{PRINT_CSS}</style>
      <div className="flex flex-col gap-6 sm:gap-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between" data-tour="report-header">
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {closed ? (
                <Badge variant="success">
                  <ShieldCheck aria-hidden />
                  Final report
                </Badge>
              ) : (
                <Badge variant="warning">
                  <Eye aria-hidden />
                  Live preview
                </Badge>
              )}
              <span className="text-sm font-medium text-muted-foreground">
                {formatDateRange(trip.startDate, trip.endDate)} · {plural(members.length, "member")}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{trip.name} — trip report</h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              {trip.origin} → {trip.destination}
            </p>
          </div>
          {hasExpenses ? <ReportActions tripId={tripId} /> : null}
        </header>

        <StatusBanner tripId={tripId} detail={detail} />

        {!hasExpenses ? (
          <Card>
            <EmptyState
              image={{ src: "/images/empty-expenses.png" }}
              title="Nothing to report yet"
              description="The report fills in as expenses are added: totals, who spent what, categories, daily trend and the settlement plan."
              action={
                !closed && me.status === "active" ? (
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
            <HeadlineStats detail={detail} summary={summary} expenses={expenses} lookup={lookup} />
            <PerPersonSection summary={summary} balances={balances} lookup={lookup} currency={currency} />
            <CategorySection summary={summary} lookup={lookup} currency={currency} />
            <DailySection summary={summary} currency={currency} />
            <PaidVsConsumedSection balances={balances} lookup={lookup} currency={currency} />
            <section aria-label="Settlement plan">
              <SettlementPlan
                tripId={tripId}
                detail={detail}
                summary={summary}
                payments={payments}
                lookup={lookup}
                variant="report"
                showPayments
              />
            </section>
            <section
              aria-labelledby="report-actions"
              className="flex flex-col gap-3 rounded-lg border border-dashed p-5 sm:flex-row sm:items-center sm:justify-between"
              data-print-hide
            >
              <div>
                <h2 id="report-actions" className="font-bold">
                  Keep a copy
                </h2>
                <p className="text-sm text-muted-foreground">
                  Download every expense, balance and payment as a spreadsheet, or save this page as a PDF.
                </p>
              </div>
              <ReportActions tripId={tripId} />
            </section>
          </>
        )}
      </div>
    </PageContainer>
  );
}
