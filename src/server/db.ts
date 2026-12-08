import "server-only";
import { MongoClient, type Collection, type Db } from "mongodb";
import type {
  ActivityDoc,
  CacheDoc,
  ExpenseDoc,
  MembershipDoc,
  PaymentDoc,
  RateLimitDoc,
  TripDoc,
  UserDoc,
} from "@/server/types";

/**
 * One MongoClient per process, cached on globalThis so Next's dev hot reloads
 * and warm serverless invocations reuse the same connection pool.
 */
interface DbGlobal {
  clientPromise?: Promise<MongoClient>;
  clientUri?: string;
  /** Per database name, so tests can use a fresh db per file in one process. */
  indexPromises?: Map<string, Promise<void>>;
}

const g = globalThis as typeof globalThis & { __tripsplitDb?: DbGlobal };
const state: DbGlobal = (g.__tripsplitDb ??= {});

function mongoUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      "MONGODB_URI is not set. Point it at MongoDB (e.g. Atlas) or run `npm run dev:mem` for an in-memory database.",
    );
  }
  return uri;
}

export function dbName(): string {
  return process.env.MONGODB_DB || "tripsplit";
}

export function getClient(): Promise<MongoClient> {
  const uri = mongoUri();
  if (!state.clientPromise || state.clientUri !== uri) {
    const client = new MongoClient(uri, {
      // Serverless: many short-lived instances, each needing only a few sockets.
      maxPoolSize: 10,
      minPoolSize: 0,
      maxIdleTimeMS: 60_000,
      serverSelectionTimeoutMS: 10_000,
      appName: "tripsplit",
    });
    state.clientUri = uri;
    state.clientPromise = client.connect().catch((err: unknown) => {
      // Don't cache a failed connection; the next request retries.
      state.clientPromise = undefined;
      throw err;
    });
  }
  return state.clientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  const db = client.db(dbName());
  if (process.env.VERCEL) {
    // Indexes already exist after the first deploy; waiting on 14 no-op createIndex calls
    // would add their round trips to every cold start. Failures are retried next cold start.
    void ensureIndexes(db).catch(() => undefined);
  } else {
    await ensureIndexes(db);
  }
  return db;
}

/** Idempotent; runs once per process per database. */
export function ensureIndexes(db: Db): Promise<void> {
  state.indexPromises ??= new Map();
  const existing = state.indexPromises.get(db.databaseName);
  if (existing) return existing;
  const p = createIndexes(db).catch((err: unknown) => {
    state.indexPromises?.delete(db.databaseName);
    throw err;
  });
  state.indexPromises.set(db.databaseName, p);
  return p;
}

async function createIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("users").createIndex({ username: 1 }, { unique: true, name: "username_unique" }),
    db.collection("users").createIndex({ demoGroup: 1 }, { sparse: true, name: "demoGroup" }),
    db.collection("trips").createIndex({ joinCode: 1 }, { unique: true, name: "joinCode_unique" }),
    db
      .collection("memberships")
      .createIndex({ tripId: 1, userId: 1 }, { unique: true, name: "trip_user_unique" }),
    db.collection("memberships").createIndex({ userId: 1, tripId: 1 }, { name: "user_trip" }),
    db.collection("expenses").createIndex({ tripId: 1, date: -1, createdAt: -1 }, { name: "trip_date" }),
    db.collection("payments").createIndex({ tripId: 1, createdAt: -1 }, { name: "trip_created" }),
    db.collection("payments").createIndex({ toUserId: 1, status: 1 }, { name: "to_status" }),
    db.collection("payments").createIndex({ fromUserId: 1, confirmedAt: -1 }, { name: "from_confirmed" }),
    db.collection("activity").createIndex({ tripId: 1, createdAt: -1 }, { name: "trip_created" }),
    db.collection("caches").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "ttl" }),
    db.collection("rate_limits").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "ttl" }),
  ]);
}

export interface Collections {
  users: Collection<UserDoc>;
  trips: Collection<TripDoc>;
  memberships: Collection<MembershipDoc>;
  expenses: Collection<ExpenseDoc>;
  payments: Collection<PaymentDoc>;
  activity: Collection<ActivityDoc>;
  caches: Collection<CacheDoc>;
  rateLimits: Collection<RateLimitDoc>;
}

export function collectionsFor(db: Db): Collections {
  return {
    users: db.collection<UserDoc>("users"),
    trips: db.collection<TripDoc>("trips"),
    memberships: db.collection<MembershipDoc>("memberships"),
    expenses: db.collection<ExpenseDoc>("expenses"),
    payments: db.collection<PaymentDoc>("payments"),
    activity: db.collection<ActivityDoc>("activity"),
    caches: db.collection<CacheDoc>("caches"),
    rateLimits: db.collection<RateLimitDoc>("rate_limits"),
  };
}

/** Typed collection accessors (indexes guaranteed). */
export async function collections(): Promise<Collections> {
  return collectionsFor(await getDb());
}

/** For tests and scripts: close the shared client and forget cached state. */
export async function closeDb(): Promise<void> {
  const p = state.clientPromise;
  state.clientPromise = undefined;
  state.clientUri = undefined;
  state.indexPromises = undefined;
  if (p) {
    try {
      const client = await p;
      await client.close();
    } catch {
      // Connection never succeeded; nothing to close.
    }
  }
}

/** Mongo duplicate-key error (E11000). */
export function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code: unknown }).code === 11000;
}
