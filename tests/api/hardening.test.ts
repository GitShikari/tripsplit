import { describe, expect, it } from "vitest";
import type { ExpenseResponse } from "@/lib/contracts";
import { safeRedirectPath } from "@/lib/utils";
import { createTrip, isoDay, join, newUser, setWindow } from "../helpers/client";

describe("hardening regressions", () => {
  it("safeRedirectPath rejects paths that normalise to another origin", () => {
    for (const bad of ["/.//evil.com", "/%2e%2e//evil.com", "/./\\evil.com", "//evil.com", "https://evil.com", "/\\evil.com"]) {
      expect(safeRedirectPath(bad)).toBe("/trips");
    }
    expect(safeRedirectPath("/join/ABC123")).toBe("/join/ABC123");
    expect(safeRedirectPath("/trips/abc?x=1")).toBe("/trips/abc?x=1");
  });

  it("rejects expense dates far outside the trip", async () => {
    const aman = await newUser("Aman");
    const d = await createTrip(aman);
    const body = {
      title: "Typo",
      amountMinor: 1000,
      category: "food",
      paidBy: aman.userId,
      splitType: "equal",
      participants: [{ userId: aman.userId }],
    };
    const url = `/api/trips/${d.trip.id}/expenses`;
    expect((await aman.post(url, { ...body, date: "0226-12-07" })).status).toBe(422);
    expect((await aman.post(url, { ...body, date: "2099-01-01" })).status).toBe(422);
    expect((await aman.post(url, { ...body, date: d.trip.startDate })).status).toBe(201);
  });

  it("a member who left cannot edit or delete their expenses", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    await setWindow(aman, d.trip.id, riya.userId, d.trip.startDate);
    const input = {
      title: "Dinner",
      amountMinor: 2400_00,
      category: "food",
      date: isoDay(0),
      paidBy: riya.userId,
      splitType: "equal",
      participants: [{ userId: aman.userId }, { userId: riya.userId }],
    };
    const created = await riya.post<ExpenseResponse>(`/api/trips/${d.trip.id}/expenses`, input);
    expect(created.status).toBe(201);
    expect((await riya.post(`/api/trips/${d.trip.id}/leave`)).status).toBe(200);

    const url = `/api/trips/${d.trip.id}/expenses/${created.data.expense.id}`;
    expect((await riya.patch(url, { ...input, title: "Changed", version: 1 })).status).toBe(403);
    expect((await riya.delete(url)).status).toBe(403);
  });

  it("an admin who left loses admin powers", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    expect((await aman.patch(`/api/trips/${d.trip.id}/members/${riya.userId}`, { role: "admin" })).status).toBe(200);
    expect((await aman.post(`/api/trips/${d.trip.id}/leave`)).status).toBe(200);

    expect((await aman.post(`/api/trips/${d.trip.id}/close`)).status).toBe(403);
    expect((await aman.delete(`/api/trips/${d.trip.id}`)).status).toBe(403);
    // The remaining admin can bring them back, and their powers return.
    expect((await riya.patch(`/api/trips/${d.trip.id}/members/${aman.userId}`, { effectiveTo: null })).status).toBe(200);
    expect((await aman.post(`/api/trips/${d.trip.id}/close`)).status).toBe(200);
  });
});
