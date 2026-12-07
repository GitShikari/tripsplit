import "server-only";
import type { ObjectId } from "mongodb";
import { TRAVEL_MODE_LABELS, type CreateStopInput, type ReorderStopsInput, type UpdateStopInput } from "@/lib/contracts";
import { logActivity } from "@/server/activity";
import { collections } from "@/server/db";
import { ApiError, tripClosed, validation } from "@/server/errors";
import { assertActive, assertOpen, type MemberContext } from "@/server/guards";
import { newStop } from "@/server/services/trips";
import type { StopDoc, TripDoc } from "@/server/types";

/** Keeps the embedded array (and the document) bounded. */
export const MAX_STOPS = 100;

/**
 * Explains why a guarded single-document update matched nothing, by re-reading
 * the current state. Order matters: deleted trip → closed → specific reason.
 */
async function explainMiss(tripId: ObjectId, specific: (trip: TripDoc) => ApiError): Promise<never> {
  const { trips } = await collections();
  const trip = await trips.findOne({ _id: tripId });
  if (!trip) throw new ApiError("NOT_FOUND", "Trip not found");
  if (trip.status === "closed") throw tripClosed();
  throw specific(trip);
}

const modeLabel = (m: StopDoc["modeToNext"]) => TRAVEL_MODE_LABELS[m].split(" / ").pop()?.toLowerCase() ?? m;

/**
 * Insert is ONE atomic pipeline update: the insert position (after the anchor
 * stop, at the start, or before the destination) and the inherited travel
 * mode are resolved against the document as it is at write time. This gives
 * the same guarantee as compare-and-set + retry on routeVersion — "insert
 * after X" stays meaningful whatever else changed concurrently — without ever
 * failing under contention, so N parallel inserts all land.
 */
export async function addStop(ctx: MemberContext, input: CreateStopInput): Promise<TripDoc> {
  assertActive(ctx);
  assertOpen(ctx.trip);
  const { trips } = await collections();
  const tripId = ctx.trip._id;
  const { afterStopId, modeToNext, ...fields } = input;
  const stop = newStop({ ...fields, modeToNext: modeToNext ?? "car" });
  // The mode is resolved inside the update (inherit from the previous stop), so leave it out here.
  const stopWithoutMode: Partial<StopDoc> = { ...stop };
  delete stopWithoutMode.modeToNext;

  const posExpr =
    afterStopId === undefined
      ? { $subtract: [{ $size: "$stops" }, 1] }
      : afterStopId === null
        ? 0
        : { $add: [{ $indexOfArray: ["$stops.id", { $literal: afterStopId }] }, 1] };
  const modeExpr =
    modeToNext !== undefined
      ? { $literal: modeToNext }
      : { $cond: [{ $eq: ["$$pos", 0] }, "car", { $arrayElemAt: ["$stops.modeToNext", { $subtract: ["$$pos", 1] }] }] };

  const filter: Record<string, unknown> = {
    _id: tripId,
    status: "active",
    [`stops.${MAX_STOPS - 1}`]: { $exists: false },
  };
  if (typeof afterStopId === "string") filter["stops.id"] = afterStopId;

  const updated = await trips.findOneAndUpdate(
    filter,
    [
      {
        $set: {
          stops: {
            $let: {
              vars: { pos: posExpr },
              in: {
                $concatArrays: [
                  { $slice: ["$stops", "$$pos"] },
                  [{ $mergeObjects: [{ $literal: stopWithoutMode }, { modeToNext: modeExpr }] }],
                  { $slice: ["$stops", "$$pos", { $add: [{ $size: "$stops" }, 1] }] },
                ],
              },
            },
          },
          routeVersion: { $add: ["$routeVersion", 1] },
          rev: { $add: ["$rev", 1] },
          updatedAt: { $literal: new Date() },
        },
      },
    ],
    { returnDocument: "after" },
  );
  if (!updated) {
    return explainMiss(tripId, (trip) =>
      trip.stops.length >= MAX_STOPS
        ? validation(`A route can have at most ${MAX_STOPS} stops.`)
        : new ApiError("NOT_FOUND", "The stop you're inserting after no longer exists. Refresh the route and try again."),
    );
  }
  await logActivity(tripId, ctx.user, "stop.added", `${ctx.user.displayName} added a stop: ${stop.name}`);
  return updated;
}

/**
 * Field-level patch via arrayFilters: only the sent fields of the one stop are
 * $set, so concurrent edits to other stops (or other fields) never clobber.
 */
export async function updateStop(ctx: MemberContext, stopId: string, input: UpdateStopInput): Promise<TripDoc> {
  assertActive(ctx);
  assertOpen(ctx.trip);
  const { trips } = await collections();
  const tripId = ctx.trip._id;
  const $set: Record<string, unknown> = { updatedAt: new Date() };
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) $set[`stops.$[s].${key}`] = value;
  }
  const changed = Object.keys($set).length > 1;
  const updated = await trips.findOneAndUpdate(
    { _id: tripId, status: "active", "stops.id": stopId },
    { $set, ...(changed ? { $inc: { rev: 1 } } : {}) },
    { arrayFilters: [{ "s.id": stopId }], returnDocument: "after" },
  );
  if (!updated) return explainMiss(tripId, () => new ApiError("NOT_FOUND", "Stop not found"));
  if (changed) {
    const idx = updated.stops.findIndex((s) => s.id === stopId);
    const stop = updated.stops[idx];
    const next = updated.stops[idx + 1];
    const name = ctx.user.displayName;
    const message =
      input.modeToNext !== undefined && stop && next && Object.keys(input).length === 1
        ? `${name} changed ${stop.name} → ${next.name} to ${modeLabel(input.modeToNext)}`
        : `${name} updated the stop ${stop?.name ?? ""}`.trim();
    await logActivity(tripId, ctx.user, input.modeToNext !== undefined ? "stop.mode" : "stop.updated", message);
  }
  return updated;
}

/** `$pull` with the ≥ 2 stops guard inside the same atomic filter. */
export async function deleteStop(ctx: MemberContext, stopId: string): Promise<TripDoc> {
  assertActive(ctx);
  assertOpen(ctx.trip);
  const { trips } = await collections();
  const tripId = ctx.trip._id;
  const before = ctx.trip.stops.find((s) => s.id === stopId);
  const updated = await trips.findOneAndUpdate(
    { _id: tripId, status: "active", "stops.id": stopId, "stops.2": { $exists: true } },
    { $pull: { stops: { id: stopId } }, $inc: { routeVersion: 1, rev: 1 }, $set: { updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!updated) {
    return explainMiss(tripId, (trip) =>
      trip.stops.some((s) => s.id === stopId)
        ? validation("A route needs at least a start and an end, so this stop can't be removed.")
        : new ApiError("NOT_FOUND", "Stop not found"),
    );
  }
  await logActivity(tripId, ctx.user, "stop.removed", `${ctx.user.displayName} removed the stop ${before?.name ?? ""}`.trim());
  return updated;
}

/**
 * Compare-and-set on the client's routeVersion. The new array is built from
 * the stops as stored at write time (a pipeline $map over the ordered ids), so
 * a concurrent field edit — which doesn't bump routeVersion — is never lost.
 */
export async function reorderStops(ctx: MemberContext, input: ReorderStopsInput): Promise<TripDoc> {
  assertActive(ctx);
  assertOpen(ctx.trip);
  const { trips } = await collections();
  const { trip } = ctx;
  const conflict = (current: TripDoc) =>
    new ApiError("CONFLICT", "The route changed while you were editing. Refresh and try again.", {
      routeVersion: current.routeVersion,
    });
  if (trip.routeVersion !== input.routeVersion) throw conflict(trip);
  const ids = input.orderedIds;
  const current = new Set(trip.stops.map((s) => s.id));
  if (ids.length !== current.size || new Set(ids).size !== ids.length || !ids.every((id) => current.has(id))) {
    throw validation("orderedIds must list every stop exactly once.", { orderedIds: ["Must list every stop exactly once"] });
  }
  const updated = await trips.findOneAndUpdate(
    { _id: trip._id, status: "active", routeVersion: input.routeVersion },
    [
      {
        $set: {
          stops: {
            $map: {
              input: { $literal: ids },
              as: "sid",
              in: { $arrayElemAt: ["$stops", { $indexOfArray: ["$stops.id", "$$sid"] }] },
            },
          },
          routeVersion: { $add: ["$routeVersion", 1] },
          rev: { $add: ["$rev", 1] },
          updatedAt: { $literal: new Date() },
        },
      },
    ],
    { returnDocument: "after" },
  );
  if (!updated) return explainMiss(trip._id, conflict);
  await logActivity(trip._id, ctx.user, "stop.reordered", `${ctx.user.displayName} reordered the route`);
  return updated;
}
