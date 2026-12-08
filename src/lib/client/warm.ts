/**
 * Serverless functions cold-start per route. While a visitor is still reading the
 * landing page we ping the routes the demo will hit, so "Try the live demo" and the
 * trip screens that follow respond from warm functions with an open database connection.
 * The server answers these pings with 204 and runs no handler code.
 */
const PLACEHOLDER_ID = "000000000000000000000000";

const ROUTES: [method: "GET" | "POST", path: string][] = [
  ["POST", "/api/demo"],
  ["GET", "/api/auth/me"],
  ["GET", "/api/notifications"],
  ["GET", "/api/trips"],
  ["GET", `/api/trips/${PLACEHOLDER_ID}`],
  ["GET", `/api/trips/${PLACEHOLDER_ID}/rev`],
  ["GET", `/api/trips/${PLACEHOLDER_ID}/summary`],
  ["GET", `/api/trips/${PLACEHOLDER_ID}/expenses`],
  ["GET", `/api/trips/${PLACEHOLDER_ID}/activity`],
  ["GET", `/api/trips/${PLACEHOLDER_ID}/payments`],
];

let lastWarmedAt = 0;

export function warmDemoRoutes(): void {
  if (typeof window === "undefined") return;
  const now = Date.now();
  // Functions stay warm for a few minutes; don't re-ping on every render or hover.
  if (now - lastWarmedAt < 120_000) return;
  lastWarmedAt = now;
  for (const [method, path] of ROUTES) {
    void fetch(path, { method, headers: { "x-ts-warm": "1" }, credentials: "omit", keepalive: true }).catch(() => undefined);
  }
}
