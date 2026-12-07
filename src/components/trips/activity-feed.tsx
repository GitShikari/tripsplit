"use client";

import { Avatar } from "@/components/ui/avatar";
import type { ActivityDTO } from "@/lib/contracts";
import { formatClock, formatDayHeading, formatRelative, isoDayKey } from "./dates";
import { useTripContext } from "./trip-context";

/** One activity row: actor avatar, the sentence the server wrote, and when it happened. */
export function ActivityRow({ item, showClock }: { item: ActivityDTO; showClock?: boolean }) {
  const { memberById } = useTripContext();
  const actor = memberById(item.actorId);
  return (
    <li className="flex items-start gap-3 py-3">
      <Avatar name={item.actorName} color={actor?.avatarColor} size="sm" decorative className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-relaxed">{item.message}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          <time dateTime={item.createdAt} title={new Date(item.createdAt).toLocaleString()}>
            {showClock ? formatClock(item.createdAt) : formatRelative(item.createdAt)}
          </time>
        </p>
      </div>
    </li>
  );
}

/** Flat list (used on the overview). */
export function ActivityList({ items }: { items: ActivityDTO[] }) {
  return (
    <ul className="divide-y">
      {items.map((a) => (
        <ActivityRow key={a.id} item={a} />
      ))}
    </ul>
  );
}

export interface ActivityDay {
  key: string;
  heading: string;
  items: ActivityDTO[];
}

/** Groups a newest-first feed into local calendar days. */
export function groupActivityByDay(items: ActivityDTO[]): ActivityDay[] {
  const days: ActivityDay[] = [];
  for (const item of items) {
    const key = isoDayKey(item.createdAt);
    const last = days[days.length - 1];
    if (last && last.key === key) last.items.push(item);
    else days.push({ key, heading: formatDayHeading(item.createdAt), items: [item] });
  }
  return days;
}
