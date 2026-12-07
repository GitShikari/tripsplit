"use client";

import * as React from "react";
import { ChevronRight, Pin, ShieldAlert } from "lucide-react";
import type { Currency, ExpenseDTO } from "@/lib/contracts";
import { formatMinor } from "@/lib/domain";
import { Badge } from "@/components/ui/badge";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Money } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import type { MemberLookup } from "@/components/money/use-member-lookup";

/** "Split equally among 3" / "Exact amounts · 4 people" / "Only Riya". */
export function splitDescription(e: Pick<ExpenseDTO, "splitType" | "splits">, lookup: MemberLookup): string {
  const n = e.splits.length;
  if (n === 1) {
    const only = e.splits[0];
    return only ? `Only ${lookup.label(only.userId)}` : "No one";
  }
  const people = `${n} people`;
  switch (e.splitType) {
    case "equal":
      return `Split equally among ${n}`;
    case "exact":
      return `Exact amounts · ${people}`;
    case "percent":
      return `By percentage · ${people}`;
    case "shares":
      return `By shares · ${people}`;
  }
}

interface ExpenseRowProps {
  expense: ExpenseDTO;
  currency: Currency;
  lookup: MemberLookup;
  onOpen: (expense: ExpenseDTO) => void;
}

export const ExpenseRow = React.memo(function ExpenseRow({ expense, currency, lookup, onOpen }: ExpenseRowProps) {
  const meId = lookup.meId;
  const myShare = expense.splits.find((s) => s.userId === meId);
  const payer = lookup.label(expense.paidBy);

  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(expense)}
        className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
        aria-label={`${expense.title}, ${formatMinor(expense.amountMinor, currency)}, paid by ${payer}. ${
          myShare ? `Your share ${formatMinor(myShare.amountMinor, currency)}` : "You're not involved"
        }. Open details.`}
      >
        <CategoryIcon category={expense.category} decorative />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="line-clamp-2 break-words font-semibold leading-snug">{expense.title}</p>
            {expense.isFixed ? (
              <Badge variant="info" size="sm" className="hidden min-[400px]:inline-flex">
                <Pin aria-hidden />
                Fixed cost
              </Badge>
            ) : null}
            {expense.overrideUserIds.length > 0 ? (
              <ShieldAlert aria-label="Includes someone outside their trip dates" className="size-3.5 shrink-0 text-warning" />
            ) : null}
          </div>
          <p className="truncate text-sm text-muted-foreground">
            Paid by <span className="font-medium text-foreground/80">{payer}</span>
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {expense.isFixed ? <span className="font-medium text-info min-[400px]:hidden">Fixed · </span> : null}
            {splitDescription(expense, lookup)}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-0.5">
          <Money minor={expense.amountMinor} currency={currency} className="font-bold" />
          {myShare ? (
            // Stacked on phones so the title column keeps enough width for real names.
            <span className="flex flex-col items-end text-xs text-muted-foreground sm:block">
              <span>your share </span>
              <Money minor={myShare.amountMinor} currency={currency} className="font-semibold text-foreground" />
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">not involved</span>
          )}
        </div>
        <ChevronRight aria-hidden className="hidden size-4 shrink-0 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 sm:block" />
      </button>
    </li>
  );
});

export function ExpenseRowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
      <Skeleton className="size-10 rounded-md" />
      <div className="flex flex-1 flex-col gap-1.5">
        <Skeleton className="h-4 w-2/5" />
        <Skeleton className="h-3.5 w-1/4" />
        <Skeleton className="h-3 w-1/3" />
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
  );
}
