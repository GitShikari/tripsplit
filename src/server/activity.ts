import "server-only";
import { ObjectId } from "mongodb";
import { collections } from "@/server/db";

export interface Actor {
  _id: ObjectId;
  displayName: string;
}

/**
 * Appends a human-readable entry to the trip's activity feed.
 * Never throws: a logging failure must not fail the mutation that already happened.
 */
export async function logActivity(tripId: ObjectId, actor: Actor, type: string, message: string): Promise<void> {
  try {
    const { activity } = await collections();
    await activity.insertOne({
      _id: new ObjectId(),
      tripId,
      actorId: actor._id,
      actorName: actor.displayName,
      type,
      message: message.slice(0, 500),
      createdAt: new Date(),
    });
  } catch (err) {
    console.error("[activity] failed to log", type, err);
  }
}

/** Quote user-provided titles in activity messages. */
export const q = (s: string) => `"${s}"`;
