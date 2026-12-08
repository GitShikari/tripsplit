import { updateTripSchema, type TripDetailResponse } from "@/lib/contracts";
import { requireTripMember } from "@/server/guards";
import { handler, parseBody } from "@/server/http";
import { buildTripDetail } from "@/server/services/trip-detail";
import { deleteTrip, updateTrip } from "@/server/services/trips";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type P = { id: string };

export const GET = handler<P>(async (req, { params }): Promise<TripDetailResponse> => {
  const ctx = await requireTripMember(req, params.id);
  return buildTripDetail(ctx.trip, ctx.user._id);
});

export const PATCH = handler<P>(async (req, { params }): Promise<TripDetailResponse> => {
  const ctx = await requireTripMember(req, params.id);
  const input = await parseBody(req, updateTripSchema);
  return updateTrip(ctx, input);
});

export const DELETE = handler<P>(async (req, { params }) => {
  const ctx = await requireTripMember(req, params.id);
  await deleteTrip(ctx);
  return { ok: true };
});
