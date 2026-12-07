import {
  differenceInCalendarDays,
  format,
  formatDistanceToNowStrict,
  isSameYear,
  isToday,
  isYesterday,
} from "date-fns";
import type { DateStr } from "@/lib/contracts";

/**
 * Trip and expense dates are plain "YYYY-MM-DD" calendar days. `new Date("2026-12-05")` would
 * be parsed as UTC midnight and render as the 4th west of Greenwich, so we always build the
 * local date from its parts instead.
 */
export function parseDateStr(value: DateStr): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return new Date(Number.NaN);
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** Local calendar day of a Date as "YYYY-MM-DD". */
export function toDateStr(date: Date): DateStr {
  return format(date, "yyyy-MM-dd");
}

/** Today's calendar day in the viewer's timezone. */
export function todayDateStr(): DateStr {
  return toDateStr(new Date());
}

/** Safe formatter: returns the raw string rather than "Invalid Date" for malformed input. */
export function formatDateStr(value: DateStr | null | undefined, pattern = "d MMM"): string {
  if (!value) return "";
  const d = parseDateStr(value);
  return Number.isNaN(d.getTime()) ? value : format(d, pattern);
}

/** "12 Dec 2026". */
export const formatDateLong = (value: DateStr) => formatDateStr(value, "d MMM yyyy");

/**
 * Compact range: "12–16 Dec 2026", "28 Dec – 2 Jan 2027", "12 Dec 2026" (same day).
 * The year is omitted only when both ends are in the current year.
 */
export function formatDateRange(start: DateStr, end: DateStr): string {
  const a = parseDateStr(start);
  const b = parseDateStr(end);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return `${start} – ${end}`;
  const now = new Date();
  const showYear = !(isSameYear(a, now) && isSameYear(b, now));
  const year = showYear ? " yyyy" : "";
  if (start === end) return format(a, `d MMM${year}`);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return `${format(a, "d")}–${format(b, `d MMM${year}`)}`;
  }
  if (a.getFullYear() === b.getFullYear()) return `${format(a, "d MMM")} – ${format(b, `d MMM${year}`)}`;
  return `${format(a, "d MMM yyyy")} – ${format(b, "d MMM yyyy")}`;
}

/** Inclusive number of days of a trip. */
export function tripLengthDays(start: DateStr, end: DateStr): number {
  return Math.max(1, differenceInCalendarDays(parseDateStr(end), parseDateStr(start)) + 1);
}

/** "Starts in 3 days", "Day 2 of 5", "Ended 4 days ago" — a one-line trip timing hint. */
export function tripTimingLabel(start: DateStr, end: DateStr, today: DateStr = todayDateStr()): string {
  const t = parseDateStr(today);
  const s = parseDateStr(start);
  const e = parseDateStr(end);
  if (t < s) {
    const n = differenceInCalendarDays(s, t);
    return n === 1 ? "Starts tomorrow" : `Starts in ${n} days`;
  }
  if (t > e) {
    const n = differenceInCalendarDays(t, e);
    return n === 1 ? "Ended yesterday" : `Ended ${n} days ago`;
  }
  return `Day ${differenceInCalendarDays(t, s) + 1} of ${tripLengthDays(start, end)}`;
}

/** Relative time for an ISO instant: "5 minutes ago". */
export function formatRelative(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (Date.now() - d.getTime() < 45_000) return "just now";
  return formatDistanceToNowStrict(d, { addSuffix: true });
}

/** Clock time of an ISO instant in the viewer's timezone: "3:42 pm". */
export function formatClock(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : format(d, "h:mm a").toLowerCase();
}

/** Day heading for timelines: "Today", "Yesterday", "Mon 5 Dec" (with year when not this year). */
export function formatDayHeading(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, isSameYear(d, new Date()) ? "EEE d MMM" : "EEE d MMM yyyy");
}

/** Local calendar day key of an ISO instant, for grouping. */
export function isoDayKey(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : format(d, "yyyy-MM-dd");
}

/** "joined 12 Dec" from a ISO instant. */
export function formatInstantDate(iso: string, pattern = "d MMM"): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : format(d, pattern);
}
