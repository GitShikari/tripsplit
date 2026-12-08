import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import type {
  NotificationsResponse,
  PaymentListResponse,
  PaymentResponse,
  SummaryResponse,
  TripListResponse,
} from "@/lib/contracts";
import { Client, createTrip, isoDay, join, newUser } from "../helpers/client";

/** Aman (admin) paid 9,000 split three ways with Riya and Karan → each owes Aman 3,000. Neha is a member with no expenses. */
async function scenario() {
  const aman = await newUser("Aman");
  const riya = await newUser("Riya");
  const karan = await newUser("Karan");
  const neha = await newUser("Neha");
  const d = await createTrip(aman);
  for (const c of [riya, karan, neha]) await join(c, d.trip.joinCode);
  const base = `/api/trips/${d.trip.id}`;
  const res = await aman.post(`${base}/expenses`, {
    title: "Hotel", amountMinor: 900_000, category: "stay", date: isoDay(0), paidBy: aman.userId,
    splitType: "equal", participants: [aman, riya, karan].map((c) => ({ userId: c.userId })),
  });
  expect(res.status, res.text).toBe(201);
  return { aman, riya, karan, neha, tripId: d.trip.id, base };
}

const pay = (by: Client, base: string, from: Client, to: Client, amountMinor = 300_000) =>
  by.post<PaymentResponse>(`${base}/payments`, {
    fromUserId: from.userId, toUserId: to.userId, amountMinor, method: "upi", date: isoDay(0),
  });

async function summaryOf(c: Client, base: string) {
  const s = (await c.get<SummaryResponse>(`${base}/summary`)).data;
  const net = Object.fromEntries(s.summary.balances.map((b) => [b.userId, b.netMinor]));
  return { ...s, net };
}

describe("payment confirmation", () => {
  it("payer-recorded payments stay pending until the receiver confirms", async () => {
    const { aman, karan, base } = await scenario();
    const res = await pay(karan, base, karan, aman);
    expect(res.status).toBe(201);
    expect(res.data.payment).toMatchObject({ status: "pending", confirmedAt: null, confirmedBy: null });

    const before = await summaryOf(aman, base);
    expect(before.net[karan.userId]).toBe(-300_000);
    expect(before.summary.settlementPlan).toContainEqual({ fromUserId: karan.userId, toUserId: aman.userId, amountMinor: 300_000 });
    expect(before.payments).toHaveLength(1);
    expect(before.payments[0]?.status).toBe("pending");
    const listed = (await karan.get<PaymentListResponse>(`${base}/payments`)).data.payments;
    expect(listed[0]?.status).toBe("pending");

    const conf = await aman.post<PaymentResponse>(`${base}/payments/${res.data.payment.id}/confirm`);
    expect(conf.status).toBe(200);
    expect(conf.data.payment).toMatchObject({ status: "confirmed", confirmedBy: aman.userId });
    expect(conf.data.payment.confirmedAt).not.toBeNull();

    const after = await summaryOf(aman, base);
    expect(after.net[karan.userId]).toBe(0);
    expect(after.summary.settlementPlan.some((t) => t.fromUserId === karan.userId)).toBe(false);
    expect(after.summary.settlementPlan).toHaveLength(1);

    // Idempotent: confirming again changes nothing.
    const again = await aman.post<PaymentResponse>(`${base}/payments/${res.data.payment.id}/confirm`);
    expect(again.status).toBe(200);
    expect(again.data.payment.confirmedAt).toBe(conf.data.payment.confirmedAt);

    const activity = (await aman.get<{ activity: { message: string }[] }>(`${base}/activity`)).data.activity.map((a) => a.message);
    expect(activity).toContain("Karan marked ₹3,000.00 as paid to Aman (awaiting confirmation)");
    expect(activity).toContain("Aman confirmed Karan's ₹3,000.00 payment");
  });

  it("receiver-recorded payments are confirmed at once", async () => {
    const { aman, riya, base } = await scenario();
    const res = await pay(aman, base, riya, aman);
    expect(res.data.payment).toMatchObject({ status: "confirmed", confirmedBy: aman.userId });
    expect((await summaryOf(riya, base)).net[riya.userId]).toBe(0);
  });

  it("only the receiver or an admin can confirm", async () => {
    const { aman, riya, karan, neha, base } = await scenario();
    // Riya pays Karan (not the admin) so admin-confirm is a real fallback, not the receiver.
    const res = await pay(riya, base, riya, karan, 50_000);
    const url = `${base}/payments/${res.data.payment.id}/confirm`;
    expect((await neha.post(url)).status).toBe(403);
    expect((await riya.post(url)).status).toBe(403); // the payer can't confirm their own claim
    const outsider = await newUser("Outsider");
    expect((await outsider.post(url)).status).toBe(404);
    const byAdmin = await aman.post<PaymentResponse>(url);
    expect(byAdmin.status).toBe(200);
    expect(byAdmin.data.payment).toMatchObject({ status: "confirmed", confirmedBy: aman.userId });
  });

  it("receiver declines a pending payment; creator cancels one; neither touches balances", async () => {
    const { aman, riya, karan, neha, base } = await scenario();
    const first = await pay(karan, base, karan, aman);
    // A bystander can't delete someone else's pending payment.
    expect((await neha.delete(`${base}/payments/${first.data.payment.id}`)).status).toBe(403);
    // Make Riya the receiver so a non-admin receiver is exercised.
    const toRiya = await pay(karan, base, karan, riya, 10_000);
    expect((await riya.delete(`${base}/payments/${toRiya.data.payment.id}`)).status).toBe(200);
    const declined = (await aman.get<{ activity: { message: string }[] }>(`${base}/activity`)).data.activity.map((a) => a.message);
    expect(declined).toContain("Riya declined Karan's ₹100.00 payment");

    // Creator cancels their own pending payment.
    expect((await karan.delete(`${base}/payments/${first.data.payment.id}`)).status).toBe(200);
    const s = await summaryOf(aman, base);
    expect(s.payments).toHaveLength(0);
    expect(s.net[karan.userId]).toBe(-300_000);

    // Once confirmed, the receiver (not creator, not admin) can no longer delete it.
    const confirmed = await pay(karan, base, karan, riya, 10_000);
    expect((await riya.post(`${base}/payments/${confirmed.data.payment.id}/confirm`)).status).toBe(200);
    expect((await riya.delete(`${base}/payments/${confirmed.data.payment.id}`)).status).toBe(403);
    expect((await karan.delete(`${base}/payments/${confirmed.data.payment.id}`)).status).toBe(200);
  });

  it("treats a stored payment without a status as confirmed", async () => {
    const { aman, karan, tripId, base } = await scenario();
    const { collections } = await import("@/server/db");
    const { payments } = await collections();
    const legacy = {
      _id: new ObjectId(),
      tripId: new ObjectId(tripId),
      fromUserId: new ObjectId(karan.userId),
      toUserId: new ObjectId(aman.userId),
      amountMinor: 300_000,
      method: "cash" as const,
      note: "",
      date: isoDay(0),
      createdBy: new ObjectId(karan.userId),
      createdAt: new Date(),
    };
    await payments.insertOne(legacy);
    const s = await summaryOf(aman, base);
    expect(s.payments[0]).toMatchObject({ status: "confirmed", confirmedAt: null, confirmedBy: null });
    expect(s.net[karan.userId]).toBe(0);
    const list = (await karan.get<TripListResponse>("/api/trips")).data.trips;
    expect(list[0]?.myNetMinor).toBe(0);
    // Confirming a legacy payment is a no-op success.
    expect((await aman.post(`${base}/payments/${legacy._id.toHexString()}/confirm`)).status).toBe(200);
    const csv = (await aman.get(`${base}/export`)).text;
    expect(csv).toContain("Karan,0.00,3000.00,3000.00,0.00,0.00");
  });

  it("trips list and CSV ignore pending payments", async () => {
    const { aman, karan, base } = await scenario();
    await pay(karan, base, karan, aman);
    const list = (await karan.get<TripListResponse>("/api/trips")).data.trips;
    expect(list[0]?.myNetMinor).toBe(-300_000);
    const csv = (await aman.get(`${base}/export`)).text;
    expect(csv).toContain("Karan,0.00,3000.00,0.00,0.00,-3000.00");
    expect(csv).toContain("Karan,Aman,3000.00");
  });

  it("notifications list pending payments only for the receiver, across their trips", async () => {
    const { aman, riya, karan, base } = await scenario();
    expect((await new Client().get("/api/notifications")).status).toBe(401);

    const p1 = await pay(karan, base, karan, aman);
    await pay(riya, base, riya, aman, 100_000);
    // A trip Aman isn't in: its payments never reach him.
    const other = await createTrip(riya, { name: "Goa" });
    await join(karan, other.trip.joinCode);
    await pay(karan, `/api/trips/${other.trip.id}`, karan, riya, 5_000);

    const forAman = (await aman.get<NotificationsResponse>("/api/notifications")).data;
    expect(forAman.pendingCount).toBe(2);
    expect(forAman.pending).toHaveLength(2);
    expect(forAman.pending.every((n) => n.kind === "payment_pending" && n.tripName === "Rajasthan")).toBe(true);
    const karanItem = forAman.pending.find((n) => n.payment.id === p1.data.payment.id);
    expect(karanItem).toMatchObject({ fromName: "Karan", toName: "Aman", currency: "INR", id: `payment_pending:${p1.data.payment.id}` });

    const forKaran = (await karan.get<NotificationsResponse>("/api/notifications")).data;
    expect(forKaran.pendingCount).toBe(0);
    expect(forKaran.recent).toHaveLength(0);
    const forRiya = (await riya.get<NotificationsResponse>("/api/notifications")).data;
    expect(forRiya.pendingCount).toBe(1);
    expect(forRiya.pending[0]?.tripName).toBe("Goa");

    // After Aman confirms, Karan sees it as recently confirmed and Aman's count drops.
    await aman.post(`${base}/payments/${p1.data.payment.id}/confirm`);
    const karanAfter = (await karan.get<NotificationsResponse>("/api/notifications")).data;
    expect(karanAfter.recent).toHaveLength(1);
    expect(karanAfter.recent[0]).toMatchObject({ kind: "payment_confirmed", toName: "Aman" });
    expect(karanAfter.pendingCount).toBe(0);
    expect((await aman.get<NotificationsResponse>("/api/notifications")).data.pendingCount).toBe(1);
  });
});
