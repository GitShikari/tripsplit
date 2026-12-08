"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  CalendarRange,
  Crown,
  Download,
  Eye,
  Lock,
  Pin,
  Plus,
  Printer,
  Receipt,
  ShieldCheck,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import type { Category, Currency, ExpenseDTO, PaymentDTO, SummaryDTO, TripDetailResponse } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { toastError } from "@/lib/client/errors";
import { revalidateTrip, useExpenses, useSummary, useTrip } from "@/lib/client/hooks";
import { daysBetween, formatMinor } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/ui/alert-dialog";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { CATEGORY_META, CategoryIcon } from "@/components/ui/category-icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { PageContainer } from "@/components/layout/page-container";
import { balancesWithMembers } from "../balance-views";
import { formatDateRange, formatPercent, formatShortDate, plural } from "../format";
import { SettlementPlan } from "../settlement-plan";
import { useMemberLookup, type MemberLookup } from "../use-member-lookup";
import { CONSUMED_COLOR, PAID_COLOR } from "./chart-colors";

const chartFallback = () => <Skeleton className="h-48 w-full rounded-md" />;
const PerPersonChart = dynamic(() => import("./report-charts").then((m) => m.PerPersonChart), {
  ssr: false,
  loading: chartFallback,
});
const CategoryDonut = dynamic(() => import("./report-charts").then((m) => m.CategoryDonut), {
  ssr: false,
  loading: chartFallback,
});
const ShareByCategoryChart = dynamic(() => import("./report-charts").then((m) => m.ShareByCategoryChart), {
  ssr: false,
  loading: chartFallback,
});
const DailyTrendCharts = dynamic(() => import("./report-charts").then((m) => m.DailyTrendCharts), {
  ssr: false,
  loading: chartFallback,
});
const PaidVsConsumedChart = dynamic(() => import("./report-charts").then((m) => m.PaidVsConsumedChart), {
  ssr: false,
  loading: chartFallback,
});

/**
 * Print rules live here (not globals.css): hide the app chrome and our own
 * buttons, force light colours, size charts for A4, keep cards whole.
 */
const PRINT_CSS = `
@media print {
  @page { size: A4; margin: 12mm; }
  html, body { background: white !important; }
  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  header:not([data-report-root] header), nav, .fixed, .sticky, [data-print-hide], [data-sonner-toaster] { display: none !important; }
  .pb-bottom-nav { padding-bottom: 0 !important; }
  [data-report-root] { max-width: none !important; padding: 0 !important; }
  [data-report-root] * { box-shadow: none !important; animation: none !important; }
  .print-avoid-break, [data-report-root] section { break-inside: avoid; page-break-inside: avoid; }
  [data-report-root] .report-grid { display: block !important; }
  [data-report-root] .report-grid > * { margin-bottom: 12px; }
  .report-chart { max-width: 170mm; }
  .report-chart .recharts-wrapper, .report-chart .recharts-surface { max-width: 100% !important; height: auto !important; }
  details > summary { display: none; }
}
`;

/**
 * Prints in light colours even when the app is in dark mode and expands the
 * "Show as a table" sections (closed <details> can't be revealed by CSS alone),
 * then restores both.
 */
function usePrintPreparation() {
  React.useEffect(() => {
    let wasDark = false;
    let opened: HTMLDetailsElement[] = [];
    const before = () => {
      const root = document.documentElement;
      wasDark = root.classList.contains("dark");
      if (wasDark) root.classList.remove("dark");
      opened = Array.from(document.querySelectorAll<HTMLDetailsElement>("[data-report-root] details:not([open])"));
      for (const d of opened) d.open = true;
    };
    const after = () => {
      if (wasDark) document.documentElement.classList.add("dark");
      wasDark = false;
      for (const d of opened) d.open = false;
      opened = [];
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
}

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

function ReportActions({ tripId }: { tripId: string }) {
  return (
    <div className="flex shrink-0 flex-wrap gap-2" data-print-hide>
      <Button variant="outline" asChild>
        <a href={api.exportUrl(tripId)} download>
          <Download aria-hidden />
          Export CSV
        </a>
      </Button>
      <Button variant="outline" onClick={() => window.print()}>
        <Printer aria-hidden />
        Print / Save as PDF
      </Button>
    </div>
  );
}

// ───────────────────────── banner ─────────────────────────

function StatusBanner({ tripId, detail }: { tripId: string; detail: TripDetailResponse }) {
  const confirm = useConfirm();
  const [closing, setClosing] = React.useState(false);
  const { trip, me } = detail;
  const isAdmin = me.role === "admin";

  if (trip.status === "closed") {
    return (
      <div className="print-avoid-break flex items-start gap-3 rounded-lg border border-success/30 bg-success/10 p-4 text-sm">
        <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
        <p>
          <span className="font-semibold text-success">Final report.</span>{" "}
          <span className="text-foreground/80">
            The trip was closed{trip.closedAt ? ` on ${formatShortDate(localDateOf(trip.closedAt))}` : ""}, so expenses are
            locked. Settle-up payments can still be recorded.
          </span>
        </p>
      </div>
    );
  }

  const close = async () => {
    const ok = await confirm({
      title: "Close this trip?",
      description:
        "Expenses and the route will be locked and this report becomes final. People can still record settle-up payments. An admin can reopen the trip from settings.",
      confirmLabel: "Close trip",
    });
    if (!ok) return;
    setClosing(true);
    try {
      await api.closeTrip(tripId);
      toast.success("Trip closed", { description: "The report is now final." });
      await revalidateTrip(tripId);
    } catch (e) {
      toastError(e, "Couldn't close the trip");
    } finally {
      setClosing(false);
    }
  };

  return (
    <div className="print-avoid-break flex flex-col gap-3 rounded-lg border border-warning/30 bg-warning/10 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <Eye aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
        <p>
          <span className="font-semibold text-warning">Preview — final once the admin closes the trip.</span>{" "}
          <span className="text-foreground/80">Numbers update live as expenses and payments are added.</span>
        </p>
      </div>
      {isAdmin ? (
        <Button variant="outline" size="sm" onClick={close} loading={closing} className="shrink-0 self-start sm:self-auto" data-print-hide>
          {closing ? null : <Lock aria-hidden />}
          Close trip
        </Button>
      ) : null}
    </div>
  );
}

/** Calendar day of an ISO instant in the viewer's timezone. */
function localDateOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ───────────────────────── 1. headline stats ─────────────────────────

function HeadlineStats({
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

// ───────────────────────── shared bits ─────────────────────────

function SectionCard({
  id,
  title,
  description,
  children,
  className,
}: {
  id: string;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("print-avoid-break", className)}>
      <Card>
        <CardHeader>
          <h2 id={id} className="text-lg font-bold leading-snug tracking-tight">
            {title}
          </h2>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </CardHeader>
        <CardContent className="pt-4 sm:pt-5">{children}</CardContent>
      </Card>
    </section>
  );
}

function PersonCell({ userId, lookup }: { userId: string; lookup: MemberLookup }) {
  const left = lookup.get(userId)?.status === "left";
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Avatar name={lookup.name(userId)} color={lookup.color(userId)} size="xs" muted={left} decorative />
      <span className="truncate font-medium">{lookup.label(userId)}</span>
      {left ? (
        <Badge size="sm" variant="neutral">
          Left
        </Badge>
      ) : null}
    </span>
  );
}

const th = "py-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const thNum = cn(th, "text-right");
const td = "py-2.5 align-middle";
const tdNum = cn(td, "text-right tabular-nums");

// ───────────────────────── 2. per-person spend ─────────────────────────

function PerPersonSection({
  summary,
  balances,
  lookup,
  currency,
}: {
  summary: SummaryDTO;
  balances: SummaryDTO["balances"];
  lookup: MemberLookup;
  currency: Currency;
}) {
  const rows = [...balances].sort((a, b) => b.shareMinor - a.shareMinor);
  const data = rows.map((b) => ({ name: lookup.label(b.userId), share: b.shareMinor }));
  return (
    <SectionCard id="per-person" title="Per-person spend" description="What each person consumed — their share of every expense they were part of.">
      <div className="report-grid grid gap-6 lg:grid-cols-2 lg:items-center">
        <PerPersonChart data={data} currency={currency} />
        <table className="w-full text-sm">
          <caption className="sr-only">Each person&apos;s share of the trip</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className={th}>
                Person
              </th>
              <th scope="col" className={thNum}>
                Consumed
              </th>
              <th scope="col" className={thNum}>
                Of total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((b) => (
              <tr key={b.userId}>
                <th scope="row" className={cn(td, "min-w-[6.5rem] max-w-0 pr-2 text-left font-normal")}>
                  <PersonCell userId={b.userId} lookup={lookup} />
                </th>
                <td className={cn(tdNum, "font-semibold")}>
                  <Money minor={b.shareMinor} currency={currency} />
                </td>
                <td className={cn(tdNum, "text-muted-foreground")}>{formatPercent(b.shareMinor, summary.totalMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}

// ───────────────────────── 3. categories ─────────────────────────

function CategorySection({ summary, lookup, currency }: { summary: SummaryDTO; lookup: MemberLookup; currency: Currency }) {
  const categories = summary.byCategory.map((c) => c.category);
  const people = Array.from(new Set(summary.shareByCategory.map((s) => s.userId)));
  const byPerson = new Map<string, Partial<Record<Category, number>>>();
  for (const s of summary.shareByCategory) {
    const row = byPerson.get(s.userId) ?? {};
    row[s.category] = (row[s.category] ?? 0) + s.amountMinor;
    byPerson.set(s.userId, row);
  }
  const shareTotal = (id: string) => Object.values(byPerson.get(id) ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  const ordered = people.sort((a, b) => shareTotal(b) - shareTotal(a));
  const stacked = ordered.map((id) => ({ name: lookup.label(id), ...(byPerson.get(id) ?? {}) }));

  return (
    <SectionCard id="categories" title="Category breakdown" description="Where the money went. Percentages are rounded for display.">
      <div className="flex flex-col gap-8">
        <div className="report-grid grid gap-6 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:items-center">
          <CategoryDonut data={summary.byCategory} currency={currency} totalMinor={summary.totalMinor} />
          <table className="w-full text-sm">
            <caption className="sr-only">Spending by category</caption>
            <thead>
              <tr className="border-b">
                <th scope="col" className={th}>
                  Category
                </th>
                <th scope="col" className={thNum}>
                  Amount
                </th>
                <th scope="col" className={thNum}>
                  Share
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {summary.byCategory.map((c) => (
                <tr key={c.category}>
                  <th scope="row" className={cn(td, "text-left font-normal")}>
                    <span className="flex items-center gap-2">
                      <span aria-hidden className={cn("size-3 shrink-0 rounded-sm", CATEGORY_META[c.category].className.solidBg)} />
                      <CategoryIcon category={c.category} variant="plain" decorative />
                      <span className="font-medium">{CATEGORY_META[c.category].label}</span>
                      <span className="hidden text-xs text-muted-foreground min-[400px]:inline">{plural(c.count, "expense")}</span>
                    </span>
                  </th>
                  <td className={cn(tdNum, "font-semibold")}>
                    <Money minor={c.amountMinor} currency={currency} />
                  </td>
                  <td className={cn(tdNum, "text-muted-foreground")}>{formatPercent(c.amountMinor, summary.totalMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {ordered.length > 0 ? (
          <div className="flex flex-col gap-3">
            <h3 className="text-sm font-bold">Each person by category</h3>
            <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs" aria-label="Legend">
              {categories.map((c) => (
                <li key={c} className="flex items-center gap-1.5">
                  <span aria-hidden className={cn("size-2.5 rounded-sm", CATEGORY_META[c].className.solidBg)} />
                  {CATEGORY_META[c].label}
                </li>
              ))}
            </ul>
            <ShareByCategoryChart data={stacked} categories={categories} currency={currency} />
            <details className="group rounded-md border px-3 py-2 text-sm">
              <summary className="flex min-h-9 cursor-pointer items-center font-semibold text-primary">Show as a table</summary>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[32rem] text-sm">
                  <caption className="sr-only">Each person&apos;s consumption by category</caption>
                  <thead>
                    <tr className="border-b">
                      <th scope="col" className={th}>
                        Person
                      </th>
                      {categories.map((c) => (
                        <th key={c} scope="col" className={thNum}>
                          {CATEGORY_META[c].label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {ordered.map((id) => (
                      <tr key={id}>
                        <th scope="row" className={cn(td, "text-left font-medium")}>
                          {lookup.label(id)}
                        </th>
                        {categories.map((c) => (
                          <td key={c} className={tdNum}>
                            {formatMinor(byPerson.get(id)?.[c] ?? 0, currency)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        ) : null}
      </div>
    </SectionCard>
  );
}

// ───────────────────────── 4. daily trend ─────────────────────────

function DailySection({ summary, currency }: { summary: SummaryDTO; currency: Currency }) {
  const days = summary.byDay;
  const peak = days.reduce<SummaryDTO["byDay"][number] | null>((best, d) => (!best || d.amountMinor > best.amountMinor ? d : best), null);
  return (
    <SectionCard
      id="daily"
      title="Day-wise spending"
      description={
        peak && days.length > 1
          ? `Busiest day: ${formatShortDate(peak.date)} with ${formatMinor(peak.amountMinor, currency)}.`
          : "Spending per day and the running total."
      }
    >
      <DailyTrendCharts data={days} currency={currency} />
      <details className="mt-4 rounded-md border px-3 py-2 text-sm">
        <summary className="flex min-h-9 cursor-pointer items-center font-semibold text-primary">Show as a table</summary>
        <table className="mt-2 w-full text-sm">
          <caption className="sr-only">Spending per day</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className={th}>
                Day
              </th>
              <th scope="col" className={thNum}>
                Spent
              </th>
              <th scope="col" className={thNum}>
                Running total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {days.map((d) => (
              <tr key={d.date}>
                <th scope="row" className={cn(td, "text-left font-medium")}>
                  {formatShortDate(d.date)}
                </th>
                <td className={cn(tdNum, d.amountMinor === 0 && "text-muted-foreground")}>
                  <Money minor={d.amountMinor} currency={currency} />
                </td>
                <td className={tdNum}>
                  <Money minor={d.cumulativeMinor} currency={currency} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </SectionCard>
  );
}

// ───────────────────────── 5. paid vs consumed ─────────────────────────

function PaidVsConsumedSection({
  balances,
  lookup,
  currency,
}: {
  balances: SummaryDTO["balances"];
  lookup: MemberLookup;
  currency: Currency;
}) {
  const rows = [...balances].sort((a, b) => b.paidMinor - b.shareMinor - (a.paidMinor - a.shareMinor));
  const data = rows.map((b) => ({ name: lookup.label(b.userId), paid: b.paidMinor, consumed: b.shareMinor }));
  return (
    <SectionCard
      id="paid-vs-consumed"
      title="Paid vs consumed"
      description="Who fronted the money versus who used it. The difference is what the group owes them (before settle-up payments)."
    >
      <div className="flex flex-col gap-6">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Legend">
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ backgroundColor: PAID_COLOR }} />
            Paid
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-sm" style={{ backgroundColor: CONSUMED_COLOR }} />
            Consumed
          </li>
        </ul>
        <div className="report-grid grid gap-6 lg:grid-cols-2 lg:items-start">
          <PaidVsConsumedChart data={data} currency={currency} />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Paid, consumed and difference per person</caption>
              <thead>
                <tr className="border-b">
                  <th scope="col" className={th}>
                    Person
                  </th>
                  <th scope="col" className={thNum}>
                    Paid
                  </th>
                  <th scope="col" className={thNum}>
                    Consumed
                  </th>
                  <th scope="col" className={thNum}>
                    Difference
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((b) => {
                  const diff = b.paidMinor - b.shareMinor;
                  return (
                    <tr key={b.userId}>
                      <th scope="row" className={cn(td, "min-w-[6.5rem] max-w-0 pr-2 text-left font-normal")}>
                        <PersonCell userId={b.userId} lookup={lookup} />
                      </th>
                      <td className={tdNum}>
                        <Money minor={b.paidMinor} currency={currency} compact />
                      </td>
                      <td className={tdNum}>
                        <Money minor={b.shareMinor} currency={currency} compact />
                      </td>
                      <td className={tdNum}>
                        <Money
                          minor={diff}
                          currency={currency}
                          compact
                          balance
                          labelLayout="stacked"
                          labels={{ positive: "paid more", negative: "paid less", zero: "even" }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}

// ───────────────────────── skeleton ─────────────────────────

function ReportSkeleton() {
  return (
    <PageContainer size="wide" className="pb-bottom-nav">
      <SkeletonRegion label="Loading report" className="flex flex-col gap-6 sm:gap-8">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-8 w-72 max-w-full" />
          <Skeleton className="h-4 w-48" />
        </div>
        <Skeleton className="h-16 rounded-lg" />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-lg" />
        <Skeleton className="h-72 rounded-lg" />
      </SkeletonRegion>
    </PageContainer>
  );
}
