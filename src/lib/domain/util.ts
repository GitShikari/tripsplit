/**
 * Deterministic id ordering: plain UTF-16 code-unit comparison.
 * Deliberately NOT `localeCompare`, whose result depends on the runtime's ICU
 * data and locale — the server and the browser must agree byte-for-byte.
 */
export function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Largest amount (in minor units) accepted anywhere; matches `amountMinor` in contracts. */
export const MAX_AMOUNT_MINOR = 100_000_000_000;

export function isSafeInt(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n);
}
