import "server-only";
import { ObjectId } from "mongodb";
import type { CreateTripInput, TripDetailResponse, TripListItemDTO, UpdateTripInput } from "@/lib/contracts";
import { logActivity, q } from "@/server/activity";
import { collections } from "@/server/db";
import { minDate, safeTimeZone, todayInTimeZone } from "@/server/dates";
import { ApiError, validation } from "@/server/errors";
import { assertAdmin, type MemberContext } from "@/server/guards";
import { assertRealDates } from "@/server/services/assert-dates";
import { insertTripWithUniqueCode } from "@/server/services/join";
import { buildTripDetail, freshTripDetail } from "@/server/services/trip-detail";
import type { StopDoc, TripDoc, UserDoc } from "@/server/types";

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
