"use client";

import * as React from "react";
import { ArrowRight, Check, CircleCheck, Clock, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { Currency, PaymentDTO, PaymentMethod, TripDetailResponse } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { toastError } from "@/lib/client/errors";
import { revalidateTrip } from "@/lib/client/hooks";
import { formatMinor } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/alert-dialog";
import { Money } from "@/components/ui/money";
import { formatShortDate } from "./format";
import type { MemberLookup } from "./use-member-lookup";
import { usePaymentActions } from "./use-payment-actions";

export const METHOD_LABEL: Record<PaymentMethod, string> = { upi: "UPI", cash: "Cash", bank: "Bank transfer", other: "Other" };

interface PaymentsListProps {
  tripId: string;
  currency: Currency;
  payments: PaymentDTO[];
  detail: Pick<TripDetailResponse, "me">;
  /** Leave out the date/method line (compact lists near the settle-up plan). */
  compact?: boolean;
  lookup: MemberLookup;
  className?: string;
}

/**
 * Recorded settlement payments: pending ones first (with Confirm / Didn't receive for the receiver,
 * Confirm for an admin, Cancel for whoever recorded it), then confirmed ones newest first.
 * Confirmed payments can be deleted by their creator or an admin.
 */
export function PaymentsList({ tripId, currency, payments, detail, lookup, compact, className }: PaymentsListProps) {
  const confirm = useConfirm();
  const actions = usePaymentActions();
  const [deleting, setDeleting] = React.useState<string | null>(null);
  const sorted = React.useMemo(
    () =>
      [...payments].sort((a, b) =>
        a.status !== b.status
          ? a.status === "pending"
            ? -1
            : 1
          : a.date === b.date
            ? b.createdAt.localeCompare(a.createdAt)
            : b.date.localeCompare(a.date),
      ),
    [payments],
  );
  const { me } = detail;
  const activeAdmin = me.role === "admin" && me.status === "active";

  const remove = async (p: PaymentDTO) => {
    const ok = await confirm({
      title: "Delete this payment?",
      description: `${lookup.label(p.fromUserId)} → ${lookup.label(p.toUserId)}, ${formatMinor(p.amountMinor, currency)}. Balances will go back to what they were before it was recorded.`,
      confirmLabel: "Delete payment",
      tone: "danger",
    });
    if (!ok) return;
    setDeleting(p.id);
    try {
      await api.deletePayment(tripId, p.id);
      toast.success("Payment deleted");
      await revalidateTrip(tripId);
    } catch (e) {
      toastError(e, "Couldn't delete payment");
    } finally {
      setDeleting(null);
    }
  };

  return (
    <ul className={cn("divide-y", className)}>
      {sorted.map((p) => {
        const pending = p.status === "pending";
        const isCreator = p.createdBy === me.userId;
        const isReceiver = p.toUserId === me.userId;
        const canDelete = !pending && (me.role === "admin" || isCreator);
        const names = { fromName: lookup.name(p.fromUserId), toName: lookup.name(p.toUserId), currency };
        const canConfirm = pending && (isReceiver || activeAdmin);
        const canDecline = pending && isReceiver && !isCreator;
        const canCancel = pending && isCreator;
        return (
          <li key={p.id} className="flex flex-col gap-2 py-3">
            <div className="flex min-h-8 items-center gap-3">
              {pending ? (
                <Clock aria-label="Awaiting confirmation" className="size-5 shrink-0 text-warning" />
              ) : (
                <CircleCheck aria-label="Confirmed" className="size-5 shrink-0 text-success" />
              )}
              <span className="flex shrink-0 items-center" aria-hidden>
                <Avatar name={lookup.name(p.fromUserId)} color={lookup.color(p.fromUserId)} size="xs" decorative />
                <ArrowRight className="mx-0.5 size-3 text-muted-foreground" />
                <Avatar name={lookup.name(p.toUserId)} color={lookup.color(p.toUserId)} size="xs" decorative />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug">
                  <span className="font-semibold">{lookup.label(p.fromUserId)}</span>{" "}
                  {pending ? (lookup.isMe(p.fromUserId) ? "marked as paid to" : "says they paid") : "paid"}{" "}
                  <span className="font-semibold">{isReceiver ? "you" : lookup.name(p.toUserId)}</span>
                </p>
                {compact ? null : (
                  <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                    <span>{formatShortDate(p.date)}</span>
                    <span aria-hidden>·</span>
                    <span>{METHOD_LABEL[p.method]}</span>
                    {p.note ? (
                      <>
                        <span aria-hidden>·</span>
                        <span className="truncate">{p.note}</span>
                      </>
                    ) : null}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Money minor={p.amountMinor} currency={currency} className="text-sm font-semibold" />
                {canDelete ? (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete payment from ${lookup.name(p.fromUserId)} to ${lookup.name(p.toUserId)}`}
                    loading={deleting === p.id}
                    onClick={() => remove(p)}
                    data-print-hide
                    className="text-muted-foreground hover:text-danger"
                  >
                    {deleting === p.id ? null : <Trash2 aria-hidden />}
                  </Button>
                ) : null}
              </div>
            </div>
            {pending ? (
              <div className="flex flex-wrap items-center gap-2 pl-8">
                <Badge variant="warning" size="sm">
                  <Clock aria-hidden />
                  {isReceiver ? "Awaiting your confirmation" : `Awaiting ${lookup.name(p.toUserId)}'s confirmation`}
                </Badge>
                {canConfirm || canDecline || canCancel ? (
                  <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto" data-print-hide>
                    {canConfirm ? (
                      <Button
                        size="sm"
                        variant={isReceiver ? "primary" : "outline"}
                        loading={actions.isBusy(p, "confirm")}
                        disabled={actions.isBusy(p)}
                        onClick={() => actions.run(p, "confirm", names)}
                      >
                        <Check aria-hidden />
                        Confirm
                      </Button>
                    ) : null}
                    {canDecline ? (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={actions.isBusy(p, "decline")}
                        disabled={actions.isBusy(p)}
                        onClick={() => actions.run(p, "decline", names)}
                      >
                        <X aria-hidden />
                        Didn&apos;t receive
                      </Button>
                    ) : null}
                    {canCancel ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={actions.isBusy(p, "cancel")}
                        disabled={actions.isBusy(p)}
                        onClick={() => actions.run(p, "cancel", names)}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
