import { NextResponse } from "next/server";
import { createStopSchema, type TripResponse } from "@/lib/contracts";
import { toTripDTO } from "@/server/dto";
import { assertOpen, requireTripMember } from "@/server/guards";
import { handler, parseBody } from "@/server/http";
import { addStop } from "@/server/services/stops";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const ctx = await requireTripMember(req, params.id);
  // A closed trip answers TRIP_CLOSED before any body validation.
  assertOpen(ctx.trip);
  const input = await parseBody(req, createStopSchema);
  const trip = await addStop(ctx, input);
  return NextResponse.json<TripResponse>({ trip: toTripDTO(trip) }, { status: 201 });
});
