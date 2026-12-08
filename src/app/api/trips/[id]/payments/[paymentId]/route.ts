import { requireTripMember } from "@/server/guards";
import { handler, parseObjectId } from "@/server/http";
import { deletePayment } from "@/server/services/payments";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const DELETE = handler<{ id: string; paymentId: string }>(async (req, { params }) => {
  const ctx = await requireTripMember(req, params.id);
  await deletePayment(ctx, parseObjectId(params.paymentId, "Payment not found"));
  return { ok: true };
});
