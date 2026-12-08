import "server-only";
import { randomInt } from "node:crypto";
import { ObjectId } from "mongodb";
import type { JoinPreviewResponse, TripDetailResponse } from "@/lib/contracts";
import { logActivity } from "@/server/activity";
import { collections, isDuplicateKeyError } from "@/server/db";
import { todayInTimeZone } from "@/server/dates";
import { ApiError } from "@/server/errors";
import { assertAdmin, type MemberContext } from "@/server/guards";
import { buildTripDetail } from "@/server/services/trip-detail";
import type { TripDoc, UserDoc } from "@/server/types";

/** No 0/O, 1/I/L — codes are read aloud and typed from screenshots. */
export const JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const JOIN_CODE_LENGTH = 6;

export function generateJoinCode(): string {
  let code = "";
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) code += JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)];
  return code;
}

/** Join codes are case-insensitive; anything outside the alphabet can't match. */
export function normalizeJoinCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(code) ? code : null;
}

function isJoinCodeCollision(err: unknown): boolean {
  if (!isDuplicateKeyError(err)) return false;
  const kp = (err as { keyPattern?: Record<string, unknown> }).keyPattern;
  const msg = err instanceof Error ? err.message : "";
  return Boolean(kp && "joinCode" in kp) || msg.includes("joinCode");
}

/** Inserts a trip, retrying with a new join code on the (rare) unique collision. */
export async function insertTripWithUniqueCode(doc: Omit<TripDoc, "joinCode">): Promise<TripDoc> {
  const { trips } = await collections();
  for (let attempt = 0; attempt < 8; attempt++) {
    const trip: TripDoc = { ...doc, joinCode: generateJoinCode() };
    try {
      await trips.insertOne(trip);
      return trip;
    } catch (err) {
      if (!isJoinCodeCollision(err)) throw err;
    }
  }
  throw new Error("Could not allocate a unique join code");
}

export async function regenerateJoinCode(ctx: MemberContext): Promise<TripDetailResponse> {
  assertAdmin(ctx, "change the join code");
  const { trips } = await collections();
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const updated = await trips.findOneAndUpdate(
        { _id: ctx.trip._id },
        { $set: { joinCode: generateJoinCode(), updatedAt: new Date() }, $inc: { rev: 1 } },
        { returnDocument: "after" },
      );
      if (!updated) throw new ApiError("NOT_FOUND", "Trip not found");
      await logActivity(ctx.trip._id, ctx.user, "trip.join_code", `${ctx.user.displayName} generated a new invite code`);
      return buildTripDetail(updated, ctx.user._id);
    } catch (err) {
      if (!isJoinCodeCollision(err)) throw err;
    }
  }
  throw new Error("Could not allocate a unique join code");
}

// ───────────────────────────── joining ─────────────────────────────

async function tripByCode(rawCode: string): Promise<TripDoc> {
  const code = normalizeJoinCode(rawCode);
  if (!code) throw new ApiError("NOT_FOUND", "That invite code doesn't match any trip.");
  const { trips } = await collections();
  const trip = await trips.findOne({ joinCode: code });
  if (!trip) throw new ApiError("NOT_FOUND", "That invite code doesn't match any trip.");
  return trip;
}

export async function joinPreview(rawCode: string, user: UserDoc | null): Promise<JoinPreviewResponse> {
  const trip = await tripByCode(rawCode);
  const { memberships, users } = await collections();
  const mems = await memberships.find({ tripId: trip._id }).sort({ joinedAt: 1 }).toArray();
  const names = await users
    .find({ _id: { $in: mems.slice(0, 20).map((m) => m.userId) } }, { projection: { displayName: 1 } })
    .toArray();
  const nameById = new Map(names.map((u) => [u._id.toHexString(), u.displayName]));
  const preview: JoinPreviewResponse = {
    tripId: trip._id.toHexString(),
    name: trip.name,
    origin: trip.stops[0]?.name ?? "",
    destination: trip.stops[trip.stops.length - 1]?.name ?? "",
    startDate: trip.startDate,
    endDate: trip.endDate,
    status: trip.status,
    memberCount: mems.length,
    memberNames: mems
      .slice(0, 20)
      .map((m) => nameById.get(m.userId.toHexString()))
      .filter((n): n is string => typeof n === "string"),
  };
  if (user) preview.alreadyMember = mems.some((m) => m.userId.equals(user._id));
  return preview;
}

/**
 * Idempotent. A member who previously left is NOT re-activated by the link —
 * re-activation is an admin decision (clearing effectiveTo).
 */
export async function joinTrip(rawCode: string, user: UserDoc): Promise<{ tripId: string }> {
  const trip = await tripByCode(rawCode);
  const { memberships } = await collections();
  const existing = await memberships.findOne({ tripId: trip._id, userId: user._id });
  if (existing) return { tripId: trip._id.toHexString() };
  if (trip.status === "closed") {
    throw new ApiError("TRIP_CLOSED", "This trip is closed and isn't accepting new members.");
  }
  const now = new Date();
  try {
    await memberships.insertOne({
      _id: new ObjectId(),
      tripId: trip._id,
      userId: user._id,
      role: "member",
      joinedAt: now,
      effectiveFrom: todayInTimeZone(trip.timezone, now),
      effectiveTo: null,
      createdAt: now,
    });
  } catch (err) {
    // Double-click / two tabs: the unique (tripId, userId) index makes the second insert a no-op.
    if (isDuplicateKeyError(err)) return { tripId: trip._id.toHexString() };
    throw err;
  }
  const { trips } = await collections();
  await trips.updateOne({ _id: trip._id }, { $inc: { rev: 1 }, $set: { updatedAt: now } });
  await logActivity(trip._id, user, "member.joined", `${user.displayName} joined the trip`);
  return { tripId: trip._id.toHexString() };
}
