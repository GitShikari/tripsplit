import type { SuggestionsResponse } from "@/lib/contracts";
import { ApiError } from "@/server/errors";
import { requireTripMember } from "@/server/guards";
import { handler } from "@/server/http";
import { suggestionsForStop } from "@/server/services/suggestions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type P = { id: string; stopId: string };

export const POST = handler<P>(async (req, { params }): Promise<SuggestionsResponse> => {
  const ctx = await requireTripMember(req, params.id);
  const stop = ctx.trip.stops.find((s) => s.id === params.stopId);
  if (!stop) throw new ApiError("NOT_FOUND", "Stop not found");
  return { suggestions: await suggestionsForStop(stop.name, ctx.user._id.toHexString()) };
});
