"use client";

import { toast } from "sonner";
import type { ZodError } from "zod";
import { ApiClientError } from "./http";

const CODE_FALLBACKS: Record<string, string> = {
  UNAUTHENTICATED: "Your session has ended. Log in again to continue.",
  FORBIDDEN: "You don't have permission to do that.",
  NOT_FOUND: "We couldn't find that. It may have been deleted.",
  VALIDATION: "Some details need fixing. Check the highlighted fields.",
  CONFLICT: "Someone else changed this at the same time. Refresh and try again.",
  TRIP_CLOSED: "This trip is closed. Reopen it to make changes.",
  RATE_LIMITED: "Too many attempts. Wait a moment and try again.",
  INTERNAL: "Something went wrong on our side. Please try again.",
  NETWORK: "Couldn't reach TripSplit. Check your connection and try again.",
};

/** A human-readable message for any thrown value. */
export function errorMessage(e: unknown, fallback = "Something went wrong. Please try again."): string {
  if (e instanceof ApiClientError) return e.message || CODE_FALLBACKS[e.code] || fallback;
  if (e instanceof Error && e.message) return e.message;
  if (typeof e === "string" && e) return e;
  return fallback;
}

/** Shows an error toast. `title` names what failed ("Couldn't save expense"); the message says why. */
export function toastError(e: unknown, title?: string): void {
  const message = errorMessage(e);
  if (title) toast.error(title, { description: message });
  else toast.error(message);
}

export type FieldErrors = Record<string, string>;

/**
 * Extracts `details.fieldErrors` from a VALIDATION error as `{ field: firstMessage }`.
 * Returns null for any other error.
 */
export function serverFieldErrors(e: unknown): FieldErrors | null {
  if (!(e instanceof ApiClientError) || e.code !== "VALIDATION") return null;
  const details = e.details;
  if (typeof details !== "object" || details === null || !("fieldErrors" in details)) return null;
  const raw = (details as { fieldErrors: unknown }).fieldErrors;
  if (typeof raw !== "object" || raw === null) return null;
  const out: FieldErrors = {};
  for (const [field, msgs] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(msgs) && typeof msgs[0] === "string") out[field] = msgs[0];
    else if (typeof msgs === "string") out[field] = msgs;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Applies server VALIDATION field errors to a form via a setter. Returns true if any
 * were applied, so the caller can skip the generic toast:
 *
 *   if (!applyFieldErrors(e, (f, m) => setErrors((p) => ({ ...p, [f]: m })))) toastError(e);
 */
export function applyFieldErrors(e: unknown, setError: (field: string, message: string) => void): boolean {
  const fields = serverFieldErrors(e);
  if (!fields) return false;
  for (const [f, m] of Object.entries(fields)) setError(f, m);
  return true;
}

/** Flattens a client-side zod error into `{ "path.to.field": firstMessage }`. */
export function zodFieldErrors(error: ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
