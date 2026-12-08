import type { TripDetailResponse } from "@/lib/contracts";
import { requireTripMember } from "@/server/guards";
import { handler } from "@/server/http";
import { leaveTrip } from "@/server/services/members";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = handler<{ id: string }>(async (req, { params }): Promise<TripDetailResponse> => {
  const ctx = await requireTripMember(req, params.id);
  return leaveTrip(ctx);
});
