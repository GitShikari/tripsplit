import "server-only";
import { randomInt } from "node:crypto";
import { ObjectId } from "mongodb";
import type {
  CreateTripInput,
  JoinPreviewResponse,
  TripDetailResponse,
  TripListItemDTO,
  UpdateTripInput,
} from "@/lib/contracts";
import { logActivity, q } from "@/server/activity";
import { collections, isDuplicateKeyError } from "@/server/db";
import { isValidDateStr, minDate, safeTimeZone, todayInTimeZone } from "@/server/dates";
import { memberStatus, toMemberDTO, toTripDTO } from "@/server/dto";
import { ApiError, validation } from "@/server/errors";
import { assertAdmin, type MemberContext } from "@/server/guards";
import type { MembershipDoc, StopDoc, TripDoc, UserDoc } from "@/server/types";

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

export function newStop(fields: Partial<StopDoc> & { name: string }): StopDoc {
  return {
    id: new ObjectId().toHexString(),
    name: fields.name,
    lat: fields.lat ?? null,
    lng: fields.lng ?? null,
    arrivalAt: fields.arrivalAt ?? null,
    departureAt: fields.departureAt ?? null,
    stayMinutes: fields.stayMinutes ?? null,
    notes: fields.notes ?? "",
    modeToNext: fields.modeToNext ?? "car",
  };
}

function assertRealDates(dates: Record<string, string | undefined | null>): void {
  for (const [field, value] of Object.entries(dates)) {
    if (value && !isValidDateStr(value)) throw validation(`${field}: not a real calendar date`, { [field]: ["Not a real calendar date"] });
  }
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

export async function createTrip(user: UserDoc, input: CreateTripInput): Promise<TripDetailResponse> {
  assertRealDates({ startDate: input.startDate, endDate: input.endDate });
  const timezone = safeTimeZone(input.timezone);
  const now = new Date();
  const trip = await insertTripWithUniqueCode({
    _id: new ObjectId(),
    name: input.name,
    startDate: input.startDate,
    endDate: input.endDate,
    baseCurrency: input.baseCurrency,
    timezone,
    status: "active",
    closedAt: null,
    closedBy: null,
    stops: [
      newStop({ name: input.origin, lat: input.originGeo?.lat, lng: input.originGeo?.lng }),
      newStop({ name: input.destination, lat: input.destinationGeo?.lat, lng: input.destinationGeo?.lng }),
    ],
    routeVersion: 1,
    rev: 1,
    isDemo: false,
    createdBy: user._id,
    createdAt: now,
    updatedAt: now,
  });
  const { memberships, trips } = await collections();
  try {
    await memberships.insertOne({
      _id: new ObjectId(),
      tripId: trip._id,
      userId: user._id,
      role: "admin",
      joinedAt: now,
      // The creator shares costs from day one even if they set the trip up late.
      effectiveFrom: minDate(todayInTimeZone(timezone, now), input.startDate),
      effectiveTo: null,
      createdAt: now,
    });
  } catch (err) {
    await trips.deleteOne({ _id: trip._id });
    throw err;
  }
  await logActivity(trip._id, user, "trip.created", `${user.displayName} created the trip ${q(trip.name)}`);
  return buildTripDetail(trip, user._id);
}

export async function listTrips(user: UserDoc): Promise<TripListItemDTO[]> {
  const { memberships, trips, expenses, payments } = await collections();
  const mine = await memberships.find({ userId: user._id }).toArray();
  if (mine.length === 0) return [];
  const tripIds = mine.map((m) => m.tripId);
  const uid = user._id;

  const [tripDocs, memberCounts, expenseAgg, paymentAgg] = await Promise.all([
    trips
      .find(
        { _id: { $in: tripIds } },
        {
          projection: {
            name: 1,
            startDate: 1,
            endDate: 1,
            baseCurrency: 1,
            status: 1,
            isDemo: 1,
            "stops.name": 1,
            updatedAt: 1,
          },
        },
      )
      .toArray(),
    memberships
      .aggregate<{ _id: ObjectId; n: number }>([
        { $match: { tripId: { $in: tripIds } } },
        { $group: { _id: "$tripId", n: { $sum: 1 } } },
      ])
      .toArray(),
    // Per trip: total spend, what I paid, and my share — one pass over the expenses.
    expenses
      .aggregate<{ _id: ObjectId; total: number; paid: number; share: number }>([
        { $match: { tripId: { $in: tripIds } } },
        {
          $group: {
            _id: "$tripId",
            total: { $sum: "$amountMinor" },
            paid: { $sum: { $cond: [{ $eq: ["$paidBy", uid] }, "$amountMinor", 0] } },
            share: {
              $sum: {
                $sum: {
                  $map: {
                    input: { $filter: { input: "$splits", as: "s", cond: { $eq: ["$$s.userId", uid] } } },
                    as: "s",
                    in: "$$s.amountMinor",
                  },
                },
              },
            },
          },
        },
      ])
      .toArray(),
    payments
      .aggregate<{ _id: ObjectId; sent: number; received: number }>([
        // Only confirmed payments count; legacy payments have no status and are confirmed.
        { $match: { tripId: { $in: tripIds }, status: { $ne: "pending" }, $or: [{ fromUserId: uid }, { toUserId: uid }] } },
        {
          $group: {
            _id: "$tripId",
            sent: { $sum: { $cond: [{ $eq: ["$fromUserId", uid] }, "$amountMinor", 0] } },
            received: { $sum: { $cond: [{ $eq: ["$toUserId", uid] }, "$amountMinor", 0] } },
          },
        },
      ])
      .toArray(),
  ]);

  const roleByTrip = new Map(mine.map((m) => [m.tripId.toHexString(), m.role]));
  const countByTrip = new Map(memberCounts.map((c) => [c._id.toHexString(), c.n]));
  const expByTrip = new Map(expenseAgg.map((e) => [e._id.toHexString(), e]));
  const payByTrip = new Map(paymentAgg.map((p) => [p._id.toHexString(), p]));

  const updatedAt = new Map(tripDocs.map((t) => [t._id.toHexString(), t.updatedAt ? t.updatedAt.getTime() : 0]));
  const items = tripDocs.map((t): TripListItemDTO => {
    const id = t._id.toHexString();
    const exp = expByTrip.get(id);
    const pay = payByTrip.get(id);
    const stops = t.stops ?? [];
    return {
      id,
      name: t.name,
      origin: stops[0]?.name ?? "",
      destination: stops[stops.length - 1]?.name ?? "",
      startDate: t.startDate,
      endDate: t.endDate,
      baseCurrency: t.baseCurrency,
      status: t.status,
      isDemo: Boolean(t.isDemo),
      memberCount: countByTrip.get(id) ?? 1,
      stopCount: stops.length,
      myRole: roleByTrip.get(id) ?? "member",
      totalMinor: exp?.total ?? 0,
      // Same identity as domain computeBalances: paid − share + settledSent − settledReceived.
      myNetMinor: (exp?.paid ?? 0) - (exp?.share ?? 0) + (pay?.sent ?? 0) - (pay?.received ?? 0),
    };
  });
  items.sort((a, b) => {
    if (a.status !== b.status) return a.status === "active" ? -1 : 1;
    if (a.startDate !== b.startDate) return a.startDate < b.startDate ? 1 : -1;
    return (updatedAt.get(b.id) ?? 0) - (updatedAt.get(a.id) ?? 0);
  });
  return items;
}

export async function updateTrip(ctx: MemberContext, input: UpdateTripInput): Promise<TripDetailResponse> {
  assertAdmin(ctx, "change trip settings");
  assertRealDates({ startDate: input.startDate, endDate: input.endDate });
  const { trip, user } = ctx;
  const startDate = input.startDate ?? trip.startDate;
  const endDate = input.endDate ?? trip.endDate;
  if (endDate < startDate) {
    throw validation("End date must be on or after start date", { endDate: ["End date must be on or after start date"] });
  }
  const { trips, expenses, payments } = await collections();
  const $set: Partial<TripDoc> = { updatedAt: new Date() };
  const changes: string[] = [];
  if (input.name !== undefined && input.name !== trip.name) {
    $set.name = input.name;
    changes.push(`renamed the trip to ${q(input.name)}`);
  }
  if (startDate !== trip.startDate || endDate !== trip.endDate) {
    $set.startDate = startDate;
    $set.endDate = endDate;
    changes.push(`changed the dates to ${startDate} → ${endDate}`);
  }
  if (input.baseCurrency !== undefined && input.baseCurrency !== trip.baseCurrency) {
    const [hasExpense, hasPayment] = await Promise.all([
      expenses.findOne({ tripId: trip._id }, { projection: { _id: 1 } }),
      payments.findOne({ tripId: trip._id }, { projection: { _id: 1 } }),
    ]);
    if (hasExpense || hasPayment) {
      throw validation("The currency can only be changed before any expenses or payments are added.", {
        baseCurrency: ["Can't change currency once expenses exist"],
      });
    }
    $set.baseCurrency = input.baseCurrency;
    changes.push(`changed the currency to ${input.baseCurrency}`);
  }
  if (changes.length === 0) return buildTripDetail(trip, user._id);
  const updated = await trips.findOneAndUpdate(
    { _id: trip._id },
    { $set, $inc: { rev: 1 } },
    { returnDocument: "after" },
  );
  if (!updated) throw new ApiError("NOT_FOUND", "Trip not found");
  await logActivity(trip._id, user, "trip.updated", `${user.displayName} ${changes.join(" and ")}`);
  return buildTripDetail(updated, user._id);
}

export async function deleteTrip(ctx: MemberContext): Promise<void> {
  assertAdmin(ctx, "delete the trip");
  const { trips, memberships, expenses, payments, activity } = await collections();
  const tripId = ctx.trip._id;
  await trips.deleteOne({ _id: tripId });
  await Promise.all([
    memberships.deleteMany({ tripId }),
    expenses.deleteMany({ tripId }),
    payments.deleteMany({ tripId }),
    activity.deleteMany({ tripId }),
  ]);
}

export async function setTripClosed(ctx: MemberContext, closed: boolean): Promise<TripDetailResponse> {
  assertAdmin(ctx, closed ? "close the trip" : "reopen the trip");
  const { trips } = await collections();
  const { trip, user } = ctx;
  const now = new Date();
  const updated = await trips.findOneAndUpdate(
    { _id: trip._id, status: closed ? "active" : "closed" },
    closed
      ? { $set: { status: "closed", closedAt: now, closedBy: user._id, updatedAt: now }, $inc: { rev: 1 } }
      : { $set: { status: "active", closedAt: null, closedBy: null, updatedAt: now }, $inc: { rev: 1 } },
    { returnDocument: "after" },
  );
  if (!updated) return freshTripDetail(trip._id, user._id); // already in the requested state
  await logActivity(
    trip._id,
    user,
    closed ? "trip.closed" : "trip.reopened",
    closed ? `${user.displayName} closed the trip` : `${user.displayName} reopened the trip`,
  );
  return buildTripDetail(updated, user._id);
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

// ───────────────────────────── members ─────────────────────────────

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
