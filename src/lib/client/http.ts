import type { ApiErrorBody, ErrorCode } from "@/lib/contracts";
import { ERROR_CODES } from "@/lib/contracts";

/** Client-only error codes in addition to the server's ErrorCode set. */
export type ClientErrorCode = ErrorCode | "NETWORK";

export class ApiClientError extends Error {
  readonly code: ClientErrorCode;
  readonly status: number;
  readonly details: unknown;

  constructor(code: ClientErrorCode, message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.details = details;
  }

  get isNetwork(): boolean {
    return this.code === "NETWORK";
  }
}

export function isApiClientError(e: unknown): e is ApiClientError {
  return e instanceof ApiClientError;
}

export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export interface ApiFetchOptions {
  method?: HttpMethod;
  body?: unknown;
  signal?: AbortSignal;
  /**
   * Redirect to /login on 401. Defaults to true for everything except /api/auth/* and
   * /api/join/* previews, which are expected to answer 401 for signed-out visitors.
   */
  redirectOn401?: boolean;
}

function isErrorBody(v: unknown): v is ApiErrorBody {
  if (typeof v !== "object" || v === null || !("error" in v)) return false;
  const err = (v as { error: unknown }).error;
  return typeof err === "object" && err !== null && "message" in err && "code" in err;
}

function isKnownCode(code: unknown): code is ErrorCode {
  return typeof code === "string" && (ERROR_CODES as readonly string[]).includes(code);
}

function fallbackCode(status: number): ErrorCode {
  if (status === 401) return "UNAUTHENTICATED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 409) return "CONFLICT";
  if (status === 422 || status === 400) return "VALIDATION";
  if (status === 429) return "RATE_LIMITED";
  return "INTERNAL";
}

let redirecting = false;

function redirectToLogin() {
  if (typeof window === "undefined" || redirecting) return;
  const { pathname, search } = window.location;
  if (pathname.startsWith("/login") || pathname.startsWith("/signup")) return;
  redirecting = true;
  const next = encodeURIComponent(pathname + search);
  window.location.assign(`/login?next=${next}`);
}

/**
 * Same-origin JSON fetch with typed errors. Every component goes through this
 * (via `api.*`), never raw `fetch`.
 */
export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  let body: string | undefined;
  if (method !== "GET") {
    // The API requires JSON content-type on every mutation as a CSRF defence.
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body ?? {});
  }

  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      body,
      credentials: "same-origin",
      cache: "no-store",
      signal: options.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    throw new ApiClientError(
      "NETWORK",
      offline
        ? "You're offline. Check your connection and try again."
        : "Couldn't reach TripSplit. Check your connection and try again.",
      0,
    );
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let data: unknown = undefined;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = undefined;
    }
  }

  if (!res.ok) {
    const isAuthPath = path.startsWith("/api/auth/") || path.startsWith("/api/join/");
    const shouldRedirect = options.redirectOn401 ?? !isAuthPath;
    if (res.status === 401 && shouldRedirect) redirectToLogin();

    if (isErrorBody(data)) {
      const { code, message, details } = data.error;
      throw new ApiClientError(isKnownCode(code) ? code : fallbackCode(res.status), message, res.status, details);
    }
    throw new ApiClientError(
      fallbackCode(res.status),
      res.status >= 500 ? "Something went wrong on our side. Please try again." : `Request failed (${res.status}).`,
      res.status,
    );
  }

  return data as T;
}
