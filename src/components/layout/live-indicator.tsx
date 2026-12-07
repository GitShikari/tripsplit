"use client";

import * as React from "react";
import { formatDistanceToNowStrict } from "date-fns";
import type { SyncStatus } from "@/lib/client/sync";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/tooltip";

const COPY: Record<SyncStatus, { label: string; dot: string; text: string }> = {
  live: { label: "Live", dot: "bg-success", text: "text-success" },
  syncing: { label: "Syncing", dot: "bg-warning", text: "text-warning" },
  offline: { label: "Offline", dot: "bg-muted-foreground", text: "text-muted-foreground" },
};

export interface LiveIndicatorProps {
  status: SyncStatus;
  lastSyncedAt: Date | null;
  className?: string;
}

/**
 * Small "Live" pill for trip pages. Feed it from `useTripSync(tripId)`:
 *   const sync = useTripSync(tripId); <LiveIndicator {...sync} />
 */
export function LiveIndicator({ status, lastSyncedAt, className }: LiveIndicatorProps) {
  const [, tick] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, []);

  const c = COPY[status];
  const detail =
    status === "offline"
      ? lastSyncedAt
        ? `Can't reach the server. Last synced ${formatDistanceToNowStrict(lastSyncedAt, { addSuffix: true })}.`
        : "Can't reach the server. Changes from others will appear when you're back online."
      : status === "syncing"
        ? "Fetching the latest changes…"
        : "Changes from your group appear automatically.";

  return (
    <Tooltip content={detail}>
      <span
        tabIndex={0}
        role="status"
        aria-live="polite"
        aria-label={`${c.label}. ${detail}`}
        className={cn(
          "inline-flex h-7 cursor-default items-center gap-1.5 rounded-full border bg-card px-2.5 text-xs font-semibold shadow-soft",
          c.text,
          className,
        )}
      >
        <span className="relative flex size-2">
          {status === "live" ? (
            <span aria-hidden className={cn("absolute inset-0 animate-live-ping rounded-full", c.dot)} />
          ) : null}
          <span aria-hidden className={cn("relative size-2 rounded-full", c.dot)} />
        </span>
        {c.label}
      </span>
    </Tooltip>
  );
}
