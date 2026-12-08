import "server-only";
import type { ObjectId } from "mongodb";
import type { TripDetailResponse } from "@/lib/contracts";
import { collections } from "@/server/db";
import { memberStatus, toMemberDTO, toTripDTO } from "@/server/dto";
import { ApiError } from "@/server/errors";
import type { TripDoc, UserDoc } from "@/server/types";

export async function buildTripDetail(trip: TripDoc, userId: ObjectId): Promise<TripDetailResponse> {
  const { memberships, users } = await collections();
  const mems = await memberships.find({ tripId: trip._id }).sort({ joinedAt: 1, _id: 1 }).toArray();
  const userDocs = await users
    .find({ _id: { $in: mems.map((m) => m.userId) } }, { projection: { passwordHash: 0 } })
    .toArray();
  const byId = new Map(userDocs.map((u) => [u._id.toHexString(), u as UserDoc]));
  const mine = mems.find((m) => m.userId.equals(userId));
  if (!mine) throw new ApiError("NOT_FOUND", "Trip not found");
  return {
    trip: toTripDTO(trip),
    members: mems.map((m) => toMemberDTO(m, byId.get(m.userId.toHexString()))),
    me: { userId: userId.toHexString(), role: mine.role, status: memberStatus(mine) },
  };
}

/** Re-reads the trip (after a mutation) and builds the detail response. */
export async function freshTripDetail(tripId: ObjectId, userId: ObjectId): Promise<TripDetailResponse> {
  const { trips } = await collections();
  const trip = await trips.findOne({ _id: tripId });
  if (!trip) throw new ApiError("NOT_FOUND", "Trip not found");
  return buildTripDetail(trip, userId);
}
