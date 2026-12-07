"use client";

import * as React from "react";
import { ChevronDown, CircleAlert, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Category, ExpenseDTO, SplitType, TripDetailResponse } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { errorMessage, serverFieldErrors, toastError } from "@/lib/client/errors";
import { revalidateTrip } from "@/lib/client/hooks";
import { ApiClientError } from "@/lib/client/http";
import { currencySymbol, formatMinor, isValidDateStr, parseAmountToMinor } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ResponsiveSheet, ResponsiveSheetContent } from "@/components/ui/responsive-sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatDateRange, todayLocalDateStr } from "@/components/money/format";
import type { MemberLookup } from "@/components/money/use-member-lookup";
import { CategoryPicker } from "./category-picker";
import {
  clearEligible,
  computePreview,
  effectiveCategory,
  initialCreateState,
  initialEditState,
  latestExpenseFromConflict,
  selectAllEligible,
  selectionForDate,
  toggleParticipant,
  validateForm,
  type ExpenseFormState,
  type FormErrors,
  type SelectionContext,
} from "./expense-form-logic";
import { canEditExpense } from "./permissions";
import { SplitEditor } from "./split-editor";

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

type Errors = FormErrors & { _form?: string; category?: string };

const FIELD_MAP: Record<string, keyof Errors> = {
  amountMinor: "amount",
  title: "title",
  category: "category",
  date: "date",
  paidBy: "paidBy",
  participants: "participants",
  splitType: "participants",
  stopId: "stopId",
  notes: "notes",
};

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
  const { trip, members, me } = detail;
  const currency = trip.baseCurrency;
  const isAdmin = me.role === "admin";
  const editing = initialExpense !== null;
  const confirm = useConfirm();

  // Everything below is initialised once per open; background refreshes only change `detail`.
  const [form, setForm] = React.useState<ExpenseFormState>(() =>
    initialExpense
      ? initialEditState(initialExpense, currency)
      : initialCreateState({
          members,
          meId: me.userId,
          today: todayLocalDateStr(),
          startDate: trip.startDate,
          endDate: trip.endDate,
        }),
  );
  const [base, setBase] = React.useState<ExpenseDTO | null>(initialExpense);
  const [errors, setErrors] = React.useState<Errors>({});
  const [conflict, setConflict] = React.useState(false);
  const [pending, setPending] = React.useState<"save" | "delete" | null>(null);
  const [moreOpen, setMoreOpen] = React.useState(() => Boolean(initialExpense?.notes || initialExpense?.stopId));

  const amountRef = React.useRef<HTMLInputElement>(null);
  const titleRef = React.useRef<HTMLInputElement>(null);
  const formErrorRef = React.useRef<HTMLDivElement>(null);
  const ids = React.useId();

  const keptOverrides = base?.overrideUserIds ?? [];
  const ctxFor = (date: string): SelectionContext => ({ members, date, isAdmin, keptOverrides });
  const ctx = ctxFor(form.date);

  const amountMinor = parseAmountToMinor(form.amount, currency);
  const preview = computePreview({
    amountMinor,
    splitType: form.splitType,
    selected: form.selection.selected,
    values: form.values,
    currency,
  });
  const category = effectiveCategory(form);
  const categoryGuessed = form.category === null && form.title.trim() !== "" && category !== "other";
  const splitBlocked = amountMinor !== null && amountMinor > 0 && preview.kind === "error";
  const outsideTrip = isValidDateStr(form.date) && (form.date < trip.startDate || form.date > trip.endDate);

  const set = <K extends keyof ExpenseFormState>(key: K, value: ExpenseFormState[K]) => {
    setForm((s) => ({ ...s, [key]: value }));
    const errKey = key === "selection" ? "participants" : key;
    setErrors((e) => (errKey in e || e._form ? { ...e, [errKey]: undefined, _form: undefined } : e));
  };

  const onDateChange = (date: string) => {
    setForm((s) => ({
      ...s,
      date,
      // A half-typed date isn't a date yet: keep the people as they are until it is.
      selection: isValidDateStr(date) ? selectionForDate(s.selection, ctxFor(date)) : s.selection,
    }));
    setErrors((e) => ({ ...e, date: undefined, _form: undefined }));
  };

  const showFormError = (message: string) => {
    setErrors((e) => ({ ...e, _form: message }));
    requestAnimationFrame(() => formErrorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    const result = validateForm(form, currency);
    if (!result.ok) {
      setErrors({ ...result.errors, _form: result.splitError });
      if (result.errors.amount) amountRef.current?.focus();
      else if (result.errors.title) titleRef.current?.focus();
      else if (result.splitError) requestAnimationFrame(() => formErrorRef.current?.scrollIntoView({ block: "nearest" }));
      return;
    }
    setPending("save");
    setConflict(false);
    try {
      const saved = base
        ? (await api.updateExpense(tripId, base.id, { ...result.body, version: base.version })).expense
        : (await api.createExpense(tripId, result.body)).expense;
      toast.success(base ? "Expense updated" : "Expense added", {
        description: `${saved.title} · ${formatMinor(saved.amountMinor, currency)}`,
      });
      void revalidateTrip(tripId);
      onDone();
    } catch (err) {
      handleSaveError(err);
    } finally {
      setPending(null);
    }
  };

  const handleSaveError = (err: unknown) => {
    if (err instanceof ApiClientError && err.code === "CONFLICT") {
      const latest = latestExpenseFromConflict(err.details);
      if (latest) {
        setBase(latest);
        setForm(initialEditState(latest, currency));
        setErrors({});
        setConflict(true);
        toast.warning("Someone else changed this expense", {
          description: "We loaded their latest version. Check it, redo your change and save again.",
        });
        void revalidateTrip(tripId);
        return;
      }
    }
    if (err instanceof ApiClientError && err.code === "NOT_FOUND" && base) {
      showFormError("This expense was deleted by someone else, so it can't be saved.");
      void revalidateTrip(tripId);
      return;
    }
    const fields = serverFieldErrors(err);
    if (fields) {
      const next: Errors = {};
      const unmapped: string[] = [];
      for (const [f, m] of Object.entries(fields)) {
        const key = FIELD_MAP[f];
        if (key) next[key] = m;
        else unmapped.push(m);
      }
      if (unmapped.length > 0 || Object.keys(next).length === 0) next._form = errorMessage(err);
      setErrors(next);
      if (next.amount) amountRef.current?.focus();
      else if (next.title) titleRef.current?.focus();
      return;
    }
    // FORBIDDEN / TRIP_CLOSED / domain VALIDATION messages are written for users: show them as-is.
    showFormError(errorMessage(err));
    if (err instanceof ApiClientError && err.isNetwork) toastError(err, "Couldn't save expense");
  };

  const remove = async () => {
    if (!base) return;
    const ok = await confirm({
      title: "Delete this expense?",
      description: `“${base.title}” (${formatMinor(base.amountMinor, currency)}) will be removed for everyone and balances will update.`,
      confirmLabel: "Delete expense",
      tone: "danger",
    });
    if (!ok) return;
    setPending("delete");
    try {
      await api.deleteExpense(tripId, base.id);
      toast.success("Expense deleted", { description: base.title });
      void revalidateTrip(tripId);
      onDone();
    } catch (err) {
      showFormError(errorMessage(err));
    } finally {
      setPending(null);
    }
  };

  const editPermission = base ? canEditExpense(detail, base) : null;
  const paidByOptions = members;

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
        {conflict ? (
          <div role="alert" className="flex items-start gap-2.5 rounded-md bg-info/10 px-3 py-2.5 text-sm text-info">
            <RefreshCw aria-hidden className="mt-0.5 size-4 shrink-0" />
            <p>
              <span className="font-semibold">Someone else changed this expense.</span> Their latest version is loaded below — make
              your change again and save.
            </p>
          </div>
        ) : null}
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
