import "server-only";
import type { PaymentDTO, SummaryDTO } from "@/lib/contracts";
import { buildSummary } from "@/lib/domain";
import { collections } from "@/server/db";
import { toExpenseDTO, toPaymentDTO } from "@/server/dto";
import type { MemberContext } from "@/server/guards";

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
