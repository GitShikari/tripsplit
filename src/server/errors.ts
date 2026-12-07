import "server-only";
import type { ErrorCode } from "@/lib/contracts";

export const STATUS_BY_CODE: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION: 422,
  CONFLICT: 409,
  TRIP_CLOSED: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

/** Thrown anywhere on the server; rendered by `handler()` as `{ error: { code, message, details } }`. */
export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly details?: unknown;
  readonly status: number;

  constructor(code: ErrorCode, message: string, details?: unknown, status?: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.details = details;
    this.status = status ?? STATUS_BY_CODE[code];
  }
}

export const notFound = (what = "Not found") => new ApiError("NOT_FOUND", what);
export const forbidden = (message: string) => new ApiError("FORBIDDEN", message);
export const validation = (message: string, fieldErrors?: Record<string, string[]>) =>
  new ApiError("VALIDATION", message, fieldErrors ? { fieldErrors } : undefined);
export const tripClosed = () =>
  new ApiError("TRIP_CLOSED", "This trip is closed. An admin can reopen it to make changes.");
