import type { TripDetailResponse } from "@/lib/contracts";
import { requireTripMember } from "@/server/guards";
import { handler } from "@/server/http";
import { regenerateJoinCode } from "@/server/services/trips";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = handler<{ id: string }>(async (req, { params }): Promise<TripDetailResponse> => {
  const ctx = await requireTripMember(req, params.id);
  return regenerateJoinCode(ctx);
});
