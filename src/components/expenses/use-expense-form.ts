"use client";

import * as React from "react";
import { toast } from "sonner";
import type { ExpenseDTO, TripDetailResponse } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { errorMessage, serverFieldErrors, toastError } from "@/lib/client/errors";
import { revalidateTrip } from "@/lib/client/hooks";
import { ApiClientError } from "@/lib/client/http";
import { formatMinor, isValidDateStr, parseAmountToMinor } from "@/lib/domain";
import { useConfirm } from "@/components/ui/alert-dialog";
import { todayLocalDateStr } from "@/components/money/format";
import {
  computePreview,
  effectiveCategory,
  initialCreateState,
  initialEditState,
  latestExpenseFromConflict,
  selectionForDate,
  validateForm,
  type ExpenseFormState,
  type FormErrors,
  type SelectionContext,
} from "./expense-form-logic";
import { canEditExpense } from "./permissions";

export type ExpenseFormErrors = FormErrors & { _form?: string; category?: string };

const FIELD_MAP: Record<string, keyof ExpenseFormErrors> = {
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

interface UseExpenseFormArgs {
  tripId: string;
  detail: TripDetailResponse;
  initialExpense: ExpenseDTO | null;
  onDone: () => void;
}

/** State, derived values and submit/delete/conflict handling for the add/edit expense form. */
export function useExpenseForm({ tripId, detail, initialExpense, onDone }: UseExpenseFormArgs) {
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
  const [errors, setErrors] = React.useState<ExpenseFormErrors>({});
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
      const next: ExpenseFormErrors = {};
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

  return {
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
  };
}
