"use client";

import * as React from "react";
import { toast } from "sonner";
import type { Currency, PaymentDTO } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { toastError } from "@/lib/client/errors";
import { revalidateTrip } from "@/lib/client/hooks";
import { formatMinor } from "@/lib/domain";
import { useConfirm } from "@/components/ui/alert-dialog";

export type PaymentAction = "confirm" | "decline" | "cancel";

export interface PaymentNames {
  /** Display name of the payer / receiver (not "You"). */
  fromName: string;
  toName: string;
  currency: Currency;
}

/**
 * Confirm / decline / cancel for a pending payment, shared by the trip money screens and the
 * notification bell so the copy, toasts and revalidation are identical everywhere.
 * `busy` is `${paymentId}:${action}` while a request is in flight.
 */
export function usePaymentActions() {
  const ask = useConfirm();
  const [busy, setBusy] = React.useState<string | null>(null);

  const run = React.useCallback(
    async (p: PaymentDTO, action: PaymentAction, names: PaymentNames) => {
      const amount = formatMinor(p.amountMinor, names.currency);
      if (action !== "confirm") {
        const ok = await ask(
          action === "decline"
            ? {
                title: "Didn't receive this payment?",
                description: `${names.fromName}'s ${amount} payment will be removed and their balance stays as it was. Let them know so they can check.`,
                confirmLabel: "Didn't receive",
                tone: "danger",
              }
            : {
                title: "Cancel this payment?",
                description: `This ${amount} payment to ${names.toName} hasn't been confirmed yet. Cancelling removes it.`,
                confirmLabel: "Cancel payment",
                cancelLabel: "Keep it",
                tone: "danger",
              },
        );
        if (!ok) return;
      }
      setBusy(`${p.id}:${action}`);
      try {
        if (action === "confirm") {
          await api.confirmPayment(p.tripId, p.id);
          toast.success("Payment confirmed", { description: `${names.fromName}'s ${amount} now counts towards balances.` });
        } else {
          await api.deletePayment(p.tripId, p.id);
          toast.success(action === "decline" ? "Payment declined" : "Payment cancelled", {
            description:
              action === "decline"
                ? `${names.fromName}'s ${amount} payment was removed. Balances are unchanged.`
                : `The ${amount} payment to ${names.toName} was removed.`,
          });
        }
      } catch (e) {
        toastError(
          e,
          action === "confirm" ? "Couldn't confirm payment" : action === "decline" ? "Couldn't decline payment" : "Couldn't cancel payment",
        );
      } finally {
        setBusy(null);
        // Also after a failure: a 404/409 means someone else already acted, so show the latest.
        await revalidateTrip(p.tripId);
      }
    },
    [ask],
  );

  const isBusy = (p: PaymentDTO, action?: PaymentAction) =>
    action ? busy === `${p.id}:${action}` : busy !== null && busy.startsWith(`${p.id}:`);

  return { run, isBusy };
}
