import type { DateStr, MemberDTO } from "@/lib/contracts";

type Window = Pick<MemberDTO, "effectiveFrom" | "effectiveTo">;
type MemberWindow = Pick<MemberDTO, "userId" | "effectiveFrom" | "effectiveTo">;

/**
 * Inclusive active window on calendar days. "YYYY-MM-DD" strings compare
 * correctly as plain strings, so no Date objects (and no timezone bugs).
 */
export function isEligibleOn(m: Window, date: DateStr): boolean {
  return m.effectiveFrom <= date && (m.effectiveTo === null || date <= m.effectiveTo);
}

/** Members eligible on `date`, in the order given. */
export function defaultParticipantIds(members: MemberWindow[], date: DateStr): string[] {
  return members.filter((m) => isEligibleOn(m, date)).map((m) => m.userId);
}

/**
 * Participants who are NOT eligible on `date`, in the order given. An id that
 * isn't a member at all is reported as ineligible too, so a caller can never
 * slip a stranger through this check.
 */
export function ineligibleParticipantIds(members: MemberWindow[], participantIds: string[], date: DateStr): string[] {
  const byId = new Map(members.map((m) => [m.userId, m] as const));
  return participantIds.filter((id) => {
    const m = byId.get(id);
    return !m || !isEligibleOn(m, date);
  });
}
