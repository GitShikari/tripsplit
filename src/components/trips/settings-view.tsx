"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { mutate } from "swr";
import { toast } from "sonner";
import { Download, KeyRound, Lock, LockOpen, RefreshCw, Trash2 } from "lucide-react";
import { CURRENCIES, updateTripSchema, type Currency } from "@/lib/contracts";
import { api, type UpdateTripBody } from "@/lib/client/api";
import { applyFieldErrors, toastError, zodFieldErrors, type FieldErrors } from "@/lib/client/errors";
import { keys, revalidateTrip, useExpenses } from "@/lib/client/hooks";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDateRange } from "./dates";
import { currencyLabel } from "./new-trip-form";
import { useTripContext } from "./trip-context";
import { useRegenerateJoinCode, useTripLifecycle } from "./trip-lifecycle";
import { TripStatusBadge } from "./trip-status-badge";

export function SettingsView() {
  const { tripId, trip, isAdmin } = useTripContext();
  const exportLink = (
    <Button asChild variant="outline">
      <a href={api.exportUrl(tripId)} download>
        <Download aria-hidden />
        Export CSV
      </a>
    </Button>
  );

  return (
    <PageContainer size="narrow" className="pb-bottom-nav flex flex-col gap-6">
      <PageHeader
        back={{ href: `/trips/${encodeURIComponent(tripId)}`, label: "Overview" }}
        title="Trip settings"
        description={isAdmin ? "Change the basics, manage the invite code or wrap the trip up." : "Only admins can change these. Here's the summary."}
      />

      {isAdmin ? <DetailsForm key={trip.id} /> : <ReadOnlySummary />}

      <Card className="flex flex-col gap-3 p-5 sm:p-6">
        <h2 className="text-lg font-bold">Export</h2>
        <p className="text-sm text-muted-foreground">
          Download every expense, each person&apos;s balance and the settlement plan as a spreadsheet-ready CSV.
        </p>
        <div>{exportLink}</div>
      </Card>

      {isAdmin ? (
        <>
          <JoinCodeCard />
          <StatusCard />
          <DangerZone />
        </>
      ) : null}
    </PageContainer>
  );
}

function ReadOnlySummary() {
  const { trip } = useTripContext();
  const rows: [string, React.ReactNode][] = [
    ["Name", trip.name],
    ["Route", `${trip.origin} to ${trip.destination}`],
    ["Dates", formatDateRange(trip.startDate, trip.endDate)],
    ["Currency", currencyLabel(trip.baseCurrency)],
    ["Status", <TripStatusBadge key="s" status={trip.status} />],
  ];
  return (
    <Card className="p-5 sm:p-6">
      <dl className="divide-y">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
            <dt className="text-sm text-muted-foreground">{k}</dt>
            <dd className="min-w-0 truncate text-right text-sm font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function DetailsForm() {
  const { tripId, trip } = useTripContext();
  const expenses = useExpenses(tripId);
  const hasExpenses = (expenses.data?.expenses.length ?? 0) > 0;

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

  return (
    <form onSubmit={submit} noValidate>
      <Card className="flex flex-col gap-5 p-5 sm:p-6">
        <h2 className="text-lg font-bold">Details</h2>
        <Field label="Trip name" required error={errors.name}>
          <Input value={form.name} maxLength={80} onChange={(e) => set("name", e.target.value)} autoComplete="off" />
        </Field>
        <div className="grid grid-cols-2 gap-3 sm:gap-5">
          <Field label="Start date" required error={errors.startDate}>
            <Input type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} className="min-w-0" />
          </Field>
          <Field label="End date" required error={errors.endDate}>
            <Input
              type="date"
              value={form.endDate}
              min={form.startDate || undefined}
              onChange={(e) => set("endDate", e.target.value)}
              className="min-w-0"
            />
          </Field>
        </div>
        <Field
          label="Currency"
          error={errors.baseCurrency}
          hint={
            hasExpenses
              ? "Locked because this trip already has expenses. Delete them first if you need a different currency."
              : "All amounts are tracked in this currency. It can't be changed once expenses exist."
          }
        >
          <Select
            value={form.baseCurrency}
            onValueChange={(v) => set("baseCurrency", v as Currency)}
            disabled={hasExpenses}
          >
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
        <div className="flex justify-end">
          <Button type="submit" loading={pending} disabled={!dirty}>
            Save changes
          </Button>
        </div>
      </Card>
    </form>
  );
}

function JoinCodeCard() {
  const { trip } = useTripContext();
  const { regenerate, pending } = useRegenerateJoinCode();
  return (
    <Card className="flex flex-col gap-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-bold">Invite code</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Generating a new code stops the old link and QR code from working. Current members aren&apos;t affected.
        </p>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/50 px-4 py-3">
        <span className="flex items-center gap-2 font-mono text-xl font-extrabold tracking-[0.18em] text-primary">
          <KeyRound aria-hidden className="size-5 text-muted-foreground" />
          {trip.joinCode}
        </span>
        <CopyButton value={trip.joinCode} aria-label="Copy invite code" successMessage="Code copied" variant="ghost" />
      </div>
      <div>
        <Button variant="outline" onClick={() => void regenerate()} loading={pending}>
          {pending ? null : <RefreshCw aria-hidden />}
          Generate a new code
        </Button>
      </div>
    </Card>
  );
}

function StatusCard() {
  const { isClosed } = useTripContext();
  const { closeTrip, reopenTrip, pending } = useTripLifecycle();
  return (
    <Card className="flex flex-col gap-3 p-5 sm:p-6">
      <h2 className="text-lg font-bold">{isClosed ? "Reopen trip" : "Close trip"}</h2>
      <p className="text-sm text-muted-foreground">
        {isClosed
          ? "This trip is closed: expenses and the route are locked and nobody new can join. Reopen it to make changes."
          : "Closing locks expenses and the route so the final balances can't shift. Settlement payments can still be recorded. You can reopen it later."}
      </p>
      <div>
        {isClosed ? (
          <Button variant="outline" onClick={reopenTrip} loading={pending === "reopen"}>
            {pending === "reopen" ? null : <LockOpen aria-hidden />}
            Reopen trip
          </Button>
        ) : (
          <Button variant="outline" onClick={closeTrip} loading={pending === "close"}>
            {pending === "close" ? null : <Lock aria-hidden />}
            Close trip
          </Button>
        )}
      </div>
    </Card>
  );
}

function DangerZone() {
  const { tripId, trip } = useTripContext();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const matches = typed.trim() === trip.name.trim();

  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matches) return;
    setPending(true);
    try {
      await api.deleteTrip(tripId);
      toast.success(`Deleted “${trip.name}”`);
      router.replace("/trips");
      void mutate(keys.trips);
    } catch (err) {
      toastError(err, "Couldn't delete the trip");
      setPending(false);
    }
  };

  return (
    <>
      <Card className="flex flex-col gap-3 border-danger/40 p-5 sm:p-6">
        <h2 className="text-lg font-bold text-danger">Danger zone</h2>
        <p className="text-sm text-muted-foreground">
          Deleting the trip removes its route, expenses, payments and activity for everyone. This can&apos;t be undone.
        </p>
        <div>
          <Button variant="danger" onClick={() => setOpen(true)}>
            <Trash2 aria-hidden />
            Delete trip
          </Button>
        </div>
      </Card>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (pending) return;
          setOpen(o);
          if (!o) setTyped("");
        }}
      >
        <DialogContent>
          <form onSubmit={remove} className="flex flex-col gap-5" noValidate>
            <DialogHeader>
              <DialogTitle>Delete this trip for everyone?</DialogTitle>
              <DialogDescription>
                All expenses, payments and the route will be permanently deleted. Consider exporting the CSV first.
              </DialogDescription>
            </DialogHeader>
            <Field label={`Type “${trip.name}” to confirm`}>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
            </Field>
            <DialogFooter className="mt-1">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={!matches} loading={pending}>
                Delete trip
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
