import "server-only";
import { isValidDateStr } from "@/server/dates";
import { validation } from "@/server/errors";

export function assertRealDates(dates: Record<string, string | undefined | null>): void {
  for (const [field, value] of Object.entries(dates)) {
    if (value && !isValidDateStr(value)) throw validation(`${field}: not a real calendar date`, { [field]: ["Not a real calendar date"] });
  }
}
