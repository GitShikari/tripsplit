import { NextResponse } from "next/server";
import { paymentInputSchema, type PaymentListResponse, type PaymentResponse } from "@/lib/contracts";
import { requireTripMember } from "@/server/guards";
import { handler, parseBody } from "@/server/http";
import { createPayment, listPayments } from "@/server/services/payments";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type P = { id: string };

export const GET = handler<P>(async (req, { params }): Promise<PaymentListResponse> => {
  const ctx = await requireTripMember(req, params.id);
  return { payments: await listPayments(ctx) };
});

export const POST = handler<P>(async (req, { params }) => {
  const ctx = await requireTripMember(req, params.id);
  const input = await parseBody(req, paymentInputSchema);
  return NextResponse.json<PaymentResponse>({ payment: await createPayment(ctx, input) }, { status: 201 });
});
