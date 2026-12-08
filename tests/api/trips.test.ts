import { describe, expect, it } from "vitest";
import type {
  ActivityListResponse,
  JoinPreviewResponse,
  RevResponse,
  TripDetailResponse,
  TripListResponse,
} from "@/lib/contracts";
import { Client, createTrip, isoDay, join, newUser, setWindow } from "../helpers/client";

async function rev(c: Client, tripId: string): Promise<number> {
  const res = await c.get<RevResponse>(`/api/trips/${tripId}/rev`);
  expect(res.status).toBe(200);
  return res.data.rev;
}

describe("trips", () => {
  it("creates a trip with origin/destination stops, join code and admin membership", async () => {
    const aman = await newUser("Aman");
    const d = await createTrip(aman, {
      originGeo: { lat: 28.61, lng: 77.2 },
      startDate: isoDay(3),
      endDate: isoDay(8),
    });
    expect(d.trip.stops).toHaveLength(2);
    expect(d.trip.origin).toBe("Delhi");
    expect(d.trip.destination).toBe("Udaipur");
    expect(d.trip.stops[0]?.lat).toBe(28.61);
    expect(d.trip.stops[1]?.lat).toBeNull();
    expect(d.trip.joinCode).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
    expect(d.trip.status).toBe("active");
    expect(d.members).toHaveLength(1);
    expect(d.members[0]?.role).toBe("admin");
    // Trip in the future: creator is effective from today (min(today, startDate)).
    expect(d.members[0]?.effectiveFrom).toBe(isoDay(0));
    expect(d.me).toEqual({ userId: aman.userId, role: "admin", status: "active" });

    const past = await createTrip(aman, { startDate: isoDay(-4), endDate: isoDay(1) });
    expect(past.members[0]?.effectiveFrom).toBe(isoDay(-4));
  });

  it("falls back to Asia/Kolkata for an invalid timezone and validates dates", async () => {
    const aman = await newUser("Aman");
    const d = await createTrip(aman, { timezone: "Mars/Olympus" });
    expect(d.trip.timezone).toBe("Asia/Kolkata");
    const bad = await aman.post("/api/trips", {
      name: "x", origin: "a", destination: "b", startDate: "2026-02-30", endDate: "2026-03-02", baseCurrency: "INR",
    });
    expect(bad.status).toBe(422);
    const backwards = await aman.post("/api/trips", {
      name: "x", origin: "a", destination: "b", startDate: "2026-03-05", endDate: "2026-03-02", baseCurrency: "INR",
    });
    expect(backwards.status).toBe(422);
    expect(Object.keys((backwards.error?.details as { fieldErrors: object }).fieldErrors)).toContain("endDate");
  });

  it("lists my trips with totals and my net balance", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    await setWindow(aman, d.trip.id, riya.userId, d.trip.startDate);
    await aman.post(`/api/trips/${d.trip.id}/expenses`, {
      title: "Hotel", amountMinor: 10_000, category: "stay", date: isoDay(-1), paidBy: aman.userId,
      splitType: "equal", participants: [{ userId: aman.userId }, { userId: riya.userId }],
    });
    const pay = await riya.post<{ payment: { id: string } }>(`/api/trips/${d.trip.id}/payments`, {
      fromUserId: riya.userId, toUserId: aman.userId, amountMinor: 2_000, date: isoDay(0),
    });
    // Pending until Aman confirms: it doesn't count yet.
    expect((await aman.get<TripListResponse>("/api/trips")).data.trips[0]?.myNetMinor).toBe(5_000);
    await aman.post(`/api/trips/${d.trip.id}/payments/${pay.data.payment.id}/confirm`);
    await createTrip(riya, { name: "Riya's own" });

    const list = await aman.get<TripListResponse>("/api/trips");
    expect(list.status).toBe(200);
    expect(list.data.trips).toHaveLength(1);
    const item = list.data.trips[0];
    expect(item).toMatchObject({
      id: d.trip.id, memberCount: 2, stopCount: 2, myRole: "admin", totalMinor: 10_000, myNetMinor: 3_000,
      origin: "Delhi", destination: "Udaipur",
    });
    const riyaList = await riya.get<TripListResponse>("/api/trips");
    expect(riyaList.data.trips).toHaveLength(2);
    const shared = riyaList.data.trips.find((t) => t.id === d.trip.id);
    expect(shared?.myNetMinor).toBe(-3_000);
    expect(shared?.myRole).toBe("member");
  });

  it("hides trips from non-members with 404 and handles malformed ids", async () => {
    const aman = await newUser("Aman");
    const stranger = await newUser("Stranger");
    const d = await createTrip(aman);
    for (const path of ["", "/rev", "/expenses", "/summary", "/activity", "/payments", "/export"]) {
      const res = await stranger.get(`/api/trips/${d.trip.id}${path}`);
      expect(res.status, path).toBe(404);
    }
    expect((await stranger.post(`/api/trips/${d.trip.id}/stops`, { name: "X" })).status).toBe(404);
    expect((await aman.get("/api/trips/not-an-id")).status).toBe(404);
    expect((await aman.get("/api/trips/000000000000000000000000")).status).toBe(404);
    expect((await aman.patch(`/api/trips/${d.trip.id}/expenses/zzz`, {})).status).toBe(404);
    const anon = new Client();
    expect((await anon.get(`/api/trips/${d.trip.id}`)).status).toBe(401);
    expect((await anon.get("/api/trips")).status).toBe(401);
  });

  it("lets only admins update settings; currency locks once expenses exist", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    expect((await riya.patch(`/api/trips/${d.trip.id}`, { name: "Hijack" })).status).toBe(403);
    const renamed = await aman.patch<TripDetailResponse>(`/api/trips/${d.trip.id}`, { name: "Rajasthan 2026", baseCurrency: "USD" });
    expect(renamed.status).toBe(200);
    expect(renamed.data.trip.name).toBe("Rajasthan 2026");
    expect(renamed.data.trip.baseCurrency).toBe("USD");
    expect((await aman.patch(`/api/trips/${d.trip.id}`, { endDate: "2000-01-01" })).status).toBe(422);
    await aman.post(`/api/trips/${d.trip.id}/expenses`, {
      title: "Snacks", amountMinor: 500, category: "food", date: isoDay(0), paidBy: aman.userId,
      splitType: "equal", participants: [{ userId: aman.userId }],
    });
    const locked = await aman.patch(`/api/trips/${d.trip.id}`, { baseCurrency: "INR" });
    expect(locked.status).toBe(422);
  });

  it("deletes a trip with all its data (admin only)", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    await aman.post(`/api/trips/${d.trip.id}/expenses`, {
      title: "Snacks", amountMinor: 500, category: "food", date: isoDay(0), paidBy: aman.userId,
      splitType: "equal", participants: [{ userId: aman.userId }],
    });
    expect((await riya.delete(`/api/trips/${d.trip.id}`)).status).toBe(403);
    expect((await aman.delete(`/api/trips/${d.trip.id}`)).status).toBe(200);
    expect((await aman.get(`/api/trips/${d.trip.id}`)).status).toBe(404);
    const { collections } = await import("@/server/db");
    const { ObjectId } = await import("mongodb");
    const cols = await collections();
    const tripId = new ObjectId(d.trip.id);
    expect(await cols.memberships.countDocuments({ tripId })).toBe(0);
    expect(await cols.expenses.countDocuments({ tripId })).toBe(0);
    expect(await cols.activity.countDocuments({ tripId })).toBe(0);
  });
});

describe("joining", () => {
  it("shows a public preview and joins idempotently by case-insensitive code", async () => {
    const aman = await newUser("Aman");
    const d = await createTrip(aman);
    const anon = new Client();
    const preview = await anon.get<JoinPreviewResponse>(`/api/join/${d.trip.joinCode.toLowerCase()}`);
    expect(preview.status).toBe(200);
    expect(preview.data).toMatchObject({ tripId: d.trip.id, name: "Rajasthan", memberCount: 1, memberNames: ["Aman"] });
    expect(preview.data.alreadyMember).toBeUndefined();
    expect((await anon.get("/api/join/ZZZZZZ")).status).toBe(404);
    expect((await anon.get("/api/join/%24ne")).status).toBe(404);
    expect((await anon.post(`/api/join/${d.trip.joinCode}`)).status).toBe(401);

    const neha = await newUser("Neha");
    const first = await neha.post(`/api/join/${d.trip.joinCode.toLowerCase()}`);
    const [again1, again2] = await Promise.all([
      neha.post(`/api/join/${d.trip.joinCode}`),
      neha.post(`/api/join/${d.trip.joinCode}`),
    ]);
    expect([first.status, again1.status, again2.status]).toEqual([200, 200, 200]);
    const detail = await neha.get<TripDetailResponse>(`/api/trips/${d.trip.id}`);
    expect(detail.data.members).toHaveLength(2);
    const me = detail.data.members.find((m) => m.userId === neha.userId);
    expect(me).toMatchObject({ role: "member", status: "active", effectiveFrom: isoDay(0), effectiveTo: null });
    expect(new Date(me?.joinedAt ?? 0).getTime()).toBeGreaterThan(Date.now() - 60_000);
    const p2 = await neha.get<JoinPreviewResponse>(`/api/join/${d.trip.joinCode}`);
    expect(p2.data.alreadyMember).toBe(true);

    const activity = await aman.get<ActivityListResponse>(`/api/trips/${d.trip.id}/activity`);
    expect(activity.data.activity.map((a) => a.message)).toContain("Neha joined the trip");
  });

  it("refuses to join a closed trip", async () => {
    const aman = await newUser("Aman");
    const d = await createTrip(aman);
    await aman.post(`/api/trips/${d.trip.id}/close`);
    const neha = await newUser("Neha");
    const res = await neha.post(`/api/join/${d.trip.joinCode}`);
    expect(res.status).toBe(409);
    expect(res.error?.code).toBe("TRIP_CLOSED");
  });

  it("does not re-activate a member who left when they use the link again", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    const left = await riya.post<TripDetailResponse>(`/api/trips/${d.trip.id}/leave`);
    expect(left.data.me.status).toBe("left");
    await join(riya, d.trip.joinCode);
    const detail = await riya.get<TripDetailResponse>(`/api/trips/${d.trip.id}`);
    expect(detail.data.me.status).toBe("left");
    // Only an admin re-activates.
    const back = await aman.patch<TripDetailResponse>(`/api/trips/${d.trip.id}/members/${riya.userId}`, { effectiveTo: null });
    expect(back.data.members.find((m) => m.userId === riya.userId)?.status).toBe("active");
  });

  it("regenerates the join code (admin only); the old code stops working", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    expect((await riya.post(`/api/trips/${d.trip.id}/join-code`)).status).toBe(403);
    const res = await aman.post<TripDetailResponse>(`/api/trips/${d.trip.id}/join-code`);
    expect(res.status).toBe(200);
    expect(res.data.trip.joinCode).not.toBe(d.trip.joinCode);
    expect((await new Client().get(`/api/join/${d.trip.joinCode}`)).status).toBe(404);
  });
});

describe("close / reopen", () => {
  it("is admin-only and idempotent", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    expect((await riya.post(`/api/trips/${d.trip.id}/close`)).status).toBe(403);
    const c1 = await aman.post<TripDetailResponse>(`/api/trips/${d.trip.id}/close`);
    expect(c1.data.trip.status).toBe("closed");
    expect(c1.data.trip.closedAt).not.toBeNull();
    const r1 = await rev(aman, d.trip.id);
    const c2 = await aman.post<TripDetailResponse>(`/api/trips/${d.trip.id}/close`);
    expect(c2.status).toBe(200);
    expect(c2.data.trip.status).toBe("closed");
    expect(await rev(aman, d.trip.id)).toBe(r1);
    const o1 = await aman.post<TripDetailResponse>(`/api/trips/${d.trip.id}/reopen`);
    expect(o1.data.trip.status).toBe("active");
    expect(o1.data.trip.closedAt).toBeNull();
    expect((await aman.post<TripDetailResponse>(`/api/trips/${d.trip.id}/reopen`)).data.trip.status).toBe("active");
  });
});

describe("rev", () => {
  it("increments on every kind of mutation", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    const id = d.trip.id;
    let last = await rev(aman, id);
    const bumped = async (label: string, fn: () => Promise<{ status: number }>) => {
      const res = await fn();
      expect(res.status, label).toBeLessThan(300);
      const now = await rev(aman, id);
      expect(now, label).toBeGreaterThan(last);
      last = now;
    };
    await bumped("join", () => riya.post(`/api/join/${d.trip.joinCode}`));
    await bumped("member", () => aman.patch(`/api/trips/${id}/members/${riya.userId}`, { effectiveFrom: d.trip.startDate }));
    await bumped("trip settings", () => aman.patch(`/api/trips/${id}`, { name: "Renamed" }));
    await bumped("join code", () => aman.post(`/api/trips/${id}/join-code`));
    let stopId = "";
    await bumped("add stop", async () => {
      const r = await aman.post<{ trip: { stops: { id: string }[] } }>(`/api/trips/${id}/stops`, { name: "Jaipur" });
      stopId = r.data.trip.stops[1]?.id ?? "";
      return r;
    });
    await bumped("patch stop", () => aman.patch(`/api/trips/${id}/stops/${stopId}`, { modeToNext: "train" }));
    const detail = await aman.get<TripDetailResponse>(`/api/trips/${id}`);
    await bumped("reorder", () =>
      aman.put(`/api/trips/${id}/stops/order`, {
        orderedIds: [...detail.data.trip.stops.map((s) => s.id)].reverse(),
        routeVersion: detail.data.trip.routeVersion,
      }),
    );
    await bumped("delete stop", () => aman.delete(`/api/trips/${id}/stops/${stopId}`));
    let expenseId = "";
    await bumped("add expense", async () => {
      const r = await aman.post<{ expense: { id: string } }>(`/api/trips/${id}/expenses`, {
        title: "Tea", amountMinor: 300, category: "food", date: isoDay(0), paidBy: aman.userId,
        splitType: "equal", participants: [{ userId: aman.userId }, { userId: riya.userId }],
      });
      expenseId = r.data.expense.id;
      return r;
    });
    await bumped("edit expense", () =>
      aman.patch(`/api/trips/${id}/expenses/${expenseId}`, {
        title: "Chai", amountMinor: 300, category: "food", date: isoDay(0), paidBy: aman.userId,
        splitType: "equal", participants: [{ userId: aman.userId }, { userId: riya.userId }], version: 1,
      }),
    );
    await bumped("delete expense", () => aman.delete(`/api/trips/${id}/expenses/${expenseId}`));
    let paymentId = "";
    await bumped("payment", async () => {
      const r = await riya.post<{ payment: { id: string } }>(`/api/trips/${id}/payments`, {
        fromUserId: riya.userId, toUserId: aman.userId, amountMinor: 150, date: isoDay(0),
      });
      paymentId = r.data.payment.id;
      return r;
    });
    await bumped("delete payment", () => riya.delete(`/api/trips/${id}/payments/${paymentId}`));
    await bumped("leave", () => riya.post(`/api/trips/${id}/leave`));
    await bumped("close", () => aman.post(`/api/trips/${id}/close`));
    await bumped("reopen", () => aman.post(`/api/trips/${id}/reopen`));
  });
});
