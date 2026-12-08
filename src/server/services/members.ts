import "server-only";
import type { ObjectId } from "mongodb";
import type { TripDetailResponse } from "@/lib/contracts";
import { logActivity } from "@/server/activity";
import { collections } from "@/server/db";
import { todayInTimeZone } from "@/server/dates";
import { ApiError, validation } from "@/server/errors";
import { assertAdmin, type MemberContext } from "@/server/guards";
import { assertRealDates } from "@/server/services/assert-dates";
import { buildTripDetail, freshTripDetail } from "@/server/services/trip-detail";
import type { MembershipDoc } from "@/server/types";

async function countActiveAdmins(tripId: ObjectId, excludeUserId?: ObjectId): Promise<number> {
  const { memberships } = await collections();
  return memberships.countDocuments({
    tripId,
    role: "admin",
    effectiveTo: null,
    ...(excludeUserId ? { userId: { $ne: excludeUserId } } : {}),
  });
}

async function displayNameOf(userId: ObjectId): Promise<string> {
  const { users } = await collections();
  const u = await users.findOne({ _id: userId }, { projection: { displayName: 1 } });
  return u?.displayName ?? "A member";
}

/**
 * Applies a membership change with a compare-and-set on the old values, then
 * verifies an active admin still exists; two admins demoting each other at the
 * same instant would otherwise leave the trip with none, so the loser is rolled back.
 */
async function casMembership(
  before: MembershipDoc,
  after: Pick<MembershipDoc, "role" | "effectiveFrom" | "effectiveTo">,
  requireAdminRemains: boolean,
  lastAdminMessage: string,
): Promise<void> {
  const { memberships } = await collections();
  const res = await memberships.updateOne(
    { _id: before._id, role: before.role, effectiveFrom: before.effectiveFrom, effectiveTo: before.effectiveTo },
    { $set: after },
  );
  if (res.matchedCount === 0) {
    throw new ApiError("CONFLICT", "This member was just changed by someone else. Refresh and try again.");
  }
  if (requireAdminRemains && (await countActiveAdmins(before.tripId)) === 0) {
    await memberships.updateOne(
      { _id: before._id },
      { $set: { role: before.role, effectiveFrom: before.effectiveFrom, effectiveTo: before.effectiveTo } },
    );
    throw validation(lastAdminMessage);
  }
}

export async function leaveTrip(ctx: MemberContext): Promise<TripDetailResponse> {
  const { trip, user, membership } = ctx;
  if (!ctx.isActive) return buildTripDetail(trip, user._id);
  const today = todayInTimeZone(trip.timezone);
  const effectiveTo = today < membership.effectiveFrom ? membership.effectiveFrom : today;
  const lastAdminMessage =
    "You're the only admin. Make another member an admin before you leave, so someone can still manage the trip.";
  let requireAdminRemains = false;
  if (membership.role === "admin" && (await countActiveAdmins(trip._id, user._id)) === 0) {
    const { memberships } = await collections();
    const othersActive = await memberships.countDocuments({
      tripId: trip._id,
      userId: { $ne: user._id },
      effectiveTo: null,
    });
    if (othersActive > 0) throw validation(lastAdminMessage);
    // A left admin has no admin powers, so letting the only admin leave would orphan the trip.
    throw validation("You're the only one on this trip. Delete it from Settings if you no longer need it.");
  } else if (membership.role === "admin") {
    requireAdminRemains = true;
  }
  await casMembership(
    membership,
    { role: membership.role, effectiveFrom: membership.effectiveFrom, effectiveTo },
    requireAdminRemains,
    lastAdminMessage,
  );
  const { trips } = await collections();
  await trips.updateOne({ _id: trip._id }, { $inc: { rev: 1 }, $set: { updatedAt: new Date() } });
  await logActivity(trip._id, user, "member.left", `${user.displayName} left the trip`);
  return freshTripDetail(trip._id, user._id);
}

export async function updateMember(
  ctx: MemberContext,
  target: ObjectId,
  input: { role?: "admin" | "member"; effectiveFrom?: string; effectiveTo?: string | null },
): Promise<TripDetailResponse> {
  assertAdmin(ctx, "change members");
  assertRealDates({ effectiveFrom: input.effectiveFrom, effectiveTo: input.effectiveTo });
  const { memberships, trips } = await collections();
  const { trip, user } = ctx;
  const before = await memberships.findOne({ tripId: trip._id, userId: target });
  if (!before) throw new ApiError("NOT_FOUND", "Member not found");

  const after = {
    role: input.role ?? before.role,
    effectiveFrom: input.effectiveFrom ?? before.effectiveFrom,
    effectiveTo: input.effectiveTo === undefined ? before.effectiveTo : input.effectiveTo,
  };
  if (after.effectiveTo !== null && after.effectiveTo < after.effectiveFrom) {
    throw validation("Leave date must be on or after join date", {
      effectiveTo: ["Leave date must be on or after join date"],
    });
  }
  if (
    after.role === before.role &&
    after.effectiveFrom === before.effectiveFrom &&
    after.effectiveTo === before.effectiveTo
  ) {
    return buildTripDetail(trip, user._id);
  }

  const name = await displayNameOf(target);
  const wasActiveAdmin = before.role === "admin" && before.effectiveTo === null;
  const willBeActiveAdmin = after.role === "admin" && after.effectiveTo === null;
  const losesAdmin = wasActiveAdmin && !willBeActiveAdmin;
  const lastAdminMessage = `${name} is the only active admin. Make someone else an admin first.`;
  if (losesAdmin && (await countActiveAdmins(trip._id, target)) === 0) throw validation(lastAdminMessage);

  await casMembership(before, after, losesAdmin, lastAdminMessage);
  await trips.updateOne({ _id: trip._id }, { $inc: { rev: 1 }, $set: { updatedAt: new Date() } });

  const parts: string[] = [];
  if (after.role !== before.role) parts.push(after.role === "admin" ? `made ${name} an admin` : `made ${name} a member`);
  if (after.effectiveFrom !== before.effectiveFrom) parts.push(`set ${name}'s start date to ${after.effectiveFrom}`);
  if (after.effectiveTo !== before.effectiveTo) {
    parts.push(after.effectiveTo === null ? `re-activated ${name}` : `marked ${name} as left after ${after.effectiveTo}`);
  }
  await logActivity(trip._id, user, "member.updated", `${user.displayName} ${parts.join(", ")}`);
  return freshTripDetail(trip._id, user._id);
}
