import { describe, expect, it } from "vitest";
import type { ExpenseDTO } from "@/lib/contracts";
import {
  clearEligible,
  computePreview,
  defaultExpenseDate,
  defaultSelection,
  evenPercentages,
  exactProgress,
  guessCategory,
  hundredthsToString,
  ineligibleReason,
  initialCreateState,
  initialEditState,
  latestExpenseFromConflict,
  percentTotalHundredths,
  selectAllEligible,
  selectedOverrides,
  selectionForDate,
  splitRestEqually,
  toggleParticipant,
  validateForm,
  type SelectionContext,
  type SplitValues,
} from "./expense-form-logic";

// Aman & Riya: whole trip. Karan leaves after 7 Jan. Neha joins 6 Jan.
const members = [
  { userId: "aman", effectiveFrom: "2026-01-01", effectiveTo: null },
  { userId: "riya", effectiveFrom: "2026-01-03", effectiveTo: null },
  { userId: "karan", effectiveFrom: "2026-01-03", effectiveTo: "2026-01-07" },
  { userId: "neha", effectiveFrom: "2026-01-06", effectiveTo: null },
];

const ctx = (date: string, over: Partial<SelectionContext> = {}): SelectionContext => ({
  members,
  date,
  isAdmin: false,
  keptOverrides: [],
  ...over,
});

const EMPTY: SplitValues = { exact: {}, percent: {}, shares: {} };

describe("participant selection — late joiners and early leavers", () => {
  it("defaults to the people eligible on the date", () => {
    expect(defaultSelection(ctx("2026-01-04")).selected).toEqual(["aman", "riya", "karan"]);
    expect(defaultSelection(ctx("2026-01-06")).selected).toEqual(["aman", "riya", "karan", "neha"]);
    expect(defaultSelection(ctx("2026-01-08")).selected).toEqual(["aman", "riya", "neha"]);
  });

  it("re-derives defaults on date change while untouched", () => {
    const s = defaultSelection(ctx("2026-01-04"));
    expect(selectionForDate(s, ctx("2026-01-08"))).toEqual({ selected: ["aman", "riya", "neha"], touched: false });
  });

  it("keeps manual choices on date change but drops newly ineligible people (non-admin)", () => {
    let s = defaultSelection(ctx("2026-01-06"));
    s = toggleParticipant(s, ctx("2026-01-06"), "riya"); // untick Riya
    expect(s).toEqual({ selected: ["aman", "karan", "neha"], touched: true });
    const moved = selectionForDate(s, ctx("2026-01-04"));
    // Neha wasn't there yet; Riya stays unticked; Neha isn't re-added later either.
    expect(moved).toEqual({ selected: ["aman", "karan"], touched: true });
    expect(selectionForDate(moved, ctx("2026-01-06")).selected).toEqual(["aman", "karan"]);
  });

  it("admins keep ineligible people on date change (explicit override)", () => {
    let s = defaultSelection(ctx("2026-01-06", { isAdmin: true }));
    s = toggleParticipant(s, ctx("2026-01-06", { isAdmin: true }), "aman");
    const moved = selectionForDate(s, ctx("2026-01-04", { isAdmin: true }));
    expect(moved.selected).toEqual(["riya", "karan", "neha"]);
    expect(selectedOverrides(moved, ctx("2026-01-04", { isAdmin: true }))).toEqual(["neha"]);
  });

  it("non-admins cannot tick someone outside their dates", () => {
    const s = defaultSelection(ctx("2026-01-04"));
    expect(toggleParticipant(s, ctx("2026-01-04"), "neha")).toBe(s);
  });

  it("admins can tick someone outside their dates", () => {
    const s = defaultSelection(ctx("2026-01-04"));
    const next = toggleParticipant(s, ctx("2026-01-04", { isAdmin: true }), "neha");
    expect(next.selected).toEqual(["aman", "riya", "karan", "neha"]);
  });

  it("existing overrides stay selectable for a non-admin editor", () => {
    const c = ctx("2026-01-04", { keptOverrides: ["neha"] });
    let s = { selected: ["aman", "neha"], touched: true };
    s = toggleParticipant(s, c, "neha");
    expect(s.selected).toEqual(["aman"]);
    s = toggleParticipant(s, c, "neha");
    expect(s.selected).toEqual(["aman", "neha"]);
    // and survive a date change
    expect(selectionForDate(s, ctx("2026-01-03", { keptOverrides: ["neha"] })).selected).toEqual(["aman", "neha"]);
  });

  it("anyone can untick an ineligible person", () => {
    const s = { selected: ["aman", "neha"], touched: true };
    expect(toggleParticipant(s, ctx("2026-01-04"), "neha").selected).toEqual(["aman"]);
  });

  it("select all / none only affect eligible members", () => {
    const c = ctx("2026-01-04", { isAdmin: true });
    const s = { selected: ["neha"], touched: true };
    expect(selectAllEligible(s, c).selected).toEqual(["aman", "riya", "karan", "neha"]);
    expect(clearEligible(selectAllEligible(s, c), c).selected).toEqual(["neha"]);
  });

  it("explains why someone is ineligible", () => {
    const fmt = (d: string) => d.slice(5);
    expect(ineligibleReason(members[3], "2026-01-04", fmt)).toBe("Joined 01-06");
    expect(ineligibleReason(members[2], "2026-01-08", fmt)).toBe("Left 01-07");
    expect(ineligibleReason(members[0], "2026-01-08", fmt)).toBeNull();
  });
});

describe("default date", () => {
  it("clamps today into the trip", () => {
    expect(defaultExpenseDate("2026-01-10", "2026-01-03", "2026-01-08")).toBe("2026-01-08");
    expect(defaultExpenseDate("2025-12-20", "2026-01-03", "2026-01-08")).toBe("2026-01-03");
    expect(defaultExpenseDate("2026-01-05", "2026-01-03", "2026-01-08")).toBe("2026-01-05");
  });

  it("initial create state uses defaults for date, payer and people", () => {
    const s = initialCreateState({
      members,
      meId: "riya",
      today: "2026-01-20",
      startDate: "2026-01-03",
      endDate: "2026-01-08",
    });
    expect(s.date).toBe("2026-01-08");
    expect(s.paidBy).toBe("riya");
    expect(s.splitType).toBe("equal");
    expect(s.selection).toEqual({ selected: ["aman", "riya", "neha"], touched: false });
  });
});

describe("preview and split helpers", () => {
  it("shows that equal rounding adds up (₹100 ÷ 3)", () => {
    const p = computePreview({
      amountMinor: 10_000,
      splitType: "equal",
      selected: ["aman", "riya", "karan"],
      values: EMPTY,
      currency: "INR",
    });
    expect(p.kind).toBe("ok");
    if (p.kind === "ok") {
      expect(p.splits.map((s) => s.amountMinor).sort()).toEqual([3333, 3333, 3334]);
    }
  });

  it("reports exact-split mismatch with the domain message", () => {
    const values = { ...EMPTY, exact: { aman: "50" } };
    const p = computePreview({ amountMinor: 10_000, splitType: "exact", selected: ["aman", "riya"], values, currency: "INR" });
    expect(p.kind).toBe("error");
    if (p.kind === "error") expect(p.message).toMatch(/still unassigned/);
    expect(exactProgress(10_000, ["aman", "riya"], values, "INR")).toEqual({ assignedMinor: 5000, remainingMinor: 5000 });
  });

  it("split the rest equally fills empty rows and balances", () => {
    const values = { ...EMPTY, exact: { aman: "40" } };
    const next = splitRestEqually(10_000, ["aman", "riya", "karan", "neha"], values, "INR");
    expect(next).not.toBeNull();
    if (!next) return;
    expect(next.exact.aman).toBe("40");
    expect(exactProgress(10_000, ["aman", "riya", "karan", "neha"], next, "INR").remainingMinor).toBe(0);
    expect(splitRestEqually(10_000, ["aman", "riya", "karan", "neha"], next, "INR")).toBeNull();
  });

  it("percent totals are exact and even fill sums to 100", () => {
    const filled = evenPercentages(["a", "b", "c"], EMPTY);
    expect(percentTotalHundredths(["a", "b", "c"], filled)).toBe(10_000);
    expect(filled.percent.a).toBe("33.34");
    expect(hundredthsToString(3330)).toBe("33.3");
    expect(hundredthsToString(10_000)).toBe("100");
    const p = computePreview({ amountMinor: 999, splitType: "percent", selected: ["a", "b", "c"], values: filled, currency: "INR" });
    expect(p.kind).toBe("ok");
  });

  it("shares default to 1 each", () => {
    const p = computePreview({ amountMinor: 900, splitType: "shares", selected: ["a", "b"], values: { ...EMPTY, shares: { a: "2" } }, currency: "INR" });
    expect(p.kind === "ok" && p.splits.map((s) => s.amountMinor)).toEqual([600, 300]);
  });
});

describe("validateForm", () => {
  const base = initialCreateState({ members, meId: "aman", today: "2026-01-04", startDate: "2026-01-03", endDate: "2026-01-08" });

  it("builds an ExpenseInput from defaults with a guessed category", () => {
    const r = validateForm({ ...base, amount: "1,200.50", title: "Dinner at Chokhi Dhani" }, "INR");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.body).toMatchObject({
        amountMinor: 120_050,
        category: "food",
        date: "2026-01-04",
        paidBy: "aman",
        splitType: "equal",
        participants: [{ userId: "aman" }, { userId: "riya" }, { userId: "karan" }],
      });
    }
  });

  it("sends exact values in minor units", () => {
    const r = validateForm(
      {
        ...base,
        amount: "100",
        title: "Cab",
        splitType: "exact",
        selection: { selected: ["aman", "riya"], touched: true },
        values: { ...EMPTY, exact: { aman: "60.50", riya: "39.50" } },
      },
      "INR",
    );
    expect(r.ok && r.body.participants).toEqual([
      { userId: "aman", value: 6050 },
      { userId: "riya", value: 3950 },
    ]);
  });

  it("flags missing amount/title and unbalanced splits", () => {
    const r = validateForm(base, "INR");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.amount).toBeTruthy();
      expect(r.errors.title).toBeTruthy();
    }
  });

  it("round-trips an existing expense into the form", () => {
    const expense: ExpenseDTO = {
      id: "e1",
      tripId: "t1",
      title: "Haveli",
      amountMinor: 1_200_000,
      category: "stay",
      date: "2026-01-03",
      paidBy: "aman",
      splitType: "exact",
      splits: [
        { userId: "aman", amountMinor: 600_000, value: 600_000 },
        { userId: "riya", amountMinor: 600_000, value: 600_000 },
      ],
      isFixed: true,
      notes: "",
      stopId: null,
      overrideUserIds: [],
      createdBy: "aman",
      version: 3,
      createdAt: "",
      updatedAt: "",
    };
    const s = initialEditState(expense, "INR");
    expect(s.amount).toBe("12000");
    expect(s.values.exact).toEqual({ aman: "6000", riya: "6000" });
    expect(s.selection.touched).toBe(true);
    const r = validateForm(s, "INR");
    expect(r.ok).toBe(true);
    expect(latestExpenseFromConflict({ latest: expense })).toBe(expense);
    expect(latestExpenseFromConflict({ latest: "nope" })).toBeNull();
  });
});

describe("guessCategory", () => {
  it("recognises common titles", () => {
    expect(guessCategory("Hotel in Udaipur")).toBe("stay");
    expect(guessCategory("Cab to airport")).toBe("transport");
    expect(guessCategory("Lunch")).toBe("food");
    expect(guessCategory("Amber Fort entry")).toBe("activities");
    expect(guessCategory("Souvenirs")).toBe("shopping");
    expect(guessCategory("Misc")).toBeNull();
  });
});
