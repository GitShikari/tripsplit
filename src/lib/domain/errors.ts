/**
 * Error thrown by the domain library. `message` is written for end users (the
 * API maps a DomainError to a 422 VALIDATION response and shows the message).
 */
export type DomainErrorCode =
  /** Amount is not a positive integer within the allowed range. */
  | "INVALID_AMOUNT"
  /** Split input is inconsistent (bad values, totals don't match, ...). */
  | "INVALID_SPLIT"
  /** Participant list is empty or contains duplicates / blank ids. */
  | "INVALID_PARTICIPANTS"
  /** Balances don't sum to zero (corrupt data or a programming error). */
  | "UNBALANCED"
  /** A calendar date is not a valid "YYYY-MM-DD". */
  | "INVALID_DATE";

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(code: DomainErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    if (details !== undefined) this.details = details;
    // Keeps `instanceof` working even when compiled down to ES5 classes.
    Object.setPrototypeOf(this, DomainError.prototype);
  }
}

export function isDomainError(e: unknown): e is DomainError {
  return e instanceof DomainError;
}
