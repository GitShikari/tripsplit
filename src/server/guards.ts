import "server-only";
import type { NextRequest } from "next/server";
import type { ObjectId } from "mongodb";
import { requireUser } from "@/server/auth";
import { collections } from "@/server/db";
import { ApiError, tripClosed } from "@/server/errors";
import { parseObjectId } from "@/server/http";
import type { MembershipDoc, TripDoc, UserDoc } from "@/server/types";

export interface MemberContext {
  user: UserDoc;
  trip: TripDoc;
  membership: MembershipDoc;
  isAdmin: boolean;
  /** False once the member has left (effectiveTo set). Left members keep read access. */
  isActive: boolean;
}

const TRIP_NOT_FOUND = "Trip not found";

/**
 * Loads the trip and the caller's membership. Non-members (and malformed ids)
 * get 404 so trip existence isn't leaked.
 */
export async function requireMember(tripIdParam: unknown, user: UserDoc): Promise<MemberContext> {
  const tripId = parseObjectId(tripIdParam, TRIP_NOT_FOUND);
  const { trips, memberships } = await collections();
  const [trip, membership] = await Promise.all([
    trips.findOne({ _id: tripId }),
    memberships.findOne({ tripId, userId: user._id }),
  ]);
  if (!trip || !membership) throw new ApiError("NOT_FOUND", TRIP_NOT_FOUND);
  return {
    user,
    trip,
    membership,
    // Admin powers end when the member leaves; an active admin can re-activate them.
    isAdmin: membership.role === "admin" && membership.effectiveTo === null,
    isActive: membership.effectiveTo === null,
  };
}

/** requireUser + requireMember in one call. */
export async function requireTripMember(req: NextRequest, tripIdParam: unknown): Promise<MemberContext> {
  const user = await requireUser(req);
  return requireMember(tripIdParam, user);
}

export function assertAdmin(ctx: MemberContext, action = "do this"): void {
  if (!ctx.isAdmin) throw new ApiError("FORBIDDEN", `Only a trip admin can ${action}.`);
}

export function assertActive(ctx: MemberContext): void {
  if (!ctx.isActive) {
    throw new ApiError(
      "FORBIDDEN",
      "You've left this trip, so you can view it and record settlement payments but not change expenses or the route.",
    );
  }
}

export function assertOpen(trip: Pick<TripDoc, "status">): void {
  if (trip.status === "closed") throw tripClosed();
}

/** Every successful mutation bumps `rev` so polling clients resync. */
export async function bumpRev(tripId: ObjectId): Promise<void> {
  const { trips } = await collections();
  await trips.updateOne({ _id: tripId }, { $inc: { rev: 1 }, $set: { updatedAt: new Date() } });
}
