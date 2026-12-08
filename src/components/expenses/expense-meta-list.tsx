"use client";

import * as React from "react";
import { CalendarDays, MapPin, StickyNote, UserRound } from "lucide-react";
import type { ExpenseDTO, StopDTO } from "@/lib/contracts";
import { Avatar } from "@/components/ui/avatar";
import { formatDayHeading } from "@/components/money/format";
import type { MemberLookup } from "@/components/money/use-member-lookup";

/** Payer, date, stop and notes of an expense, as a definition list. */
export function ExpenseMetaList({ expense, stop, lookup }: { expense: ExpenseDTO; stop: StopDTO | undefined; lookup: MemberLookup }) {
  return (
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
