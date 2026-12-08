import type { PaymentResponse } from "@/lib/contracts";
import { requireTripMember } from "@/server/guards";
import { handler, parseObjectId } from "@/server/http";
import { confirmPayment } from "@/server/services/payments";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = handler<{ id: string; paymentId: string }>(async (req, { params }): Promise<PaymentResponse> => {
  const ctx = await requireTripMember(req, params.id);
  return { payment: await confirmPayment(ctx, parseObjectId(params.paymentId, "Payment not found")) };
});
