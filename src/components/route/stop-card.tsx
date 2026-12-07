"use client";

import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Clock,
  Flag,
  GripVertical,
  LocateFixed,
  Map as MapIcon,
  MoreHorizontal,
  Pencil,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
} from "lucide-react";
import type { StopDTO } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatLocalDateTime, formatLocalTime, formatStay, sameLocalDay } from "./format";

export type StopRole = "origin" | "stop" | "destination";

/**
 * Opens dialogs/sheets from a menu item on the next tick, after the menu has closed and
 * returned focus — otherwise the two Radix layers fight over focus and pointer locking.
 */
const afterMenu = (fn: () => void) => () => {
  window.setTimeout(fn, 0);
};

export function stopRole(index: number, total: number): StopRole {
  if (index === 0) return "origin";
  if (index === total - 1) return "destination";
  return "stop";
}

/** Circle on the rail: filled for start/end, outlined + numbered in between. */
export function StopMarker({ index, total, selected }: { index: number; total: number; selected?: boolean }) {
  const role = stopRole(index, total);
  return (
    <span
      aria-hidden
      className={cn(
        "relative z-[1] flex size-10 shrink-0 items-center justify-center rounded-full border-2 text-sm font-extrabold tabular-nums shadow-soft transition-shadow",
        role === "stop" ? "border-primary bg-card text-primary" : "border-primary bg-primary text-primary-foreground",
        selected && "ring-4 ring-primary/20",
      )}
    >
      {role === "destination" ? <Flag className="size-4" /> : index + 1}
    </span>
  );
}

export interface StopCardActions {
  onSelect: () => void;
  onEdit: () => void;
  onFindLocation: () => void;
  onIdeas: () => void;
  onShowOnMap: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onAddAfter: () => void;
  onDelete: () => void;
}

export interface StopCardProps extends StopCardActions {
  stop: StopDTO;
  index: number;
  total: number;
  canEdit: boolean;
  selected: boolean;
  dragging?: boolean;
  /** Spread onto the drag handle (dnd-kit listeners + attributes). */
  handleProps?: React.HTMLAttributes<HTMLButtonElement>;
  handleRef?: (el: HTMLElement | null) => void;
}

export function StopCard({
  stop,
  index,
  total,
  canEdit,
  selected,
  dragging,
  handleProps,
  handleRef,
  ...a
}: StopCardProps) {
  const role = stopRole(index, total);
  const hasCoords = stop.lat != null && stop.lng != null;
  const canDelete = total > 2;

  return (
    <div
      id={`stop-${stop.id}`}
      onClick={(e) => {
        // Whole card selects the stop; inner buttons and links handle themselves.
        if ((e.target as HTMLElement).closest("button, a, [role='menuitem']")) return;
        a.onSelect();
      }}
      className={cn(
        "min-w-0 flex-1 scroll-mt-32 rounded-lg border bg-card p-3.5 shadow-card transition-[box-shadow,border-color] sm:p-4",
        selected && "border-primary/50 ring-2 ring-primary/20",
        dragging && "shadow-float ring-2 ring-primary/30",
      )}
    >
      <div className="flex items-start gap-1.5">
        {canEdit ? (
          <button
            type="button"
            ref={handleRef}
            {...handleProps}
            aria-label={`Drag to reorder ${stop.name}`}
            className={cn(
              "-ml-1.5 -mt-0.5 flex h-10 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-sm text-muted-foreground/70",
              "hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing",
            )}
          >
            <GripVertical aria-hidden className="size-5" />
          </button>
        ) : null}

        <div className="min-w-0 flex-1 pt-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="min-w-0 break-words text-base font-bold leading-snug">
              <button
                type="button"
                onClick={a.onSelect}
                className="rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={`${stop.name}${hasCoords ? ", show on map" : ""}`}
              >
                {stop.name}
              </button>
            </h3>
            {role === "origin" ? (
              <Badge variant="primary" size="sm">
                Start
              </Badge>
            ) : role === "destination" ? (
              <Badge variant="primary" size="sm">
                Destination
              </Badge>
            ) : null}
          </div>
          <StopTimes stop={stop} />
        </div>

        {canEdit ? (
          <div className="-mr-1.5 -mt-0.5 flex shrink-0 items-center">
            <Button variant="ghost" size="icon-sm" onClick={a.onEdit} aria-label={`Edit ${stop.name}`}>
              <Pencil aria-hidden />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${stop.name}`}>
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onSelect={afterMenu(a.onEdit)}>
                  <Pencil aria-hidden />
                  Edit details
                </DropdownMenuItem>
                {!hasCoords ? (
                  <DropdownMenuItem onSelect={afterMenu(a.onFindLocation)}>
                    <LocateFixed aria-hidden />
                    Find location
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onSelect={afterMenu(a.onIdeas)}>
                  <Sparkles aria-hidden />
                  Ideas for {stop.name}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={index === 0} onSelect={a.onMoveUp}>
                  <ArrowUp aria-hidden />
                  Move up
                </DropdownMenuItem>
                <DropdownMenuItem disabled={index === total - 1} onSelect={a.onMoveDown}>
                  <ArrowDown aria-hidden />
                  Move down
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={afterMenu(a.onAddAfter)}>
                  <Plus aria-hidden />
                  Add stop after this
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem tone="danger" disabled={!canDelete} onSelect={afterMenu(a.onDelete)}>
                  <Trash2 aria-hidden />
                  {canDelete ? "Delete stop" : "Delete (route needs 2 stops)"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </div>

      {stop.notes.trim() ? (
        <p className="mt-2.5 flex gap-2 text-sm leading-relaxed text-muted-foreground">
          <StickyNote aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span className="line-clamp-2 min-w-0 whitespace-pre-line break-words">{stop.notes}</span>
        </p>
      ) : null}

      <div className="-mb-1 mt-2.5 flex flex-wrap items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={a.onIdeas}
          className="-ml-2 h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
        >
          <Sparkles aria-hidden className="text-accent" />
          Ideas for {stop.name}
        </Button>
        {hasCoords ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={a.onShowOnMap}
            className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground lg:hidden"
          >
            <MapIcon aria-hidden />
            Show on map
          </Button>
        ) : canEdit ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={a.onFindLocation}
            className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <LocateFixed aria-hidden />
            Find location
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function StopTimes({ stop }: { stop: StopDTO }) {
  const { arrivalAt, departureAt, stayMinutes } = stop;
  if (!arrivalAt && !departureAt && stayMinutes == null) return null;
  const leave =
    departureAt && arrivalAt && sameLocalDay(arrivalAt, departureAt)
      ? formatLocalTime(departureAt)
      : formatLocalDateTime(departureAt);
  return (
    <div className="mt-1.5 flex flex-col gap-1 text-xs text-muted-foreground sm:text-sm">
      {arrivalAt || departureAt ? (
        <p className="flex items-start gap-1.5">
          <CalendarClock aria-hidden className="mt-0.5 size-3.5 shrink-0 sm:size-4" />
          <span>
            {arrivalAt ? (
              <>
                <span className="font-medium text-foreground/80">Arrive</span> {formatLocalDateTime(arrivalAt)}
              </>
            ) : null}
            {arrivalAt && departureAt ? <span aria-hidden> · </span> : null}
            {departureAt ? (
              <>
                <span className="font-medium text-foreground/80">{arrivalAt ? "leave" : "Leave"}</span> {leave}
              </>
            ) : null}
          </span>
        </p>
      ) : null}
      {stayMinutes != null && stayMinutes > 0 ? (
        <p className="flex items-center gap-1.5">
          <Clock aria-hidden className="size-3.5 shrink-0 sm:size-4" />
          <span>
            <span className="font-medium text-foreground/80">Stay</span> {formatStay(stayMinutes)}
          </span>
        </p>
      ) : null}
    </div>
  );
}
