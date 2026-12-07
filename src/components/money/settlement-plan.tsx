"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, HandCoins, Info, QrCode, Sparkles } from "lucide-react";
import type { PaymentDTO, SummaryDTO, TransferDTO, TripDetailResponse } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Money } from "@/components/ui/money";
import { plural } from "./format";
import { PaymentsList } from "./payments-list";
import { RecordPaymentSheet, type PaymentDraft } from "./record-payment-sheet";
import { UpiPaySheet, type UpiTarget } from "./upi-pay-sheet";
import type { MemberLookup } from "./use-member-lookup";

interface SettlementPlanProps {
  tripId: string;
  detail: TripDetailResponse;
  summary: SummaryDTO;
  payments: PaymentDTO[];
  lookup: MemberLookup;
  /** "report" adds the "N debts simplified to M payments" headline. */
  variant?: "balances" | "report";
  /** Show recorded payments (as done) under the plan. */
  showPayments?: boolean;
  className?: string;
}

/**
 * The suggested settle-up from `summary.settlementPlan`, with "Mark as paid"
 * and "Pay via UPI" on every transfer. Shared by the balances and report pages.
 */
export function SettlementPlan({
  tripId,
  detail,
  summary,
  payments,
  lookup,
  variant = "balances",
  showPayments = false,
  className,
}: SettlementPlanProps) {
  const { trip, members, me } = detail;
  const currency = summary.currency;
  const [draft, setDraft] = React.useState<PaymentDraft | null>(null);
  const [upi, setUpi] = React.useState<UpiTarget | null>(null);

  // Transfers that involve the current user first (paying, then receiving), then the rest in plan order.
  const transfers = React.useMemo(() => {
    const rank = (t: TransferDTO) => (t.fromUserId === me.userId ? 0 : t.toUserId === me.userId ? 1 : 2);
    return summary.settlementPlan
      .map((t, i) => ({ t, i }))
      .sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i)
      .map((x) => x.t);
  }, [summary.settlementPlan, me.userId]);

  const settled = transfers.length === 0;
  const hasActivity = summary.expenseCount > 0;

  return (
    <Card className={cn("print-avoid-break", className)}>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-lg">{variant === "report" ? "Settlement plan" : "Suggested settle-up"}</CardTitle>
          {!settled && variant === "report" && summary.rawDebtCount > transfers.length ? (
            <Badge variant="primary">
              <Sparkles aria-hidden />
              {plural(summary.rawDebtCount, "debt")} → {plural(transfers.length, "payment")}
            </Badge>
          ) : null}
        </div>
        <CardDescription>
          {settled
            ? hasActivity
              ? "Nobody owes anybody anything."
              : "Once expenses are added, the fewest payments to settle up will appear here."
            : variant === "report"
              ? `${plural(summary.rawDebtCount, "debt")} between people simplified to ${plural(transfers.length, "payment")}. Circular debts cancel out.`
              : `${plural(transfers.length, "payment")} settle${transfers.length === 1 ? "s" : ""} everything — the fewest possible.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-4 sm:pt-5">
        {settled ? (
          hasActivity ? (
            <div className="flex flex-col items-center gap-3 py-4 text-center animate-fade-up">
              <div className="relative size-32 overflow-hidden rounded-2xl bg-success/10 sm:size-36">
                <Image src="/images/settled.png" alt="" fill sizes="144px" className="object-contain" />
              </div>
              <p className="text-lg font-bold tracking-tight">All settled up</p>
              <p className="max-w-xs text-sm text-muted-foreground">
                Every balance is zero{payments.length > 0 ? ` after ${plural(payments.length, "recorded payment")}` : ""}.
              </p>
            </div>
          ) : null
        ) : (
          <ol className="flex flex-col gap-3">
            {transfers.map((t) => (
              <TransferRow
                key={`${t.fromUserId}-${t.toUserId}`}
                transfer={t}
                lookup={lookup}
                currency={currency}
                upiEnabled={currency === "INR"}
                onMarkPaid={() => setDraft({ fromUserId: t.fromUserId, toUserId: t.toUserId, amountMinor: t.amountMinor })}
                onUpi={(upiId) =>
                  setUpi({
                    fromUserId: t.fromUserId,
                    toUserId: t.toUserId,
                    amountMinor: t.amountMinor,
                    payeeName: lookup.name(t.toUserId),
                    upiId,
                  })
                }
              />
            ))}
          </ol>
        )}

        {showPayments && payments.length > 0 ? (
          <div className="mt-6">
            <h4 className="text-sm font-bold">Payments made</h4>
            <PaymentsList tripId={tripId} currency={currency} payments={payments} detail={detail} lookup={lookup} />
          </div>
        ) : null}
      </CardContent>

      <RecordPaymentSheet
        tripId={tripId}
        currency={currency}
        members={members}
        lookup={lookup}
        draft={draft}
        onOpenChange={(o) => !o && setDraft(null)}
      />
      <UpiPaySheet
        target={upi}
        tripName={trip.name}
        payerLabel={upi ? lookup.label(upi.fromUserId) : ""}
        payeeColor={upi ? lookup.color(upi.toUserId) : null}
        onOpenChange={(o) => !o && setUpi(null)}
        onRecord={(amountMinor) => {
          if (!upi) return;
          const next: PaymentDraft = { fromUserId: upi.fromUserId, toUserId: upi.toUserId, amountMinor, method: "upi" };
          setUpi(null);
          setDraft(next);
        }}
      />
    </Card>
  );
}

function TransferRow({
  transfer,
  lookup,
  currency,
  upiEnabled,
  onMarkPaid,
  onUpi,
}: {
  transfer: TransferDTO;
  lookup: MemberLookup;
  currency: SummaryDTO["currency"];
  upiEnabled: boolean;
  onMarkPaid: () => void;
  onUpi: (upiId: string) => void;
}) {
  const { fromUserId: from, toUserId: to } = transfer;
  const payerIsMe = lookup.isMe(from);
  const payeeIsMe = lookup.isMe(to);
  const upiId = lookup.get(to)?.upiId ?? null;
  const involvesMe = payerIsMe || payeeIsMe;

  const sentence = (
    <>
      <span className="font-semibold">{payerIsMe ? "You" : lookup.name(from)}</span> {payerIsMe ? "pay" : "pays"}{" "}
      <span className="font-semibold">{payeeIsMe ? "you" : lookup.name(to)}</span>
    </>
  );

  return (
    <li
      className={cn(
        "flex flex-col gap-3 rounded-lg border p-3 sm:p-4",
        involvesMe ? "border-primary/30 bg-primary/5" : "bg-background/60",
      )}
    >
      <div className="flex items-center gap-3">
        <span className="flex shrink-0 items-center" aria-hidden>
          <Avatar name={lookup.name(from)} color={lookup.color(from)} size="sm" decorative />
          <ArrowRight className="mx-1 size-4 text-muted-foreground" />
          <Avatar name={lookup.name(to)} color={lookup.color(to)} size="sm" decorative />
        </span>
        <p className="min-w-0 flex-1 text-sm leading-snug sm:text-base">{sentence}</p>
        <Money minor={transfer.amountMinor} currency={currency} className="text-base font-bold sm:text-lg" />
      </div>

      <div className="flex flex-wrap items-center gap-2" data-print-hide>
        <Button variant={payerIsMe || payeeIsMe ? "primary" : "outline"} size="sm" onClick={onMarkPaid}>
          <HandCoins aria-hidden />
          Mark as paid
        </Button>
        {upiEnabled && upiId ? (
          <Button variant="outline" size="sm" onClick={() => onUpi(upiId)}>
            <QrCode aria-hidden />
            Pay via UPI
          </Button>
        ) : null}
      </div>

      {upiEnabled && !upiId ? (
        <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground" data-print-hide>
          <Info aria-hidden className="mt-px size-3.5 shrink-0" />
          {payeeIsMe ? (
            <span>
              You haven&apos;t added a UPI ID, so others can&apos;t pay you in one tap.{" "}
              <Link href="/profile" className="font-medium text-primary underline-offset-4 hover:underline">
                Add it in Profile
              </Link>
            </span>
          ) : (
            <span>
              {lookup.name(to)} hasn&apos;t added a UPI ID yet — ask them to add one in their{" "}
              <Link href="/profile" className="font-medium text-primary underline-offset-4 hover:underline">
                Profile
              </Link>
              , or pay another way and mark it as paid.
            </span>
          )}
        </p>
      ) : null}
    </li>
  );
}
