"use client";

import * as React from "react";
import { toast } from "sonner";
import type { StopDTO, TravelMode } from "@/lib/contracts";
import type { CreateStopBody, UpdateStopBody } from "@/lib/client/api";
import { applyFieldErrors, toastError } from "@/lib/client/errors";
import { inputToStay, minutesBetween, stayToInput, type StayUnit } from "./format";
import type { RouteActions } from "./use-route-actions";

/** `afterStopId`: undefined = "before the destination" (server default), null = at the start. */
export type StopSheetTarget =
  | { kind: "add"; afterStopId?: string | null }
  | { kind: "edit"; stopId: string; focusPlace?: boolean };

export const START = "__start";

export interface StopFormState {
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

export interface UseStopFormArgs {
  target: StopSheetTarget;
  onClose: () => void;
  stops: StopDTO[];
  actions: RouteActions;
  onDelete: (stop: StopDTO) => Promise<boolean>;
  onSaved?: (stopId: string) => void;
}

/** Form state, validation and save/delete for one opening of the stop sheet. */
export function useStopForm({ target, onClose, stops, actions, onDelete, onSaved }: UseStopFormArgs) {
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
    const form: StopFormState = {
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

  const [form, setForm] = React.useState<StopFormState>(initial.form);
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

  const set = <K extends keyof StopFormState>(k: K, v: StopFormState[K]) => {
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

  const deleteStop = async () => {
    if (liveStop && (await onDelete(liveStop))) onClose();
  };

  const pickPlace = (r: { name: string; lat: number; lng: number }) => {
    setForm((f) => ({ ...f, name: r.name, lat: r.lat, lng: r.lng }));
    setErrors((e) => {
      const next = { ...e };
      delete next.name;
      return next;
    });
  };

  const removePin = () => setForm((f) => ({ ...f, lat: null, lng: null }));

  const choosePosition = (v: string) => {
    setPosition(v);
    setPositionTouched(true);
  };

  const applyStayFromDates = () => {
    if (derivedStay == null) return;
    const s = stayToInput(derivedStay);
    setForm((f) => ({ ...f, stayValue: s.value, stayUnit: s.unit }));
    setStayTouched(false);
  };

  const setStayValue = (v: string) => {
    set("stayValue", v);
    setStayTouched(true);
  };

  const setStayUnit = (u: StayUnit) => {
    set("stayUnit", u);
    setStayTouched(true);
  };

  const setModeToNext = (m: TravelMode) => {
    set("modeToNext", m);
    setModeTouched(true);
  };

  return {
    isEdit,
    placeRef,
    initialStop: initial.stop,
    form,
    position,
    stayTouched,
    errors,
    pending,
    liveStop,
    removedElsewhere,
    isLast,
    canDelete,
    hasPin: form.lat != null && form.lng != null,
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
  };
}
