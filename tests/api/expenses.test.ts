import { describe, expect, it } from "vitest";
import type {
  ExpenseDTO,
  ExpenseListResponse,
  ExpenseResponse,
  TripDetailResponse,
  TripResponse,
} from "@/lib/contracts";
import { defaultParticipantIds } from "@/lib/domain";
import { type Client, createTrip, isoDay, join, newUser, setWindow } from "../helpers/client";

async function group() {
  const aman = await newUser("Aman");
  const riya = await newUser("Riya");
  const karan = await newUser("Karan");
  const d = await createTrip(aman);
  await join(riya, d.trip.joinCode);
  await join(karan, d.trip.joinCode);
  await setWindow(aman, d.trip.id, riya.userId, d.trip.startDate);
  await setWindow(aman, d.trip.id, karan.userId, d.trip.startDate);
  return { aman, riya, karan, d, base: `/api/trips/${d.trip.id}/expenses` };
}

function expense(payer: Client, people: Client[], extra: Record<string, unknown> = {}) {
  return {
    title: "Dinner",
    amountMinor: 240_000,
    category: "food",
    date: isoDay(-2),
    paidBy: payer.userId,
    splitType: "equal",
    participants: people.map((p) => ({ userId: p.userId })),
    ...extra,
  };
}

const shares = (e: ExpenseDTO) => Object.fromEntries(e.splits.map((s) => [s.userId, s.amountMinor]));
const sum = (e: ExpenseDTO) => e.splits.reduce((a, s) => a + s.amountMinor, 0);

describe("expenses CRUD and split types", () => {
  it("computes all four split types on the server, always summing to the amount", async () => {
    const { aman, riya, karan, base } = await group();

    const equal = await riya.post<ExpenseResponse>(base, expense(riya, [aman, riya, karan], { amountMinor: 100_000 }));
    expect(equal.status).toBe(201);
    expect(sum(equal.data.expense)).toBe(100_000);
    expect(equal.data.expense.splits.map((s) => s.amountMinor).sort()).toEqual([33_333, 33_333, 33_334]);
    expect(equal.data.expense.version).toBe(1);
    expect(equal.data.expense.createdBy).toBe(riya.userId);

    const exact = await aman.post<ExpenseResponse>(
      base,
      expense(aman, [], {
        splitType: "exact",
        amountMinor: 320_000,
        participants: [{ userId: riya.userId, value: 200_000 }, { userId: karan.userId, value: 120_000 }],
      }),
    );
    expect(exact.status).toBe(201);
    expect(shares(exact.data.expense)).toEqual({ [riya.userId]: 200_000, [karan.userId]: 120_000 });
    const badExact = await aman.post(
      base,
      expense(aman, [], { splitType: "exact", amountMinor: 1000, participants: [{ userId: riya.userId, value: 999 }] }),
    );
    expect(badExact.status).toBe(422);
    expect(badExact.error?.code).toBe("VALIDATION");

    const percent = await aman.post<ExpenseResponse>(
      base,
      expense(aman, [], {
        splitType: "percent",
        amountMinor: 100_001,
        participants: [
          { userId: aman.userId, value: 33.33 },
          { userId: riya.userId, value: 33.33 },
          { userId: karan.userId, value: 33.34 },
        ],
      }),
    );
    expect(percent.status).toBe(201);
    expect(sum(percent.data.expense)).toBe(100_001);
    expect((await aman.post(base, expense(aman, [], { splitType: "percent", participants: [{ userId: aman.userId, value: 90 }] }))).status).toBe(422);

    const sharesRes = await aman.post<ExpenseResponse>(
      base,
      expense(aman, [], {
        splitType: "shares",
        amountMinor: 1_000,
        participants: [{ userId: aman.userId, value: 1 }, { userId: riya.userId, value: 1 }, { userId: karan.userId, value: 1 }],
      }),
    );
    expect(sum(sharesRes.data.expense)).toBe(1_000);
    expect(sharesRes.data.expense.splits.map((s) => s.value)).toEqual([1, 1, 1]);
  });

  it("validates payer, participants, stop and dates", async () => {
    const { aman, riya, base, d } = await group();
    const stranger = await newUser("Stranger");
    expect((await aman.post(base, expense(stranger, [aman]))).status).toBe(422);
    expect((await aman.post(base, expense(aman, [aman, stranger]))).status).toBe(422);
    expect((await aman.post(base, expense(aman, [aman, aman]))).status).toBe(422);
    expect((await aman.post(base, expense(aman, [], { participants: [] }))).status).toBe(422);
    expect((await aman.post(base, expense(aman, [aman], { participants: [{ userId: "bogus" }] }))).status).toBe(422);
    expect((await aman.post(base, expense(aman, [aman], { amountMinor: 0 }))).status).toBe(422);
    expect((await aman.post(base, expense(aman, [aman], { amountMinor: 12.5 }))).status).toBe(422);
    expect((await aman.post(base, expense(aman, [aman], { date: "2026-02-30" }))).status).toBe(422);
    expect((await aman.post(base, expense(aman, [aman], { stopId: "nope" }))).status).toBe(422);
    expect((await stranger.post(base, expense(stranger, [stranger]))).status).toBe(404);

    // stopId links to a stop; deleting the stop degrades it to null on read.
    const added = await aman.post<TripResponse>(`/api/trips/${d.trip.id}/stops`, { name: "Jaipur" });
    const stopId = added.data.trip.stops[1]?.id;
    const linked = await riya.post<ExpenseResponse>(base, expense(riya, [aman, riya], { stopId }));
    expect(linked.data.expense.stopId).toBe(stopId);
    await aman.delete(`/api/trips/${d.trip.id}/stops/${stopId}`);
    const list = await aman.get<ExpenseListResponse>(base);
    expect(list.data.expenses.find((e) => e.id === linked.data.expense.id)?.stopId).toBeNull();
  });

  it("lists by date desc then createdAt desc", async () => {
    const { aman, base } = await group();
    await aman.post(base, expense(aman, [aman], { title: "A", date: isoDay(-3) }));
    await aman.post(base, expense(aman, [aman], { title: "B", date: isoDay(-1) }));
    await aman.post(base, expense(aman, [aman], { title: "C", date: isoDay(-1) }));
    const list = await aman.get<ExpenseListResponse>(base);
    expect(list.data.expenses.map((e) => e.title)).toEqual(["C", "B", "A"]);
  });

  it("edits with optimistic concurrency and enforces edit/delete permissions", async () => {
    const { aman, riya, karan, base } = await group();
    const created = (await riya.post<ExpenseResponse>(base, expense(riya, [aman, riya, karan]))).data.expense;
    const url = `${base}/${created.id}`;

    // Karan neither created nor paid, and is not admin.
    expect((await karan.patch(url, { ...expense(riya, [aman, riya]), version: 1 })).status).toBe(403);
    expect((await karan.delete(url)).status).toBe(403);

    const edited = await riya.patch<ExpenseResponse>(url, { ...expense(riya, [riya, karan], { title: "Dinner at LMB" }), version: 1 });
    expect(edited.status).toBe(200);
    expect(edited.data.expense.version).toBe(2);
    expect(edited.data.expense.title).toBe("Dinner at LMB");
    expect(edited.data.expense.splits).toHaveLength(2);

    const stale = await riya.patch(url, { ...expense(riya, [riya]), version: 1 });
    expect(stale.status).toBe(409);
    expect(stale.error?.code).toBe("CONFLICT");
    expect((stale.error?.details as { latest: ExpenseDTO }).latest.version).toBe(2);
    expect((stale.error?.details as { latest: ExpenseDTO }).latest.title).toBe("Dinner at LMB");

    // Admin can edit anyone's expense; payer (changed to Karan) can then delete.
    const byAdmin = await aman.patch<ExpenseResponse>(url, { ...expense(karan, [riya, karan]), version: 2 });
    expect(byAdmin.status).toBe(200);
    expect((await karan.delete(url)).status).toBe(200);
    expect((await karan.delete(url)).status).toBe(404);
    expect((await aman.patch(`${base}/000000000000000000000000`, { ...expense(aman, [aman]), version: 1 })).status).toBe(404);
  });

  it("two parallel edits of the same version: exactly one 200 and one 409", async () => {
    const { aman, riya, base } = await group();
    const created = (await riya.post<ExpenseResponse>(base, expense(riya, [aman, riya]))).data.expense;
    const url = `${base}/${created.id}`;
    const [a, b] = await Promise.all([
      riya.patch(url, { ...expense(riya, [aman, riya], { title: "Riya's edit" }), version: 1 }),
      aman.patch(url, { ...expense(riya, [aman, riya], { title: "Aman's edit" }), version: 1 }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const list = await aman.get<ExpenseListResponse>(base);
    expect(list.data.expenses[0]?.version).toBe(2);
  });

  it("closed trips reject expense mutations", async () => {
    const { aman, riya, base, d } = await group();
    const created = (await riya.post<ExpenseResponse>(base, expense(riya, [aman, riya]))).data.expense;
    await aman.post(`/api/trips/${d.trip.id}/close`);
    for (const res of [
      await riya.post(base, expense(riya, [riya])),
      await riya.patch(`${base}/${created.id}`, { ...expense(riya, [riya]), version: 1 }),
      await riya.delete(`${base}/${created.id}`),
    ]) {
      expect(res.status).toBe(409);
      expect(res.error?.code).toBe("TRIP_CLOSED");
    }
    expect((await riya.get(base)).status).toBe(200);
    await aman.post(`/api/trips/${d.trip.id}/reopen`);
    expect((await riya.post(base, expense(riya, [riya]))).status).toBe(201);
  });
});

describe("late-joiner / early-leaver rule (via the API)", () => {
  it("runs the whole flow", async () => {
    const aman = await newUser("Aman"); // admin
    const karan = await newUser("Karan"); // non-admin, on the trip from day 1
    const neha = await newUser("Neha"); // joins late
    const d = await createTrip(aman, { startDate: isoDay(-5), endDate: isoDay(2) });
    const base = `/api/trips/${d.trip.id}/expenses`;
    await join(karan, d.trip.joinCode);
    await setWindow(aman, d.trip.id, karan.userId, d.trip.startDate);

    // Neha joins today: her window starts today.
    await join(neha, d.trip.joinCode);
    const detail = (await aman.get<TripDetailResponse>(`/api/trips/${d.trip.id}`)).data;
    const nehaMember = detail.members.find((m) => m.userId === neha.userId);
    expect(nehaMember?.effectiveFrom).toBe(isoDay(0));

    // She is not a default participant for an expense three days ago...
    const earlier = isoDay(-3);
    const defaults = defaultParticipantIds(detail.members, earlier);
    expect(defaults).toEqual(expect.arrayContaining([aman.userId, karan.userId]));
    expect(defaults).not.toContain(neha.userId);
    // ...but is for today.
    expect(defaultParticipantIds(detail.members, isoDay(0))).toContain(neha.userId);

    // A non-admin including her on the earlier date is refused, naming her and why.
    const body = expense(karan, [aman, karan, neha], { date: earlier, title: "Camel safari" });
    const rejected = await karan.post(base, body);
    expect(rejected.status).toBe(403);
    expect(rejected.error?.code).toBe("FORBIDDEN");
    expect(rejected.error?.message).toMatch(/Neha joined on/);
    expect(rejected.error?.message).toMatch(/admin/);

    // An admin may include her explicitly; it's recorded as an override.
    const accepted = await aman.post<ExpenseResponse>(base, body);
    expect(accepted.status).toBe(201);
    expect(accepted.data.expense.overrideUserIds).toEqual([neha.userId]);
    expect(accepted.data.expense.splits).toHaveLength(3);

    // The payer (non-admin) may edit it and keep the existing override.
    const keep = await karan.patch<ExpenseResponse>(`${base}/${accepted.data.expense.id}`, {
      ...body,
      title: "Camel safari (sunset)",
      version: 1,
    });
    expect(keep.status).toBe(200);
    expect(keep.data.expense.overrideUserIds).toEqual([neha.userId]);
    // Moving the date to when she's eligible clears the override.
    const moved = await karan.patch<ExpenseResponse>(`${base}/${accepted.data.expense.id}`, {
      ...body,
      date: isoDay(0),
      version: 2,
    });
    expect(moved.data.expense.overrideUserIds).toEqual([]);

    // Neha (non-admin) adding today's expense with herself is fine.
    expect((await neha.post(base, expense(neha, [neha, karan], { date: isoDay(0) }))).status).toBe(201);

    // Neha leaves early (today) → an expense for tomorrow can't include her (non-admin)...
    await neha.post(`/api/trips/${d.trip.id}/leave`);
    const tomorrow = expense(karan, [karan, neha], { date: isoDay(1) });
    const afterLeave = await karan.post(base, tomorrow);
    expect(afterLeave.status).toBe(403);
    expect(afterLeave.error?.message).toMatch(/Neha left after/);
    // ...today still can (inclusive window)...
    expect((await karan.post(base, expense(karan, [karan, neha], { date: isoDay(0) }))).status).toBe(201);
    // ...an admin can still include her explicitly...
    const adminTomorrow = await aman.post<ExpenseResponse>(base, tomorrow);
    expect(adminTomorrow.status).toBe(201);
    expect(adminTomorrow.data.expense.overrideUserIds).toEqual([neha.userId]);
    // ...a left member can't add expenses, but may still pay (paidBy any window).
    expect((await neha.post(base, expense(neha, [neha], { date: isoDay(0) }))).status).toBe(403);
    expect((await karan.post(base, expense(neha, [karan], { date: isoDay(1) }))).status).toBe(201);
  });

  it("admin backdating a member's window changes eligibility (fixed cost dated before the trip)", async () => {
    const aman = await newUser("Aman");
    const riya = await newUser("Riya");
    const d = await createTrip(aman, { startDate: isoDay(2), endDate: isoDay(6) });
    await join(riya, d.trip.joinCode);
    const base = `/api/trips/${d.trip.id}/expenses`;
    const hotel = expense(riya, [aman, riya], { date: isoDay(-10), title: "Hotel booking", isFixed: true, category: "stay" });
    expect((await riya.post(base, hotel)).status).toBe(403);
    await setWindow(aman, d.trip.id, aman.userId, isoDay(-10));
    await setWindow(aman, d.trip.id, riya.userId, isoDay(-10));
    const ok = await riya.post<ExpenseResponse>(base, hotel);
    expect(ok.status).toBe(201);
    expect(ok.data.expense.isFixed).toBe(true);
    expect(ok.data.expense.overrideUserIds).toEqual([]);
  });
});
