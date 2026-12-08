"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import type { Currency } from "@/lib/contracts";
import { formatMinor } from "@/lib/domain";
import type { SplitPreview } from "../expense-form-logic";

export function PreviewFooter({ preview, amountMinor, currency }: { preview: SplitPreview; amountMinor: number | null; currency: Currency }) {
  if (preview.kind === "idle") {
    return <p className="text-xs text-muted-foreground">{preview.message}</p>;
  }
  if (preview.kind === "error") {
    return (
      <p role="status" className="flex items-start gap-1.5 rounded-md bg-warning/10 px-3 py-2 text-xs font-medium leading-relaxed text-warning">
        <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
        {preview.message}
      </p>
    );
  }
  const amounts = preview.splits.map((s) => s.amountMinor);
  const uneven = new Set(amounts).size > 1;
  return (
    <p role="status" className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
      <CircleCheck aria-hidden className="mt-px size-3.5 shrink-0 text-success" />
      <span>
        Shares add up to exactly <span className="font-semibold text-foreground tabular-nums">{formatMinor(amountMinor ?? 0, currency)}</span>
        {uneven && preview.splits.length > 1 ? " — the leftover paisa or cent goes to one person so nothing is lost." : "."}
      </span>
    </p>
  );
}
