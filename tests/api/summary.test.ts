import { describe, expect, it } from "vitest";
import type { PaymentResponse, SummaryResponse } from "@/lib/contracts";
import { type Client, createTrip, isoDay, join, newUser, setWindow } from "../helpers/client";

/** The PDF's sample: Aman, Riya, Karan from day 1; Neha from day 4. */
async function pdfScenario() {
  const aman = await newUser("Aman");
  const riya = await newUser("Riya");
  const karan = await newUser("Karan");
  const neha = await newUser("Neha");
  const day = (n: number) => isoDay(n - 6); // day(6) = today
  const d = await createTrip(aman, { startDate: day(1), endDate: day(6) });
  for (const c of [riya, karan, neha]) await join(c, d.trip.joinCode);
  await setWindow(aman, d.trip.id, riya.userId, day(1));
  await setWindow(aman, d.trip.id, karan.userId, day(1));
  await setWindow(aman, d.trip.id, neha.userId, day(4));
  const base = `/api/trips/${d.trip.id}`;
  const add = async (by: Client, body: Record<string, unknown>) => {
    const res = await by.post(`${base}/expenses`, body);
    expect(res.status, res.text).toBe(201);
  };
  const three = [aman, riya, karan].map((c) => ({ userId: c.userId }));
  await add(aman, { title: "Jaipur hotel", amountMinor: 900_000, category: "stay", date: day(1), paidBy: aman.userId, splitType: "equal", participants: three, isFixed: true });
  await add(riya, { title: "Dinner", amountMinor: 240_000, category: "food", date: day(2), paidBy: riya.userId, splitType: "equal", participants: three });
  await add(karan, {
    title: "=HYPERLINK(\"http://x\")", amountMinor: 120_000, category: "transport", date: day(4), paidBy: karan.userId,
    splitType: "equal", participants: [...three, { userId: neha.userId }],
  });
  return { aman, riya, karan, neha, d, base };
}

describe("summary and settlement", () => {
  it("matches the PDF sample scenario", async () => {
    const { aman, riya, karan, neha, base } = await pdfScenario();
    const res = await neha.get<SummaryResponse>(`${base}/summary`);
    expect(res.status).toBe(200);
    const s = res.data.summary;
    expect(s.totalMinor).toBe(1_260_000);
    expect(s.expenseCount).toBe(3);
    expect(s.fixedMinor).toBe(900_000);
    expect(s.variableMinor).toBe(360_000);
    const net = Object.fromEntries(s.balances.map((b) => [b.userId, b.netMinor]));
    expect(net).toEqual({ [aman.userId]: 490_000, [riya.userId]: -170_000, [karan.userId]: -290_000, [neha.userId]: -30_000 });
    expect(s.balances.find((b) => b.userId === aman.userId)).toMatchObject({ paidMinor: 900_000, shareMinor: 410_000 });
    const plan = s.settlementPlan.map((t) => [t.fromUserId, t.toUserId, t.amountMinor]);
    expect(plan).toHaveLength(3);
    expect(plan).toEqual(
      expect.arrayContaining([
        [riya.userId, aman.userId, 170_000],
        [karan.userId, aman.userId, 290_000],
        [neha.userId, aman.userId, 30_000],
      ]),
    );
    expect(s.byCategory.find((c) => c.category === "stay")?.amountMinor).toBe(900_000);
    expect(s.byDay.at(-1)?.cumulativeMinor).toBe(1_260_000);
  });

  it("payments reduce the plan; payments allowed on closed trips; delete by creator or admin", async () => {
    const { aman, riya, karan, neha, base } = await pdfScenario();
    await aman.post(`${base}/close`);
    expect((await karan.post(`${base}/expenses`, {})).error?.code).toBe("TRIP_CLOSED");

    const pay = await karan.post<PaymentResponse>(`${base}/payments`, {
      fromUserId: karan.userId, toUserId: aman.userId, amountMinor: 290_000, method: "upi", date: isoDay(0),
    });
    expect(pay.status).toBe(201);
    expect(pay.data.payment).toMatchObject({ method: "upi", amountMinor: 290_000, createdBy: karan.userId, status: "pending" });
    // Confirming is allowed on a closed trip, like recording.
    expect((await aman.post(`${base}/payments/${pay.data.payment.id}/confirm`)).status).toBe(200);

    const after = (await aman.get<SummaryResponse>(`${base}/summary`)).data;
    expect(after.payments).toHaveLength(1);
    expect(after.summary.settlementPlan).toHaveLength(2);
    expect(after.summary.settlementPlan.some((t) => t.fromUserId === karan.userId)).toBe(false);
    expect(after.summary.balances.find((b) => b.userId === karan.userId)).toMatchObject({ netMinor: 0, settledSentMinor: 290_000 });

    expect(
      (await riya.post(`${base}/payments`, { fromUserId: riya.userId, toUserId: riya.userId, amountMinor: 1, date: isoDay(0) })).status,
    ).toBe(422);
    const stranger = await newUser("Stranger");
    expect(
      (await riya.post(`${base}/payments`, { fromUserId: stranger.userId, toUserId: riya.userId, amountMinor: 1, date: isoDay(0) })).status,
    ).toBe(422);

    const pid = pay.data.payment.id;
    expect((await neha.delete(`${base}/payments/${pid}`)).status).toBe(403);
    expect((await aman.delete(`${base}/payments/${pid}`)).status).toBe(200);
    expect((await aman.delete(`${base}/payments/${pid}`)).status).toBe(404);
    expect((await aman.get<SummaryResponse>(`${base}/summary`)).data.summary.settlementPlan).toHaveLength(3);
  });

  it("exports CSV with BOM, sections, per-member columns and formula-injection guard", async () => {
    const { aman, neha, base } = await pdfScenario();
    const res = await neha.get(`${base}/export`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="tripsplit-rajasthan\.csv"/);
    expect(res.text.charCodeAt(0)).toBe(0xfeff);
    const lines = res.text.slice(1).split("\r\n");
    expect(lines).toContain("Expenses");
    expect(lines).toContain("Balances");
    expect(lines).toContain("Settlement plan");
    const header = lines[lines.indexOf("Expenses") + 1] ?? "";
    expect(header).toBe("Date,Title,Category,Paid by,Amount (INR),Split type,Fixed cost,Aman share,Riya share,Karan share,Neha share");
    const hotel = lines.find((l) => l.includes("Jaipur hotel")) ?? "";
    expect(hotel).toBe(`${isoDay(-5)},Jaipur hotel,Stay,Aman,9000.00,equal,yes,3000.00,3000.00,3000.00,0.00`);
    const injected = lines.find((l) => l.includes("HYPERLINK")) ?? "";
    expect(injected).toContain(`"'=HYPERLINK(""http://x"")"`);
    const amanBalance = lines.find((l) => l.startsWith("Aman,9000.00")) ?? "";
    expect(amanBalance).toBe("Aman,9000.00,4100.00,0.00,0.00,4900.00");
    expect(lines.some((l) => l === "Riya,Aman,1700.00")).toBe(true);
    expect(lines.some((l) => l.endsWith(",-1700.00"))).toBe(true);
    void aman;
  });
});
