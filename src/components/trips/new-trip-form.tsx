"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { mutate } from "swr";
import { addDays } from "date-fns";
import { toast } from "sonner";
import { CalendarDays, Luggage } from "lucide-react";
import { CURRENCIES, createTripSchema, type Currency } from "@/lib/contracts";
import { currencySymbol } from "@/lib/domain";
import { api } from "@/lib/client/api";
import { applyFieldErrors, toastError, zodFieldErrors, type FieldErrors } from "@/lib/client/errors";
import { keys } from "@/lib/client/hooks";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PlaceInput } from "./place-input";
import { toDateStr } from "./dates";

type Geo = { lat: number; lng: number } | null;

const FIELD_IDS = {
  name: "trip-name",
  origin: "trip-origin",
  destination: "trip-destination",
  startDate: "trip-start",
  endDate: "trip-end",
  baseCurrency: "trip-currency",
} as const;

/** Currency label like "INR (₹) — Indian rupee"; falls back to the code if Intl names are unavailable. */
export function currencyLabel(code: Currency): string {
  let name = "";
  try {
    name = new Intl.DisplayNames(["en"], { type: "currency" }).of(code) ?? "";
  } catch {
    name = "";
  }
  return `${code} (${currencySymbol(code)})${name ? ` — ${name}` : ""}`;
}

export function NewTripForm() {
  const router = useRouter();
  const today = React.useMemo(() => new Date(), []);
  const [name, setName] = React.useState("");
  const [origin, setOrigin] = React.useState("");
  const [destination, setDestination] = React.useState("");
  const [originGeo, setOriginGeo] = React.useState<Geo>(null);
  const [destinationGeo, setDestinationGeo] = React.useState<Geo>(null);
  const [startDate, setStartDate] = React.useState(() => toDateStr(today));
  const [endDate, setEndDate] = React.useState(() => toDateStr(addDays(today, 3)));
  const [currency, setCurrency] = React.useState<Currency>("INR");
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [pending, setPending] = React.useState(false);

  const clear = (field: string) =>
    setErrors((prev) => {
      if (!(field in prev) && !(field === "startDate" && "endDate" in prev)) return prev;
      const rest = { ...prev };
      delete rest[field];
      if (field === "startDate") delete rest.endDate;
      return rest;
    });

  const onStartChange = (value: string) => {
    setStartDate(value);
    clear("startDate");
    // Keep the range valid without making the user fix the end date by hand.
    if (value && endDate && endDate < value) setEndDate(value);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createTripSchema.safeParse({
      name,
      origin,
      destination,
      ...(originGeo ? { originGeo } : {}),
      ...(destinationGeo ? { destinationGeo } : {}),
      startDate,
      endDate,
      baseCurrency: currency,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined,
    });
    if (!parsed.success) {
      const raw = zodFieldErrors(parsed.error);
      const friendly: FieldErrors = {};
      const empty: Record<string, string> = {
        name: "Give the trip a name, like “Rajasthan road trip”",
        origin: "Where does the trip start?",
        destination: "Where are you headed?",
        startDate: "Pick a start date",
        endDate: "Pick an end date",
      };
      for (const [field, message] of Object.entries(raw)) {
        const blank =
          (field === "name" && !name.trim()) ||
          (field === "origin" && !origin.trim()) ||
          (field === "destination" && !destination.trim()) ||
          (field === "startDate" && !startDate) ||
          (field === "endDate" && !endDate);
        friendly[field] = blank ? (empty[field] ?? message) : message;
      }
      setErrors(friendly);
      const first = (Object.keys(FIELD_IDS) as (keyof typeof FIELD_IDS)[]).find((f) => friendly[f]);
      if (first) document.getElementById(FIELD_IDS[first])?.focus();
      return;
    }

    setPending(true);
    try {
      const res = await api.createTrip(parsed.data);
      await mutate(keys.trips);
      toast.success("Trip created. Invite your group next.");
      router.push(`/trips/${encodeURIComponent(res.trip.id)}`);
    } catch (err) {
      setPending(false);
      const applied = applyFieldErrors(err, (f, m) => setErrors((p) => ({ ...p, [f]: m })));
      if (!applied) toastError(err, "Couldn't create the trip");
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <Card className="flex flex-col gap-5 p-5 sm:p-6">
        <Field label="Trip name" required error={errors.name} id={FIELD_IDS.name}>
          <Input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clear("name");
            }}
            maxLength={80}
            placeholder="Rajasthan road trip"
            leading={<Luggage aria-hidden />}
            autoComplete="off"
            autoFocus
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="From" required error={errors.origin} id={FIELD_IDS.origin} hint="Pick a suggestion or type any place.">
            <PlaceInput
              value={origin}
              onChange={(v) => {
                setOrigin(v);
                setOriginGeo(null);
                clear("origin");
              }}
              onPick={(p) => setOriginGeo({ lat: p.lat, lng: p.lng })}
              placeholder="Delhi"
            />
          </Field>
          <Field label="To" required error={errors.destination} id={FIELD_IDS.destination} hint="The final stop. Add stops in between later.">
            <PlaceInput
              value={destination}
              onChange={(v) => {
                setDestination(v);
                setDestinationGeo(null);
                clear("destination");
              }}
              onPick={(p) => setDestinationGeo({ lat: p.lat, lng: p.lng })}
              placeholder="Udaipur"
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-5">
          <Field label="Start date" required error={errors.startDate} id={FIELD_IDS.startDate}>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => onStartChange(e.target.value)}
              className="min-w-0"
            />
          </Field>
          <Field label="End date" required error={errors.endDate} id={FIELD_IDS.endDate}>
            <Input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => {
                setEndDate(e.target.value);
                clear("endDate");
              }}
              className="min-w-0"
            />
          </Field>
        </div>

        <Field
          label="Currency"
          error={errors.baseCurrency}
          id={FIELD_IDS.baseCurrency}
          hint="All expenses are tracked in this currency. You can't change it once expenses are added."
        >
          <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {currencyLabel(c)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <CalendarDays aria-hidden className="mt-0.5 size-4 shrink-0" />
          You&apos;ll be the trip admin and share costs from the first day. Friends who join later share costs from the day they join.
        </p>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button asChild variant="ghost">
            <Link href="/trips">Cancel</Link>
          </Button>
          <Button type="submit" loading={pending}>
            {pending ? "Creating trip…" : "Create trip"}
          </Button>
        </div>
      </Card>
    </form>
  );
}
