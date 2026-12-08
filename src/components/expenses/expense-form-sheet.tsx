"use client";

import * as React from "react";
import { ChevronDown, CircleAlert, Trash2 } from "lucide-react";
import type { Category, ExpenseDTO, SplitType, TripDetailResponse } from "@/lib/contracts";
import { currencySymbol } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ResponsiveSheet, ResponsiveSheetContent } from "@/components/ui/responsive-sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatDateRange } from "@/components/money/format";
import type { MemberLookup } from "@/components/money/use-member-lookup";
import { CategoryPicker } from "./category-picker";
import { ExpenseConflictNotice } from "./expense-conflict-notice";
import { clearEligible, selectAllEligible, toggleParticipant } from "./expense-form-logic";
import { SplitEditor } from "./split-editor";
import { useExpenseForm } from "./use-expense-form";

export type ExpenseFormMode = { kind: "create"; session: number } | { kind: "edit"; session: number; expense: ExpenseDTO };

interface ExpenseFormSheetProps {
  tripId: string;
  detail: TripDetailResponse;
  lookup: MemberLookup;
  mode: ExpenseFormMode | null;
  onOpenChange: (open: boolean) => void;
}

/** Add / edit expense in a ResponsiveSheet. The form mounts fresh per open, so live refreshes never reset it. */
export function ExpenseFormSheet({ tripId, detail, lookup, mode, onOpenChange }: ExpenseFormSheetProps) {
  // Keep the last form mounted while the sheet animates closed.
  const last = React.useRef(mode);
  if (mode) last.current = mode;
  const shown = mode ?? last.current;
  return (
    <ResponsiveSheet open={mode !== null} onOpenChange={onOpenChange}>
      {shown ? (
        <ExpenseForm
          key={shown.session}
          tripId={tripId}
          detail={detail}
          lookup={lookup}
          initialExpense={shown.kind === "edit" ? shown.expense : null}
          onDone={() => onOpenChange(false)}
        />
      ) : null}
    </ResponsiveSheet>
  );
}

function ExpenseForm({
  tripId,
  detail,
  lookup,
  initialExpense,
  onDone,
}: {
  tripId: string;
  detail: TripDetailResponse;
  lookup: MemberLookup;
  initialExpense: ExpenseDTO | null;
  onDone: () => void;
}) {
  const {
    trip,
    members,
    currency,
    isAdmin,
    editing,
    form,
    errors,
    conflict,
    pending,
    moreOpen,
    setMoreOpen,
    amountRef,
    titleRef,
    formErrorRef,
    ids,
    keptOverrides,
    ctx,
    amountMinor,
    preview,
    category,
    categoryGuessed,
    splitBlocked,
    outsideTrip,
    set,
    onDateChange,
    submit,
    remove,
    editPermission,
    paidByOptions,
  } = useExpenseForm({ tripId, detail, initialExpense, onDone });

  return (
    <ResponsiveSheetContent
      size="lg"
      title={editing ? "Edit expense" : "Add expense"}
      description={editing ? undefined : "Amount, title, category — the rest is filled in for you."}
      initialFocusRef={editing ? undefined : amountRef}
      onSubmit={submit}
      footer={
        <>
          {splitBlocked ? (
            <p className="text-center text-xs font-medium text-warning sm:order-first sm:mr-auto sm:self-center sm:text-left">
              Fix the split to save
            </p>
          ) : null}
          <Button variant="outline" onClick={onDone} disabled={pending !== null} className="hidden sm:inline-flex">
            Cancel
          </Button>
          <Button type="submit" size="lg" loading={pending === "save"} disabled={pending !== null || splitBlocked}>
            {editing ? "Save changes" : "Save expense"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {conflict ? <ExpenseConflictNotice /> : null}
        {editPermission && !editPermission.ok ? (
          <p role="alert" className="rounded-md bg-warning/10 px-3 py-2.5 text-sm font-medium text-warning">
            {editPermission.reason}
          </p>
        ) : null}

        <Field label="Amount" required error={errors.amount}>
          <Input
            ref={amountRef}
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="next"
            placeholder="0"
            value={form.amount}
            onChange={(e) => set("amount", e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                titleRef.current?.focus();
              }
            }}
            leading={<span className="text-lg font-semibold">{currencySymbol(currency)}</span>}
            className="h-14 pl-11 text-2xl font-bold tracking-tight sm:text-2xl"
          />
        </Field>

        <Field label="What was it for?" required error={errors.title}>
          <Input
            ref={titleRef}
            autoComplete="off"
            autoCapitalize="sentences"
            enterKeyHint="done"
            maxLength={80}
            placeholder="e.g. Dinner at Chokhi Dhani"
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
          />
        </Field>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span id={`${ids}-cat`} className="text-sm font-semibold">
              Category
            </span>
            {categoryGuessed ? <span className="text-xs text-muted-foreground">Picked from the title — tap to change</span> : null}
          </div>
          <CategoryPicker
            value={category}
            guessed={categoryGuessed}
            onChange={(c: Category) => set("category", c)}
            labelId={`${ids}-cat`}
          />
          {errors.category ? <p className="text-xs font-medium text-danger">{errors.category}</p> : null}
        </div>

        <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
          <Field
            label="Date"
            required
            error={errors.date}
            hint={outsideTrip ? `Outside the trip dates (${formatDateRange(trip.startDate, trip.endDate)}) — fine for pre-booked costs.` : undefined}
          >
            <Input type="date" value={form.date} onChange={(e) => onDateChange(e.target.value)} />
          </Field>
          <Field label="Paid by" required error={errors.paidBy}>
            <Select value={form.paidBy} onValueChange={(v) => set("paidBy", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Choose who paid" />
              </SelectTrigger>
              <SelectContent>
                {paidByOptions.map((m) => (
                  <SelectItem key={m.userId} value={m.userId}>
                    {lookup.label(m.userId)}
                    {m.status === "left" ? " (left)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>

        <SplitEditor
          members={members}
          lookup={lookup}
          date={form.date}
          currency={currency}
          isAdmin={isAdmin}
          keptOverrides={keptOverrides}
          splitType={form.splitType}
          onSplitTypeChange={(t: SplitType) => set("splitType", t)}
          selected={form.selection.selected}
          onToggle={(id) => set("selection", toggleParticipant(form.selection, ctx, id))}
          onSelectAll={() => set("selection", selectAllEligible(form.selection, ctx))}
          onSelectNone={() => set("selection", clearEligible(form.selection, ctx))}
          values={form.values}
          onValuesChange={(v) => set("values", v)}
          amountMinor={amountMinor}
          preview={preview}
          error={errors.participants}
          labelId={`${ids}-split`}
        />

        <div className="flex items-start justify-between gap-4 rounded-lg border p-3.5">
          <div className="min-w-0">
            <label htmlFor={`${ids}-fixed`} className="text-sm font-semibold">
              Fixed / pre-booked cost
            </label>
            <p id={`${ids}-fixed-hint`} className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              Hotel, tickets, rentals — costs known up front. Shown separately in the report.
            </p>
          </div>
          <Switch
            id={`${ids}-fixed`}
            aria-describedby={`${ids}-fixed-hint`}
            checked={form.isFixed}
            onCheckedChange={(v) => set("isFixed", v)}
            className="mt-1"
          />
        </div>

        <div className="flex flex-col gap-4">
          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((o) => !o)}
            className="-mx-1 flex min-h-11 items-center gap-1.5 self-start rounded-md px-1 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronDown aria-hidden className={cn("size-4 transition-transform", moreOpen && "rotate-180")} />
            {moreOpen ? "Hide notes and stop" : "Add notes or a stop"}
          </button>
          {moreOpen ? (
            <div className="grid gap-4 animate-in fade-in-0">
              {trip.stops.length > 0 ? (
                <Field label="At stop" hint="Optional" error={errors.stopId}>
                  <Select value={form.stopId ?? "none"} onValueChange={(v) => set("stopId", v === "none" ? null : v)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No particular stop</SelectItem>
                      {trip.stops.map((s, i) => (
                        <SelectItem key={s.id} value={s.id}>
                          {i + 1}. {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : null}
              <Field label="Notes" hint="Optional" error={errors.notes}>
                <Textarea
                  rows={2}
                  maxLength={500}
                  value={form.notes}
                  onChange={(e) => set("notes", e.target.value)}
                  placeholder="Anything others should know"
                />
              </Field>
            </div>
          ) : null}
        </div>

        <div ref={formErrorRef}>
          {errors._form ? (
            <p role="alert" className="flex items-start gap-2 rounded-md bg-danger/10 px-3 py-2.5 text-sm font-medium text-danger">
              <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {errors._form}
            </p>
          ) : null}
        </div>

        {editing && editPermission?.ok ? (
          <Button
            variant="ghost"
            onClick={remove}
            loading={pending === "delete"}
            disabled={pending !== null}
            className="self-start text-danger hover:bg-danger/10 hover:text-danger"
          >
            {pending === "delete" ? null : <Trash2 aria-hidden />}
            Delete expense
          </Button>
        ) : null}
      </div>
    </ResponsiveSheetContent>
  );
}
