import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import type {
  ApiErrorBody,
  AuthResponse,
  CreateTripInput,
  JoinResponse,
  TripDetailResponse,
  UserDTO,
} from "@/lib/contracts";

/**
 * Calls App Router handlers directly with NextRequest objects — no HTTP server.
 * Each Client is one browser: its own cookie jar and IP.
 */
type RouteModule = Record<string, unknown>;
type Handler = (req: NextRequest, ctx: { params: Record<string, string> }) => Promise<Response>;

const ROUTES: [string, () => Promise<RouteModule>][] = [
  ["/api/auth/signup", () => import("@/app/api/auth/signup/route")],
  ["/api/auth/login", () => import("@/app/api/auth/login/route")],
  ["/api/auth/logout", () => import("@/app/api/auth/logout/route")],
  ["/api/auth/me", () => import("@/app/api/auth/me/route")],
  ["/api/demo", () => import("@/app/api/demo/route")],
  ["/api/demo/switch", () => import("@/app/api/demo/switch/route")],
  ["/api/trips", () => import("@/app/api/trips/route")],
  ["/api/trips/:id", () => import("@/app/api/trips/[id]/route")],
  ["/api/trips/:id/rev", () => import("@/app/api/trips/[id]/rev/route")],
  ["/api/trips/:id/close", () => import("@/app/api/trips/[id]/close/route")],
  ["/api/trips/:id/reopen", () => import("@/app/api/trips/[id]/reopen/route")],
  ["/api/trips/:id/join-code", () => import("@/app/api/trips/[id]/join-code/route")],
  ["/api/trips/:id/leave", () => import("@/app/api/trips/[id]/leave/route")],
  ["/api/join/:code", () => import("@/app/api/join/[code]/route")],
  ["/api/trips/:id/members/:userId", () => import("@/app/api/trips/[id]/members/[userId]/route")],
  ["/api/trips/:id/stops", () => import("@/app/api/trips/[id]/stops/route")],
  ["/api/trips/:id/stops/order", () => import("@/app/api/trips/[id]/stops/order/route")],
  ["/api/trips/:id/stops/:stopId", () => import("@/app/api/trips/[id]/stops/[stopId]/route")],
  ["/api/trips/:id/expenses", () => import("@/app/api/trips/[id]/expenses/route")],
  ["/api/trips/:id/expenses/:expenseId", () => import("@/app/api/trips/[id]/expenses/[expenseId]/route")],
  ["/api/trips/:id/summary", () => import("@/app/api/trips/[id]/summary/route")],
  ["/api/trips/:id/payments", () => import("@/app/api/trips/[id]/payments/route")],
  ["/api/trips/:id/payments/:paymentId", () => import("@/app/api/trips/[id]/payments/[paymentId]/route")],
  ["/api/trips/:id/payments/:paymentId/confirm", () => import("@/app/api/trips/[id]/payments/[paymentId]/confirm/route")],
  ["/api/notifications", () => import("@/app/api/notifications/route")],
  ["/api/trips/:id/activity", () => import("@/app/api/trips/[id]/activity/route")],
  ["/api/geo/search", () => import("@/app/api/geo/search/route")],
  ["/api/trips/:id/stops/:stopId/suggestions", () => import("@/app/api/trips/[id]/stops/[stopId]/suggestions/route")],
  ["/api/trips/:id/export", () => import("@/app/api/trips/[id]/export/route")],
];

function match(pathname: string): { load: () => Promise<RouteModule>; params: Record<string, string> } {
  const segs = pathname.split("/").filter(Boolean);
  const candidates: { load: () => Promise<RouteModule>; params: Record<string, string>; dyn: number }[] = [];
  for (const [pattern, load] of ROUTES) {
    const p = pattern.split("/").filter(Boolean);
    if (p.length !== segs.length) continue;
    const params: Record<string, string> = {};
    let ok = true;
    let dyn = 0;
    p.forEach((part, i) => {
      const seg = segs[i] ?? "";
      if (part.startsWith(":")) {
        params[part.slice(1)] = decodeURIComponent(seg);
        dyn++;
      } else if (part !== seg) ok = false;
    });
    if (ok) candidates.push({ load, params, dyn });
  }
  // Static segments win over dynamic ones, as in Next's router.
  candidates.sort((a, b) => a.dyn - b.dyn);
  const best = candidates[0];
  if (!best) throw new Error(`No route for ${pathname}`);
  return best;
}

export interface ApiResult<T> {
  status: number;
  headers: Headers;
  text: string;
  /** Parsed JSON body (typed as the success shape; check `status` first). */
  data: T;
  error: ApiErrorBody["error"] | undefined;
}

export interface RequestOptions {
  headers?: Record<string, string>;
  /** Send this exact string as the body instead of JSON-encoding `body`. */
  rawBody?: string;
  /** Omit the default Origin / Content-Type headers. */
  bare?: boolean;
}

export const ORIGIN = "http://localhost:3000";

export class Client {
  readonly jar = new Map<string, string>();
  readonly ip = `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${randomBytes(1)[0]}`;
  user: UserDTO | null = null;

  async request<T = unknown>(method: string, path: string, body?: unknown, opts: RequestOptions = {}): Promise<ApiResult<T>> {
    const url = new URL(path, ORIGIN);
    const headers: Record<string, string> = { "x-forwarded-for": this.ip };
    if (!opts.bare && method !== "GET") {
      headers["origin"] = ORIGIN;
      headers["content-type"] = "application/json";
    }
    if (this.jar.size > 0) {
      headers["cookie"] = Array.from(this.jar.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
    }
    Object.assign(headers, opts.headers ?? {});
    const init: { method: string; headers: Record<string, string>; body?: string } = { method, headers };
    if (opts.rawBody !== undefined) init.body = opts.rawBody;
    else if (body !== undefined) init.body = JSON.stringify(body);
    const req = new NextRequest(url, init);

    const { load, params } = match(url.pathname);
    const mod = await load();
    const fn = mod[method] as Handler | undefined;
    if (typeof fn !== "function") throw new Error(`${method} not exported for ${url.pathname}`);
    const res = await fn(req, { params });

    for (const line of res.headers.getSetCookie()) {
      const [pair = "", ...attrs] = line.split(";");
      const eq = pair.indexOf("=");
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      const expired = attrs.some((a) => /^\s*max-age=0\s*$/i.test(a)) || value === "";
      if (expired) this.jar.delete(name);
      else this.jar.set(name, value);
    }

    // Decode manually: Response.text() would silently strip a UTF-8 BOM.
    const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(await res.arrayBuffer());
    let parsed: unknown = undefined;
    if ((res.headers.get("content-type") ?? "").includes("json") && text) parsed = JSON.parse(text);
    const error =
      typeof parsed === "object" && parsed !== null && "error" in parsed
        ? (parsed as ApiErrorBody).error
        : undefined;
    return { status: res.status, headers: res.headers, text, data: parsed as T, error };
  }

  get<T = unknown>(path: string, opts?: RequestOptions) {
    return this.request<T>("GET", path, undefined, opts);
  }
  post<T = unknown>(path: string, body?: unknown, opts?: RequestOptions) {
    return this.request<T>("POST", path, body ?? {}, opts);
  }
  patch<T = unknown>(path: string, body?: unknown, opts?: RequestOptions) {
    return this.request<T>("PATCH", path, body ?? {}, opts);
  }
  put<T = unknown>(path: string, body?: unknown, opts?: RequestOptions) {
    return this.request<T>("PUT", path, body ?? {}, opts);
  }
  delete<T = unknown>(path: string, opts?: RequestOptions) {
    return this.request<T>("DELETE", path, {}, opts);
  }

  get userId(): string {
    if (!this.user) throw new Error("client not signed in");
    return this.user.id;
  }
}

let counter = 0;

/** Signs up a fresh user (unique username) and returns a logged-in client. */
export async function newUser(displayName = "Tester"): Promise<Client> {
  const c = new Client();
  counter++;
  const username = `${displayName.toLowerCase().replace(/[^a-z0-9]/g, "")}_${counter}_${randomBytes(3).toString("hex")}`;
  const res = await c.post<AuthResponse>("/api/auth/signup", { username, password: "password123", displayName });
  if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${res.text}`);
  c.user = res.data.user;
  return c;
}

export function isoDay(offset = 0, tz = "Asia/Kolkata"): string {
  const now = new Date(Date.now() + offset * 86_400_000);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export async function createTrip(c: Client, overrides: Partial<CreateTripInput> = {}): Promise<TripDetailResponse> {
  const res = await c.post<TripDetailResponse>("/api/trips", {
    name: "Rajasthan",
    origin: "Delhi",
    destination: "Udaipur",
    startDate: isoDay(-5),
    endDate: isoDay(0),
    baseCurrency: "INR",
    timezone: "Asia/Kolkata",
    ...overrides,
  });
  if (res.status !== 201) throw new Error(`create trip failed: ${res.status} ${res.text}`);
  return res.data;
}

export async function join(c: Client, code: string): Promise<string> {
  const res = await c.post<JoinResponse>(`/api/join/${code}`);
  if (res.status !== 200) throw new Error(`join failed: ${res.status} ${res.text}`);
  return res.data.tripId;
}

/** Admin sets a member's window (used to model "joined on day N" without time travel). */
export async function setWindow(admin: Client, tripId: string, userId: string, effectiveFrom: string, effectiveTo?: string | null) {
  const body: Record<string, unknown> = { effectiveFrom };
  if (effectiveTo !== undefined) body.effectiveTo = effectiveTo;
  const res = await admin.patch<TripDetailResponse>(`/api/trips/${tripId}/members/${userId}`, body);
  if (res.status !== 200) throw new Error(`set window failed: ${res.status} ${res.text}`);
  return res.data;
}
