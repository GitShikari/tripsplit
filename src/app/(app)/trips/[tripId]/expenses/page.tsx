"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Info, Plus, SearchX } from "lucide-react";
import { toast } from "sonner";
import type { DateStr, ExpenseDTO } from "@/lib/contracts";
import { useExpenses, useTrip } from "@/lib/client/hooks";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { PageContainer } from "@/components/layout/page-container";
import { ExpenseDetailSheet } from "@/components/expenses/expense-detail-sheet";
import {
  ExpenseFilters,
  NO_FILTERS,
  filterExpenses,
  isFiltering,
  type ExpenseFilterState,
} from "@/components/expenses/expense-filters";
import { ExpenseFormSheet, type ExpenseFormMode } from "@/components/expenses/expense-form-sheet";
import { ExpenseRow, ExpenseRowSkeleton } from "@/components/expenses/expense-row";
import { canAddExpense } from "@/components/expenses/permissions";
import { formatDayHeading, plural, todayLocalDateStr } from "@/components/money/format";
import { useMemberLookup } from "@/components/money/use-member-lookup";

export default function ExpensesPage({ params }: { params: { tripId: string } }) {
  const tripId = decodeURIComponent(params.tripId);
  // useSearchParams needs a Suspense boundary in the App Router.
  return (
    <React.Suspense fallback={<ExpensesSkeleton />}>
      <ExpensesView tripId={tripId} />
    </React.Suspense>
  );
}

function ExpensesView({ tripId }: { tripId: string }) {
  const tripQ = useTrip(tripId);
  const expensesQ = useExpenses(tripId);
  const detail = tripQ.data;
  const lookup = useMemberLookup(detail?.members, detail?.me.userId);
  const [filters, setFilters] = React.useState<ExpenseFilterState>(NO_FILTERS);
  const [viewId, setViewId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<ExpenseFormMode | null>(null);
  const session = React.useRef(0);
  const lastViewed = React.useRef<ExpenseDTO | null>(null);

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const addHandled = React.useRef(false);

  const openCreate = React.useCallback(() => {
    session.current += 1;
    setViewId(null);
    setForm({ kind: "create", session: session.current });
  }, []);
  const openEdit = React.useCallback((expense: ExpenseDTO) => {
    session.current += 1;
    setViewId(null);
    setForm({ kind: "edit", session: session.current, expense });
  }, []);
  const openView = React.useCallback((expense: ExpenseDTO) => setViewId(expense.id), []);

  // Other pages link to `?add=1` to open the add sheet; open it once, then clean the URL.
  const addParam = searchParams.get("add");
  React.useEffect(() => {
    if (addParam !== "1") {
      addHandled.current = false;
      return;
    }
    if (!detail || addHandled.current) return;
    addHandled.current = true;
    const permission = canAddExpense(detail);
    if (permission.ok) openCreate();
    else toast.info("You can't add expenses here", { description: permission.reason });
    const next = new URLSearchParams(searchParams.toString());
    next.delete("add");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [addParam, detail, openCreate, pathname, router, searchParams]);

  const expenses = React.useMemo(() => expensesQ.data?.expenses ?? [], [expensesQ.data]);
  const meId = detail?.me.userId ?? "";
  const filtered = React.useMemo(() => filterExpenses(expenses, filters, meId), [expenses, filters, meId]);
  const groups = React.useMemo(() => groupByDay(filtered), [filtered]);
  const payerIds = React.useMemo(() => new Set(expenses.map((e) => e.paidBy)), [expenses]);
  const categories = React.useMemo(() => new Set(expenses.map((e) => e.category)), [expenses]);

  const error = tripQ.error ?? expensesQ.error;
  if (error && (!detail || !expensesQ.data)) {
    return (
      <PageContainer className="pb-bottom-nav">
        <ErrorState
          error={error}
          title="Couldn't load expenses"
          onRetry={() => Promise.all([tripQ.mutate(), expensesQ.mutate()])}
        />
      </PageContainer>
    );
  }
  if (!detail || !expensesQ.data) return <ExpensesSkeleton />;

  const currency = detail.trip.baseCurrency;
  const permission = canAddExpense(detail);
  const filtering = isFiltering(filters);
  const filteredTotal = filtered.reduce((sum, e) => sum + e.amountMinor, 0);
  const myShareTotal = filtered.reduce(
    (sum, e) => sum + (e.splits.find((s) => s.userId === meId)?.amountMinor ?? 0),
    0,
  );
  const today = todayLocalDateStr();
  const viewing = viewId ? (expenses.find((e) => e.id === viewId) ?? null) : null;
  // Keep showing the last expense while the detail sheet animates closed.
  if (viewing) lastViewed.current = viewing;

  return (
    <PageContainer className="pb-bottom-nav">
      <div className="flex flex-col gap-5 sm:gap-6">
        <PageHeader
          title="Expenses"
          description={
            expenses.length > 0
              ? "Everything the group has spent. Tap an expense to see who owes what."
              : "Add what the group spends — splits and balances update for everyone instantly."
          }
          actions={
            <Button
              onClick={openCreate}
              disabled={!permission.ok}
              className="hidden md:inline-flex"
              data-tour="add-expense"
              aria-describedby={!permission.ok ? "add-disabled-reason" : undefined}
            >
              <Plus aria-hidden />
              Add expense
            </Button>
          }
        />

        {!permission.ok ? (
          <p
            id="add-disabled-reason"
            className="flex items-start gap-2 rounded-md bg-muted px-3 py-2.5 text-sm text-muted-foreground"
          >
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            {permission.reason}
          </p>
        ) : null}

        {expenses.length === 0 ? (
          <Card>
            <EmptyState
              image={{ src: "/images/empty-expenses.png" }}
              title="No expenses yet"
              description="Add the first one — it takes a few taps. We'll split it fairly, even for people who joined late."
              action={
                permission.ok ? (
                  <Button onClick={openCreate}>
                    <Plus aria-hidden />
                    Add expense
                  </Button>
                ) : null
              }
            />
          </Card>
        ) : (
          <>
            <ExpenseFilters
              value={filters}
              onChange={setFilters}
              members={detail.members}
              payerIds={payerIds}
              lookup={lookup}
              categories={categories}
            />

            <div
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm"
              aria-live="polite"
            >
              <p className="text-muted-foreground">
                {filtering ? `${plural(filtered.length, "expense")} match` : plural(filtered.length, "expense")}
                {" · "}
                <Money minor={filteredTotal} currency={currency} className="font-bold text-foreground" />
              </p>
              <p className="text-muted-foreground">
                Your share <Money minor={myShareTotal} currency={currency} className="font-semibold text-foreground" />
                {filtering ? (
                  <Button variant="link" size="sm" className="ml-3 h-auto text-sm" onClick={() => setFilters(NO_FILTERS)}>
                    Clear filters
                  </Button>
                ) : null}
              </p>
            </div>

            {filtered.length === 0 ? (
              <Card>
                <EmptyState
                  compact
                  icon={SearchX}
                  title="No expenses match"
                  description="Try a different search or clear the filters."
                  action={
                    <Button variant="outline" onClick={() => setFilters(NO_FILTERS)}>
                      Clear filters
                    </Button>
                  }
                />
              </Card>
            ) : (
              <div className="flex flex-col gap-5" data-tour="expense-list">
                {groups.map((g) => (
                  <section key={g.date} aria-labelledby={`day-${g.date}`}>
                    <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
                      <h2 id={`day-${g.date}`} className="text-sm font-bold">
                        {formatDayHeading(g.date, today)}
                      </h2>
                      <span className="text-xs text-muted-foreground">
                        {plural(g.items.length, "expense")} ·{" "}
                        <Money minor={g.totalMinor} currency={currency} className="font-semibold text-foreground" />
                      </span>
                    </div>
                    <Card className="overflow-hidden">
                      <ul className="divide-y">
                        {g.items.map((e) => (
                          <ExpenseRow key={e.id} expense={e} currency={currency} lookup={lookup} onOpen={openView} />
                        ))}
                      </ul>
                    </Card>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Keeps the last row clear of the floating button on phones. */}
      {permission.ok && expenses.length > 0 ? <div aria-hidden className="h-16 md:hidden" /> : null}
      {permission.ok ? (
        <Button
          onClick={openCreate}
          size="lg"
          data-tour="add-expense"
          className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-30 h-14 rounded-full px-5 shadow-float md:hidden"
        >
          <Plus aria-hidden className="!size-5" />
          Add expense
        </Button>
      ) : null}

      <ExpenseDetailSheet
        tripId={tripId}
        detail={detail}
        lookup={lookup}
        expense={viewId ? viewing : lastViewed.current}
        open={viewId !== null}
        onOpenChange={(o) => !o && setViewId(null)}
        onEdit={openEdit}
      />
      <ExpenseFormSheet
        tripId={tripId}
        detail={detail}
        lookup={lookup}
        mode={form}
        onOpenChange={(o) => !o && setForm(null)}
      />
    </PageContainer>
  );
}

function groupByDay(expenses: ExpenseDTO[]): { date: DateStr; items: ExpenseDTO[]; totalMinor: number }[] {
  const map = new Map<DateStr, ExpenseDTO[]>();
  for (const e of expenses) {
    const list = map.get(e.date);
    if (list) list.push(e);
    else map.set(e.date, [e]);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([date, items]) => ({ date, items, totalMinor: items.reduce((s, e) => s + e.amountMinor, 0) }));
}

function ExpensesSkeleton() {
  return (
    <PageContainer className="pb-bottom-nav">
      <SkeletonRegion label="Loading expenses" className="flex flex-col gap-5 sm:gap-6">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Skeleton className="h-11 rounded-md" />
        <div className="flex gap-2 overflow-hidden">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-24 shrink-0 rounded-full" />
          ))}
        </div>
        {Array.from({ length: 2 }, (_, g) => (
          <div key={g} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <div className="divide-y rounded-lg border bg-card">
              {Array.from({ length: g === 0 ? 3 : 2 }, (_, i) => (
                <ExpenseRowSkeleton key={i} />
              ))}
            </div>
          </div>
        ))}
      </SkeletonRegion>
    </PageContainer>
  );
}
