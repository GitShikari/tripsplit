import { describe, expect, it } from "vitest";
import { CATEGORIES, SPLIT_TYPES } from "@/lib/contracts";
import type {
  ActivityListResponse,
  AuthResponse,
  ExpenseListResponse,
  NotificationsResponse,
  SummaryResponse,
  TripDetailResponse,
  TripListResponse,
} from "@/lib/contracts";
import { Client, isoDay, newUser } from "../helpers/client";

async function startDemo() {
  const c = new Client();
  const res = await c.post<{ tripId: string }>("/api/demo");
  expect(res.status).toBe(201);
  const me = await c.get<AuthResponse>("/api/auth/me");
  c.user = me.data.user;
  return { c, tripId: res.data.tripId };
}

describe("demo sandbox", () => {
  it("creates a rich, current sample trip and signs in as Aman", async () => {
    const { c, tripId } = await startDemo();
    expect(c.user?.displayName).toBe("Aman");
    expect(c.user?.isDemo).toBe(true);

    const detail = (await c.get<TripDetailResponse>(`/api/trips/${tripId}`)).data;
    expect(detail.trip.isDemo).toBe(true);
    expect(detail.trip.stops.map((s) => s.name)).toEqual(["Delhi", "Jaipur", "Ajmer", "Pushkar", "Udaipur"]);
    expect(detail.trip.stops.slice(0, 4).map((s) => s.modeToNext)).toEqual(["train", "car", "bus", "car"]);
    expect(detail.trip.stops.every((s) => s.lat !== null && s.lng !== null)).toBe(true);
    expect(detail.trip.stops[1]?.stayMinutes).toBeGreaterThan(0);
    expect(detail.trip.startDate).toBe(isoDay(-5));
    expect(detail.trip.endDate).toBe(isoDay(0));
    expect(detail.me.role).toBe("admin");
    const byName = Object.fromEntries(detail.members.map((m) => [m.displayName, m]));
    expect(Object.keys(byName).sort()).toEqual(["Aman", "Karan", "Neha", "Riya"]);
    expect(byName.Neha?.effectiveFrom).toBe(isoDay(-2)); // day 4
    expect(byName.Riya?.effectiveFrom).toBe(isoDay(-5));

    const expenses = (await c.get<ExpenseListResponse>(`/api/trips/${tripId}/expenses`)).data.expenses;
    expect(expenses.length).toBeGreaterThanOrEqual(12);
    expect(new Set(expenses.map((e) => e.category))).toEqual(new Set(CATEGORIES));
    expect(new Set(expenses.map((e) => e.splitType))).toEqual(new Set(SPLIT_TYPES));
    for (const e of expenses) expect(e.splits.reduce((a, s) => a + s.amountMinor, 0)).toBe(e.amountMinor);
    const hotel = expenses.find((e) => e.amountMinor === 900_000);
    expect(hotel).toMatchObject({ isFixed: true, category: "stay", date: isoDay(-5), paidBy: byName.Aman?.userId });
    expect(hotel?.splits).toHaveLength(3);
    expect(expenses.find((e) => e.amountMinor === 240_000)?.paidBy).toBe(byName.Riya?.userId);
    expect(expenses.find((e) => e.amountMinor === 120_000)?.splits).toHaveLength(4);
    expect(expenses.some((e) => e.splits.length === 2)).toBe(true);
    expect(expenses.some((e) => e.splitType === "equal" && e.amountMinor % e.splits.length !== 0)).toBe(true);
    // Every split honours the late-joiner rule: Neha never appears before day 4.
    for (const e of expenses) {
      if (e.date < isoDay(-2)) expect(e.splits.some((s) => s.userId === byName.Neha?.userId)).toBe(false);
    }

    const { summary, payments } = (await c.get<SummaryResponse>(`/api/trips/${tripId}/summary`)).data;
    expect(summary.balances.reduce((a, b) => a + b.netMinor, 0)).toBe(0);
    expect(summary.settlementPlan.length).toBeGreaterThan(0);
    // One payment to Aman awaits his confirmation: it lights the bell but doesn't move balances.
    expect(payments).toHaveLength(1);
    const pending = payments[0];
    expect(pending).toMatchObject({ status: "pending", toUserId: byName.Aman?.userId });
    expect(summary.balances.every((b) => b.settledSentMinor === 0 && b.settledReceivedMinor === 0)).toBe(true);
    expect(summary.settlementPlan).toContainEqual({
      fromUserId: pending?.fromUserId,
      toUserId: byName.Aman?.userId,
      amountMinor: pending?.amountMinor,
    });
    const notifications = (await c.get<NotificationsResponse>("/api/notifications")).data;
    expect(notifications.pendingCount).toBe(1);

    const activity = (await c.get<ActivityListResponse>(`/api/trips/${tripId}/activity`)).data.activity;
    expect(activity.length).toBeGreaterThanOrEqual(5);
    expect(activity.map((a) => a.message)).toContain("Neha joined the trip");

    const list = (await c.get<TripListResponse>("/api/trips")).data.trips;
    expect(list).toHaveLength(1);
    expect(list[0]?.totalMinor).toBe(summary.totalMinor);
  });

  it("switches persona within the same sandbox only", async () => {
    const { c, tripId } = await startDemo();
    const detail = (await c.get<TripDetailResponse>(`/api/trips/${tripId}`)).data;
    const neha = detail.members.find((m) => m.displayName === "Neha");
    const sw = await c.post<AuthResponse>("/api/demo/switch", { userId: neha?.userId });
    expect(sw.status).toBe(200);
    expect(sw.data.user.displayName).toBe("Neha");
    const asNeha = (await c.get<TripDetailResponse>(`/api/trips/${tripId}`)).data;
    expect(asNeha.me).toMatchObject({ userId: neha?.userId, role: "member" });

    // Another visitor's sandbox is off limits.
    const other = await startDemo();
    const otherAman = other.c.userId;
    const denied = await c.post("/api/demo/switch", { userId: otherAman });
    expect(denied.status).toBe(403);
    expect((await c.post("/api/demo/switch", { userId: "garbage" })).status).toBe(403);
    // A sandbox user can't see another sandbox's trip.
    expect((await c.get(`/api/trips/${other.tripId}`)).status).toBe(404);

    // Real accounts can't switch at all.
    const real = await newUser("Real");
    expect((await real.post("/api/demo/switch", { userId: neha?.userId })).status).toBe(403);
    expect((await new Client().post("/api/demo/switch", { userId: neha?.userId })).status).toBe(401);
  });
});
