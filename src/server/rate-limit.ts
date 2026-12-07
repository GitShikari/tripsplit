import "server-only";
import { collections, isDuplicateKeyError } from "@/server/db";
import { ApiError } from "@/server/errors";

export interface RateLimitResult {
  ok: boolean;
  count: number;
  remaining: number;
  retryAfterSec: number;
}

/**
 * Fixed-window counter stored in Mongo so it holds across serverless instances.
 * A single atomic pipeline upsert either increments the live window or starts a
 * new one (expired docs may linger until the TTL monitor runs, so we check
 * `expiresAt` ourselves rather than trusting deletion).
 */
export async function consumeRateLimit(key: string, limit: number, windowSec: number): Promise<RateLimitResult> {
  const { rateLimits } = await collections();
  const now = new Date();
  const fresh = new Date(now.getTime() + windowSec * 1000);
  const live = { $gt: ["$expiresAt", now] };
  const pipeline = [
    {
      $set: {
        count: { $cond: [live, { $add: ["$count", 1] }, 1] },
        expiresAt: { $cond: [live, "$expiresAt", fresh] },
      },
    },
  ];
  let doc = null;
  for (let attempt = 0; attempt < 3 && !doc; attempt++) {
    try {
      doc = await rateLimits.findOneAndUpdate({ _id: key }, pipeline, { upsert: true, returnDocument: "after" });
    } catch (err) {
      // Two concurrent upserts of a new key: one loses with E11000; retrying hits the existing doc.
      if (!isDuplicateKeyError(err)) throw err;
    }
  }
  if (!doc) return { ok: true, count: 0, remaining: limit, retryAfterSec: 0 };
  const retryAfterSec = Math.max(0, Math.ceil((doc.expiresAt.getTime() - now.getTime()) / 1000));
  return { ok: doc.count <= limit, count: doc.count, remaining: Math.max(0, limit - doc.count), retryAfterSec };
}

/** Throws RATE_LIMITED (429, with Retry-After) once `key` exceeds `limit` hits in `windowSec`. */
export async function rateLimit(key: string, limit: number, windowSec: number, message?: string): Promise<void> {
  const r = await consumeRateLimit(key, limit, windowSec);
  if (!r.ok) {
    throw new ApiError("RATE_LIMITED", message ?? "Too many requests. Please wait a moment and try again.", {
      retryAfterSec: r.retryAfterSec,
    });
  }
}
