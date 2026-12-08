import type { Currency, ParticipantInput, SplitDTO, SplitType } from "@/lib/contracts";
import { DomainError } from "./errors";
import { formatMinor } from "./money";
import { MAX_AMOUNT_MINOR, compareIds, isSafeInt } from "./util";

/**
 * REMAINDER RULE (documented in the README):
 *
 *  - equal: everyone gets floor(amount / n). The leftover r = amount mod n
 *    minor units go one each to the r participants whose userIds sort first in
 *    plain code-unit (byte) order. Example: ₹100 among ids ["c","a","b"] →
 *    a 33.34, b 33.33, c 33.33.
 *  - percent / shares: largest-remainder (Hamilton) method on exact integer
 *    maths. Everyone gets floor(amount × weight / totalWeight); the leftover
 *    units go one each to the largest fractional remainders, ties broken by
 *    userId in the same code-unit order.
 *
 * The result therefore depends only on the multiset of (userId, value) pairs,
 * never on the order the participants were submitted in, and the shares always
 * sum exactly to the amount.
 */

export interface ComputeSplitsInput {
  amountMinor: number;
  splitType: SplitType;
  participants: ParticipantInput[];
  /** Optional: only used to format amounts in error messages. */
  currency?: Currency;
}

/** Hundredths for percent (basis points) and share weights. */
const HUNDREDTHS = 100;
const PERCENT_TOTAL_BP = 100 * HUNDREDTHS;
/** Share weights above this are certainly a typo; also keeps BigInt work trivial. */
const MAX_SHARE_WEIGHT = 1_000_000;

function fmt(minor: number, currency: Currency | undefined): string {
  return currency ? formatMinor(minor, currency) : `${minor} minor units`;
}

/**
 * Converts a number with at most 2 decimal places into an integer count of
 * hundredths, exactly. Uses the shortest round-trip decimal representation
 * (what the user typed, after JSON) so 33.33 → 3333 with no float drift and
 * 33.333 is rejected. Returns null when there are more than 2 decimals.
 */
export function toHundredths(v: number): number | null {
  if (!Number.isFinite(v) || v < 0) return null;
  const s = String(v);
  if (/e/i.test(s)) return null; // ≥ 1e21 or < 1e-6: never valid here
  const [intPart = "0", frac = ""] = s.split(".");
  if (frac.length > 2) return null;
  const n = Number(intPart) * HUNDREDTHS + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(n) ? n : null;
}

/**
 * Largest-remainder allocation of `amount` proportionally to integer
 * `weights` (all > 0). BigInt keeps amount × weight exact far beyond 2^53.
 */
function allocateLargestRemainder(amount: number, ids: string[], weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  const bigAmount = BigInt(amount);
  const bigTotal = BigInt(total);
  const shares: number[] = [];
  const remainders: bigint[] = [];
  let allocated = 0;
  for (const w of weights) {
    const product = bigAmount * BigInt(w);
    const q = product / bigTotal; // BigInt division truncates = floor for non-negatives
    shares.push(Number(q));
    remainders.push(product - q * bigTotal);
    allocated += Number(q);
  }
  const leftover = amount - allocated; // 0 ≤ leftover < n
  const order = ids
    .map((id, i) => i)
    .sort((a, b) => {
      const ra = remainders[a] ?? BigInt(0);
      const rb = remainders[b] ?? BigInt(0);
      if (ra !== rb) return ra > rb ? -1 : 1;
      return compareIds(ids[a] ?? "", ids[b] ?? "");
    });
  for (let k = 0; k < leftover; k++) {
    const idx = order[k];
    if (idx !== undefined) shares[idx] = (shares[idx] ?? 0) + 1;
  }
  return shares;
}

function requireValue(p: ParticipantInput, splitType: SplitType): number {
  const v = p.value;
  if (typeof v !== "number" || !Number.isFinite(v)) {
    const what = splitType === "exact" ? "an amount" : splitType === "percent" ? "a percentage" : "a share";
    throw new DomainError("INVALID_SPLIT", `Enter ${what} for every person in the split.`, { userId: p.userId });
  }
  if (v < 0) {
    throw new DomainError("INVALID_SPLIT", "Split values can't be negative.", { userId: p.userId });
  }
  return v;
}

/** floor(amount / n) each; leftover units go one each to the ids that sort first. */
function splitEqual(amountMinor: number, participants: ParticipantInput[]): SplitDTO[] {
  const ids = participants.map((p) => p.userId);
  const n = participants.length;
  const base = Math.floor(amountMinor / n);
  const remainder = amountMinor - base * n;
  const bonus = new Set([...ids].sort(compareIds).slice(0, remainder));
  return participants.map((p) => ({
    userId: p.userId,
    amountMinor: base + (bonus.has(p.userId) ? 1 : 0),
    value: null,
  }));
}

/** Each value is that person's share in minor units; the values must add up to the amount. */
function splitExact(amountMinor: number, participants: ParticipantInput[], currency: Currency | undefined): SplitDTO[] {
  let sum = 0;
  let anyPositive = false;
  const values = participants.map((p) => {
    const v = requireValue(p, "exact");
    if (!Number.isSafeInteger(v)) {
      throw new DomainError("INVALID_SPLIT", "Exact amounts must be whole minor units (no fractions of a paisa/cent).", {
        userId: p.userId,
      });
    }
    if (v > MAX_AMOUNT_MINOR) {
      throw new DomainError("INVALID_SPLIT", "One of the exact amounts is too large.", { userId: p.userId });
    }
    if (v > 0) anyPositive = true;
    sum += v;
    return v;
  });
  if (!anyPositive) {
    throw new DomainError("INVALID_SPLIT", "At least one person must have an amount above zero.");
  }
  if (sum !== amountMinor) {
    const diff = amountMinor - sum;
    const detail =
      diff > 0 ? `${fmt(diff, currency)} is still unassigned` : `they are ${fmt(-diff, currency)} over the total`;
    throw new DomainError(
      "INVALID_SPLIT",
      `The exact amounts add up to ${fmt(sum, currency)}, but the expense is ${fmt(amountMinor, currency)} — ${detail}.`,
      { sumMinor: sum, amountMinor, differenceMinor: diff },
    );
  }
  return participants.map((p, i) => ({ userId: p.userId, amountMinor: values[i] ?? 0, value: p.value ?? 0 }));
}

/** Percentages (up to 2 decimals) that total exactly 100, allocated by largest remainder. */
function splitPercent(amountMinor: number, participants: ParticipantInput[]): SplitDTO[] {
  const ids = participants.map((p) => p.userId);
  const bps = participants.map((p) => {
    const v = requireValue(p, "percent");
    const bp = toHundredths(v);
    if (bp === null) {
      throw new DomainError("INVALID_SPLIT", "Percentages can have at most 2 decimal places.", { userId: p.userId });
    }
    if (bp === 0) {
      throw new DomainError(
        "INVALID_SPLIT",
        "Everyone in a percentage split needs more than 0% — remove people who shouldn't pay.",
        { userId: p.userId },
      );
    }
    if (bp > PERCENT_TOTAL_BP) {
      throw new DomainError("INVALID_SPLIT", "A percentage can't be more than 100%.", { userId: p.userId });
    }
    return bp;
  });
  const total = bps.reduce((a, b) => a + b, 0);
  if (total !== PERCENT_TOTAL_BP) {
    const shown = (total / HUNDREDTHS).toFixed(2).replace(/\.?0+$/, "");
    throw new DomainError("INVALID_SPLIT", `Percentages must add up to exactly 100% (they add up to ${shown}%).`, {
      totalPercent: total / HUNDREDTHS,
    });
  }
  const shares = allocateLargestRemainder(amountMinor, ids, bps);
  return participants.map((p, i) => ({ userId: p.userId, amountMinor: shares[i] ?? 0, value: p.value ?? 0 }));
}

/** Positive weights (up to 2 decimals), allocated by largest remainder. */
function splitShares(amountMinor: number, participants: ParticipantInput[]): SplitDTO[] {
  const ids = participants.map((p) => p.userId);
  const weights = participants.map((p) => {
    const v = requireValue(p, "shares");
    const w = toHundredths(v);
    if (w === null) {
      throw new DomainError("INVALID_SPLIT", "Shares can have at most 2 decimal places.", { userId: p.userId });
    }
    if (w === 0) {
      throw new DomainError(
        "INVALID_SPLIT",
        "Everyone in a shares split needs a share above 0 — remove people who shouldn't pay.",
        { userId: p.userId },
      );
    }
    if (w > MAX_SHARE_WEIGHT * HUNDREDTHS) {
      throw new DomainError("INVALID_SPLIT", "That share is too large.", { userId: p.userId });
    }
    return w;
  });
  const shares = allocateLargestRemainder(amountMinor, ids, weights);
  return participants.map((p, i) => ({ userId: p.userId, amountMinor: shares[i] ?? 0, value: p.value ?? 0 }));
}

/** Rejects non-positive or oversized amounts, empty participant lists and duplicate people. */
function assertValidInput(amountMinor: number, participants: ParticipantInput[]): void {
  if (!isSafeInt(amountMinor) || amountMinor <= 0) {
    throw new DomainError("INVALID_AMOUNT", "The amount must be greater than zero.");
  }
  if (amountMinor > MAX_AMOUNT_MINOR) {
    throw new DomainError("INVALID_AMOUNT", "That amount is too large.");
  }
  if (!Array.isArray(participants) || participants.length === 0) {
    throw new DomainError("INVALID_PARTICIPANTS", "Choose at least one person to split this expense with.");
  }
  const seen = new Set<string>();
  for (const p of participants) {
    if (typeof p.userId !== "string" || p.userId.length === 0) {
      throw new DomainError("INVALID_PARTICIPANTS", "Every person in the split needs a valid id.");
    }
    if (seen.has(p.userId)) {
      throw new DomainError("INVALID_PARTICIPANTS", "The same person is listed twice in the split.", {
        userId: p.userId,
      });
    }
    seen.add(p.userId);
  }
}

/**
 * Computes stored splits for an expense. The returned splits are in the same
 * order as `participants`, and their amounts always sum exactly to
 * `amountMinor`. Throws DomainError with a user-facing message on bad input.
 */
export function computeSplits(input: ComputeSplitsInput): SplitDTO[] {
  const { amountMinor, splitType, participants, currency } = input;
  assertValidInput(amountMinor, participants);

  switch (splitType) {
    case "equal":
      return splitEqual(amountMinor, participants);
    case "exact":
      return splitExact(amountMinor, participants, currency);
    case "percent":
      return splitPercent(amountMinor, participants);
    case "shares":
      return splitShares(amountMinor, participants);
    default: {
      const never: never = splitType;
      throw new DomainError("INVALID_SPLIT", `Unknown split type "${String(never)}".`);
    }
  }
}
