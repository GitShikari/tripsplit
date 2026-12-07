"use client";

import * as React from "react";
import { CalendarDays, MapPin, Pencil, Pin, StickyNote, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import type { ExpenseDTO, TripDetailResponse } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { toastError } from "@/lib/client/errors";
import { revalidateTrip } from "@/lib/client/hooks";
import { formatMinor } from "@/lib/domain";
import { useConfirm } from "@/components/ui/alert-dialog";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CategoryIcon, CATEGORY_META } from "@/components/ui/category-icon";
import { Money } from "@/components/ui/money";
import { ResponsiveSheet, ResponsiveSheetContent } from "@/components/ui/responsive-sheet";
import { formatDayHeading } from "@/components/money/format";
import type { MemberLookup } from "@/components/money/use-member-lookup";
import { splitDescription } from "./expense-row";
import { canEditExpense } from "./permissions";
import { OverrideBadge } from "./split-editor";

interface ExpenseDetailSheetProps {
  tripId: string;
  detail: TripDetailResponse;
  lookup: MemberLookup;
  /** The live expense (from SWR), or null when it was deleted while open. */
  expense: ExpenseDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (expense: ExpenseDTO) => void;
}

export function ExpenseDetailSheet({ tripId, detail, lookup, expense, open, onOpenChange, onEdit }: ExpenseDetailSheetProps) {
  const confirm = useConfirm();
  const [deleting, setDeleting] = React.useState(false);
  const currency = detail.trip.baseCurrency;

  if (!expense) {
    return (
      <ResponsiveSheet open={open} onOpenChange={onOpenChange}>
        <ResponsiveSheetContent size="sm" title="Expense not found">
          <p className="text-sm text-muted-foreground">This expense was deleted, possibly by someone else just now.</p>
        </ResponsiveSheetContent>
      </ResponsiveSheet>
    );
  }

  const permission = canEditExpense(detail, expense);
  const overrides = new Set(expense.overrideUserIds);
  const stop = expense.stopId ? detail.trip.stops.find((s) => s.id === expense.stopId) : undefined;
  const splits = [...expense.splits].sort((a, b) => b.amountMinor - a.amountMinor || lookup.name(a.userId).localeCompare(lookup.name(b.userId)));

  const remove = async () => {
    const ok = await confirm({
      title: "Delete this expense?",
      description: `“${expense.title}” (${formatMinor(expense.amountMinor, currency)}) will be removed for everyone and balances will update.`,
      confirmLabel: "Delete expense",
      tone: "danger",
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await api.deleteExpense(tripId, expense.id);
      toast.success("Expense deleted", { description: expense.title });
      onOpenChange(false);
      void revalidateTrip(tripId);
    } catch (e) {
      toastError(e, "Couldn't delete expense");
    } finally {
      setDeleting(false);
    }
  };

  const valueNote = (value: number | null): string | null => {
    if (value === null) return null;
    if (expense.splitType === "percent") return `${value}%`;
    if (expense.splitType === "shares") return `${value} ${value === 1 ? "share" : "shares"}`;
    return null;
  };

  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange}>
      <ResponsiveSheetContent
        size="md"
        title={expense.title}
        description={`${CATEGORY_META[expense.category].label} · ${splitDescription(expense, lookup)}`}
        footer={
          permission.ok ? (
            <>
              <Button variant="outline" onClick={remove} loading={deleting} className="text-danger hover:text-danger">
                {deleting ? null : <Trash2 aria-hidden />}
                Delete
              </Button>
              <Button onClick={() => onEdit(expense)} disabled={deleting}>
                <Pencil aria-hidden />
                Edit expense
              </Button>
            </>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-4 rounded-lg bg-muted/60 p-4">
            <CategoryIcon category={expense.category} size="lg" />
            <div className="min-w-0 flex-1">
              <Money minor={expense.amountMinor} currency={currency} className="text-3xl font-extrabold tracking-tight" />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {expense.isFixed ? (
                  <Badge variant="info" size="sm">
                    <Pin aria-hidden />
                    Fixed cost
                  </Badge>
                ) : null}
                {expense.overrideUserIds.length > 0 ? (
                  <Badge variant="warning" size="sm">
                    Admin-included
                  </Badge>
                ) : null}
              </div>
            </div>
          </div>

          <dl className="grid gap-3 text-sm">
            <Meta icon={UserRound} label="Paid by">
              <span className="inline-flex items-center gap-2">
                <Avatar name={lookup.name(expense.paidBy)} color={lookup.color(expense.paidBy)} size="xs" decorative />
                {lookup.label(expense.paidBy)}
              </span>
            </Meta>
            <Meta icon={CalendarDays} label="Date">
              {formatDayHeading(expense.date)}
            </Meta>
            {stop ? (
              <Meta icon={MapPin} label="Stop">
                {stop.name}
              </Meta>
            ) : null}
            {expense.notes ? (
              <Meta icon={StickyNote} label="Notes">
                <span className="whitespace-pre-wrap">{expense.notes}</span>
              </Meta>
            ) : null}
          </dl>

          <section aria-labelledby="shares-heading">
            <h3 id="shares-heading" className="text-sm font-bold">
              Who owes what
            </h3>
            <ul className="mt-2 divide-y rounded-lg border">
              {splits.map((s) => {
                const isPayer = s.userId === expense.paidBy;
                const note = valueNote(s.value);
                return (
                  <li key={s.userId} className="flex min-h-14 items-center gap-3 px-3 py-2.5">
                    <Avatar name={lookup.name(s.userId)} color={lookup.color(s.userId)} size="sm" decorative />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{lookup.label(s.userId)}</p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        {note ? <span>{note}</span> : null}
                        {isPayer ? <span>paid, so this part isn&apos;t owed</span> : null}
                        {overrides.has(s.userId) ? <OverrideBadge /> : null}
                      </div>
                    </div>
                    <Money minor={s.amountMinor} currency={currency} className="text-sm font-semibold" />
                  </li>
                );
              })}
            </ul>
          </section>

          <p className="text-xs text-muted-foreground">
            Added by {lookup.label(expense.createdBy)}
            {expense.version > 1 ? " · edited" : ""}
          </p>

          {!permission.ok ? <p className="rounded-md bg-muted px-3 py-2.5 text-xs text-muted-foreground">{permission.reason}</p> : null}
        </div>
      </ResponsiveSheetContent>
    </ResponsiveSheet>
  );
}

function Meta({ icon: Icon, label, children }: { icon: React.ElementType; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <dt className="flex w-20 shrink-0 items-center gap-1.5 text-muted-foreground">
        <Icon aria-hidden className="size-4" />
        {label}
      </dt>
      <dd className="min-w-0 flex-1 font-medium">{children}</dd>
    </div>
  );
}
