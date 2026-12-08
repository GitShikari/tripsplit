import type { PaymentDTO, TransferDTO } from "@/lib/contracts";

/** Transfers that involve the viewer first (paying, then receiving), then the rest in plan order. */
export function sortTransfersForViewer(plan: TransferDTO[], myUserId: string): TransferDTO[] {
  const rank = (t: TransferDTO) => (t.fromUserId === myUserId ? 0 : t.toUserId === myUserId ? 1 : 2);
  return plan
    .map((t, i) => ({ t, i }))
    .sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i)
    .map((x) => x.t);
}

/** Pending totals per from→to pair, so a transfer can say it's already been marked as paid. */
export function pendingTotalsByPair(pendingPayments: PaymentDTO[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of pendingPayments) {
    const k = `${p.fromUserId}-${p.toUserId}`;
    m.set(k, (m.get(k) ?? 0) + p.amountMinor);
  }
  return m;
}
