"use client";

import type { DateStr, MemberDTO } from "@/lib/contracts";
import { Button } from "@/components/ui/button";
import { formatShortDate } from "@/components/money/format";
import { ineligibleReason } from "../expense-form-logic";
import { ParticipantRow, type SharedRowProps } from "./participant-row";

interface ListProps {
  members: MemberDTO[];
  selectedSet: Set<string>;
  isAdmin: boolean;
  onToggle: (userId: string) => void;
  rowProps: SharedRowProps;
}

export function EligibleParticipants({
  members,
  selectedSet,
  isAdmin,
  onToggle,
  onSelectAll,
  onSelectNone,
  rowProps,
}: ListProps & { onSelectAll: () => void; onSelectNone: () => void }) {
  const eligibleSelected = members.filter((m) => selectedSet.has(m.userId)).length;
  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b px-3 py-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          On the trip that day · {eligibleSelected}/{members.length}
        </span>
        <div className="flex items-center">
          <Button
            variant="ghost"
            size="sm"
            className="h-9 px-2.5 text-xs"
            onClick={onSelectAll}
            disabled={members.length === 0 || eligibleSelected === members.length}
          >
            All
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 px-2.5 text-xs"
            onClick={onSelectNone}
            disabled={eligibleSelected === 0}
          >
            None
          </Button>
        </div>
      </div>
      {members.length === 0 ? (
        <p className="px-3 py-4 text-sm text-muted-foreground">
          Nobody was on the trip on this date. Check the date{isAdmin ? ", or include people below" : ""}.
        </p>
      ) : (
        <ul className="divide-y">
          {members.map((m) => (
            <ParticipantRow
              key={m.userId}
              member={m}
              checked={selectedSet.has(m.userId)}
              disabled={false}
              onToggle={() => onToggle(m.userId)}
              {...rowProps}
            />
          ))}
        </ul>
      )}
    </>
  );
}

export function IneligibleParticipants({
  members,
  selectedSet,
  isAdmin,
  onToggle,
  rowProps,
  date,
  keptOverrides,
}: ListProps & { date: DateStr; keptOverrides: readonly string[] }) {
  const fmtDate = (d: DateStr) => formatShortDate(d);
  return (
    <>
      <div className="border-y bg-muted/50 px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Not on the trip that day
        </span>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {isAdmin
            ? "As an admin you can still include someone — only do it if they really shared this cost."
            : "Only a trip admin can include them."}
        </p>
      </div>
      <ul className="divide-y">
        {members.map((m) => {
          const checked = selectedSet.has(m.userId);
          const kept = keptOverrides.includes(m.userId);
          const reason = ineligibleReason(m, date, fmtDate) ?? "Outside their trip dates";
          const beforeJoin = date < m.effectiveFrom;
          const name = rowProps.lookup.isMe(m.userId) ? "yourself" : m.displayName;
          return (
            <ParticipantRow
              key={m.userId}
              member={m}
              checked={checked}
              disabled={!checked && !isAdmin && !kept}
              reason={reason}
              onToggle={() => onToggle(m.userId)}
              note={
                checked ? (
                  isAdmin ? (
                    <>
                      You&apos;re including {name} in an expense from {beforeJoin ? "before they joined" : "after they left"}.
                    </>
                  ) : kept ? (
                    <>An admin included {name} earlier. You can keep them or remove them.</>
                  ) : (
                    <>Only an admin can include {name}. Untick to save.</>
                  )
                ) : null
              }
              {...rowProps}
            />
          );
        })}
      </ul>
    </>
  );
}
