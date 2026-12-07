import "server-only";
import { ObjectId } from "mongodb";
import type { ActivityDTO, PaymentDTO, PaymentInput, SummaryDTO } from "@/lib/contracts";
import { buildSummary, formatMinor } from "@/lib/domain";
import { logActivity } from "@/server/activity";
import { collections } from "@/server/db";
import { isValidDateStr } from "@/server/dates";
import { toActivityDTO, toExpenseDTO, toPaymentDTO } from "@/server/dto";
import { ApiError, validation } from "@/server/errors";
import { bumpRev, type MemberContext } from "@/server/guards";
import type { PaymentDoc } from "@/server/types";

export async function listPayments(ctx: MemberContext): Promise<PaymentDTO[]> {
  const { payments } = await collections();
  const docs = await payments.find({ tripId: ctx.trip._id }).sort({ date: -1, createdAt: -1, _id: -1 }).toArray();
  return docs.map(toPaymentDTO);
}

/** Any member (active or left) may record a payment, even on a closed trip — settling up happens after. */
export async function createPayment(ctx: MemberContext, input: PaymentInput): Promise<PaymentDTO> {
  if (!isValidDateStr(input.date)) throw validation("date: not a real calendar date", { date: ["Not a real calendar date"] });
  const { memberships, users, payments } = await collections();
  const isHex = (s: string) => /^[a-f0-9]{24}$/i.test(s);
  if (!isHex(input.fromUserId) || !isHex(input.toUserId)) {
    throw validation("Both people must be members of this trip.");
  }
  const from = new ObjectId(input.fromUserId);
  const to = new ObjectId(input.toUserId);
  const mems = await memberships.find({ tripId: ctx.trip._id, userId: { $in: [from, to] } }).toArray();
  if (mems.length !== 2) throw validation("Both people must be members of this trip.");

  const doc: PaymentDoc = {
    _id: new ObjectId(),
    tripId: ctx.trip._id,
    fromUserId: from,
    toUserId: to,
    amountMinor: input.amountMinor,
    method: input.method,
    note: input.note,
    date: input.date,
    createdBy: ctx.user._id,
    createdAt: new Date(),
  };
  await payments.insertOne(doc);
  await bumpRev(ctx.trip._id);
  const names = await users.find({ _id: { $in: [from, to] } }, { projection: { displayName: 1 } }).toArray();
  const nameOf = (id: ObjectId) => names.find((u) => u._id.equals(id))?.displayName ?? "A member";
  await logActivity(
    ctx.trip._id,
    ctx.user,
    "payment.created",
    `${ctx.user.displayName} recorded that ${nameOf(from)} paid ${nameOf(to)} ${formatMinor(doc.amountMinor, ctx.trip.baseCurrency)}`,
  );
  return toPaymentDTO(doc);
}

export async function deletePayment(ctx: MemberContext, paymentId: ObjectId): Promise<void> {
  const { payments } = await collections();
  const existing = await payments.findOne({ _id: paymentId, tripId: ctx.trip._id });
  if (!existing) throw new ApiError("NOT_FOUND", "Payment not found");
  if (!ctx.isAdmin && !existing.createdBy.equals(ctx.user._id)) {
    throw new ApiError("FORBIDDEN", "Only the person who recorded this payment, or an admin, can delete it.");
  }
  const res = await payments.deleteOne({ _id: existing._id });
  if (res.deletedCount === 0) return;
  await bumpRev(ctx.trip._id);
  await logActivity(
    ctx.trip._id,
    ctx.user,
    "payment.deleted",
    `${ctx.user.displayName} deleted a settlement payment of ${formatMinor(existing.amountMinor, ctx.trip.baseCurrency)}`,
  );
}

/** Summary over every expense and payment; balances include left members. All maths in the domain lib. */
export async function tripSummary(ctx: MemberContext): Promise<{ summary: SummaryDTO; payments: PaymentDTO[] }> {
  const { expenses, payments, memberships } = await collections();
  const [expenseDocs, paymentDocs, mems] = await Promise.all([
    expenses.find({ tripId: ctx.trip._id }).sort({ date: 1, createdAt: 1 }).toArray(),
    payments.find({ tripId: ctx.trip._id }).sort({ date: -1, createdAt: -1 }).toArray(),
    memberships.find({ tripId: ctx.trip._id }).sort({ joinedAt: 1 }).toArray(),
  ]);
  const paymentDTOs = paymentDocs.map(toPaymentDTO);
  const summary = buildSummary({
    currency: ctx.trip.baseCurrency,
    memberIds: mems.map((m) => m.userId.toHexString()),
    expenses: expenseDocs.map((e) => toExpenseDTO(e)),
    payments: paymentDTOs,
  });
  return { summary, payments: paymentDTOs };
}

export async function listActivity(ctx: MemberContext, limit: number): Promise<ActivityDTO[]> {
  const { activity } = await collections();
  const docs = await activity
    .find({ tripId: ctx.trip._id })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .toArray();
  return docs.map(toActivityDTO);
}
