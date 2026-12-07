import { describe, expect, it } from "vitest";
import type { TripDetailResponse, TripResponse } from "@/lib/contracts";
import { createTrip, join, newUser } from "../helpers/client";

const names = (r: { data: TripResponse }) => r.data.trip.stops.map((s) => s.name);

describe("route / stops", () => {
  it("adds stops at the end (before destination), in the middle and at the start, inheriting modes", async () => {
    const aman = await newUser("Aman");
    const d = await createTrip(aman);
    const base = `/api/trips/${d.trip.id}/stops`;
    const delhiId = d.trip.stops[0]?.id ?? "";

    await aman.patch(`${base}/${delhiId}`, { modeToNext: "train" });
    const jaipur = await aman.post<TripResponse>(base, { name: "Jaipur", lat: 26.9, lng: 75.8 });
    expect(jaipur.status).toBe(201);
    expect(names(jaipur)).toEqual(["Delhi", "Jaipur", "Udaipur"]);
    expect(jaipur.data.trip.stops[1]?.modeToNext).toBe("train"); // inherited from Delhi
    expect(jaipur.data.trip.routeVersion).toBe(d.trip.routeVersion + 1);
    const jaipurId = jaipur.data.trip.stops[1]?.id ?? "";

    const ajmer = await aman.post<TripResponse>(base, { name: "Ajmer", afterStopId: jaipurId, modeToNext: "bus" });
    expect(names(ajmer)).toEqual(["Delhi", "Jaipur", "Ajmer", "Udaipur"]);
    expect(ajmer.data.trip.stops[2]?.modeToNext).toBe("bus");

    const start = await aman.post<TripResponse>(base, { name: "Gurgaon", afterStopId: null });
    expect(names(start)).toEqual(["Gurgaon", "Delhi", "Jaipur", "Ajmer", "Udaipur"]);
    expect(start.data.trip.stops[0]?.modeToNext).toBe("car");
    expect(start.data.trip.origin).toBe("Gurgaon");

    const afterLast = await aman.post<TripResponse>(base, {
      name: "Mount Abu",
      afterStopId: start.data.trip.stops[4]?.id,
      notes: "$where: 1",
    });
    expect(afterLast.data.trip.destination).toBe("Mount Abu");
    expect(afterLast.data.trip.stops[5]?.notes).toBe("$where: 1");

    const missing = await aman.post(base, { name: "Nowhere", afterStopId: "doesnotexist" });
    expect(missing.status).toBe(404);
    expect((await aman.post(base, { name: "" })).status).toBe(422);
  });

  it("patches stop fields and logs a readable mode change", async () => {
    const aman = await newUser("Aman");
    const d = await createTrip(aman, { origin: "Jaipur", destination: "Ajmer" });
    const stopId = d.trip.stops[0]?.id ?? "";
    const res = await aman.patch<TripResponse>(`/api/trips/${d.trip.id}/stops/${stopId}`, { modeToNext: "car" });
    expect(res.status).toBe(200);
    expect(res.data.trip.stops[0]?.modeToNext).toBe("car");
    const full = await aman.patch<TripResponse>(`/api/trips/${d.trip.id}/stops/${stopId}`, {
      arrivalAt: "2026-12-01T10:00",
      departureAt: "2026-12-02T09:00",
      stayMinutes: 1380,
      notes: "Hawa Mahal",
    });
    expect(full.data.trip.stops[0]).toMatchObject({ arrivalAt: "2026-12-01T10:00", stayMinutes: 1380, notes: "Hawa Mahal", modeToNext: "car" });
    expect(full.data.trip.routeVersion).toBe(d.trip.routeVersion); // not structural
    expect((await aman.patch(`/api/trips/${d.trip.id}/stops/${stopId}`, { arrivalAt: "tomorrow" })).status).toBe(422);
    expect((await aman.patch(`/api/trips/${d.trip.id}/stops/nope`, { notes: "x" })).status).toBe(404);
    const act = await aman.get<{ activity: { message: string }[] }>(`/api/trips/${d.trip.id}/activity`);
    expect(act.data.activity.map((a) => a.message)).toContain("Aman changed Jaipur → Ajmer to cab");
  });

  it("deletes a stop but never below two", async () => {
    const aman = await newUser("Aman");
    const d = await createTrip(aman);
    const base = `/api/trips/${d.trip.id}/stops`;
    const added = await aman.post<TripResponse>(base, { name: "Jaipur" });
    const jaipurId = added.data.trip.stops[1]?.id ?? "";
    const del = await aman.delete<TripResponse>(`${base}/${jaipurId}`);
    expect(del.status).toBe(200);
    expect(names(del)).toEqual(["Delhi", "Udaipur"]);
    expect(del.data.trip.routeVersion).toBe(added.data.trip.routeVersion + 1);
    const guard = await aman.delete(`${base}/${d.trip.stops[0]?.id}`);
    expect(guard.status).toBe(422);
    expect((await aman.delete(`${base}/${jaipurId}`)).status).toBe(404);
  });

  it("two parallel deletes on a 3-stop route leave exactly two stops", async () => {
    const aman = await newUser("Aman");
    const d = await createTrip(aman);
    const base = `/api/trips/${d.trip.id}/stops`;
    const added = await aman.post<TripResponse>(base, { name: "Jaipur" });
    const [a, b] = await Promise.all([
      aman.delete(`${base}/${added.data.trip.stops[0]?.id}`),
      aman.delete(`${base}/${added.data.trip.stops[1]?.id}`),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 422]);
    const detail = await aman.get<TripDetailResponse>(`/api/trips/${d.trip.id}`);
    expect(detail.data.trip.stops).toHaveLength(2);
  });

  it("reorders with a routeVersion compare-and-set", async () => {
    const aman = await newUser("Aman");
    const d = await createTrip(aman);
    const base = `/api/trips/${d.trip.id}/stops`;
    const t = (await aman.post<TripResponse>(base, { name: "Jaipur" })).data.trip;
    const ids = t.stops.map((s) => s.id);
    const reordered = await aman.put<TripResponse>(`${base}/order`, {
      orderedIds: [ids[1], ids[0], ids[2]],
      routeVersion: t.routeVersion,
    });
    expect(reordered.status).toBe(200);
    expect(names(reordered)).toEqual(["Jaipur", "Delhi", "Udaipur"]);

    const stale = await aman.put(`${base}/order`, { orderedIds: ids, routeVersion: t.routeVersion });
    expect(stale.status).toBe(409);
    expect(stale.error?.code).toBe("CONFLICT");
    expect((stale.error?.details as { routeVersion: number }).routeVersion).toBe(reordered.data.trip.routeVersion);

    const v = reordered.data.trip.routeVersion;
    expect((await aman.put(`${base}/order`, { orderedIds: [ids[0], ids[1]], routeVersion: v })).status).toBe(422);
    expect((await aman.put(`${base}/order`, { orderedIds: [ids[0], ids[0], ids[1]], routeVersion: v })).status).toBe(422);
    expect((await aman.put(`${base}/order`, { orderedIds: [ids[0], ids[1], "zzz"], routeVersion: v })).status).toBe(422);
  });

  it("a reorder never loses a concurrent field edit", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman);
    await join(riya, d.trip.joinCode);
    const base = `/api/trips/${d.trip.id}/stops`;
    const t = (await aman.post<TripResponse>(base, { name: "Jaipur" })).data.trip;
    const ids = t.stops.map((s) => s.id);
    await Promise.all([
      aman.put(`${base}/order`, { orderedIds: [ids[2], ids[1], ids[0]], routeVersion: t.routeVersion }),
      riya.patch(`${base}/${ids[1]}`, { notes: "Riya's note" }),
    ]);
    const after = (await aman.get<TripDetailResponse>(`/api/trips/${d.trip.id}`)).data.trip;
    expect(after.stops.map((s) => s.name)).toEqual(["Udaipur", "Jaipur", "Delhi"]);
    expect(after.stops[1]?.notes).toBe("Riya's note");
  });

  describe("concurrency", () => {
    it("20 parallel inserts all land, no duplicates or losses, routeVersion +20", async () => {
      const aman = await newUser("Aman");
      const riya = await newUser("Riya");
      const d = await createTrip(aman);
      await join(riya, d.trip.joinCode);
      const base = `/api/trips/${d.trip.id}/stops`;
      const jaipur = (await aman.post<TripResponse>(base, { name: "Jaipur" })).data.trip;
      const jaipurId = jaipur.stops[1]?.id ?? "";
      const results = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          (i % 2 ? aman : riya).post<TripResponse>(base, {
            name: `Stop ${i}`,
            // Mix of "before destination", "after Jaipur" and "at the start".
            ...(i % 3 === 0 ? {} : i % 3 === 1 ? { afterStopId: jaipurId } : { afterStopId: null }),
          }),
        ),
      );
      expect(results.map((r) => r.status)).toEqual(Array(20).fill(201));
      const after = (await aman.get<TripDetailResponse>(`/api/trips/${d.trip.id}`)).data.trip;
      expect(after.stops).toHaveLength(23);
      expect(new Set(after.stops.map((s) => s.id)).size).toBe(23);
      for (let i = 0; i < 20; i++) expect(after.stops.filter((s) => s.name === `Stop ${i}`)).toHaveLength(1);
      expect(after.routeVersion).toBe(jaipur.routeVersion + 20);
      expect(after.stops.at(-1)?.name).toBe("Udaipur");
      // Everything inserted "after Jaipur" sits right after Jaipur, before the end-inserted ones.
      const idx = after.stops.findIndex((s) => s.id === jaipurId);
      const afterJaipur = after.stops.slice(idx + 1, idx + 1 + 7).map((s) => s.name);
      expect(afterJaipur.every((n) => [1, 4, 7, 10, 13, 16, 19].some((i) => n === `Stop ${i}`))).toBe(true);
    });

    it("parallel patches to different stops both persist", async () => {
      const aman = await newUser("Aman");
      const riya = await newUser("Riya");
      const d = await createTrip(aman);
      await join(riya, d.trip.joinCode);
      const base = `/api/trips/${d.trip.id}/stops`;
      const [s0, s1] = d.trip.stops;
      const [a, b, c] = await Promise.all([
        aman.patch(`${base}/${s0?.id}`, { modeToNext: "flight" }),
        riya.patch(`${base}/${s1?.id}`, { notes: "Lake Pichola" }),
        riya.patch(`${base}/${s0?.id}`, { notes: "India Gate" }),
      ]);
      expect([a.status, b.status, c.status]).toEqual([200, 200, 200]);
      const after = (await aman.get<TripDetailResponse>(`/api/trips/${d.trip.id}`)).data.trip;
      expect(after.stops[0]).toMatchObject({ modeToNext: "flight", notes: "India Gate" });
      expect(after.stops[1]?.notes).toBe("Lake Pichola");
    });
  });

  it("closed trips reject route mutations", async () => {
    const aman = await newUser("Aman");
    const d = await createTrip(aman);
    await aman.post(`/api/trips/${d.trip.id}/close`);
    const base = `/api/trips/${d.trip.id}/stops`;
    const ids = d.trip.stops.map((s) => s.id);
    for (const res of [
      await aman.post(base, { name: "X" }),
      await aman.patch(`${base}/${ids[0]}`, { notes: "x" }),
      await aman.delete(`${base}/${ids[0]}`),
      await aman.put(`${base}/order`, { orderedIds: [ids[1], ids[0]], routeVersion: d.trip.routeVersion }),
    ]) {
      expect(res.status).toBe(409);
      expect(res.error?.code).toBe("TRIP_CLOSED");
    }
  });
});
