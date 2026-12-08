"use client";

import { Minus, Plus } from "lucide-react";
import type { Currency } from "@/lib/contracts";
import { currencySymbol, formatMinor, toHundredths } from "@/lib/domain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { hundredthsToString, parseDecimal2 } from "../expense-form-logic";

// The per-person control on the right of a participant row, one per split type.

export function EqualShareAmount({ amountMinor, currency }: { amountMinor: number | undefined; currency: Currency }) {
  return (
    <span className="shrink-0 text-sm font-semibold tabular-nums">
      {amountMinor !== undefined ? formatMinor(amountMinor, currency) : "—"}
    </span>
  );
}

interface ValueInputProps {
  name: string;
  value: string;
  invalid: boolean;
  onChange: (v: string) => void;
}

export function ExactAmountInput({ name, value, invalid, onChange, currency }: ValueInputProps & { currency: Currency }) {
  return (
    <Input
      aria-label={`Amount for ${name}`}
      inputMode="decimal"
      autoComplete="off"
      placeholder="0"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      leading={<span className="text-xs">{currencySymbol(currency)}</span>}
      wrapperClassName="w-28 shrink-0"
      className="h-10 pl-8 text-right"
      aria-invalid={invalid ? true : undefined}
    />
  );
}

export function PercentInput({ name, value, invalid, onChange }: ValueInputProps) {
  return (
    <Input
      aria-label={`Percentage for ${name}`}
      inputMode="decimal"
      autoComplete="off"
      placeholder="0"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      trailing={<span className="pr-2.5 text-xs">%</span>}
      wrapperClassName="w-24 shrink-0"
      className="h-10 pr-8 text-right"
      aria-invalid={invalid ? true : undefined}
    />
  );
}

export function ShareStepper({ name, value, invalid, onChange }: ValueInputProps) {
  const n = parseDecimal2(value);
  const h = n === null ? null : toHundredths(n);
  const step = (dir: 1 | -1) => {
    const base = h ?? 100;
    const next = base + dir * 100;
    if (next < 100) return;
    onChange(hundredthsToString(next));
  };
  return (
    <div className="flex shrink-0 items-center gap-1" role="group" aria-label={`Shares for ${name}`}>
      <Button
        variant="outline"
        size="icon"
        className="size-11"
        aria-label={`One share fewer for ${name}`}
        disabled={h !== null && h <= 100}
        onClick={() => step(-1)}
      >
        <Minus aria-hidden />
      </Button>
      <Input
        aria-label={`Shares for ${name}`}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-12 px-1 text-center"
        aria-invalid={invalid || undefined}
      />
      <Button variant="outline" size="icon" className="size-11" aria-label={`One more share for ${name}`} onClick={() => step(1)}>
        <Plus aria-hidden />
      </Button>
    </div>
  );
}
