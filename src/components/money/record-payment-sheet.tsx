"use client";

import * as React from "react";
import { ArrowRight, CircleCheck, Clock } from "lucide-react";
import { toast } from "sonner";
import type { Currency, MemberDTO, PaymentMethod } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { applyFieldErrors, errorMessage } from "@/lib/client/errors";
import { revalidateTrip } from "@/lib/client/hooks";
import { currencySymbol, formatMinor, minorToInputString, parseAmountToMinor } from "@/lib/domain";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ResponsiveSheet, ResponsiveSheetContent } from "@/components/ui/responsive-sheet";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { todayLocalDateStr } from "./format";
import type { MemberLookup } from "./use-member-lookup";

export interface PaymentDraft {
  fromUserId: string;
  toUserId: string;
  /** Suggested amount (the outstanding transfer); editable for partial payments. */
  amountMinor: number;
  method?: PaymentMethod;
}

const METHOD_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: "upi", label: "UPI" },
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank" },
  { value: "other", label: "Other" },
];

interface RecordPaymentSheetProps {
  tripId: string;
  currency: Currency;
  members: MemberDTO[];
  lookup: MemberLookup;
  /** null = closed. */
  draft: PaymentDraft | null;
  /** Let the user pick who paid whom (the free-form "Record a payment" entry point). */
  editableParties?: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RecordPaymentSheet({
  tripId,
  currency,
  members,
  lookup,
  draft,
  editableParties,
  onOpenChange,
}: RecordPaymentSheetProps) {
  // A fresh form each time the sheet opens (live refreshes don't reset it); the last one stays while it animates closed.
  const session = React.useRef(0);
  const last = React.useRef<{ draft: PaymentDraft; session: number } | null>(null);
  if (draft && last.current?.draft !== draft) {
    session.current += 1;
    last.current = { draft, session: session.current };
  }
  const shown = last.current;
  return (
    <ResponsiveSheet open={draft !== null} onOpenChange={onOpenChange}>
      {shown ? (
        <RecordPaymentForm
          key={shown.session}
          tripId={tripId}
          currency={currency}
          members={members}
          lookup={lookup}
          draft={shown.draft}
          editableParties={editableParties}
          onDone={() => onOpenChange(false)}
        />
      ) : null}
    </ResponsiveSheet>
  );
}

function RecordPaymentForm({
  tripId,
  currency,
  members,
  lookup,
  draft,
  editableParties,
  onDone,
}: Omit<RecordPaymentSheetProps, "draft" | "onOpenChange"> & { draft: PaymentDraft; onDone: () => void }) {
  const [fromUserId, setFrom] = React.useState(draft.fromUserId);
  const [toUserId, setTo] = React.useState(draft.toUserId);
  const [amount, setAmount] = React.useState(draft.amountMinor > 0 ? minorToInputString(draft.amountMinor, currency) : "");
  const [method, setMethod] = React.useState<PaymentMethod>(draft.method ?? (currency === "INR" ? "upi" : "cash"));
  const [date, setDate] = React.useState(todayLocalDateStr());
  const [note, setNote] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);
  const amountRef = React.useRef<HTMLInputElement>(null);

  const amountMinor = parseAmountToMinor(amount, currency);
  // The receiver recording it confirms it at once; anyone else's record waits for the receiver.
  const iAmReceiver = toUserId !== "" && lookup.isMe(toUserId);
  const partial = !editableParties && amountMinor !== null && amountMinor > 0 && amountMinor < draft.amountMinor;
  const over = !editableParties && amountMinor !== null && amountMinor > draft.amountMinor && draft.amountMinor > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (amountMinor === null || amountMinor <= 0) next.amountMinor = "Enter an amount above zero";
    if (!fromUserId) next.fromUserId = "Choose who paid";
    if (!toUserId) next.toUserId = "Choose who received it";
    if (fromUserId && fromUserId === toUserId) next.toUserId = "Payer and receiver must be different people";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) next.date = "Pick a date";
    setErrors(next);
    if (Object.keys(next).length > 0 || amountMinor === null) return;
    setPending(true);
    try {
      const { payment } = await api.createPayment(tripId, { fromUserId, toUserId, amountMinor, method, date, note: note.trim() });
      const amountText = formatMinor(amountMinor, currency);
      if (payment.status === "confirmed") {
        toast.success("Payment received", {
          description: `${lookup.label(fromUserId)} paid you ${amountText}. Balances are updated.`,
        });
      } else {
        toast.success(`Waiting for ${lookup.name(toUserId)} to confirm`, {
          description: `${amountText} marked as paid. Balances update once ${lookup.name(toUserId)} confirms it.`,
        });
      }
      await revalidateTrip(tripId);
      onDone();
    } catch (err) {
      if (!applyFieldErrors(err, (f, m) => setErrors((p) => ({ ...p, [f]: m })))) {
        setErrors((p) => ({ ...p, _form: errorMessage(err) }));
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <ResponsiveSheetContent
      size="sm"
      title={iAmReceiver && !editableParties ? "Mark as received" : "Record a payment"}
      description="Log money that changed hands so balances update for everyone."
      initialFocusRef={amountRef}
      onSubmit={submit}
      footer={
        <>
          <Button variant="outline" onClick={onDone} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            {iAmReceiver ? "Mark as received" : "Mark as paid"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {editableParties ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label="From" error={errors.fromUserId}>
              <MemberSelect members={members} lookup={lookup} value={fromUserId} onChange={setFrom} />
            </Field>
            <Field label="To" error={errors.toUserId}>
              <MemberSelect members={members} lookup={lookup} value={toUserId} onChange={setTo} />
            </Field>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-3 rounded-lg bg-muted/70 px-4 py-3">
            <Person id={fromUserId} lookup={lookup} />
            <ArrowRight aria-label="pays" className="size-4 shrink-0 text-muted-foreground" />
            <Person id={toUserId} lookup={lookup} />
          </div>
        )}

        <Field
          label="Amount"
          required
          error={errors.amountMinor}
          hint={
            partial
              ? `Partial payment — ${formatMinor(draft.amountMinor - (amountMinor ?? 0), currency)} will still be outstanding.`
              : over
                ? `That's more than the ${formatMinor(draft.amountMinor, currency)} suggested; the difference will show as a new balance.`
                : draft.amountMinor > 0 && !editableParties
                  ? "Change it if only part was paid."
                  : undefined
          }
        >
          <Input
            ref={amountRef}
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="done"
            leading={currencySymbol(currency)}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="text-lg font-semibold"
          />
        </Field>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold" id="pay-method-label">
            Method
          </span>
          <SegmentedControl aria-label="Payment method" options={METHOD_OPTIONS} value={method} onValueChange={setMethod} block />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" error={errors.date}>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Note" hint="Optional" error={errors.note}>
            <Input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="e.g. GPay ref 1234" />
          </Field>
        </div>

        {toUserId && fromUserId !== toUserId ? (
          iAmReceiver ? (
            <p className="flex items-start gap-2 rounded-md bg-success/10 px-3 py-2.5 text-sm text-success">
              <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>You&apos;re the one who got paid, so this counts towards balances straight away.</span>
            </p>
          ) : (
            <p className="flex items-start gap-2 rounded-md bg-info/10 px-3 py-2.5 text-sm text-info">
              <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                {lookup.name(toUserId)} will be asked to confirm they received it. Balances update once they do.
              </span>
            </p>
          )
        ) : null}

                {errors._form ? (
          <p role="alert" className="rounded-md bg-danger/10 px-3 py-2.5 text-sm font-medium text-danger">
            {errors._form}
          </p>
        ) : null}
      </div>
    </ResponsiveSheetContent>
  );
}

function Person({ id, lookup }: { id: string; lookup: MemberLookup }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-1">
      <Avatar name={lookup.name(id)} color={lookup.color(id)} size="md" decorative />
      <span className="max-w-[7rem] truncate text-sm font-semibold">{lookup.label(id)}</span>
    </span>
  );
}

function MemberSelect({
  members,
  lookup,
  value,
  onChange,
}: {
  members: MemberDTO[];
  lookup: MemberLookup;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue placeholder="Choose" />
      </SelectTrigger>
      <SelectContent>
        {members.map((m) => (
          <SelectItem key={m.userId} value={m.userId}>
            {lookup.label(m.userId)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
