import type { DateStr } from "@/lib/contracts";
import { DomainError } from "./errors";

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

/** True for a real calendar date in "YYYY-MM-DD" form (rejects 2025-02-30). */
export function isValidDateStr(s: string): boolean {
  return dateStrToDayNumber(s) !== null;
}

/** Days since 1970-01-01, computed in UTC so local timezone/DST never matters. */
function dateStrToDayNumber(s: string): number | null {
  const m = DATE_RE.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const ms = Date.UTC(y, mo - 1, d);
  const back = new Date(ms);
  // Round-trip check rejects overflow like Feb 30 (and years 0–99, which Date.UTC maps to 19xx).
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return Math.round(ms / DAY_MS);
}

function dayNumberToDateStr(day: number): DateStr {
  const dt = new Date(day * DAY_MS);
  const y = String(dt.getUTCFullYear()).padStart(4, "0");
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function requireDay(s: DateStr): number {
  const n = dateStrToDayNumber(s);
  if (n === null) throw new DomainError("INVALID_DATE", `"${s}" is not a valid date (use YYYY-MM-DD).`);
  return n;
}

/** "2025-02-28" + 1 → "2025-03-01". */
export function addDays(date: DateStr, days: number): DateStr {
  return dayNumberToDateStr(requireDay(date) + days);
}

/** Whole days from `a` to `b` (b − a). */
export function daysBetween(a: DateStr, b: DateStr): number {
  return requireDay(b) - requireDay(a);
}

/** Every date from `from` to `to` inclusive (empty if to < from). */
export function eachDay(from: DateStr, to: DateStr): DateStr[] {
  const start = requireDay(from);
  const end = requireDay(to);
  const out: DateStr[] = [];
  for (let d = start; d <= end; d++) out.push(dayNumberToDateStr(d));
  return out;
}
