"use client";

import * as React from "react";
import { MapPin, MapPinOff, Trash2 } from "lucide-react";
import type { StopDTO } from "@/lib/contracts";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ResponsiveSheet, ResponsiveSheetContent } from "@/components/ui/responsive-sheet";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatStay, type StayUnit } from "./format";
import { ModeGrid } from "./mode-picker";
import { PlaceSearchInput } from "./place-search-input";
import type { RouteActions } from "./use-route-actions";
import { START, useStopForm, type StopSheetTarget } from "./use-stop-form";

export type { StopSheetTarget };

export interface StopSheetProps {
  target: StopSheetTarget | null;
  onClose: () => void;
  stops: StopDTO[];
  actions: RouteActions;
  onDelete: (stop: StopDTO) => Promise<boolean>;
  /** Called with the saved stop's id (e.g. to select it on the map). */
  onSaved?: (stopId: string) => void;
}

export function StopSheet({ target, onClose, ...rest }: StopSheetProps) {
  // Remount the form for every opening so it initialises from the data at that moment
  // and live-sync refreshes underneath never overwrite what the user is typing.
  // The last target is kept while closing so the content doesn't vanish mid-animation.
  const [shown, setShown] = React.useState<{ target: StopSheetTarget | null; session: number }>({
    target,
    session: 0,
  });
  if (target && target !== shown.target) setShown({ target, session: shown.session + 1 });

  return (
    <ResponsiveSheet open={Boolean(target)} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      {shown.target ? <StopForm key={shown.session} target={shown.target} onClose={onClose} {...rest} /> : null}
    </ResponsiveSheet>
  );
}

function StopForm({ target, onClose, stops, actions, onDelete, onSaved }: Omit<StopSheetProps, "target"> & { target: StopSheetTarget }) {
  const {
    isEdit,
    placeRef,
    initialStop,
    form,
    position,
    stayTouched,
    errors,
    pending,
    liveStop,
    removedElsewhere,
    isLast,
    canDelete,
    hasPin,
    derivedStay,
    set,
    setTime,
    submit,
    deleteStop,
    pickPlace,
    removePin,
    choosePosition,
    applyStayFromDates,
    setStayValue,
    setStayUnit,
    setModeToNext,
  } = useStopForm({ target, onClose, stops, actions, onDelete, onSaved });

  return (
    <ResponsiveSheetContent
      title={isEdit ? `Edit ${initialStop?.name ?? "stop"}` : "Add a stop"}
      description={isEdit ? undefined : "Only the name is needed — fill in the rest whenever you know it."}
      initialFocusRef={!isEdit || (target.kind === "edit" && target.focusPlace) ? placeRef : undefined}
      onSubmit={submit}
      onEscapeKeyDown={(e) => {
        // Escape in an open suggestion list closes the list, not the whole form.
        const t = e.target;
        if (t instanceof HTMLElement && t.getAttribute("aria-expanded") === "true") e.preventDefault();
      }}
      footer={
        <>
          {isEdit && liveStop ? (
            <Button
              variant="ghost"
              className="text-danger hover:bg-danger/10 sm:mr-auto"
              disabled={!canDelete || pending}
              title={canDelete ? undefined : "A route needs at least two stops"}
              onClick={deleteStop}
            >
              <Trash2 aria-hidden />
              Delete stop
            </Button>
          ) : null}
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" loading={pending} disabled={removedElsewhere}>
            {isEdit ? "Save changes" : "Add stop"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {removedElsewhere ? (
          <p role="alert" className="rounded-md bg-warning/10 px-3.5 py-3 text-sm text-warning">
            Someone else removed this stop while you were editing it.
          </p>
        ) : null}
        {isEdit && !canDelete ? (
          <p className="text-xs text-muted-foreground">
            A route needs at least two stops, so this one can&apos;t be deleted. Add another stop first.
          </p>
        ) : null}

        <Field
          label="Place"
          required
          error={errors.name}
          hint={
            hasPin ? undefined : "Pick a suggestion to put it on the map, or just type any name."
          }
        >
          <PlaceSearchInput
            inputRef={placeRef}
            value={form.name}
            placeholder="City, town or hotel"
            onChange={(t) => set("name", t)}
            onPick={pickPlace}
          />
        </Field>
        {hasPin ? (
          <div className="-mt-3 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-success">
              <MapPin aria-hidden className="size-3.5" />
              Pinned on the map
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="h-9 text-xs text-muted-foreground"
              onClick={removePin}
            >
              <MapPinOff aria-hidden />
              Remove pin
            </Button>
          </div>
        ) : null}

        {target.kind === "add" ? (
          <Field label="Position in the route">
            <Select
              value={position}
              onValueChange={choosePosition}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={START}>At the start (new starting point)</SelectItem>
                {stops.map((s, i) => (
                  <SelectItem key={s.id} value={s.id}>
                    After {i + 1}. {s.name}
                    {i === stops.length - 1 ? " (new destination)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Arrival"
            labelAside={
              form.arrivalAt ? (
                <ClearLink onClick={() => setTime("arrivalAt", "")} label="Clear arrival" />
              ) : null
            }
          >
            <Input
              type="datetime-local"
              value={form.arrivalAt}
              onChange={(e) => setTime("arrivalAt", e.target.value)}
            />
          </Field>
          <Field
            label="Departure"
            error={errors.departureAt}
            labelAside={
              form.departureAt ? (
                <ClearLink onClick={() => setTime("departureAt", "")} label="Clear departure" />
              ) : null
            }
          >
            <Input
              type="datetime-local"
              value={form.departureAt}
              min={form.arrivalAt || undefined}
              onChange={(e) => setTime("departureAt", e.target.value)}
            />
          </Field>
        </div>

        <Field
          label="Stay"
          error={errors.stayMinutes}
          hint={
            !stayTouched && derivedStay != null && derivedStay >= 0
              ? `Worked out from arrival and departure (${formatStay(derivedStay)}). Change it if you like.`
              : stayTouched && derivedStay != null && derivedStay >= 0
                ? undefined
                : "How long you'll spend here."
          }
          labelAside={
            stayTouched && derivedStay != null && derivedStay >= 0 ? (
              <button
                type="button"
                className="rounded-sm text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={applyStayFromDates}
              >
                Use {formatStay(derivedStay)} from dates
              </button>
            ) : null
          }
        >
          <div className="flex gap-2">
            <Input
              inputMode="decimal"
              placeholder="e.g. 2"
              value={form.stayValue}
              className="min-w-0 flex-1"
              onChange={(e) => setStayValue(e.target.value)}
            />
            <SegmentedControl<StayUnit>
              aria-label="Stay unit"
              value={form.stayUnit}
              onValueChange={setStayUnit}
              options={[
                { value: "hours", label: "Hours" },
                { value: "days", label: "Days" },
              ]}
              className="shrink-0"
            />
          </div>
        </Field>

        {isLast ? null : (
          <div className="flex flex-col gap-2">
            <p aria-hidden className="text-sm font-semibold">
              Travel to the next stop
            </p>
            <ModeGrid
              label="Travel to the next stop"
              value={form.modeToNext}
              onChange={setModeToNext}
            />
          </div>
        )}

        <Field label="Notes" hint="Bookings, meeting points, anything the group should know.">
          <Textarea
            value={form.notes}
            maxLength={2000}
            placeholder="Hotel near the station, check-in after 2 pm"
            onChange={(e) => set("notes", e.target.value)}
          />
        </Field>
      </div>
    </ResponsiveSheetContent>
  );
}

function ClearLink({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="rounded-sm text-xs font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      Clear
    </button>
  );
}
