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

/** Payments the receiver hasn't confirmed don't count; legacy documents have no status and count. */
export const isConfirmed = (p: Pick<PaymentDoc, "status">) => p.status !== "pending";

async function namesOf(ids: ObjectId[]): Promise<(id: ObjectId) => string> {
  const { users } = await collections();
  const names = await users.find({ _id: { $in: ids } }, { projection: { displayName: 1 } }).toArray();
  return (id: ObjectId) => names.find((u) => u._id.equals(id))?.displayName ?? "A member";
}

/**
 * Any member (active or left) may record a payment, even on a closed trip — settling up happens after.
 * The receiver recording it ("I received this") confirms it at once; anyone else's record waits for the receiver.
 */
export async function createPayment(ctx: MemberContext, input: PaymentInput): Promise<PaymentDTO> {
  if (!isValidDateStr(input.date)) throw validation("date: not a real calendar date", { date: ["Not a real calendar date"] });
  const { memberships, payments } = await collections();
  const isHex = (s: string) => /^[a-f0-9]{24}$/i.test(s);
  if (!isHex(input.fromUserId) || !isHex(input.toUserId)) {
    throw validation("Both people must be members of this trip.");
  }
  const from = new ObjectId(input.fromUserId);
  const to = new ObjectId(input.toUserId);
  const mems = await memberships.find({ tripId: ctx.trip._id, userId: { $in: [from, to] } }).toArray();
  if (mems.length !== 2) throw validation("Both people must be members of this trip.");

  const now = new Date();
  const byReceiver = to.equals(ctx.user._id);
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
    createdAt: now,
    status: byReceiver ? "confirmed" : "pending",
    confirmedAt: byReceiver ? now : null,
    confirmedBy: byReceiver ? ctx.user._id : null,
  };
  await payments.insertOne(doc);
  await bumpRev(ctx.trip._id);
  const nameOf = await namesOf([from, to]);
  const amount = formatMinor(doc.amountMinor, ctx.trip.baseCurrency);
  const me = ctx.user.displayName;
  const message = byReceiver
    ? `${me} received ${amount} from ${nameOf(from)}`
    : from.equals(ctx.user._id)
      ? `${me} marked ${amount} as paid to ${nameOf(to)} (awaiting confirmation)`
      : `${me} recorded that ${nameOf(from)} paid ${nameOf(to)} ${amount} (awaiting confirmation)`;
  await logActivity(ctx.trip._id, ctx.user, "payment.created", message);
  return toPaymentDTO(doc);
}

/**
 * The receiver confirms they got the money; an admin may confirm on behalf of a member who
 * never opens the app. Idempotent, and allowed on closed trips and for left members, like recording.
 */
export async function confirmPayment(ctx: MemberContext, paymentId: ObjectId): Promise<PaymentDTO> {
  const { payments } = await collections();
  const existing = await payments.findOne({ _id: paymentId, tripId: ctx.trip._id });
  if (!existing) throw new ApiError("NOT_FOUND", "Payment not found");
  if (!existing.toUserId.equals(ctx.user._id) && !ctx.isAdmin) {
    throw new ApiError("FORBIDDEN", "Only the person who received this payment, or an admin, can confirm it.");
  }
  if (isConfirmed(existing)) return toPaymentDTO(existing);

  const updated = await payments.findOneAndUpdate(
    { _id: existing._id, status: "pending" },
    { $set: { status: "confirmed", confirmedAt: new Date(), confirmedBy: ctx.user._id } },
    { returnDocument: "after" },
  );
  if (!updated) {
    // Lost a race: someone else confirmed it (fine, idempotent) or declined it (gone).
    const latest = await payments.findOne({ _id: existing._id });
    if (!latest) throw new ApiError("NOT_FOUND", "This payment was declined or deleted in the meantime.");
    return toPaymentDTO(latest);
  }
  await bumpRev(ctx.trip._id);
  const nameOf = await namesOf([existing.fromUserId, existing.toUserId]);
  const amount = formatMinor(existing.amountMinor, ctx.trip.baseCurrency);
  const forSomeoneElse = !existing.toUserId.equals(ctx.user._id);
  await logActivity(
    ctx.trip._id,
    ctx.user,
    "payment.confirmed",
    `${ctx.user.displayName} confirmed ${nameOf(existing.fromUserId)}'s ${amount} payment${forSomeoneElse ? ` to ${nameOf(existing.toUserId)}` : ""}`,
  );
  return toPaymentDTO(updated);
}

/**
 * Delete: its creator or an admin (as before). The receiver may also delete a *pending*
 * payment — that is "I didn't receive this", logged as a decline.
 */
export async function deletePayment(ctx: MemberContext, paymentId: ObjectId): Promise<void> {
  const { payments } = await collections();
  const existing = await payments.findOne({ _id: paymentId, tripId: ctx.trip._id });
  if (!existing) throw new ApiError("NOT_FOUND", "Payment not found");
  const pending = !isConfirmed(existing);
  const isCreator = existing.createdBy.equals(ctx.user._id);
  const isReceiver = existing.toUserId.equals(ctx.user._id);
  const declining = pending && isReceiver && !isCreator;
  if (!ctx.isAdmin && !isCreator && !declining) {
    throw new ApiError(
      "FORBIDDEN",
      pending
        ? "Only the person who received this payment, the person who recorded it, or an admin can remove it."
        : "Only the person who recorded this payment, or an admin, can delete it.",
    );
  }
  // A non-admin receiver may only decline while it's still pending — not after a concurrent confirm.
  const filter = declining && !ctx.isAdmin ? { _id: existing._id, status: "pending" as const } : { _id: existing._id };
  const res = await payments.deleteOne(filter);
  if (res.deletedCount === 0) {
    if (declining) throw new ApiError("CONFLICT", "This payment was confirmed in the meantime, so it can't be declined.");
    return;
  }
  await bumpRev(ctx.trip._id);
  const amount = formatMinor(existing.amountMinor, ctx.trip.baseCurrency);
  const nameOf = await namesOf([existing.fromUserId, existing.toUserId]);
  const me = ctx.user.displayName;
  const [type, message] = declining
    ? ["payment.declined", `${me} declined ${nameOf(existing.fromUserId)}'s ${amount} payment`]
    : pending && isCreator
      ? ["payment.cancelled", `${me} cancelled a pending ${amount} payment to ${nameOf(existing.toUserId)}`]
      : ["payment.deleted", `${me} deleted a settlement payment of ${amount}`];
  await logActivity(ctx.trip._id, ctx.user, type, message);
}

/** Summary over every expense and confirmed payment; balances include left members. All maths in the domain lib. */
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
    // All payments are returned (the UI shows pending ones), but only confirmed ones move money.
    payments: paymentDTOs.filter((p) => p.status === "confirmed"),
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
