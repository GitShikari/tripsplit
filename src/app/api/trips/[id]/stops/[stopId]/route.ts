import { updateStopSchema, type TripResponse } from "@/lib/contracts";
import { toTripDTO } from "@/server/dto";
import { assertOpen, requireTripMember } from "@/server/guards";
import { handler, parseBody } from "@/server/http";
import { deleteStop, updateStop } from "@/server/services/stops";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type P = { id: string; stopId: string };

export const PATCH = handler<P>(async (req, { params }): Promise<TripResponse> => {
  const ctx = await requireTripMember(req, params.id);
  // A closed trip answers TRIP_CLOSED before any body validation.
  assertOpen(ctx.trip);
  const input = await parseBody(req, updateStopSchema);
  return { trip: toTripDTO(await updateStop(ctx, params.stopId, input)) };
});

export const DELETE = handler<P>(async (req, { params }): Promise<TripResponse> => {
  const ctx = await requireTripMember(req, params.id);
  return { trip: toTripDTO(await deleteStop(ctx, params.stopId)) };
});
