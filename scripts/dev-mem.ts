/**
 * `npm run dev:mem` — Next dev server backed by an in-memory MongoDB replica set.
 *
 *   DEV_MEM_SEED=0      skip seeding the `demo` account
 *   SEED_PASSWORD=...   password for the seeded accounts (default: demo12345)
 *   DEV_MEM_DBPATH=dir  keep data on disk between runs
 *
 * Extra arguments are passed to `next dev` (e.g. `npm run dev:mem -- -p 3001`).
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const root = process.cwd();
const bin = (name: string) => path.join(root, "node_modules", ".bin", process.platform === "win32" ? `${name}.cmd` : name);

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: "inherit", env });
    child.on("exit", (code) => resolve(code ?? 1));
    child.on("error", () => resolve(1));
  });
}

async function main(): Promise<void> {
  const dbPath = process.env.DEV_MEM_DBPATH;
  if (dbPath) mkdirSync(dbPath, { recursive: true });
  const rs = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    ...(dbPath ? { instanceOpts: [{ dbPath, storageEngine: "wiredTiger" as const }] } : {}),
  });
  const uri = rs.getUri();
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    MONGODB_URI: uri,
    MONGODB_DB: process.env.MONGODB_DB || "tripsplit",
    AUTH_SECRET: process.env.AUTH_SECRET || "dev-mem-insecure-secret-0123456789-abcdefghijklmnop",
  };
  console.log(`\n[dev:mem] MongoDB replica set ready at ${uri}`);

  let stopping = false;
  let child: ChildProcess | null = null;
  const shutdown = async (code: number) => {
    if (stopping) return;
    stopping = true;
    if (child && child.exitCode === null) child.kill("SIGTERM");
    await rs.stop().catch(() => undefined);
    process.exit(code);
  };
  process.on("SIGINT", () => void shutdown(0));
  process.on("SIGTERM", () => void shutdown(0));

  if (process.env.DEV_MEM_SEED !== "0") {
    const password = process.env.SEED_PASSWORD || "demo12345";
    const code = await run(bin("tsx"), ["--conditions=react-server", "scripts/seed.ts"], { ...env, SEED_PASSWORD: password });
    if (code === 0) console.log(`[dev:mem] log in as "demo" / "${password}" (or use "Try the demo")\n`);
    else console.warn("[dev:mem] seeding failed; continuing without sample data\n");
  }

  child = spawn(bin("next"), ["dev", ...process.argv.slice(2)], { stdio: "inherit", env });
  child.on("exit", (code) => void shutdown(code ?? 0));
}

main().catch((err: unknown) => {
  console.error("[dev:mem] failed to start", err);
  process.exit(1);
});
