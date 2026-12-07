/**
 * Display helpers for calendar dates ("YYYY-MM-DD") and small money-screen
 * labels. Dates are always handled as local calendar days: we never call
 * `new Date("YYYY-MM-DD")` (that parses as UTC midnight and shifts the day
 * west of Greenwich) or `toISOString()` (which converts to UTC).
 */
import type { DateStr } from "@/lib/contracts";
import { addDays, isValidDateStr } from "@/lib/domain";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Today's date in the browser's local timezone. */
export function todayLocalDateStr(now: Date = new Date()): DateStr {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/** A local-midnight Date for formatting only (never for arithmetic). */
function localDate(d: DateStr): Date | null {
  if (!isValidDateStr(d)) return null;
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, day ?? 1);
}

const shortFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const shortYearFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const weekdayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" });
const weekdayYearFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "12 Dec" (adds the year when it isn't the current one). */
export function formatShortDate(d: DateStr, today: DateStr = todayLocalDateStr()): string {
  const dt = localDate(d);
  if (!dt) return d;
  return (d.slice(0, 4) === today.slice(0, 4) ? shortFmt : shortYearFmt).format(dt);
}

/** "Today", "Yesterday" or "Sat, 12 Dec". */
export function formatDayHeading(d: DateStr, today: DateStr = todayLocalDateStr()): string {
  if (d === today) return "Today";
  if (isValidDateStr(today) && d === addDays(today, -1)) return "Yesterday";
  const dt = localDate(d);
  if (!dt) return d;
  return (d.slice(0, 4) === today.slice(0, 4) ? weekdayFmt : weekdayYearFmt).format(dt);
}

/** "3 – 8 Jan" style range for hints. */
export function formatDateRange(from: DateStr, to: DateStr, today: DateStr = todayLocalDateStr()): string {
  if (from === to) return formatShortDate(from, today);
  return `${formatShortDate(from, today)} – ${formatShortDate(to, today)}`;
}

/** Clamps a calendar date into [from, to]. String comparison is correct for YYYY-MM-DD. */
export function clampDate(d: DateStr, from: DateStr, to: DateStr): DateStr {
  if (d < from) return from;
  if (d > to) return to;
  return d;
}

/** Display-only percentage with one decimal ("37.5%"). Never used for money. */
export function formatPercent(part: number, total: number): string {
  if (total <= 0) return "0%";
  const pct = (part / total) * 100;
  const rounded = Math.round(pct * 10) / 10;
  return `${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)}%`;
}

/** "1 expense" / "3 expenses". */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
