import "server-only";
import type { DateStr } from "@/lib/contracts";

export { addDays, isValidDateStr } from "@/lib/domain";

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function safeTimeZone(tz: string | null | undefined): string {
  return tz && isValidTimeZone(tz) ? tz : DEFAULT_TIMEZONE;
}

/** Calendar day ("YYYY-MM-DD") of `now` in the given IANA zone. */
export function todayInTimeZone(tz: string, now: Date = new Date()): DateStr {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTimeZone(tz),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export const minDate = (a: DateStr, b: DateStr): DateStr => (a <= b ? a : b);
export const maxDate = (a: DateStr, b: DateStr): DateStr => (a >= b ? a : b);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-05" → "5 Dec 2026" for human-readable messages. */
export function prettyDate(date: DateStr): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${d ?? ""} ${MONTHS[(m ?? 1) - 1] ?? ""} ${y ?? ""}`.trim();
}
