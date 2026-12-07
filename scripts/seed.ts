/**
 * Creates the Rajasthan sample trip for a real, known account against MONGODB_URI.
 *
 *   SEED_PASSWORD=... npm run seed
 *
 * Accounts: `demo` (Aman, admin) plus `demo_riya`, `demo_karan`, `demo_neha`, all
 * with the same password (SEED_PASSWORD, or a random one printed below). Existing
 * accounts are reused and their password reset; every run adds a fresh trip.
 *
 * Run through tsx with `--conditions=react-server` so `server-only` resolves to its no-op build.
 */
import { randomBytes } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { closeDb } from "@/server/db";
import { createSampleTrip, ensureSeedUsers } from "@/server/services/demo";

async function main(): Promise<void> {
  loadEnvConfig(process.cwd());
  if (!process.env.MONGODB_URI) {
    console.error("MONGODB_URI is not set (put it in .env.local or the environment).");
    process.exitCode = 1;
    return;
  }
  const fromEnv = process.env.SEED_PASSWORD;
  if (fromEnv !== undefined && fromEnv.length < 8) {
    console.error("SEED_PASSWORD must be at least 8 characters.");
    process.exitCode = 1;
    return;
  }
  const password = fromEnv ?? randomBytes(9).toString("base64url");
  const { users, created } = await ensureSeedUsers(password);
  const trip = await createSampleTrip(users, { isDemo: false });

  console.log("Seeded the Rajasthan sample trip.");
  console.log(`  trip id:   ${trip._id.toHexString()}  (join code ${trip.joinCode})`);
  console.log(`  accounts:  demo (Aman, admin), demo_riya, demo_karan, demo_neha${created.length ? `  [created: ${created.join(", ")}]` : ""}`);
  console.log(fromEnv ? "  password:  (from SEED_PASSWORD)" : `  password:  ${password}`);
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
