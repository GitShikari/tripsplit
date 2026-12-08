import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // The real package throws outside a React Server environment.
      "server-only": path.resolve(__dirname, "tests/stubs/server-only.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "html"],
      include: ["src/lib/**", "src/server/**", "src/app/api/**"],
      exclude: ["**/*.test.ts", "src/lib/client/**"],
      // Floors sit a few points under the measured figures so a real drop fails CI.
      thresholds: { lines: 90, statements: 90, functions: 88, branches: 82 },
    },
    testTimeout: 60_000,
    hookTimeout: 120_000,
    pool: "forks",
    poolOptions: { forks: { singleFork: true } },
    // One in-memory MongoDB replica set for the whole run; each test file gets its own database.
    globalSetup: ["tests/setup/global-setup.ts"],
    setupFiles: ["tests/setup/env.ts"],
  },
});
