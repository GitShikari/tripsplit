import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { GlobalSetupContext } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    mongoUri: string;
  }
}

/** Single-node replica set (matches Atlas semantics), started once per `vitest run`. */
export default async function setup({ provide }: GlobalSetupContext): Promise<() => Promise<void>> {
  const rs = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  provide("mongoUri", rs.getUri());
  return async () => {
    await rs.stop();
  };
}
