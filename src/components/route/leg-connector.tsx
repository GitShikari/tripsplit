"use client";

import * as React from "react";
import Image from "next/image";
import { ChevronDown, Plus } from "lucide-react";
import type { StopDTO } from "@/lib/contracts";
import { estimateLeg, formatDistance, formatDuration } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { TRAVEL_MODE_META } from "@/components/ui/travel-mode-icon";

export interface LegConnectorProps {
  from: StopDTO;
  to: StopDTO;
  canEdit: boolean;
  /** Brand-new route (origin + destination only): show the inviting first-stop prompt. */
  invite?: boolean;
  dimmed?: boolean;
  onChangeMode: () => void;
  onAddHere: () => void;
}

/** The journey between two consecutive stops: mode chip, estimate, and "Add stop here". */
export function LegConnector({ from, to, canEdit, invite, dimmed, onChangeMode, onAddHere }: LegConnectorProps) {
  const mode = from.modeToNext;
  const m = TRAVEL_MODE_META[mode] ?? TRAVEL_MODE_META.other;
  const Icon = m.icon;
  const est = estimateLeg(from, to, mode);

  const chipClasses = cn(
    "inline-flex h-9 items-center gap-1.5 rounded-full pl-2.5 text-xs font-semibold",
    canEdit ? "pr-2" : "pr-3",
    m.className.softBg,
    m.className.text,
  );
  const chipInner = (
    <>
      <Icon aria-hidden className="size-4" />
      <span className="text-foreground/85">{m.shortLabel}</span>
      {canEdit ? <ChevronDown aria-hidden className="size-3.5 text-foreground/60" /> : null}
    </>
  );

  return (
    <div className={cn("flex gap-3 transition-opacity", dimmed && "opacity-40")}>
      {/* Rail segment drawn in the mode's colour and dash style, so the leg reads at a glance. */}
      <div aria-hidden className="flex w-10 shrink-0 justify-center">
        <span className={cn("w-0 border-l-[3px]", m.className.border, m.dashArray ? "border-dashed" : "border-solid")} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {canEdit ? (
            <button
              type="button"
              onClick={onChangeMode}
              aria-label={`Travel from ${from.name} to ${to.name}: ${m.label}. Change travel mode`}
              className={cn(
                chipClasses,
                "transition-[filter,box-shadow] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                // Bigger hit area than the visible pill on touch screens.
                "relative after:absolute after:-inset-1 after:content-['']",
              )}
            >
              {chipInner}
            </button>
          ) : (
            <span className={chipClasses} aria-label={`Travel from ${from.name} to ${to.name}: ${m.label}`}>
              {chipInner}
            </span>
          )}
          {est ? (
            <span className="text-xs font-medium tabular-nums text-muted-foreground" title="Rough estimate from straight-line distance">
              <span aria-hidden>≈ </span>
              <span className="sr-only">About </span>
              {formatDistance(est.distanceKm)} · {formatDuration(est.durationMinutes)}
              <span className="sr-only"> (estimate)</span>
            </span>
          ) : null}
          {canEdit && !invite ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onAddHere}
              aria-label={`Add a stop between ${from.name} and ${to.name}`}
              className="ml-auto h-9 px-2.5 text-xs text-primary hover:bg-primary/10"
            >
              <Plus aria-hidden />
              Add stop here
            </Button>
          ) : null}
        </div>
        {invite && canEdit ? (
          <div className="flex items-center gap-4 rounded-lg border border-dashed border-primary/40 bg-primary/5 p-4 animate-fade-up">
            <Image
              src="/images/empty-route.png"
              alt=""
              width={72}
              height={72}
              className="hidden size-[72px] shrink-0 rounded-xl bg-muted/60 object-contain min-[400px]:block"
            />
            <div className="flex min-w-0 flex-col items-start gap-2">
              <p className="text-sm font-bold">Stopping anywhere on the way?</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Add the places between {from.name} and {to.name} — everyone in the trip sees changes live.
              </p>
              <Button size="sm" onClick={onAddHere} className="mt-1">
                <Plus aria-hidden />
                Add your first stop
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
