import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { Category, ExpenseDTO, PaymentDTO, SplitType } from "@/lib/contracts";
import {
  DomainError,
  addDays,
  buildSummary,
  computeSplits,
  countRawDebts,
  daysBetween,
  defaultParticipantIds,
  eachDay,
  formatMinor,
  ineligibleParticipantIds,
  isValidDateStr,
  parseAmountToMinor,
  simplifyDebts,
} from "./index";

let seq = 0;
function expense(opts: {
  title?: string;
  amountMinor: number;
  paidBy: string;
  participants: string[] | { userId: string; value: number }[];
  date: string;
  category?: Category;
  isFixed?: boolean;
  splitType?: SplitType;
}): ExpenseDTO {
  seq += 1;
  const participants = opts.participants.map((p) => (typeof p === "string" ? { userId: p } : p));
  const splitType = opts.splitType ?? "equal";
  return {
    id: `e${seq}`,
    tripId: "t1",
    title: opts.title ?? `Expense ${seq}`,
    amountMinor: opts.amountMinor,
    category: opts.category ?? "other",
    date: opts.date,
    paidBy: opts.paidBy,
    splitType,
    splits: computeSplits({ amountMinor: opts.amountMinor, splitType, participants }),
    isFixed: opts.isFixed ?? false,
    notes: "",
    stopId: null,
    overrideUserIds: [],
    createdBy: opts.paidBy,
    version: 1,
    createdAt: "2025-01-01T00:00:00.000Z",
    updatedAt: "2025-01-01T00:00:00.000Z",
  };
}
function payment(fromUserId: string, toUserId: string, amountMinor: number, date = "2025-01-15"): PaymentDTO {
  seq += 1;
  return {
    id: `p${seq}`,
    tripId: "t1",
    fromUserId,
    toUserId,
    amountMinor,
    method: "upi",
    note: "",
    date,
    createdBy: fromUserId,
    createdAt: "2025-01-15T00:00:00.000Z",
    status: "confirmed",
    confirmedAt: "2025-01-15T00:00:00.000Z",
    confirmedBy: toUserId,
  };
}
const netsOf = (s: ReturnType<typeof buildSummary>) => Object.fromEntries(s.balances.map((b) => [b.userId, b.netMinor]));
const rupees = (s: string) => {
  const v = parseAmountToMinor(s, "INR");
  if (v === null) throw new Error(`bad amount ${s}`);
  return v;
};

// ───────────────────────── the problem statement's sample trip ─────────────────────────

describe("sample scenario: Aman, Riya, Karan from day 1; Neha joins day 4", () => {
  const DAY1 = "2025-01-10";
  const DAY2 = "2025-01-11";
  const DAY4 = "2025-01-13";
  const members = [
    { userId: "aman", effectiveFrom: DAY1, effectiveTo: null },
    { userId: "riya", effectiveFrom: DAY1, effectiveTo: null },
    { userId: "karan", effectiveFrom: DAY1, effectiveTo: null },
    { userId: "neha", effectiveFrom: DAY4, effectiveTo: null },
  ];
  const memberIds = members.map((m) => m.userId);

  const hotel = expense({
    title: "Hotel",
    amountMinor: rupees("9,000"),
    paidBy: "aman",
    participants: ["aman", "riya", "karan"], // explicit list for the fixed cost
    date: DAY1,
    category: "stay",
    isFixed: true,
  });
  const dinner = expense({
    title: "Dinner",
    amountMinor: rupees("2,400"),
    paidBy: "riya",
    participants: defaultParticipantIds(members, DAY2),
    date: DAY2,
    category: "food",
  });
  const scooter = expense({
    title: "Scooter rental",
    amountMinor: rupees("1,200"),
    paidBy: "karan",
    participants: defaultParticipantIds(members, DAY4),
    date: DAY4,
    category: "transport",
  });
  const expenses = [hotel, dinner, scooter];
  const summary = buildSummary({ currency: "INR", memberIds, expenses, payments: [] });

  it("default participants follow the join date", () => {
    expect(defaultParticipantIds(members, DAY2)).toEqual(["aman", "riya", "karan"]);
    expect(defaultParticipantIds(members, DAY4)).toEqual(["aman", "riya", "karan", "neha"]);
    expect(ineligibleParticipantIds(members, ["neha"], DAY2)).toEqual(["neha"]);
  });

  it("splits: ₹3,000 each for the hotel, ₹800 each for dinner, ₹300 each for the scooter", () => {
    expect(hotel.splits.map((s) => s.amountMinor)).toEqual([300000, 300000, 300000]);
    expect(dinner.splits.map((s) => s.amountMinor)).toEqual([80000, 80000, 80000]);
    expect(scooter.splits.map((s) => s.amountMinor)).toEqual([30000, 30000, 30000, 30000]);
  });

  it("balances are exact", () => {
    expect(summary.balances).toEqual([
      { userId: "aman", paidMinor: 900000, shareMinor: 410000, settledSentMinor: 0, settledReceivedMinor: 0, netMinor: 490000 },
      { userId: "riya", paidMinor: 240000, shareMinor: 410000, settledSentMinor: 0, settledReceivedMinor: 0, netMinor: -170000 },
      { userId: "karan", paidMinor: 120000, shareMinor: 410000, settledSentMinor: 0, settledReceivedMinor: 0, netMinor: -290000 },
      { userId: "neha", paidMinor: 0, shareMinor: 30000, settledSentMinor: 0, settledReceivedMinor: 0, netMinor: -30000 },
    ]);
  });

  it("Neha owes only ₹300 (her scooter share) — nothing for the hotel or dinner before she joined", () => {
    const neha = summary.balances.find((b) => b.userId === "neha");
    expect(neha?.netMinor).toBe(-30000);
    expect(formatMinor(neha?.netMinor ?? 0, "INR")).toBe("−₹300.00");
    const nehaPays = summary.settlementPlan.filter((t) => t.fromUserId === "neha");
    expect(nehaPays).toEqual([{ fromUserId: "neha", toUserId: "aman", amountMinor: 30000 }]);
  });

  it("settlement plan: everyone pays Aman, 3 transfers", () => {
    expect(summary.settlementPlan).toEqual([
      { fromUserId: "karan", toUserId: "aman", amountMinor: 290000 },
      { fromUserId: "neha", toUserId: "aman", amountMinor: 30000 },
      { fromUserId: "riya", toUserId: "aman", amountMinor: 170000 },
    ]);
  });

  it("totals, fixed vs variable, categories", () => {
    expect(summary.currency).toBe("INR");
    expect(summary.totalMinor).toBe(1260000);
    expect(summary.expenseCount).toBe(3);
    expect(summary.fixedMinor).toBe(900000);
    expect(summary.variableMinor).toBe(360000);
    expect(summary.byCategory).toEqual([
      { category: "stay", amountMinor: 900000, count: 1 },
      { category: "food", amountMinor: 240000, count: 1 },
      { category: "transport", amountMinor: 120000, count: 1 },
    ]);
  });

  it("raw pairwise debts: 4 before simplification (Riya→Aman, Karan→Aman, Karan→Riya, Neha→Karan)", () => {
    expect(summary.rawDebtCount).toBe(4);
  });

  it("byDay fills the gap day with 0 and carries the cumulative total", () => {
    expect(summary.byDay).toEqual([
      { date: "2025-01-10", amountMinor: 900000, cumulativeMinor: 900000 },
      { date: "2025-01-11", amountMinor: 240000, cumulativeMinor: 1140000 },
      { date: "2025-01-12", amountMinor: 0, cumulativeMinor: 1140000 },
      { date: "2025-01-13", amountMinor: 120000, cumulativeMinor: 1260000 },
    ]);
  });

  it("shareByCategory: each person's consumption per category", () => {
    expect(summary.shareByCategory).toEqual([
      { userId: "aman", category: "stay", amountMinor: 300000 },
      { userId: "aman", category: "food", amountMinor: 80000 },
      { userId: "aman", category: "transport", amountMinor: 30000 },
      { userId: "riya", category: "stay", amountMinor: 300000 },
      { userId: "riya", category: "food", amountMinor: 80000 },
      { userId: "riya", category: "transport", amountMinor: 30000 },
      { userId: "karan", category: "stay", amountMinor: 300000 },
      { userId: "karan", category: "food", amountMinor: 80000 },
      { userId: "karan", category: "transport", amountMinor: 30000 },
      { userId: "neha", category: "transport", amountMinor: 30000 },
    ]);
  });

  it("recorded payments reduce the plan (and leave the raw debt count alone)", () => {
    const paid = buildSummary({
      currency: "INR",
      memberIds,
      expenses,
      payments: [payment("neha", "aman", 30000), payment("karan", "aman", 100000)],
    });
    expect(netsOf(paid)).toEqual({ aman: 360000, riya: -170000, karan: -190000, neha: 0 });
    expect(paid.settlementPlan).toEqual([
      { fromUserId: "karan", toUserId: "aman", amountMinor: 190000 },
      { fromUserId: "riya", toUserId: "aman", amountMinor: 170000 },
    ]);
    expect(paid.rawDebtCount).toBe(4);
    expect(paid.totalMinor).toBe(1260000);

    const allPaid = buildSummary({
      currency: "INR",
      memberIds,
      expenses,
      payments: [...summary.settlementPlan.map((t) => payment(t.fromUserId, t.toUserId, t.amountMinor))],
    });
    expect(allPaid.settlementPlan).toEqual([]);
    expect(allPaid.balances.every((b) => b.netMinor === 0)).toBe(true);
  });
});

// ───────────────────────── problem-statement edge cases ─────────────────────────

describe("edge cases end to end", () => {
  it("someone leaves early: not charged for expenses after their last day", () => {
    const members = [
      { userId: "a", effectiveFrom: "2025-03-01", effectiveTo: null },
      { userId: "b", effectiveFrom: "2025-03-01", effectiveTo: "2025-03-02" },
      { userId: "c", effectiveFrom: "2025-03-01", effectiveTo: null },
    ];
    const e1 = expense({ amountMinor: 3000, paidBy: "b", participants: defaultParticipantIds(members, "2025-03-02"), date: "2025-03-02" });
    const e2 = expense({ amountMinor: 1000, paidBy: "a", participants: defaultParticipantIds(members, "2025-03-03"), date: "2025-03-03" });
    expect(e2.splits.map((s) => s.userId)).toEqual(["a", "c"]);
    const s = buildSummary({ currency: "INR", memberIds: ["a", "b", "c"], expenses: [e1, e2], payments: [] });
    expect(netsOf(s)).toEqual({ a: -500, b: 2000, c: -1500 });
    expect(s.settlementPlan).toEqual([
      { fromUserId: "a", toUserId: "b", amountMinor: 500 },
      { fromUserId: "c", toUserId: "b", amountMinor: 1500 },
    ]);
  });

  it("split among only some people", () => {
    const e = expense({ amountMinor: 50000, paidBy: "a", participants: ["b", "c"], date: "2025-03-01", category: "activities" });
    const s = buildSummary({ currency: "INR", memberIds: ["a", "b", "c", "d"], expenses: [e], payments: [] });
    expect(netsOf(s)).toEqual({ a: 50000, b: -25000, c: -25000, d: 0 });
    expect(s.rawDebtCount).toBe(2);
    expect(s.shareByCategory.some((x) => x.userId === "d")).toBe(false);
  });

  it("payer part of the split vs payer not part of the split", () => {
    const inSplit = expense({ amountMinor: 900, paidBy: "a", participants: ["a", "b", "c"], date: "2025-03-01" });
    const outSplit = expense({ amountMinor: 900, paidBy: "a", participants: ["b", "c"], date: "2025-03-01" });
    expect(netsOf(buildSummary({ currency: "INR", memberIds: ["a", "b", "c"], expenses: [inSplit], payments: [] }))).toEqual({
      a: 600,
      b: -300,
      c: -300,
    });
    expect(netsOf(buildSummary({ currency: "INR", memberIds: ["a", "b", "c"], expenses: [outSplit], payments: [] }))).toEqual({
      a: 900,
      b: -450,
      c: -450,
    });
  });

  it("₹100 / 3 and 1 paisa / 3 still balance to the paisa", () => {
    const e1 = expense({ amountMinor: 10000, paidBy: "a", participants: ["a", "b", "c"], date: "2025-03-01" });
    const e2 = expense({ amountMinor: 1, paidBy: "b", participants: ["a", "b", "c"], date: "2025-03-01" });
    const s = buildSummary({ currency: "INR", memberIds: ["a", "b", "c"], expenses: [e1, e2], payments: [] });
    // e1: a 3334, b 3333, c 3333. e2: a 1, b 0, c 0.
    expect(netsOf(s)).toEqual({ a: 10000 - 3334 - 1, b: -3333 + 1, c: -3333 });
    expect(s.balances.reduce((t, b) => t + b.netMinor, 0)).toBe(0);
  });

  it("circular debts A→B→C→A simplify to nothing", () => {
    const es = [
      expense({ amountMinor: 50000, paidBy: "a", participants: ["b"], date: "2025-03-01" }),
      expense({ amountMinor: 50000, paidBy: "b", participants: ["c"], date: "2025-03-02" }),
      expense({ amountMinor: 50000, paidBy: "c", participants: ["a"], date: "2025-03-03" }),
    ];
    const s = buildSummary({ currency: "INR", memberIds: ["a", "b", "c"], expenses: es, payments: [] });
    expect(s.rawDebtCount).toBe(3);
    expect(s.settlementPlan).toEqual([]);
    expect(s.balances.every((b) => b.netMinor === 0)).toBe(true);
  });

  it("uneven circle leaves only the difference", () => {
    const es = [
      expense({ amountMinor: 500, paidBy: "a", participants: ["b"], date: "2025-03-01" }),
      expense({ amountMinor: 300, paidBy: "b", participants: ["c"], date: "2025-03-01" }),
      expense({ amountMinor: 300, paidBy: "c", participants: ["a"], date: "2025-03-01" }),
    ];
    const s = buildSummary({ currency: "INR", memberIds: ["a", "b", "c"], expenses: es, payments: [] });
    expect(s.settlementPlan).toEqual([{ fromUserId: "b", toUserId: "a", amountMinor: 200 }]);
  });

  it("debts between the same two people net out pairwise in the raw count", () => {
    const es = [
      expense({ amountMinor: 1000, paidBy: "a", participants: ["b"], date: "2025-03-01" }),
      expense({ amountMinor: 1000, paidBy: "b", participants: ["a"], date: "2025-03-01" }),
      expense({ amountMinor: 700, paidBy: "a", participants: ["c"], date: "2025-03-01" }),
      expense({ amountMinor: 200, paidBy: "c", participants: ["a"], date: "2025-03-01" }),
    ];
    expect(countRawDebts(es)).toBe(1);
  });

  it("fixed cost dated before the trip starts shows up in byDay", () => {
    const es = [
      expense({ amountMinor: 1000, paidBy: "a", participants: ["a", "b"], date: "2024-12-30", isFixed: true, category: "stay" }),
      expense({ amountMinor: 500, paidBy: "b", participants: ["a", "b"], date: "2025-01-02", category: "food" }),
    ];
    const s = buildSummary({ currency: "INR", memberIds: ["a", "b"], expenses: es, payments: [] });
    expect(s.byDay.map((d) => d.date)).toEqual(["2024-12-30", "2024-12-31", "2025-01-01", "2025-01-02"]);
    expect(s.byDay.map((d) => d.cumulativeMinor)).toEqual([1000, 1000, 1000, 1500]);
    expect(s.fixedMinor).toBe(1000);
    expect(s.variableMinor).toBe(500);
  });

  it("mixed split types in one trip", () => {
    const es = [
      expense({ amountMinor: 10000, paidBy: "a", splitType: "percent", participants: [{ userId: "a", value: 50 }, { userId: "b", value: 30 }, { userId: "c", value: 20 }], date: "2025-03-01" }),
      expense({ amountMinor: 999, paidBy: "b", splitType: "shares", participants: [{ userId: "a", value: 1 }, { userId: "c", value: 2 }], date: "2025-03-01" }),
      expense({ amountMinor: 700, paidBy: "c", splitType: "exact", participants: [{ userId: "a", value: 700 }, { userId: "b", value: 0 }], date: "2025-03-01" }),
    ];
    const s = buildSummary({ currency: "INR", memberIds: ["a", "b", "c"], expenses: es, payments: [] });
    // a: +10000 −5000 −333 −700 = 3967; b: +999 −3000 −0 = −2001; c: +700 −2000 −666 = −1966
    expect(netsOf(s)).toEqual({ a: 3967, b: -2001, c: -1966 });
  });

  it("empty trip", () => {
    const s = buildSummary({ currency: "JPY", memberIds: ["a", "b"], expenses: [], payments: [] });
    expect(s).toEqual({
      currency: "JPY",
      totalMinor: 0,
      expenseCount: 0,
      fixedMinor: 0,
      variableMinor: 0,
      balances: [
        { userId: "a", paidMinor: 0, shareMinor: 0, settledSentMinor: 0, settledReceivedMinor: 0, netMinor: 0 },
        { userId: "b", paidMinor: 0, shareMinor: 0, settledSentMinor: 0, settledReceivedMinor: 0, netMinor: 0 },
      ],
      settlementPlan: [],
      rawDebtCount: 0,
      byCategory: [],
      byDay: [],
      shareByCategory: [],
    });
  });

  it("payments with no expenses still produce a plan back", () => {
    const s = buildSummary({ currency: "INR", memberIds: ["a", "b"], expenses: [], payments: [payment("a", "b", 500)] });
    expect(netsOf(s)).toEqual({ a: 500, b: -500 });
    expect(s.settlementPlan).toEqual([{ fromUserId: "b", toUserId: "a", amountMinor: 500 }]);
    expect(s.byDay).toEqual([]);
  });

  it("byCategory sorts by amount desc, ties in canonical category order", () => {
    const es = [
      expense({ amountMinor: 100, paidBy: "a", participants: ["a"], date: "2025-03-01", category: "shopping" }),
      expense({ amountMinor: 100, paidBy: "a", participants: ["a"], date: "2025-03-01", category: "food" }),
      expense({ amountMinor: 50, paidBy: "a", participants: ["a"], date: "2025-03-01", category: "food" }),
      expense({ amountMinor: 300, paidBy: "a", participants: ["a"], date: "2025-03-01", category: "other" }),
      expense({ amountMinor: 100, paidBy: "a", participants: ["a"], date: "2025-03-01", category: "stay" }),
    ];
    const s = buildSummary({ currency: "INR", memberIds: ["a"], expenses: es, payments: [] });
    expect(s.byCategory).toEqual([
      { category: "other", amountMinor: 300, count: 1 },
      { category: "food", amountMinor: 150, count: 2 },
      { category: "stay", amountMinor: 100, count: 1 },
      { category: "shopping", amountMinor: 100, count: 1 },
    ]);
  });

  it("throws a DomainError on a malformed expense date", () => {
    const e = expense({ amountMinor: 100, paidBy: "a", participants: ["a"], date: "2025-02-30" });
    expect(() => buildSummary({ currency: "INR", memberIds: ["a"], expenses: [e], payments: [] })).toThrow(DomainError);
  });
});

// ───────────────────────── properties ─────────────────────────

describe("buildSummary — properties", () => {
  const ids = ["a", "b", "c", "d", "e"];
  const id = fc.constantFrom(...ids);
  const day = fc.integer({ min: 0, max: 40 }).map((n) => addDays("2025-02-20", n));
  const exp = fc
    .record({
      amountMinor: fc.integer({ min: 1, max: 5_000_000 }),
      paidBy: id,
      participants: fc.uniqueArray(id, { minLength: 1, maxLength: ids.length }),
      date: day,
      category: fc.constantFrom<Category>("stay", "food", "transport", "activities", "shopping", "other"),
      isFixed: fc.boolean(),
    })
    .map((o) => expense(o));
  const pay = fc
    .record({ from: id, to: id, amount: fc.integer({ min: 1, max: 1_000_000 }) })
    .filter((p) => p.from !== p.to)
    .map((p) => payment(p.from, p.to, p.amount));

  it("is internally consistent", () => {
    fc.assert(
      fc.property(fc.array(exp, { maxLength: 25 }), fc.array(pay, { maxLength: 6 }), (expenses, payments) => {
        const s = buildSummary({ currency: "INR", memberIds: ids, expenses, payments });
        const total = expenses.reduce((t, e) => t + e.amountMinor, 0);
        expect(s.totalMinor).toBe(total);
        expect(s.fixedMinor + s.variableMinor).toBe(total);
        expect(s.balances.reduce((t, b) => t + b.netMinor, 0)).toBe(0);
        expect(s.byCategory.reduce((t, c) => t + c.amountMinor, 0)).toBe(total);
        expect(s.byCategory.reduce((t, c) => t + c.count, 0)).toBe(expenses.length);
        expect(s.shareByCategory.reduce((t, c) => t + c.amountMinor, 0)).toBe(total);
        for (let i = 1; i < s.byCategory.length; i++) {
          expect((s.byCategory[i - 1]?.amountMinor ?? 0) >= (s.byCategory[i]?.amountMinor ?? 0)).toBe(true);
        }
        // byDay: contiguous, ascending, cumulative ends at total
        if (expenses.length === 0) expect(s.byDay).toEqual([]);
        else {
          const dates = expenses.map((e) => e.date).sort();
          expect(s.byDay[0]?.date).toBe(dates[0]);
          expect(s.byDay[s.byDay.length - 1]?.date).toBe(dates[dates.length - 1]);
          expect(s.byDay.length).toBe(daysBetween(dates[0] ?? "", dates[dates.length - 1] ?? "") + 1);
          for (let i = 1; i < s.byDay.length; i++) {
            expect(s.byDay[i]?.date).toBe(addDays(s.byDay[i - 1]?.date ?? "", 1));
          }
          expect(s.byDay[s.byDay.length - 1]?.cumulativeMinor).toBe(total);
          expect(s.byDay.reduce((t, d) => t + d.amountMinor, 0)).toBe(total);
        }
        // Settling the plan zeroes every balance.
        const after = buildSummary({
          currency: "INR",
          memberIds: ids,
          expenses,
          payments: [...payments, ...s.settlementPlan.map((t) => payment(t.fromUserId, t.toUserId, t.amountMinor))],
        });
        expect(after.balances.every((b) => b.netMinor === 0)).toBe(true);
        expect(after.settlementPlan).toEqual([]);
        // The plan is never longer than the raw debt graph would be after netting.
        const nonZero = s.balances.filter((b) => b.netMinor !== 0).length;
        expect(s.settlementPlan.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
        expect(s.settlementPlan).toEqual(
          simplifyDebts(s.balances.map((b) => ({ userId: b.userId, netMinor: b.netMinor }))),
        );
        if (payments.length === 0) expect(s.settlementPlan.length).toBeLessThanOrEqual(s.rawDebtCount);
      }),
      { numRuns: 500 },
    );
  });
});

// ───────────────────────── dates ─────────────────────────

describe("date helpers (UTC, no timezone drift)", () => {
  it("addDays across month, year and leap-day boundaries", () => {
    expect(addDays("2025-01-31", 1)).toBe("2025-02-01");
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2025-02-28", 1)).toBe("2025-03-01");
    expect(addDays("2024-12-31", 1)).toBe("2025-01-01");
    expect(addDays("2025-03-30", 1)).toBe("2025-03-31"); // EU DST weekend
    expect(addDays("2025-11-02", 1)).toBe("2025-11-03"); // US DST end
    expect(addDays("2025-01-01", -1)).toBe("2024-12-31");
  });

  it("eachDay is inclusive and handles leap years", () => {
    expect(eachDay("2024-02-27", "2024-03-01")).toEqual(["2024-02-27", "2024-02-28", "2024-02-29", "2024-03-01"]);
    expect(eachDay("2025-05-05", "2025-05-05")).toEqual(["2025-05-05"]);
    expect(eachDay("2025-05-06", "2025-05-05")).toEqual([]);
    expect(eachDay("2025-01-01", "2025-12-31")).toHaveLength(365);
    expect(eachDay("2024-01-01", "2024-12-31")).toHaveLength(366);
  });

  it("validates real calendar dates", () => {
    expect(isValidDateStr("2024-02-29")).toBe(true);
    expect(isValidDateStr("2025-02-29")).toBe(false);
    expect(isValidDateStr("2025-13-01")).toBe(false);
    expect(isValidDateStr("2025-04-31")).toBe(false);
    expect(isValidDateStr("2025-4-1")).toBe(false);
    expect(isValidDateStr("garbage")).toBe(false);
    expect(() => addDays("nope", 1)).toThrow(DomainError);
  });

  it("addDays/daysBetween agree for random offsets", () => {
    fc.assert(
      fc.property(fc.integer({ min: -3000, max: 3000 }), (n) => {
        const d = addDays("2025-06-15", n);
        expect(isValidDateStr(d)).toBe(true);
        expect(daysBetween("2025-06-15", d)).toBe(n);
      }),
    );
  });
});
