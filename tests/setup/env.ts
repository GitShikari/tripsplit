import { randomBytes } from "node:crypto";
import { afterAll, inject } from "vitest";

process.env.MONGODB_URI = inject("mongoUri");
// A fresh database per test file keeps files independent while sharing one mongod.
process.env.MONGODB_DB = `test_${randomBytes(6).toString("hex")}`;
process.env.AUTH_SECRET ??= "vitest-secret-0123456789-abcdefghijklmnopqrstuvwxyz";

afterAll(async () => {
  const { closeDb } = await import("@/server/db");
  await closeDb();
});
