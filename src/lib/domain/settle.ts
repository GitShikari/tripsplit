import type { TransferDTO } from "@/lib/contracts";
import { DomainError } from "./errors";
import { compareIds, isSafeInt } from "./util";

/**
 * Up to this many non-zero balances we compute the exact minimum number of
 * transfers (bitmask DP over 2^n subsets: 4,096 states × 12 ≈ 50k steps).
 * Beyond it we fall back to a greedy that still needs at most n − 1 transfers.
 */
export const EXACT_SETTLEMENT_LIMIT = 12;

interface Entry {
  userId: string;
  amount: number;
}

/**
 * Settles one group whose amounts sum to zero: repeatedly the largest debtor
 * pays the largest creditor (ties → smaller userId). Every step zeroes at
 * least one person and the last step zeroes two, so a group of k people needs
 * at most k − 1 transfers.
 */
function settleGreedy(group: Entry[], out: TransferDTO[]): void {
  const people = group.map((e) => ({ ...e }));
  for (;;) {
    let debtor: Entry | null = null;
    let creditor: Entry | null = null;
    for (const p of people) {
      if (p.amount < 0 && (!debtor || p.amount < debtor.amount || (p.amount === debtor.amount && compareIds(p.userId, debtor.userId) < 0))) {
        debtor = p;
      }
      if (p.amount > 0 && (!creditor || p.amount > creditor.amount || (p.amount === creditor.amount && compareIds(p.userId, creditor.userId) < 0))) {
        creditor = p;
      }
    }
    if (!debtor || !creditor) return;
    const amount = Math.min(-debtor.amount, creditor.amount);
    out.push({ fromUserId: debtor.userId, toUserId: creditor.userId, amountMinor: amount });
    debtor.amount += amount;
    creditor.amount -= amount;
  }
}

/**
 * Partitions `entries` (sum 0, all non-zero, sorted by userId) into the
 * maximum number of disjoint zero-sum groups. A zero-sum group of k people
 * needs exactly k − 1 transfers, so the minimum total is n − (#groups).
 *
 * dp[mask] = the max number of zero-sum blocks that the people in `mask` can
 * be ordered into (counting `mask` itself as a block end when it sums to 0).
 * dp[mask] = max_i dp[mask \ {i}] + (sum[mask] === 0 ? 1 : 0).
 */
function optimalGroups(entries: Entry[]): Entry[][] {
  const n = entries.length;
  const size = 1 << n;
  const sum = new Float64Array(size);
  const dp = new Int8Array(size);
  for (let mask = 1; mask < size; mask++) {
    const low = mask & -mask;
    const i = 31 - Math.clz32(low);
    sum[mask] = (sum[mask ^ low] ?? 0) + (entries[i]?.amount ?? 0);
    let best = 0;
    for (let rest = mask; rest; rest &= rest - 1) {
      const bit = rest & -rest;
      const v = dp[mask ^ bit] ?? 0;
      if (v > best) best = v;
    }
    dp[mask] = best + (sum[mask] === 0 ? 1 : 0);
  }

  // Walk back from the full set, always removing the lowest-index person that
  // keeps the optimum (deterministic). Each time the remaining set sums to 0,
  // the people removed since the previous such point form one group.
  const groups: Entry[][] = [];
  let current: Entry[] = [];
  let mask = size - 1;
  while (mask) {
    const target = (dp[mask] ?? 0) - (sum[mask] === 0 ? 1 : 0);
    let chosen = -1;
    for (let i = 0; i < n; i++) {
      const bit = 1 << i;
      if (mask & bit && dp[mask ^ bit] === target) {
        chosen = i;
        break;
      }
    }
    if (chosen < 0) throw new Error("settlement DP reconstruction failed"); // unreachable
    const e = entries[chosen];
    if (e) current.push(e);
    mask ^= 1 << chosen;
    if (sum[mask] === 0) {
      groups.push(current);
      current = [];
    }
  }
  return groups;
}

/** Large inputs: pair off exact opposite amounts first (1 transfer each), then greedy. */
function heuristicSettle(entries: Entry[], out: TransferDTO[]): void {
  const creditorsByAmount = new Map<number, Entry[]>();
  for (const e of entries) {
    if (e.amount > 0) {
      const list = creditorsByAmount.get(e.amount) ?? [];
      list.push(e); // entries are sorted by userId, so each list is too
      creditorsByAmount.set(e.amount, list);
    }
  }
  const used = new Set<string>();
  const debtors = entries
    .filter((e) => e.amount < 0)
    .sort((a, b) => a.amount - b.amount || compareIds(a.userId, b.userId));
  for (const d of debtors) {
    const list = creditorsByAmount.get(-d.amount);
    const c = list?.shift();
    if (c) {
      out.push({ fromUserId: d.userId, toUserId: c.userId, amountMinor: c.amount });
      used.add(d.userId);
      used.add(c.userId);
    }
  }
  settleGreedy(
    entries.filter((e) => !used.has(e.userId)),
    out,
  );
}

/**
 * Minimum list of transfers that brings every net balance to zero.
 * Positive netMinor = is owed money, negative = owes. Exact optimum for up to
 * EXACT_SETTLEMENT_LIMIT non-zero balances; greedy (≤ n − 1 transfers) above.
 * Output is deterministic and sorted by fromUserId, then toUserId; every
 * amount is a positive integer and each (from, to) pair appears at most once.
 */
export function simplifyDebts(nets: { userId: string; netMinor: number }[]): TransferDTO[] {
  const seen = new Set<string>();
  let total = 0;
  for (const n of nets) {
    if (!isSafeInt(n.netMinor)) {
      throw new DomainError("INVALID_AMOUNT", "Balances must be whole minor units.", { userId: n.userId });
    }
    if (seen.has(n.userId)) {
      throw new DomainError("INVALID_PARTICIPANTS", "A person appears twice in the balances.", { userId: n.userId });
    }
    seen.add(n.userId);
    total += n.netMinor;
  }
  if (total !== 0) {
    throw new DomainError("UNBALANCED", "Balances don't add up to zero, so they can't be settled.", {
      totalMinor: total,
    });
  }

  const entries: Entry[] = nets
    .filter((n) => n.netMinor !== 0)
    .map((n) => ({ userId: n.userId, amount: n.netMinor }))
    .sort((a, b) => compareIds(a.userId, b.userId));

  const out: TransferDTO[] = [];
  if (entries.length === 0) return out;
  if (entries.length <= EXACT_SETTLEMENT_LIMIT) {
    for (const g of optimalGroups(entries)) settleGreedy(g, out);
  } else {
    heuristicSettle(entries, out);
  }
  return out.sort((a, b) => compareIds(a.fromUserId, b.fromUserId) || compareIds(a.toUserId, b.toUserId));
}
