import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import { ZodError, type ZodTypeAny, type z } from "zod";
import type { ApiErrorBody } from "@/lib/contracts";
import { DomainError } from "@/lib/domain";
import { ApiError } from "@/server/errors";
import { getDb, isDuplicateKeyError } from "@/server/db";

export interface RouteContext<P> {
  params: P;
}

type RouteFn<P> = (req: NextRequest, ctx: RouteContext<P>) => Promise<unknown>;

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const WARM_HEADER = "x-ts-warm";

/**
 * Wraps a route handler: CSRF checks for mutating requests, uniform error
 * rendering, and `Cache-Control: no-store` on every response.
 * The inner function may return a `Response` (used as-is) or any JSON-able value (→ 200).
 */
export function handler<P = Record<string, string>>(fn: RouteFn<P>) {
  return async (req: NextRequest, ctx: RouteContext<P>): Promise<Response> => {
    let res: Response;
    try {
      if (req.headers.get(WARM_HEADER) === "1") {
        // Warm-up ping from the landing page: boot this function and open the database
        // connection, but run no handler code, so the visitor's real request skips the cold start.
        await getDb();
        return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store, max-age=0" } });
      }
      if (!SAFE_METHODS.has(req.method.toUpperCase())) assertSameOrigin(req);
      const out = await fn(req, ctx ?? ({ params: {} } as RouteContext<P>));
      res = out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
    } catch (err) {
      res = errorResponse(err, req);
    }
    res.headers.set("Cache-Control", "no-store, max-age=0");
    return res;
  };
}

export function errorBody(code: ApiErrorBody["error"]["code"], message: string, details?: unknown): ApiErrorBody {
  return details === undefined ? { error: { code, message } } : { error: { code, message, details } };
}

export function errorResponse(err: unknown, req?: NextRequest): Response {
  if (err instanceof ApiError) {
    const res = NextResponse.json(errorBody(err.code, err.message, err.details), { status: err.status });
    const retry = retryAfterOf(err.details);
    if (retry !== null) res.headers.set("Retry-After", String(retry));
    return res;
  }
  if (err instanceof ZodError) {
    const flat = err.flatten();
    const first = Object.entries(flat.fieldErrors).find(([, v]) => Array.isArray(v) && v.length > 0);
    const message = first ? `${first[0]}: ${(first[1] as string[])[0]}` : (flat.formErrors[0] ?? "Invalid input");
    return NextResponse.json(
      errorBody("VALIDATION", message, { fieldErrors: flat.fieldErrors, formErrors: flat.formErrors }),
      { status: 422 },
    );
  }
  if (err instanceof DomainError) {
    return NextResponse.json(errorBody("VALIDATION", err.message, { code: err.code }), { status: 422 });
  }
  if (isDuplicateKeyError(err)) {
    return NextResponse.json(errorBody("CONFLICT", "That already exists."), { status: 409 });
  }
  console.error("[api] unhandled error", req ? `${req.method} ${req.nextUrl.pathname}` : "", err);
  return NextResponse.json(errorBody("INTERNAL", "Something went wrong on our side. Please try again."), {
    status: 500,
  });
}

function retryAfterOf(details: unknown): number | null {
  if (typeof details === "object" && details !== null && "retryAfterSec" in details) {
    const v = (details as { retryAfterSec: unknown }).retryAfterSec;
    if (typeof v === "number" && Number.isFinite(v)) return Math.max(1, Math.ceil(v));
  }
  return null;
}

function isJsonContentType(ct: string | null): boolean {
  if (!ct) return false;
  const type = ct.split(";")[0]?.trim().toLowerCase();
  return type === "application/json" || (type !== undefined && type.endsWith("+json"));
}

function requestHost(req: NextRequest): string {
  const raw = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  return (raw.split(",")[0] ?? "").trim();
}

/**
 * CSRF defence for cookie-authenticated mutations. A cross-site HTML form can
 * only send form/text content types, and any cross-origin fetch carries an
 * Origin header — so requiring JSON (when a body/content type is present) plus
 * a matching Origin blocks both.
 */
export function assertSameOrigin(req: NextRequest): void {
  const ct = req.headers.get("content-type");
  if (ct !== null && !isJsonContentType(ct)) {
    throw new ApiError("VALIDATION", "Requests must be sent as JSON (Content-Type: application/json).", undefined, 415);
  }
  if (req.headers.get("sec-fetch-site") === "cross-site") {
    throw new ApiError("FORBIDDEN", "Cross-site request blocked.");
  }
  const origin = req.headers.get("origin");
  if (origin !== null) {
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      throw new ApiError("FORBIDDEN", "Cross-site request blocked.");
    }
    const allowed = new Set([requestHost(req), req.nextUrl.host]);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL;
    if (appUrl) {
      try {
        allowed.add(new URL(appUrl).host);
      } catch {
        // Ignore a malformed NEXT_PUBLIC_APP_URL rather than failing every request.
      }
    }
    if (!allowed.has(originHost)) throw new ApiError("FORBIDDEN", "Cross-site request blocked.");
  }
}

const MAX_BODY_BYTES = 100_000;

/** Reads and validates a JSON body. Empty body is treated as `{}` so schemas with all-optional fields work. */
export async function parseBody<S extends ZodTypeAny>(req: NextRequest, schema: S): Promise<z.output<S>> {
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) throw new ApiError("VALIDATION", "Request body is too large.", undefined, 413);
  let raw: unknown = {};
  if (text.trim().length > 0) {
    if (!isJsonContentType(req.headers.get("content-type"))) {
      throw new ApiError("VALIDATION", "Requests must be sent as JSON (Content-Type: application/json).", undefined, 415);
    }
    try {
      raw = JSON.parse(text);
    } catch {
      throw new ApiError("VALIDATION", "Request body is not valid JSON.");
    }
  }
  return schema.parse(raw) as z.output<S>;
}

/** Parses a path id; malformed ids are reported as not found (never a 500). */
export function parseObjectId(value: unknown, what = "Not found"): ObjectId {
  if (typeof value === "string" && /^[a-f0-9]{24}$/i.test(value)) return new ObjectId(value);
  throw new ApiError("NOT_FOUND", what);
}

/** Like parseObjectId but for ids inside a request body → 422 instead of 404. */
export function bodyObjectId(value: string, field: string): ObjectId {
  if (/^[a-f0-9]{24}$/i.test(value)) return new ObjectId(value);
  throw new ApiError("VALIDATION", `${field}: unknown id`, { fieldErrors: { [field]: ["Unknown id"] } });
}

export function clientIp(req: NextRequest): string {
  const fromNext = (req as NextRequest & { ip?: string }).ip;
  if (fromNext) return fromNext;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip") ?? "unknown";
}
