"use client";

import * as React from "react";
import { mutate } from "swr";
import { toast } from "sonner";
import { updateTripSchema } from "@/lib/contracts";
import { api, type UpdateTripBody } from "@/lib/client/api";
import { applyFieldErrors, toastError, zodFieldErrors, type FieldErrors } from "@/lib/client/errors";
import { keys, revalidateTrip } from "@/lib/client/hooks";
import { useTripContext } from "../trip-context";

/** Draft state, change detection and submit for the admin trip-details form. */
export function useTripDetailsForm() {
  const { tripId, trip } = useTripContext();

  const snapshot = { name: trip.name, startDate: trip.startDate, endDate: trip.endDate, baseCurrency: trip.baseCurrency };
  const [form, setForm] = React.useState(snapshot);
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [pending, setPending] = React.useState(false);

  // Follow live changes from other admins, but never overwrite what this admin is typing.
  const prev = React.useRef(snapshot);
  React.useEffect(() => {
    const was = prev.current;
    const untouched =
      form.name === was.name &&
      form.startDate === was.startDate &&
      form.endDate === was.endDate &&
      form.baseCurrency === was.baseCurrency;
    prev.current = snapshot;
    if (untouched) setForm(snapshot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.name, trip.startDate, trip.endDate, trip.baseCurrency]);

  const dirty =
    form.name.trim() !== trip.name ||
    form.startDate !== trip.startDate ||
    form.endDate !== trip.endDate ||
    form.baseCurrency !== trip.baseCurrency;

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => {
      if (!(key in e)) return e;
      const rest = { ...e };
      delete rest[key];
      return rest;
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body: UpdateTripBody = {};
    if (form.name.trim() !== trip.name) body.name = form.name;
    if (form.startDate !== trip.startDate) body.startDate = form.startDate;
    if (form.endDate !== trip.endDate) body.endDate = form.endDate;
    if (form.baseCurrency !== trip.baseCurrency) body.baseCurrency = form.baseCurrency;

    const parsed = updateTripSchema.safeParse(body);
    const next: FieldErrors = parsed.success ? {} : zodFieldErrors(parsed.error);
    if (!form.name.trim()) next.name = "Give the trip a name";
    if (!form.startDate) next.startDate = "Pick a start date";
    if (!form.endDate) next.endDate = "Pick an end date";
    if (form.startDate && form.endDate && form.endDate < form.startDate) next.endDate = "End date must be on or after the start date";
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return;
    }

    setPending(true);
    try {
      const res = await api.updateTrip(tripId, body);
      await mutate(keys.trip(tripId), res, { revalidate: false });
      await revalidateTrip(tripId);
      toast.success("Trip updated");
    } catch (err) {
      const applied = applyFieldErrors(err, (f, m) => setErrors((p) => ({ ...p, [f]: m })));
      if (!applied) toastError(err, "Couldn't save changes");
    } finally {
      setPending(false);
    }
  };

  return { form, errors, pending, dirty, set, submit };
}
