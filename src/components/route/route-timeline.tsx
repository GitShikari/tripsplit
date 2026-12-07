"use client";

import * as React from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { StopDTO } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { LegConnector } from "./leg-connector";
import { StopCard, StopMarker, type StopCardActions } from "./stop-card";

export interface RouteTimelineProps {
  stops: StopDTO[];
  canEdit: boolean;
  selectedId: string | null;
  onReorder: (orderedIds: string[]) => void;
  onChangeMode: (from: StopDTO, to: StopDTO) => void;
  onAddAfter: (afterStopId: string) => void;
  /** Per-stop actions, bound by the page. */
  stopActions: (stop: StopDTO, index: number) => StopCardActions;
}

export function RouteTimeline({
  stops,
  canEdit,
  selectedId,
  onReorder,
  onChangeMode,
  onAddAfter,
  stopActions,
}: RouteTimelineProps) {
  const [activeId, setActiveId] = React.useState<string | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    // Press-and-hold on the handle so a swipe that starts on it still scrolls the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const ids = React.useMemo(() => stops.map((s) => s.id), [stops]);
  const nameOf = React.useCallback((id: string | number) => stops.find((s) => s.id === id)?.name ?? "stop", [stops]);
  const positionOf = React.useCallback((id: string | number) => ids.indexOf(String(id)) + 1, [ids]);

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}, position ${positionOf(active.id)} of ${ids.length}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nameOf(active.id)} is now at position ${positionOf(over.id)} of ${ids.length}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over ? `${nameOf(active.id)} dropped at position ${positionOf(over.id)} of ${ids.length}.` : undefined,
    onDragCancel: ({ active }) => `Reordering cancelled. ${nameOf(active.id)} stays where it was.`,
  };

  const handleStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const handleEnd = (e: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    onReorder(arrayMove(ids, from, to));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleStart}
      onDragEnd={handleEnd}
      onDragCancel={() => setActiveId(null)}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "To reorder, press space or enter to pick up the stop, use the arrow keys to move it, then press space or enter to drop it. Press escape to cancel. You can also use Move up and Move down in the stop's menu.",
        },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol aria-label="Route stops" className="flex flex-col">
          {stops.map((stop, i) => {
            const next = stops[i + 1];
            return (
              <SortableStop
                key={stop.id}
                stop={stop}
                index={i}
                total={stops.length}
                canEdit={canEdit}
                selected={selectedId === stop.id}
                actions={stopActions(stop, i)}
              >
                {next ? (
                  <LegConnector
                    from={stop}
                    to={next}
                    canEdit={canEdit}
                    invite={stops.length === 2}
                    dimmed={activeId !== null}
                    onChangeMode={() => onChangeMode(stop, next)}
                    onAddHere={() => onAddAfter(stop.id)}
                  />
                ) : null}
              </SortableStop>
            );
          })}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

function SortableStop({
  stop,
  index,
  total,
  canEdit,
  selected,
  actions,
  children,
}: {
  stop: StopDTO;
  index: number;
  total: number;
  canEdit: boolean;
  selected: boolean;
  actions: StopCardActions;
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: stop.id,
    disabled: !canEdit,
  });
  const last = index === total - 1;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("relative", isDragging && "z-10")}
    >
      <div className="flex gap-3">
        <div className="flex w-10 shrink-0 flex-col items-center">
          <StopMarker index={index} total={total} selected={selected} />
          {!last ? <span aria-hidden className="w-0.5 flex-1 bg-border" /> : null}
        </div>
        <StopCard
          stop={stop}
          index={index}
          total={total}
          canEdit={canEdit}
          selected={selected}
          dragging={isDragging}
          handleRef={setActivatorNodeRef}
          handleProps={{ ...attributes, ...listeners } as React.HTMLAttributes<HTMLButtonElement>}
          {...actions}
        />
      </div>
      {children}
    </li>
  );
}
