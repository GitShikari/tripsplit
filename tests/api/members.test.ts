import { describe, expect, it } from "vitest";
import type { TripDetailResponse } from "@/lib/contracts";
import { createTrip, isoDay, join, newUser } from "../helpers/client";

describe("members and roles", () => {
  it("lets an admin change role and window; members cannot", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const karan = await newUser("Karan");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    await join(karan, d.trip.joinCode);
    const base = `/api/trips/${d.trip.id}/members`;

    expect((await riya.patch(`${base}/${karan.userId}`, { role: "admin" })).status).toBe(403);
    expect((await riya.patch(`${base}/${riya.userId}`, { role: "admin" })).status).toBe(403);

    const promoted = await aman.patch<TripDetailResponse>(`${base}/${riya.userId}`, { role: "admin" });
    expect(promoted.status).toBe(200);
    expect(promoted.data.members.find((m) => m.userId === riya.userId)?.role).toBe("admin");
    // Riya is admin now and can edit others.
    const windowed = await riya.patch<TripDetailResponse>(`${base}/${karan.userId}`, {
      effectiveFrom: isoDay(-3),
      effectiveTo: isoDay(-1),
    });
    expect(windowed.status).toBe(200);
    const k = windowed.data.members.find((m) => m.userId === karan.userId);
    expect(k).toMatchObject({ effectiveFrom: isoDay(-3), effectiveTo: isoDay(-1), status: "left" });

    expect((await aman.patch(`${base}/${karan.userId}`, { effectiveTo: isoDay(-5) })).status).toBe(422);
    expect((await aman.patch(`${base}/${karan.userId}`, { effectiveFrom: "2026-13-01" })).status).toBe(422);
    expect((await aman.patch(`${base}/000000000000000000000000`, { role: "admin" })).status).toBe(404);
    expect((await aman.patch(`${base}/garbage`, { role: "admin" })).status).toBe(404);
  });

  it("never lets the last active admin be demoted or marked left", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    const base = `/api/trips/${d.trip.id}/members`;

    const demote = await aman.patch(`${base}/${aman.userId}`, { role: "member" });
    expect(demote.status).toBe(422);
    expect(demote.error?.message).toMatch(/only active admin/i);
    expect((await aman.patch(`${base}/${aman.userId}`, { effectiveTo: isoDay(0) })).status).toBe(422);

    await aman.patch(`${base}/${riya.userId}`, { role: "admin" });
    expect((await aman.patch(`${base}/${aman.userId}`, { role: "member" })).status).toBe(200);
    expect((await riya.patch(`${base}/${riya.userId}`, { role: "member" })).status).toBe(422);
  });

  it("two admins demoting each other at once never leaves the trip without an admin", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    const base = `/api/trips/${d.trip.id}/members`;
    await aman.patch(`${base}/${riya.userId}`, { role: "admin" });
    const [a, b] = await Promise.all([
      aman.patch(`${base}/${riya.userId}`, { role: "member" }),
      riya.patch(`${base}/${aman.userId}`, { role: "member" }),
    ]);
    const detail = await aman.get<TripDetailResponse>(`/api/trips/${d.trip.id}`);
    const admins = detail.data.members.filter((m) => m.role === "admin" && m.status === "active");
    expect(admins.length).toBeGreaterThanOrEqual(1);
    // Either one wins and the other is refused, or (true overlap) both are rolled back.
    expect([a.status, b.status].filter((s) => s === 200).length).toBeLessThanOrEqual(1);
    expect([a.status, b.status].every((s) => s === 200 || s === 422)).toBe(true);
  });

  it("leave: sets effectiveTo today; the sole admin must promote someone first", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);

    const blocked = await aman.post(`/api/trips/${d.trip.id}/leave`);
    expect(blocked.status).toBe(422);
    expect(blocked.error?.message).toMatch(/make another member an admin/i);

    const left = await riya.post<TripDetailResponse>(`/api/trips/${d.trip.id}/leave`);
    expect(left.status).toBe(200);
    expect(left.data.me.status).toBe("left");
    expect(left.data.members.find((m) => m.userId === riya.userId)?.effectiveTo).toBe(isoDay(0));
    // Idempotent.
    expect((await riya.post(`/api/trips/${d.trip.id}/leave`)).status).toBe(200);
    // Left members keep read access.
    expect((await riya.get(`/api/trips/${d.trip.id}/expenses`)).status).toBe(200);
    // ... but can't change the route.
    expect((await riya.post(`/api/trips/${d.trip.id}/stops`, { name: "Ajmer" })).status).toBe(403);
    // ... and can still record a settlement payment.
    const paid = await riya.post(`/api/trips/${d.trip.id}/payments`, {
      fromUserId: riya.userId, toUserId: aman.userId, amountMinor: 100, date: isoDay(0),
    });
    expect(paid.status).toBe(201);

    // The only remaining admin can never leave: a left admin has no powers, which would orphan the trip.
    const alone = await aman.post(`/api/trips/${d.trip.id}/leave`);
    expect(alone.status).toBe(422);
    expect(alone.error?.message).toMatch(/delete it from settings/i);
  });

  it("leave before the member's start date uses effectiveFrom", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman, { startDate: isoDay(5), endDate: isoDay(9) });
    await join(riya, d.trip.joinCode);
    await aman.patch(`/api/trips/${d.trip.id}/members/${riya.userId}`, { effectiveFrom: isoDay(5) });
    const left = await riya.post<TripDetailResponse>(`/api/trips/${d.trip.id}/leave`);
    expect(left.data.members.find((m) => m.userId === riya.userId)?.effectiveTo).toBe(isoDay(5));
  });

  it("an admin can leave once another admin exists", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    await aman.patch(`/api/trips/${d.trip.id}/members/${riya.userId}`, { role: "admin" });
    expect((await aman.post(`/api/trips/${d.trip.id}/leave`)).status).toBe(200);
  });
});
