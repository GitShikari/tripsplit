"use client";

import { Wand2 } from "lucide-react";
import type { Currency, SplitType } from "@/lib/contracts";
import { formatMinor } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  evenPercentages,
  exactProgress,
  hundredthsToString,
  percentTotalHundredths,
  splitRestEqually,
  type SplitValues,
} from "../expense-form-logic";

interface SplitStatusInput {
  amountMinor: number | null;
  selected: string[];
  values: SplitValues;
  currency: Currency;
  onValuesChange: (v: SplitValues) => void;
}

export function SplitStatus({ splitType, ...rest }: SplitStatusInput & { splitType: SplitType }) {
  if (splitType === "exact") return <ExactStatus {...rest} />;
  if (splitType === "percent") return <PercentStatus {...rest} />;
  if (splitType === "shares") return <SharesHint />;
  return null;
}

function ExactStatus({ amountMinor, selected, values, currency, onValuesChange }: SplitStatusInput) {
  const { assignedMinor, remainingMinor } = exactProgress(amountMinor, selected, values, currency);
  const total = amountMinor ?? 0;
  const rest = splitRestEqually(amountMinor, selected, values, currency);
  const balanced = total > 0 && remainingMinor === 0;
  const pct = total > 0 ? Math.min(100, (assignedMinor / total) * 100) : 0;
  return (
    <div className="flex flex-col gap-2 rounded-md bg-muted/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm tabular-nums" aria-live="polite">
          <span className="font-semibold">{formatMinor(assignedMinor, currency)}</span>
          <span className="text-muted-foreground"> of {formatMinor(total, currency)} assigned · </span>
          <span className={cn("font-semibold", balanced ? "text-success" : remainingMinor < 0 ? "text-danger" : "text-warning")}>
            {remainingMinor < 0
              ? `${formatMinor(-remainingMinor, currency)} over`
              : balanced
                ? "all assigned"
                : `${formatMinor(remainingMinor, currency)} left`}
          </span>
        </p>
        <Button
          variant="outline"
          size="sm"
          className="h-9"
          disabled={!rest}
          onClick={() => rest && onValuesChange(rest)}
        >
          <Wand2 aria-hidden />
          Split the rest equally
        </Button>
      </div>
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-border">
        <span
          className={cn("block h-full rounded-full transition-[width]", remainingMinor < 0 ? "bg-danger" : balanced ? "bg-success" : "bg-primary")}
          style={{ width: `${remainingMinor < 0 ? 100 : pct}%` }}
        />
      </div>
    </div>
  );
}

function PercentStatus({ selected, values, onValuesChange }: SplitStatusInput) {
  const total = percentTotalHundredths(selected, values);
  const ok = total === 10_000;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/60 p-3">
      <p className="text-sm tabular-nums" aria-live="polite">
        <span className="text-muted-foreground">Total </span>
        <span className={cn("font-semibold", ok ? "text-success" : total > 10_000 ? "text-danger" : "text-warning")}>
          {hundredthsToString(total)}%
        </span>
        <span className="text-muted-foreground"> of 100%</span>
        {!ok ? (
          <span className="text-muted-foreground">
            {" "}
            · {total > 10_000 ? `${hundredthsToString(total - 10_000)}% over` : `${hundredthsToString(10_000 - total)}% left`}
          </span>
        ) : null}
      </p>
      <Button
        variant="outline"
        size="sm"
        className="h-9"
        disabled={selected.length === 0}
        onClick={() => onValuesChange(evenPercentages(selected, values))}
      >
        <Wand2 aria-hidden />
        Split 100% evenly
      </Button>
    </div>
  );
}

function SharesHint() {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      Give someone 2 shares if they had twice as much (e.g. a couple sharing one room counts as 2).
    </p>
  );
}
