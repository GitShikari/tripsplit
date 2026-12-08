"use client";

import { CURRENCIES, type Currency } from "@/lib/contracts";
import { useExpenses } from "@/lib/client/hooks";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { currencyLabel } from "../new-trip-form";
import { useTripContext } from "../trip-context";
import { useTripDetailsForm } from "./use-trip-details-form";

export function DetailsForm() {
  const { tripId } = useTripContext();
  const expenses = useExpenses(tripId);
  const hasExpenses = (expenses.data?.expenses.length ?? 0) > 0;
  const { form, errors, pending, dirty, set, submit } = useTripDetailsForm();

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
