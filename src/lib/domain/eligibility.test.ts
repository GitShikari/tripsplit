import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { defaultParticipantIds, ineligibleParticipantIds, isEligibleOn } from "./index";

const members = [
  { userId: "aman", effectiveFrom: "2025-01-10", effectiveTo: null },
  { userId: "riya", effectiveFrom: "2025-01-10", effectiveTo: "2025-01-12" }, // leaves early (last day 12th)
  { userId: "karan", effectiveFrom: "2025-01-10", effectiveTo: null },
  { userId: "neha", effectiveFrom: "2025-01-13", effectiveTo: null }, // joins on day 4
];

describe("isEligibleOn", () => {
  it("is inclusive on both ends", () => {
    const w = { effectiveFrom: "2025-01-10", effectiveTo: "2025-01-12" };
    expect(isEligibleOn(w, "2025-01-09")).toBe(false);
    expect(isEligibleOn(w, "2025-01-10")).toBe(true);
    expect(isEligibleOn(w, "2025-01-11")).toBe(true);
    expect(isEligibleOn(w, "2025-01-12")).toBe(true);
    expect(isEligibleOn(w, "2025-01-13")).toBe(false);
  });

  it("open-ended when effectiveTo is null", () => {
    expect(isEligibleOn({ effectiveFrom: "2025-01-10", effectiveTo: null }, "2099-12-31")).toBe(true);
    expect(isEligibleOn({ effectiveFrom: "2025-01-10", effectiveTo: null }, "2025-01-09")).toBe(false);
  });

  it("handles month and year boundaries as strings", () => {
    const w = { effectiveFrom: "2024-12-31", effectiveTo: "2025-01-01" };
    expect(isEligibleOn(w, "2024-12-30")).toBe(false);
    expect(isEligibleOn(w, "2024-12-31")).toBe(true);
    expect(isEligibleOn(w, "2025-01-01")).toBe(true);
    expect(isEligibleOn(w, "2025-01-02")).toBe(false);
  });

  it("single-day window", () => {
    const w = { effectiveFrom: "2025-03-01", effectiveTo: "2025-03-01" };
    expect(isEligibleOn(w, "2025-03-01")).toBe(true);
    expect(isEligibleOn(w, "2025-02-28")).toBe(false);
    expect(isEligibleOn(w, "2025-03-02")).toBe(false);
  });

  it("matches a day-number comparison for random dates", () => {
    const day = fc.integer({ min: 0, max: 20000 });
    const toStr = (d: number) => new Date(d * 86_400_000).toISOString().slice(0, 10);
    fc.assert(
      fc.property(day, day, fc.option(day, { nil: null }), (from, date, to) => {
        const expected = from <= date && (to === null || date <= to);
        expect(
          isEligibleOn({ effectiveFrom: toStr(from), effectiveTo: to === null ? null : toStr(to) }, toStr(date)),
        ).toBe(expected);
      }),
      { numRuns: 1000 },
    );
  });
});

describe("defaultParticipantIds", () => {
  it("day 1: everyone except the late joiner", () => {
    expect(defaultParticipantIds(members, "2025-01-10")).toEqual(["aman", "riya", "karan"]);
  });
  it("day 4: the late joiner is in, the early leaver is out", () => {
    expect(defaultParticipantIds(members, "2025-01-13")).toEqual(["aman", "karan", "neha"]);
  });
  it("before the trip: nobody", () => {
    expect(defaultParticipantIds(members, "2025-01-01")).toEqual([]);
  });
  it("preserves member order", () => {
    expect(defaultParticipantIds([...members].reverse(), "2025-01-11")).toEqual(["karan", "riya", "aman"]);
  });
});

describe("ineligibleParticipantIds", () => {
  it("flags a late joiner on an early expense", () => {
    expect(ineligibleParticipantIds(members, ["aman", "neha"], "2025-01-11")).toEqual(["neha"]);
  });
  it("flags an early leaver on a later expense", () => {
    expect(ineligibleParticipantIds(members, ["riya", "karan", "neha"], "2025-01-13")).toEqual(["riya"]);
  });
  it("treats non-members as ineligible", () => {
    expect(ineligibleParticipantIds(members, ["aman", "stranger"], "2025-01-11")).toEqual(["stranger"]);
  });
  it("is empty when everyone is eligible", () => {
    expect(ineligibleParticipantIds(members, ["aman", "riya", "karan"], "2025-01-12")).toEqual([]);
  });
});
