import type { BalanceDTO, ExpenseDTO, PaymentDTO } from "@/lib/contracts";
import { DomainError } from "./errors";
import { compareIds, isSafeInt } from "./util";

export interface ComputeBalancesInput {
  memberIds: string[];
  expenses: Pick<ExpenseDTO, "amountMinor" | "paidBy" | "splits">[];
  payments: Pick<PaymentDTO, "fromUserId" | "toUserId" | "amountMinor">[];
}

function requireInt(n: number, what: string): number {
  if (!isSafeInt(n)) throw new DomainError("INVALID_AMOUNT", `Invalid ${what} amount.`);
  return n;
}

/**
 * One balance per id in `memberIds` (in that order, duplicates collapsed),
 * followed by any user who appears in an expense or payment but isn't listed
 * (sorted by id) — so money is never silently dropped.
 *
 * net = paid − share + settledSent − settledReceived; nets always sum to 0.
 * Throws if an expense's splits don't add up to its amount, because every
 * balance derived from it would then be wrong.
 */
export function computeBalances(input: ComputeBalancesInput): BalanceDTO[] {
  const rows = new Map<string, BalanceDTO>();
  const extras: string[] = [];
  const row = (userId: string, listed = false): BalanceDTO => {
    let r = rows.get(userId);
    if (!r) {
      r = { userId, paidMinor: 0, shareMinor: 0, settledSentMinor: 0, settledReceivedMinor: 0, netMinor: 0 };
      rows.set(userId, r);
      if (!listed) extras.push(userId);
    }
    return r;
  };

  const listed: string[] = [];
  for (const id of input.memberIds) {
    if (!rows.has(id)) {
      row(id, true);
      listed.push(id);
    }
  }

  for (const e of input.expenses) {
    const amount = requireInt(e.amountMinor, "expense");
    let splitSum = 0;
    for (const s of e.splits) {
      const share = requireInt(s.amountMinor, "split");
      row(s.userId).shareMinor += share;
      splitSum += share;
    }
    if (splitSum !== amount) {
      throw new DomainError("INVALID_SPLIT", "An expense's split doesn't add up to its amount.", {
        amountMinor: amount,
        splitSumMinor: splitSum,
      });
    }
    row(e.paidBy).paidMinor += amount;
  }

  for (const p of input.payments) {
    const amount = requireInt(p.amountMinor, "payment");
    row(p.fromUserId).settledSentMinor += amount;
    row(p.toUserId).settledReceivedMinor += amount;
  }

  const ordered = [...listed, ...extras.sort(compareIds)];
  return ordered.map((id) => {
    const r = rows.get(id) as BalanceDTO;
    r.netMinor = r.paidMinor - r.shareMinor + r.settledSentMinor - r.settledReceivedMinor;
    return r;
  });
}
