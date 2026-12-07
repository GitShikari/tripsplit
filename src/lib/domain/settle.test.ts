import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { TransferDTO } from "@/lib/contracts";
import { DomainError, EXACT_SETTLEMENT_LIMIT, simplifyDebts } from "./index";

type Net = { userId: string; netMinor: number };

// `+ 0` turns a generated -0 into 0 so Object.is-based assertions behave.
const mk = (values: number[]): Net[] =>
  values.map((netMinor, i) => ({ userId: `u${String(i).padStart(2, "0")}`, netMinor: netMinor + 0 }));

function apply(nets: Net[], plan: TransferDTO[]): Map<string, number> {
  const m = new Map(nets.map((n) => [n.userId, n.netMinor]));
  for (const t of plan) {
    m.set(t.fromUserId, (m.get(t.fromUserId) ?? Number.NaN) + t.amountMinor);
    m.set(t.toUserId, (m.get(t.toUserId) ?? Number.NaN) - t.amountMinor);
  }
  return m;
}

function expectValidPlan(nets: Net[], plan: TransferDTO[]) {
  apply(nets, plan).forEach((v) => expect(v).toBe(0));
  const pairs = new Set<string>();
  for (const t of plan) {
    expect(Number.isSafeInteger(t.amountMinor)).toBe(true);
    expect(t.amountMinor).toBeGreaterThan(0);
    expect(t.fromUserId).not.toBe(t.toUserId);
    const key = `${t.fromUserId}->${t.toUserId}`;
    expect(pairs.has(key)).toBe(false);
    pairs.add(key);
  }
  // Only debtors pay and only creditors receive.
  const sign = new Map(nets.map((n) => [n.userId, Math.sign(n.netMinor)]));
  for (const t of plan) {
    expect(sign.get(t.fromUserId)).toBe(-1);
    expect(sign.get(t.toUserId)).toBe(1);
  }
  // Sorted by from, then to.
  const sorted = [...plan].sort((a, b) =>
    a.fromUserId < b.fromUserId ? -1 : a.fromUserId > b.fromUserId ? 1 : a.toUserId < b.toUserId ? -1 : a.toUserId > b.toUserId ? 1 : 0,
  );
  expect(plan).toEqual(sorted);
}

/**
 * Independent brute force: the classic backtracking search for the minimum
 * number of transfers (settle the first open balance against every
 * opposite-sign balance, recurse). Exponential, fine for ≤ 8 people.
 */
function bruteForceMinTransfers(values: number[]): number {
  const debt = values.filter((v) => v !== 0);
  const dfs = (start: number): number => {
    while (start < debt.length && debt[start] === 0) start++;
    if (start === debt.length) return 0;
    let best = Number.POSITIVE_INFINITY;
    const cur = debt[start] ?? 0;
    for (let i = start + 1; i < debt.length; i++) {
      const di = debt[i] ?? 0;
      if (di * cur < 0) {
        debt[i] = di + cur;
        best = Math.min(best, 1 + dfs(start + 1));
        debt[i] = di;
      }
    }
    return best;
  };
  return dfs(0);
}

/** n − 1 integers in a small range plus a balancing last value: lots of zero-sum subsets. */
const netsArb = (maxLen: number, range: number) =>
  fc.array(fc.integer({ min: -range, max: range }), { minLength: 1, maxLength: maxLen - 1 }).map((xs) => {
    const s = xs.reduce((a, b) => a + b, 0);
    return mk([...xs, -s]);
  });

describe("simplifyDebts — examples", () => {
  it("empty and all-zero inputs need no transfers", () => {
    expect(simplifyDebts([])).toEqual([]);
    expect(simplifyDebts(mk([0, 0, 0]))).toEqual([]);
  });

  it("one debtor, one creditor", () => {
    expect(simplifyDebts([
      { userId: "a", netMinor: 500 },
      { userId: "b", netMinor: -500 },
    ])).toEqual([{ fromUserId: "b", toUserId: "a", amountMinor: 500 }]);
  });

  it("one creditor, many debtors", () => {
    const nets = [
      { userId: "aman", netMinor: 490000 },
      { userId: "riya", netMinor: -170000 },
      { userId: "karan", netMinor: -290000 },
      { userId: "neha", netMinor: -30000 },
    ];
    expect(simplifyDebts(nets)).toEqual([
      { fromUserId: "karan", toUserId: "aman", amountMinor: 290000 },
      { fromUserId: "neha", toUserId: "aman", amountMinor: 30000 },
      { fromUserId: "riya", toUserId: "aman", amountMinor: 170000 },
    ]);
  });

  it("finds disjoint zero-sum groups that a naive greedy would miss", () => {
    // {+3,+3,−6} and {+4,−2,−2} → 2 + 2 = 4 transfers.
    const nets = [
      { userId: "a", netMinor: 4 },
      { userId: "b", netMinor: 3 },
      { userId: "c", netMinor: 3 },
      { userId: "d", netMinor: -6 },
      { userId: "e", netMinor: -2 },
      { userId: "f", netMinor: -2 },
    ];
    const plan = simplifyDebts(nets);
    expect(plan).toHaveLength(4);
    expectValidPlan(nets, plan);
    expect(plan).toEqual([
      { fromUserId: "d", toUserId: "b", amountMinor: 3 },
      { fromUserId: "d", toUserId: "c", amountMinor: 3 },
      { fromUserId: "e", toUserId: "a", amountMinor: 2 },
      { fromUserId: "f", toUserId: "a", amountMinor: 2 },
    ]);
  });

  it("pairs exact opposites into single transfers", () => {
    const nets = mk([700, -700, 300, -300, 150, -150]);
    const plan = simplifyDebts(nets);
    expect(plan).toHaveLength(3);
    expectValidPlan(nets, plan);
  });

  it("output does not depend on input order", () => {
    const nets = mk([4, 3, 3, -6, -2, -2, 9, -9]);
    const a = simplifyDebts(nets);
    expect(simplifyDebts([...nets].reverse())).toEqual(a);
    expect(simplifyDebts([...nets.slice(3), ...nets.slice(0, 3)])).toEqual(a);
  });

  it("ignores zero balances", () => {
    const plan = simplifyDebts([
      { userId: "a", netMinor: 0 },
      { userId: "b", netMinor: 10 },
      { userId: "c", netMinor: -10 },
    ]);
    expect(plan).toEqual([{ fromUserId: "c", toUserId: "b", amountMinor: 10 }]);
  });

  it("throws when balances don't sum to zero", () => {
    expect(() => simplifyDebts(mk([5, -4]))).toThrow(DomainError);
    try {
      simplifyDebts(mk([5, -4]));
    } catch (e) {
      expect((e as DomainError).code).toBe("UNBALANCED");
    }
  });

  it("throws on non-integer balances and duplicate users", () => {
    expect(() => simplifyDebts(mk([0.5, -0.5]))).toThrow(DomainError);
    expect(() =>
      simplifyDebts([
        { userId: "a", netMinor: 5 },
        { userId: "a", netMinor: -5 },
      ]),
    ).toThrow(DomainError);
  });

  it("handles very large balances", () => {
    const nets = mk([99_999_999_999, -33_333_333_333, -33_333_333_333, -33_333_333_333]);
    const plan = simplifyDebts(nets);
    expect(plan).toHaveLength(3);
    expectValidPlan(nets, plan);
  });

  it("12 non-zero balances with no zero-sum subset need 11 transfers, computed fast", () => {
    // Powers of two can't form a zero-sum subset with a single balancing value except all together.
    const xs = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];
    const nets = mk([...xs, -xs.reduce((a, b) => a + b, 0)]);
    const t0 = performance.now();
    const plan = simplifyDebts(nets);
    const ms = performance.now() - t0;
    expect(plan).toHaveLength(11);
    expectValidPlan(nets, plan);
    expect(ms).toBeLessThan(100);
  });

  it("12 balances forming 6 opposite pairs need 6 transfers", () => {
    const nets = mk([10, -10, 20, -20, 30, -30, 40, -40, 50, -50, 60, -60]);
    expect(simplifyDebts(nets)).toHaveLength(6);
  });

  it(`stays under 100 ms for random ${EXACT_SETTLEMENT_LIMIT}-person inputs`, () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -1_000_000, max: 1_000_000 }).filter((x) => x !== 0), {
          minLength: EXACT_SETTLEMENT_LIMIT - 1,
          maxLength: EXACT_SETTLEMENT_LIMIT - 1,
        }),
        (xs) => {
          const s = xs.reduce((a, b) => a + b, 0);
          fc.pre(s !== 0);
          const nets = mk([...xs, -s]);
          const t0 = performance.now();
          const plan = simplifyDebts(nets);
          expect(performance.now() - t0).toBeLessThan(100);
          expectValidPlan(nets, plan);
        },
      ),
      { numRuns: 50 },
    );
  });
});

describe("simplifyDebts — properties", () => {
  it("applying the plan zeroes every balance, plan ≤ (non-zero − 1), valid shape", () => {
    fc.assert(
      fc.property(fc.oneof(netsArb(12, 8), netsArb(12, 1_000_000), netsArb(40, 50), netsArb(40, 1_000_000)), (nets) => {
        const plan = simplifyDebts(nets);
        expectValidPlan(nets, plan);
        const nonZero = nets.filter((n) => n.netMinor !== 0).length;
        expect(plan.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
      }),
      { numRuns: 1500 },
    );
  });

  it("matches a brute-force optimum for ≤ 7 people", () => {
    fc.assert(
      fc.property(fc.oneof(netsArb(7, 5), netsArb(7, 20), netsArb(7, 1000)), (nets) => {
        const plan = simplifyDebts(nets);
        expect(plan.length).toBe(bruteForceMinTransfers(nets.map((n) => n.netMinor)));
        expectValidPlan(nets, plan);
      }),
      { numRuns: 1500 },
    );
  });

  it("is deterministic and independent of input order", () => {
    fc.assert(
      fc.property(
        fc.oneof(netsArb(12, 10), netsArb(30, 100)).chain((nets) =>
          fc.shuffledSubarray(nets, { minLength: nets.length, maxLength: nets.length }).map((shuffled) => ({ nets, shuffled })),
        ),
        ({ nets, shuffled }) => {
          expect(simplifyDebts(shuffled)).toEqual(simplifyDebts(nets));
        },
      ),
      { numRuns: 500 },
    );
  });

  it("greedy fallback (13+ non-zero balances) still settles everyone within n − 1 transfers", () => {
    const big = fc
      .array(fc.integer({ min: 1, max: 10_000_000 }).chain((v) => fc.constantFrom(v, -v)), { minLength: 13, maxLength: 80 })
      .map((xs) => {
        const s = xs.reduce((a, b) => a + b, 0);
        return mk(s === 0 ? xs : [...xs, -s]);
      });
    fc.assert(
      fc.property(big, (nets) => {
        const nonZero = nets.filter((n) => n.netMinor !== 0).length;
        fc.pre(nonZero > EXACT_SETTLEMENT_LIMIT);
        const t0 = performance.now();
        const plan = simplifyDebts(nets);
        expect(performance.now() - t0).toBeLessThan(100);
        expectValidPlan(nets, plan);
        expect(plan.length).toBeLessThanOrEqual(nonZero - 1);
      }),
      { numRuns: 500 },
    );
  });

  it("greedy fallback handles a 500-person trip", () => {
    const xs = Array.from({ length: 499 }, (_, i) => ((i * 7919) % 2001) - 1000 || 1);
    const nets = mk([...xs, -xs.reduce((a, b) => a + b, 0)]).map((n, i) => ({ ...n, userId: `p${i}` }));
    const plan = simplifyDebts(nets);
    expectValidPlan(nets, plan);
    expect(plan.length).toBeLessThanOrEqual(nets.filter((n) => n.netMinor !== 0).length - 1);
  });
});
