import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { ParticipantInput, SplitDTO, SplitType } from "@/lib/contracts";
import { DomainError, MAX_AMOUNT_MINOR, computeSplits, toHundredths } from "./index";

const p = (userId: string, value?: number): ParticipantInput => (value === undefined ? { userId } : { userId, value });
const amounts = (splits: SplitDTO[]) => Object.fromEntries(splits.map((s) => [s.userId, s.amountMinor]));
const sum = (splits: SplitDTO[]) => splits.reduce((a, s) => a + s.amountMinor, 0);

function expectDomainError(fn: () => unknown, code: string, message?: RegExp) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(DomainError);
    expect(e).toBeInstanceOf(Error);
    const de = e as DomainError;
    expect(de.code).toBe(code);
    expect(de.message.length).toBeGreaterThan(10);
    if (message) expect(de.message).toMatch(message);
    return;
  }
  throw new Error("expected a DomainError");
}

describe("computeSplits — equal", () => {
  it("₹100 among 3: smallest userId gets the extra paisa", () => {
    const s = computeSplits({ amountMinor: 10000, splitType: "equal", participants: [p("c"), p("a"), p("b")] });
    expect(amounts(s)).toEqual({ a: 3334, b: 3333, c: 3333 });
    expect(sum(s)).toBe(10000);
  });

  it("returns splits in input order with value null", () => {
    const s = computeSplits({ amountMinor: 10000, splitType: "equal", participants: [p("c"), p("a"), p("b")] });
    expect(s.map((x) => x.userId)).toEqual(["c", "a", "b"]);
    expect(s.every((x) => x.value === null)).toBe(true);
  });

  it("ignores any value passed for an equal split", () => {
    const s = computeSplits({ amountMinor: 900, splitType: "equal", participants: [p("a", 80), p("b", 5), p("c")] });
    expect(amounts(s)).toEqual({ a: 300, b: 300, c: 300 });
  });

  it("1 paisa among 3 → one person pays it, the others 0", () => {
    const s = computeSplits({ amountMinor: 1, splitType: "equal", participants: [p("z"), p("y"), p("x")] });
    expect(amounts(s)).toEqual({ x: 1, y: 0, z: 0 });
  });

  it("2 paise among 3", () => {
    const s = computeSplits({ amountMinor: 2, splitType: "equal", participants: [p("z"), p("y"), p("x")] });
    expect(amounts(s)).toEqual({ x: 1, y: 1, z: 0 });
  });

  it("₹10 among 7 (1000 / 7 = 142 r 6)", () => {
    const ids = ["g", "f", "e", "d", "c", "b", "a"];
    const s = computeSplits({ amountMinor: 1000, splitType: "equal", participants: ids.map((i) => p(i)) });
    expect(amounts(s)).toEqual({ a: 143, b: 143, c: 143, d: 143, e: 143, f: 143, g: 142 });
  });

  it("single participant takes everything", () => {
    expect(computeSplits({ amountMinor: 12345, splitType: "equal", participants: [p("solo")] })).toEqual([
      { userId: "solo", amountMinor: 12345, value: null },
    ]);
  });

  it("uses code-unit order, not locale order (uppercase sorts before lowercase)", () => {
    const s = computeSplits({ amountMinor: 1, splitType: "equal", participants: [p("a"), p("B")] });
    expect(amounts(s)).toEqual({ B: 1, a: 0 });
  });

  it("handles the maximum amount", () => {
    const s = computeSplits({ amountMinor: MAX_AMOUNT_MINOR, splitType: "equal", participants: [p("a"), p("b"), p("c")] });
    expect(sum(s)).toBe(MAX_AMOUNT_MINOR);
    expect(amounts(s)).toEqual({ a: 33333333334, b: 33333333333, c: 33333333333 });
  });
});

describe("computeSplits — exact", () => {
  it("stores the given amounts and echoes the raw values", () => {
    const s = computeSplits({
      amountMinor: 100000,
      splitType: "exact",
      participants: [p("a", 50000), p("b", 30000), p("c", 20000)],
    });
    expect(s).toEqual([
      { userId: "a", amountMinor: 50000, value: 50000 },
      { userId: "b", amountMinor: 30000, value: 30000 },
      { userId: "c", amountMinor: 20000, value: 20000 },
    ]);
  });

  it("allows zero for some participants", () => {
    const s = computeSplits({ amountMinor: 500, splitType: "exact", participants: [p("a", 500), p("b", 0)] });
    expect(amounts(s)).toEqual({ a: 500, b: 0 });
  });

  it("rejects totals that don't match, with a readable message", () => {
    expectDomainError(
      () =>
        computeSplits({
          amountMinor: 150000,
          splitType: "exact",
          participants: [p("a", 100000), p("b", 20000)],
          currency: "INR",
        }),
      "INVALID_SPLIT",
      /₹1,200\.00.*₹1,500\.00.*₹300\.00 is still unassigned/,
    );
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "exact", participants: [p("a", 80), p("b", 30)] }),
      "INVALID_SPLIT",
      /over the total/,
    );
  });

  it("rejects all-zero values", () => {
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "exact", participants: [p("a", 0), p("b", 0)] }),
      "INVALID_SPLIT",
      /above zero/,
    );
  });

  it("rejects fractional minor units, negatives, missing values and NaN", () => {
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "exact", participants: [p("a", 50.5), p("b", 49.5)] }),
      "INVALID_SPLIT",
    );
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "exact", participants: [p("a", 150), p("b", -50)] }),
      "INVALID_SPLIT",
    );
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "exact", participants: [p("a", 100), p("b")] }),
      "INVALID_SPLIT",
      /every person/,
    );
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "exact", participants: [p("a", Number.NaN)] }),
      "INVALID_SPLIT",
    );
  });
});

describe("computeSplits — percent", () => {
  it("33.33 / 33.33 / 33.34 of ₹100", () => {
    const s = computeSplits({
      amountMinor: 10000,
      splitType: "percent",
      participants: [p("a", 33.33), p("b", 33.33), p("c", 33.34)],
    });
    expect(amounts(s)).toEqual({ a: 3333, b: 3333, c: 3334 });
    expect(s.map((x) => x.value)).toEqual([33.33, 33.33, 33.34]);
  });

  it("largest remainder: 1001 paise at 50/50 → tie goes to smaller id", () => {
    const s = computeSplits({ amountMinor: 1001, splitType: "percent", participants: [p("b", 50), p("a", 50)] });
    expect(amounts(s)).toEqual({ a: 501, b: 500 });
  });

  it("largest remainder picks the biggest fractional part, not the first id", () => {
    // 100 × 10% = 10, 100 × 25.5% = 25.5, 100 × 64.5% = 64.5 → one unit left, tie between b and c (both .5) → b
    const s = computeSplits({
      amountMinor: 100,
      splitType: "percent",
      participants: [p("a", 10), p("b", 25.5), p("c", 64.5)],
    });
    expect(amounts(s)).toEqual({ a: 10, b: 26, c: 64 });
    // 7 × 70% = 4.9, 7 × 30% = 2.1 → a gets the leftover unit
    const t = computeSplits({ amountMinor: 7, splitType: "percent", participants: [p("z", 30), p("a", 70)] });
    expect(amounts(t)).toEqual({ a: 5, z: 2 });
  });

  it("100% to one person", () => {
    expect(amounts(computeSplits({ amountMinor: 999, splitType: "percent", participants: [p("a", 100)] }))).toEqual({
      a: 999,
    });
  });

  it("is exact with values that are inexact as binary floats", () => {
    const s = computeSplits({
      amountMinor: 1_000_000,
      splitType: "percent",
      participants: [p("a", 0.1), p("b", 0.2), p("c", 99.7)],
    });
    expect(amounts(s)).toEqual({ a: 1000, b: 2000, c: 997000 });
  });

  it("rejects totals other than exactly 100", () => {
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "percent", participants: [p("a", 33.33), p("b", 66.66)] }),
      "INVALID_SPLIT",
      /99\.99%/,
    );
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "percent", participants: [p("a", 60), p("b", 50)] }),
      "INVALID_SPLIT",
      /110%/,
    );
  });

  it("rejects more than 2 decimals, zero, and >100", () => {
    expectDomainError(
      () =>
        computeSplits({ amountMinor: 100, splitType: "percent", participants: [p("a", 33.333), p("b", 66.667)] }),
      "INVALID_SPLIT",
      /2 decimal/,
    );
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "percent", participants: [p("a", 100), p("b", 0)] }),
      "INVALID_SPLIT",
      /more than 0%/,
    );
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "percent", participants: [p("a", 150)] }),
      "INVALID_SPLIT",
    );
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "percent", participants: [p("a")] }),
      "INVALID_SPLIT",
      /percentage/,
    );
  });
});

describe("computeSplits — shares", () => {
  it("1 : 2 of ₹1", () => {
    const s = computeSplits({ amountMinor: 100, splitType: "shares", participants: [p("a", 1), p("b", 2)] });
    expect(amounts(s)).toEqual({ a: 33, b: 67 });
  });

  it("fractional weights 1.5 : 0.5", () => {
    const s = computeSplits({ amountMinor: 1001, splitType: "shares", participants: [p("a", 1.5), p("b", 0.5)] });
    // 750.75 / 250.25 → a gets the leftover unit
    expect(amounts(s)).toEqual({ a: 751, b: 250 });
    expect(s.map((x) => x.value)).toEqual([1.5, 0.5]);
  });

  it("equal weights behave exactly like an equal split", () => {
    const ids = ["q", "w", "e", "r", "t"];
    for (const amount of [1, 2, 3, 4, 99, 101, 12345]) {
      const sh = computeSplits({ amountMinor: amount, splitType: "shares", participants: ids.map((i) => p(i, 2)) });
      const eq = computeSplits({ amountMinor: amount, splitType: "equal", participants: ids.map((i) => p(i)) });
      expect(amounts(sh)).toEqual(amounts(eq));
    }
  });

  it("stays exact for huge amounts × huge weights (beyond 2^53 intermediate products)", () => {
    const s = computeSplits({
      amountMinor: MAX_AMOUNT_MINOR,
      splitType: "shares",
      participants: [p("a", 999999.99), p("b", 0.01), p("c", 333333.33)],
    });
    expect(sum(s)).toBe(MAX_AMOUNT_MINOR);
    // a: 1e11 × 99999999 / 133333333 = 74999999437.4999... (exact rational)
    expect(s[0]?.amountMinor).toBe(74999999437);
  });

  it("rejects zero, negative, >2 decimals, missing", () => {
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "shares", participants: [p("a", 1), p("b", 0)] }),
      "INVALID_SPLIT",
      /above 0/,
    );
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "shares", participants: [p("a", 1), p("b", -1)] }),
      "INVALID_SPLIT",
    );
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "shares", participants: [p("a", 1.001)] }),
      "INVALID_SPLIT",
      /2 decimal/,
    );
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "shares", participants: [p("a", 1), p("b")] }),
      "INVALID_SPLIT",
      /share/,
    );
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "shares", participants: [p("a", Number.POSITIVE_INFINITY)] }),
      "INVALID_SPLIT",
    );
  });
});

describe("computeSplits — common validation", () => {
  const types: SplitType[] = ["equal", "exact", "percent", "shares"];

  it.each(types)("%s: rejects an empty participant list", (splitType) => {
    expectDomainError(() => computeSplits({ amountMinor: 100, splitType, participants: [] }), "INVALID_PARTICIPANTS");
  });

  it.each(types)("%s: rejects duplicate userIds", (splitType) => {
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType, participants: [p("a", 50), p("a", 50)] }),
      "INVALID_PARTICIPANTS",
      /twice/,
    );
  });

  it.each(types)("%s: rejects blank userIds", (splitType) => {
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType, participants: [p("", 100)] }),
      "INVALID_PARTICIPANTS",
    );
  });

  it.each(types)("%s: rejects non-positive, fractional and oversized amounts", (splitType) => {
    for (const amountMinor of [0, -100, 10.5, Number.NaN, Number.POSITIVE_INFINITY, MAX_AMOUNT_MINOR + 1]) {
      expectDomainError(
        () => computeSplits({ amountMinor, splitType, participants: [p("a", 100)] }),
        "INVALID_AMOUNT",
      );
    }
  });

  it("rejects an unknown split type", () => {
    expectDomainError(
      () => computeSplits({ amountMinor: 100, splitType: "weird" as SplitType, participants: [p("a")] }),
      "INVALID_SPLIT",
    );
  });
});

describe("toHundredths", () => {
  it.each([
    [0, 0],
    [1, 100],
    [33.33, 3333],
    [0.1, 10],
    [0.29, 29],
    [99.99, 9999],
    [1.1, 110],
    [123456.78, 12345678],
  ])("%d → %d", (v, n) => expect(toHundredths(v)).toBe(n));
  it.each([0.001, 33.333, -1, Number.NaN, Number.POSITIVE_INFINITY, 1e-7, 1e21])("%d → null", (v) =>
    expect(toHundredths(v)).toBeNull(),
  );
});

// ─────────────────────────────── properties ───────────────────────────────

const idsArb = (max = 25) => fc.uniqueArray(fc.string({ minLength: 1, maxLength: 6 }), { minLength: 1, maxLength: max });
const amountArb = fc.oneof(
  fc.integer({ min: 1, max: 1000 }),
  fc.integer({ min: 1, max: 10_000_000 }),
  fc.integer({ min: 1, max: MAX_AMOUNT_MINOR }),
);

/** Basis points that are all ≥ 1 and sum to exactly 10000. */
const bpsArb = (n: number) =>
  fc
    .uniqueArray(fc.integer({ min: 1, max: 9999 }), { minLength: n - 1, maxLength: n - 1 })
    .map((cuts) => {
      const sorted = [...cuts].sort((a, b) => a - b);
      const points = [0, ...sorted, 10000];
      return points.slice(1).map((v, i) => v - (points[i] ?? 0));
    });

const percentCase = idsArb(20).chain((ids) =>
  fc.record({
    amountMinor: amountArb,
    participants: bpsArb(ids.length).map((bps) => ids.map((id, i) => p(id, (bps[i] ?? 0) / 100))),
  }),
);
const sharesCase = idsArb().chain((ids) =>
  fc.record({
    amountMinor: amountArb,
    participants: fc
      .array(fc.integer({ min: 1, max: 100_000 }), { minLength: ids.length, maxLength: ids.length })
      .map((ws) => ids.map((id, i) => p(id, (ws[i] ?? 1) / 100))),
  }),
);
const exactCase = idsArb().chain((ids) =>
  fc
    .array(fc.integer({ min: 0, max: 10_000_000 }), { minLength: ids.length, maxLength: ids.length })
    .filter((vs) => vs.some((v) => v > 0))
    .map((vs) => ({
      amountMinor: vs.reduce((a, b) => a + b, 0),
      participants: ids.map((id, i) => p(id, vs[i] ?? 0)),
    })),
);
const equalCase = idsArb().chain((ids) => fc.record({ amountMinor: amountArb, participants: fc.constant(ids.map((id) => p(id))) }));

const anyCase = fc.oneof(
  equalCase.map((c) => ({ ...c, splitType: "equal" as SplitType })),
  exactCase.map((c) => ({ ...c, splitType: "exact" as SplitType })),
  percentCase.map((c) => ({ ...c, splitType: "percent" as SplitType })),
  sharesCase.map((c) => ({ ...c, splitType: "shares" as SplitType })),
);

describe("computeSplits — properties", () => {
  it("splits always sum exactly to the amount, with non-negative integer shares (all types)", () => {
    fc.assert(
      fc.property(anyCase, (input) => {
        const s = computeSplits(input);
        expect(s).toHaveLength(input.participants.length);
        expect(sum(s)).toBe(input.amountMinor);
        for (const x of s) {
          expect(Number.isSafeInteger(x.amountMinor)).toBe(true);
          expect(x.amountMinor).toBeGreaterThanOrEqual(0);
        }
      }),
      { numRuns: 3000 },
    );
  });

  it("equal: no two shares differ by more than one unit", () => {
    fc.assert(
      fc.property(equalCase, (input) => {
        const s = computeSplits({ ...input, splitType: "equal" }).map((x) => x.amountMinor);
        expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1);
      }),
      { numRuns: 2000 },
    );
  });

  it("percent/shares: every share is the floor or ceiling of its exact proportional amount", () => {
    fc.assert(
      fc.property(fc.oneof(percentCase, sharesCase), (input) => {
        const s = computeSplits({ ...input, splitType: "shares" });
        const units = input.participants.map((q) => BigInt(Math.round((q.value ?? 0) * 100)));
        const total = units.reduce((a, b) => a + b, BigInt(0));
        s.forEach((x, i) => {
          const exactNum = BigInt(input.amountMinor) * (units[i] ?? BigInt(0));
          const floor = exactNum / total;
          const hasFraction = exactNum % total !== BigInt(0);
          const got = BigInt(x.amountMinor);
          expect(got === floor || (hasFraction && got === floor + BigInt(1))).toBe(true);
        });
      }),
      { numRuns: 2000 },
    );
  });

  it("percent and shares agree when the weights are the same numbers", () => {
    fc.assert(
      fc.property(percentCase, (input) => {
        expect(amounts(computeSplits({ ...input, splitType: "percent" }))).toEqual(
          amounts(computeSplits({ ...input, splitType: "shares" })),
        );
      }),
      { numRuns: 1000 },
    );
  });

  it("result is independent of participant input order (all types)", () => {
    fc.assert(
      fc.property(
        anyCase.chain((input) =>
          fc
            .shuffledSubarray(input.participants, {
              minLength: input.participants.length,
              maxLength: input.participants.length,
            })
            .map((shuffled) => ({ input, shuffled })),
        ),
        ({ input, shuffled }) => {
          const a = computeSplits(input);
          const b = computeSplits({ ...input, participants: shuffled });
          expect(amounts(b)).toEqual(amounts(a));
          expect(b.map((x) => x.userId)).toEqual(shuffled.map((x) => x.userId));
        },
      ),
      { numRuns: 2000 },
    );
  });

  it("exact: returns exactly the given values", () => {
    fc.assert(
      fc.property(exactCase, (input) => {
        const s = computeSplits({ ...input, splitType: "exact" });
        s.forEach((x, i) => {
          expect(x.amountMinor).toBe(input.participants[i]?.value);
          expect(x.value).toBe(input.participants[i]?.value);
        });
      }),
      { numRuns: 1000 },
    );
  });
});
