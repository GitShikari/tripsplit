import type { RevResponse } from "@/lib/contracts";
import { requireUser } from "@/server/auth";
import { collections } from "@/server/db";
import { ApiError } from "@/server/errors";
import { handler, parseObjectId } from "@/server/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Polled every few seconds by every open tab: two indexed point reads, projected. */
export const GET = handler<{ id: string }>(async (req, { params }): Promise<RevResponse> => {
  const user = await requireUser(req);
  const tripId = parseObjectId(params.id, "Trip not found");
  const { trips, memberships } = await collections();
  const [trip, membership] = await Promise.all([
    trips.findOne({ _id: tripId }, { projection: { rev: 1 } }),
    memberships.findOne({ tripId, userId: user._id }, { projection: { _id: 1 } }),
  ]);
  if (!trip || !membership) throw new ApiError("NOT_FOUND", "Trip not found");
  return { rev: trip.rev };
});
