import { NextResponse } from "next/server";
import { createTripSchema, type TripListResponse } from "@/lib/contracts";
import { requireUser } from "@/server/auth";
import { handler, parseBody } from "@/server/http";
import { createTrip, listTrips } from "@/server/services/trips";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = handler(async (req): Promise<TripListResponse> => {
  const user = await requireUser(req);
  return { trips: await listTrips(user) };
});

export const POST = handler(async (req) => {
  const user = await requireUser(req);
  const input = await parseBody(req, createTripSchema);
  return NextResponse.json(await createTrip(user, input), { status: 201 });
});
