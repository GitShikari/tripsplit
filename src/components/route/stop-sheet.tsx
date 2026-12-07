"use client";

import * as React from "react";
import { toast } from "sonner";
import { MapPin, MapPinOff, Trash2 } from "lucide-react";
import type { StopDTO, TravelMode } from "@/lib/contracts";
import type { CreateStopBody, UpdateStopBody } from "@/lib/client/api";
import { applyFieldErrors, toastError } from "@/lib/client/errors";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ResponsiveSheet, ResponsiveSheetContent } from "@/components/ui/responsive-sheet";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatStay, inputToStay, minutesBetween, stayToInput, type StayUnit } from "./format";
import { ModeGrid } from "./mode-picker";
import { PlaceSearchInput } from "./place-search-input";
import type { RouteActions } from "./use-route-actions";

/** `afterStopId`: undefined = "before the destination" (server default), null = at the start. */
export type StopSheetTarget =
  | { kind: "add"; afterStopId?: string | null }
  | { kind: "edit"; stopId: string; focusPlace?: boolean };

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

const START = "__start";

interface FormState {
  name: string;
  lat: number | null;
  lng: number | null;
  arrivalAt: string;
  departureAt: string;
  stayValue: string;
  stayUnit: StayUnit;
  notes: string;
  modeToNext: TravelMode;
}

function StopForm({ target, onClose, stops, actions, onDelete, onSaved }: Omit<StopSheetProps, "target"> & { target: StopSheetTarget }) {
  const isEdit = target.kind === "edit";
  const placeRef = React.useRef<HTMLInputElement>(null);

  // Everything below is captured once at mount (see StopSheet).
  const [initial] = React.useState(() => {
    const stop = isEdit ? (stops.find((s) => s.id === target.stopId) ?? null) : null;
    const secondToLast = stops[stops.length - 2]?.id ?? START;
    const position =
      target.kind === "add"
        ? target.afterStopId === null
          ? START
          : (target.afterStopId ?? secondToLast)
        : START;
    const prevMode =
      position === START ? (stops[0]?.modeToNext ?? "car") : (stops.find((s) => s.id === position)?.modeToNext ?? "car");
    const stay = stayToInput(stop?.stayMinutes ?? null);
    const derived = minutesBetween(stop?.arrivalAt, stop?.departureAt);
    const form: FormState = {
      name: stop?.name ?? "",
      lat: stop?.lat ?? null,
      lng: stop?.lng ?? null,
      arrivalAt: stop?.arrivalAt ?? "",
      departureAt: stop?.departureAt ?? "",
      stayValue: stay.value,
      stayUnit: stay.unit,
      notes: stop?.notes ?? "",
      modeToNext: stop?.modeToNext ?? prevMode,
    };
    return {
      stop,
      form,
      position,
      stayTouched: stop?.stayMinutes != null && derived !== stop.stayMinutes,
    };
  });

  const [form, setForm] = React.useState<FormState>(initial.form);
  const [position, setPosition] = React.useState(initial.position);
  const [positionTouched, setPositionTouched] = React.useState(false);
  const [modeTouched, setModeTouched] = React.useState(false);
  const [stayTouched, setStayTouched] = React.useState(initial.stayTouched);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);

  const editId = isEdit ? target.stopId : null;
  const liveStop = editId ? stops.find((s) => s.id === editId) : undefined;
  const removedElsewhere = isEdit && !liveStop;
  const liveIndex = liveStop ? stops.indexOf(liveStop) : -1;
  const isLast = isEdit ? liveIndex === stops.length - 1 : position === stops[stops.length - 1]?.id;
  const canDelete = stops.length > 2;

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => {
      if (!(k in e) && !(k === "arrivalAt" || k === "departureAt")) return e;
      const next = { ...e };
      delete next[k];
      if (k === "arrivalAt" || k === "departureAt") delete next.departureAt;
      return next;
    });
  };

  // Auto-fill the stay from arrival → departure until the user types their own value.
  const setTime = (k: "arrivalAt" | "departureAt", raw: string) => {
    const v = raw.slice(0, 16);
    set(k, v);
    if (stayTouched) return;
    const next = { ...form, [k]: v };
    const mins = minutesBetween(next.arrivalAt, next.departureAt);
    if (mins != null && mins >= 0) {
      const s = stayToInput(mins);
      setForm((f) => ({ ...f, [k]: v, stayValue: s.value, stayUnit: s.unit }));
    }
  };

  const derivedStay = minutesBetween(form.arrivalAt, form.departureAt);

  const validate = (): Record<string, string> => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = "Give this stop a name, like a city or a hotel.";
    if (form.arrivalAt && form.departureAt && form.arrivalAt > form.departureAt)
      e.departureAt = "Departure is before arrival — check the dates.";
    const stay = inputToStay(form.stayValue, form.stayUnit);
    if (stay != null && Number.isNaN(stay)) e.stayMinutes = "Enter a number, like 2 or 1.5.";
    else if (stay != null && stay > 60 * 24 * 365) e.stayMinutes = "That's longer than a year.";
    return e;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    const stayMinutes = inputToStay(form.stayValue, form.stayUnit);
    const values = {
      name: form.name.trim(),
      lat: form.lat,
      lng: form.lng,
      arrivalAt: form.arrivalAt || null,
      departureAt: form.departureAt || null,
      stayMinutes,
      notes: form.notes,
      modeToNext: form.modeToNext,
    };
    setPending(true);
    try {
      if (isEdit) {
        if (!liveStop) return;
        // Field-level patch: only what this user changed, so concurrent edits to other fields survive.
        const base = initial.stop;
        const patch: UpdateStopBody = {};
        if (!base || values.name !== base.name) patch.name = values.name;
        if (!base || values.lat !== base.lat || values.lng !== base.lng) {
          patch.lat = values.lat;
          patch.lng = values.lng;
        }
        if (!base || values.arrivalAt !== base.arrivalAt) patch.arrivalAt = values.arrivalAt;
        if (!base || values.departureAt !== base.departureAt) patch.departureAt = values.departureAt;
        if (!base || values.stayMinutes !== base.stayMinutes) patch.stayMinutes = values.stayMinutes;
        if (!base || values.notes !== base.notes) patch.notes = values.notes;
        if (!base || values.modeToNext !== base.modeToNext) patch.modeToNext = values.modeToNext;
        if (Object.keys(patch).length === 0) {
          onClose();
          return;
        }
        await actions.updateStop(liveStop.id, patch);
        toast.success("Stop updated");
        onSaved?.(liveStop.id);
      } else {
        const body: CreateStopBody = { name: values.name };
        if (values.lat != null && values.lng != null) {
          body.lat = values.lat;
          body.lng = values.lng;
        }
        if (values.arrivalAt) body.arrivalAt = values.arrivalAt;
        if (values.departureAt) body.departureAt = values.departureAt;
        if (values.stayMinutes != null) body.stayMinutes = values.stayMinutes;
        if (values.notes.trim()) body.notes = values.notes;
        if (modeTouched) body.modeToNext = values.modeToNext;
        const presetAfter = target.kind === "add" ? target.afterStopId : undefined;
        if (positionTouched || presetAfter !== undefined) {
          body.afterStopId = position === START ? null : position;
        }
        const before = new Set(stops.map((s) => s.id));
        const trip = await actions.createStop(body);
        toast.success(`${values.name} added to the route`);
        const added = trip.stops.find((s) => !before.has(s.id));
        if (added) onSaved?.(added.id);
      }
      onClose();
    } catch (err) {
      if (!applyFieldErrors(err, (f, m) => setErrors((p) => ({ ...p, [f]: m })))) {
        toastError(err, isEdit ? "Couldn't save stop" : "Couldn't add stop");
      }
    } finally {
      setPending(false);
    }
  };

  const hasPin = form.lat != null && form.lng != null;

  return (
    <ResponsiveSheetContent
      title={isEdit ? `Edit ${initial.stop?.name ?? "stop"}` : "Add a stop"}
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
              onClick={async () => {
                if (await onDelete(liveStop)) onClose();
              }}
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
            onPick={(r) => {
              setForm((f) => ({ ...f, name: r.name, lat: r.lat, lng: r.lng }));
              setErrors((e) => {
                const next = { ...e };
                delete next.name;
                return next;
              });
            }}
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
              onClick={() => setForm((f) => ({ ...f, lat: null, lng: null }))}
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
              onValueChange={(v) => {
                setPosition(v);
                setPositionTouched(true);
              }}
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
                onClick={() => {
                  const s = stayToInput(derivedStay);
                  setForm((f) => ({ ...f, stayValue: s.value, stayUnit: s.unit }));
                  setStayTouched(false);
                }}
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
              onChange={(e) => {
                set("stayValue", e.target.value);
                setStayTouched(true);
              }}
            />
            <SegmentedControl<StayUnit>
              aria-label="Stay unit"
              value={form.stayUnit}
              onValueChange={(u) => {
                set("stayUnit", u);
                setStayTouched(true);
              }}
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
              onChange={(m) => {
                set("modeToNext", m);
                setModeTouched(true);
              }}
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
