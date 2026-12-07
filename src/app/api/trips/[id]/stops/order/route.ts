import { reorderStopsSchema, type TripResponse } from "@/lib/contracts";
import { toTripDTO } from "@/server/dto";
import { assertOpen, requireTripMember } from "@/server/guards";
import { handler, parseBody } from "@/server/http";
import { reorderStops } from "@/server/services/stops";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const PUT = handler<{ id: string }>(async (req, { params }): Promise<TripResponse> => {
  const ctx = await requireTripMember(req, params.id);
  // A closed trip answers TRIP_CLOSED before any body validation.
  assertOpen(ctx.trip);
  const input = await parseBody(req, reorderStopsSchema);
  return { trip: toTripDTO(await reorderStops(ctx, input)) };
});
