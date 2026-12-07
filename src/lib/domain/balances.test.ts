import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { ExpenseDTO, PaymentDTO } from "@/lib/contracts";
import { DomainError, computeBalances, computeSplits } from "./index";

type Exp = Pick<ExpenseDTO, "amountMinor" | "paidBy" | "splits">;
type Pay = Pick<PaymentDTO, "fromUserId" | "toUserId" | "amountMinor">;

const equal = (amountMinor: number, paidBy: string, ids: string[]): Exp => ({
  amountMinor,
  paidBy,
  splits: computeSplits({ amountMinor, splitType: "equal", participants: ids.map((userId) => ({ userId })) }),
});
const nets = (rows: { userId: string; netMinor: number }[]) => Object.fromEntries(rows.map((r) => [r.userId, r.netMinor]));

describe("computeBalances", () => {
  it("payer part of the split: net = paid − own share", () => {
    const b = computeBalances({ memberIds: ["a", "b", "c"], expenses: [equal(30000, "a", ["a", "b", "c"])], payments: [] });
    expect(b).toEqual([
      { userId: "a", paidMinor: 30000, shareMinor: 10000, settledSentMinor: 0, settledReceivedMinor: 0, netMinor: 20000 },
      { userId: "b", paidMinor: 0, shareMinor: 10000, settledSentMinor: 0, settledReceivedMinor: 0, netMinor: -10000 },
      { userId: "c", paidMinor: 0, shareMinor: 10000, settledSentMinor: 0, settledReceivedMinor: 0, netMinor: -10000 },
    ]);
  });

  it("payer NOT part of the split: is owed the whole amount", () => {
    const b = computeBalances({ memberIds: ["a", "b", "c"], expenses: [equal(30000, "a", ["b", "c"])], payments: [] });
    expect(nets(b)).toEqual({ a: 30000, b: -15000, c: -15000 });
    expect(b[0]?.shareMinor).toBe(0);
  });

  it("split among only some people leaves the others untouched", () => {
    const b = computeBalances({ memberIds: ["a", "b", "c", "d"], expenses: [equal(1000, "b", ["b", "c"])], payments: [] });
    expect(nets(b)).toEqual({ a: 0, b: 500, c: -500, d: 0 });
  });

  it("recorded payments move balances toward zero", () => {
    const b = computeBalances({
      memberIds: ["a", "b"],
      expenses: [equal(1000, "a", ["a", "b"])],
      payments: [{ fromUserId: "b", toUserId: "a", amountMinor: 300 }],
    });
    expect(nets(b)).toEqual({ a: 200, b: -200 });
    expect(b[0]).toMatchObject({ settledReceivedMinor: 300, settledSentMinor: 0 });
    expect(b[1]).toMatchObject({ settledSentMinor: 300, settledReceivedMinor: 0 });
  });

  it("over-payment flips the sign", () => {
    const b = computeBalances({
      memberIds: ["a", "b"],
      expenses: [equal(1000, "a", ["a", "b"])],
      payments: [{ fromUserId: "b", toUserId: "a", amountMinor: 700 }],
    });
    expect(nets(b)).toEqual({ a: -200, b: 200 });
  });

  it("circular debts cancel to zero", () => {
    const b = computeBalances({
      memberIds: ["a", "b", "c"],
      expenses: [equal(500, "a", ["b"]), equal(500, "b", ["c"]), equal(500, "c", ["a"])],
      payments: [],
    });
    expect(nets(b)).toEqual({ a: 0, b: 0, c: 0 });
  });

  it("includes unlisted users defensively, after members, sorted by id", () => {
    const b = computeBalances({
      memberIds: ["m"],
      expenses: [equal(300, "z", ["m", "y", "x"])],
      payments: [{ fromUserId: "w", toUserId: "m", amountMinor: 10 }],
    });
    expect(b.map((r) => r.userId)).toEqual(["m", "w", "x", "y", "z"]);
    expect(b.reduce((s, r) => s + r.netMinor, 0)).toBe(0);
  });

  it("collapses duplicate member ids and keeps members with no activity", () => {
    const b = computeBalances({ memberIds: ["a", "b", "a"], expenses: [], payments: [] });
    expect(b.map((r) => r.userId)).toEqual(["a", "b"]);
    expect(b.every((r) => r.netMinor === 0)).toBe(true);
  });

  it("rejects an expense whose splits don't add up", () => {
    expect(() =>
      computeBalances({
        memberIds: ["a"],
        expenses: [{ amountMinor: 100, paidBy: "a", splits: [{ userId: "a", amountMinor: 99, value: null }] }],
        payments: [],
      }),
    ).toThrow(DomainError);
  });

  it("rejects non-integer amounts", () => {
    expect(() =>
      computeBalances({ memberIds: ["a", "b"], expenses: [], payments: [{ fromUserId: "a", toUserId: "b", amountMinor: 1.5 }] }),
    ).toThrow(DomainError);
  });

  it("property: nets sum to zero and match paid − share + sent − received", () => {
    const ids = ["u1", "u2", "u3", "u4", "u5", "u6"];
    const id = fc.constantFrom(...ids);
    const expense = fc
      .record({
        amountMinor: fc.integer({ min: 1, max: 10_000_000 }),
        paidBy: id,
        participants: fc.uniqueArray(id, { minLength: 1, maxLength: ids.length }),
      })
      .map(({ amountMinor, paidBy, participants }) => equal(amountMinor, paidBy, participants));
    const payment = fc
      .record({ fromUserId: id, toUserId: id, amountMinor: fc.integer({ min: 1, max: 10_000_000 }) })
      .filter((p) => p.fromUserId !== p.toUserId);
    fc.assert(
      fc.property(fc.array(expense, { maxLength: 30 }), fc.array(payment, { maxLength: 10 }), (expenses, payments: Pay[]) => {
        const b = computeBalances({ memberIds: ids.slice(0, 3), expenses, payments });
        expect(b.reduce((s, r) => s + r.netMinor, 0)).toBe(0);
        for (const r of b) {
          expect(r.netMinor).toBe(r.paidMinor - r.shareMinor + r.settledSentMinor - r.settledReceivedMinor);
        }
        const totalPaid = b.reduce((s, r) => s + r.paidMinor, 0);
        const totalShare = b.reduce((s, r) => s + r.shareMinor, 0);
        expect(totalPaid).toBe(expenses.reduce((s, e) => s + e.amountMinor, 0));
        expect(totalShare).toBe(totalPaid);
        expect(new Set(b.map((r) => r.userId)).size).toBe(b.length);
      }),
      { numRuns: 1000 },
    );
  });
});
