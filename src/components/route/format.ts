import { format, isSameYear } from "date-fns";
import type { LocalDateTime } from "@/lib/contracts";

interface LocalParts {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
}

/**
 * Stop times are wall-clock "YYYY-MM-DDTHH:mm" strings with no timezone. `new Date(str)`
 * would apply the viewer's offset rules (and Safari treats it inconsistently), so we only
 * ever build dates from the parts.
 */
function parts(value: LocalDateTime | null | undefined): LocalParts | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  return { y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]), h: Number(m[4]), mi: Number(m[5]) };
}

function toLocalDate(p: LocalParts): Date {
  return new Date(p.y, p.mo - 1, p.d, p.h, p.mi);
}

/** "Fri 3 Jan, 6:00 pm" (year added when it isn't this year). */
export function formatLocalDateTime(value: LocalDateTime | null | undefined): string {
  const p = parts(value);
  if (!p) return value ?? "";
  const date = toLocalDate(p);
  const pattern = isSameYear(date, new Date()) ? "EEE d MMM, h:mm a" : "EEE d MMM yyyy, h:mm a";
  return format(date, pattern).replace("AM", "am").replace("PM", "pm");
}

/** "6:00 pm". */
export function formatLocalTime(value: LocalDateTime | null | undefined): string {
  const p = parts(value);
  if (!p) return "";
  return format(toLocalDate(p), "h:mm a").replace("AM", "am").replace("PM", "pm");
}

export function sameLocalDay(a: LocalDateTime | null | undefined, b: LocalDateTime | null | undefined): boolean {
  const pa = parts(a);
  const pb = parts(b);
  return Boolean(pa && pb && pa.y === pb.y && pa.mo === pb.mo && pa.d === pb.d);
}

/**
 * Minutes between two wall-clock times. Uses Date.UTC on both ends purely as arithmetic,
 * so a DST switch in the viewer's own timezone can't skew a stay by an hour.
 */
export function minutesBetween(from: LocalDateTime | null | undefined, to: LocalDateTime | null | undefined): number | null {
  const a = parts(from);
  const b = parts(to);
  if (!a || !b) return null;
  const ms = Date.UTC(b.y, b.mo - 1, b.d, b.h, b.mi) - Date.UTC(a.y, a.mo - 1, a.d, a.h, a.mi);
  return Math.round(ms / 60_000);
}

/** "45 min", "5 h", "1.5 h", "2 days", "2 days 4 h". */
export function formatStay(minutes: number | null | undefined): string {
  if (minutes == null || minutes < 0) return "";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) {
    const h = Math.round((minutes / 60) * 10) / 10;
    return `${h} h`;
  }
  const days = Math.floor(minutes / 1440);
  const hours = Math.round((minutes % 1440) / 60);
  const dayLabel = `${days} ${days === 1 ? "day" : "days"}`;
  return hours > 0 ? `${dayLabel} ${hours} h` : dayLabel;
}

export type StayUnit = "hours" | "days";

/** Picks a friendly unit for editing an existing stay. */
export function stayToInput(minutes: number | null | undefined): { value: string; unit: StayUnit } {
  if (minutes == null) return { value: "", unit: "hours" };
  if (minutes >= 1440 && minutes % 720 === 0) return { value: trimNumber(minutes / 1440), unit: "days" };
  return { value: trimNumber(minutes / 60), unit: "hours" };
}

/** Parses the stay field back to whole minutes; null when empty, NaN when invalid. */
export function inputToStay(value: string, unit: StayUnit): number | null {
  const v = value.trim().replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return Number.NaN;
  return Math.round(n * (unit === "days" ? 1440 : 60));
}

function trimNumber(n: number): string {
  return String(Math.round(n * 100) / 100);
}
