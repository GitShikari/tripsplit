import "server-only";
import { collections } from "@/server/db";

/** Lowercases, trims and collapses whitespace so "  New  Delhi" and "new delhi" share a cache entry. */
export function normalizeCacheKey(input: string): string {
  return input.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 300);
}

/** Returns the cached value or null if missing/expired. Never throws (a cache miss is always safe). */
export async function cacheGet<T>(namespace: string, key: string): Promise<T | null> {
  try {
    const { caches } = await collections();
    const doc = await caches.findOne({ _id: `${namespace}:${key}` });
    if (!doc || doc.expiresAt.getTime() <= Date.now()) return null;
    return doc.value as T;
  } catch (err) {
    console.error("[cache] get failed", namespace, err);
    return null;
  }
}

/** Upserts a value with a TTL. Failures are logged and swallowed. */
export async function cacheSet<T>(namespace: string, key: string, value: T, ttlSec: number): Promise<void> {
  try {
    const { caches } = await collections();
    const now = new Date();
    await caches.updateOne(
      { _id: `${namespace}:${key}` },
      { $set: { namespace, key, value, expiresAt: new Date(now.getTime() + ttlSec * 1000), createdAt: now } },
      { upsert: true },
    );
  } catch (err) {
    console.error("[cache] set failed", namespace, err);
  }
}
