"use client";

import * as React from "react";
import { ShieldAlert } from "lucide-react";
import type { Currency, MemberDTO, SplitDTO, SplitType } from "@/lib/contracts";
import { formatMinor } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import type { MemberLookup } from "@/components/money/use-member-lookup";
import { shareValue, type SplitValues } from "../expense-form-logic";
import { EqualShareAmount, ExactAmountInput, PercentInput, ShareStepper } from "./split-inputs";

/** Props every row in the list shares; the editor builds them once. */
export interface SharedRowProps {
  lookup: MemberLookup;
  currency: Currency;
  splitType: SplitType;
  values: SplitValues;
  onValuesChange: (v: SplitValues) => void;
  shares: Map<string, SplitDTO>;
  rowErrors: Record<string, string>;
}

export interface ParticipantRowProps extends SharedRowProps {
  member: MemberDTO;
  checked: boolean;
  disabled: boolean;
  reason?: string;
  note?: React.ReactNode;
  onToggle: () => void;
}

export function ParticipantRow({
  member,
  checked,
  disabled,
  reason,
  note,
  onToggle,
  lookup,
  currency,
  splitType,
  values,
  onValuesChange,
  shares,
  rowErrors,
}: ParticipantRowProps) {
  const id = member.userId;
  const checkboxId = `split-${id}`;
  const share = shares.get(id);
  const rowError = checked ? rowErrors[id] : undefined;
  const name = lookup.label(id);

  return (
    <li className={cn("px-3 py-2", disabled && "opacity-60")}>
      <div className="flex min-h-11 items-center gap-3">
        <Checkbox
          id={checkboxId}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onToggle}
          aria-describedby={reason ? `${checkboxId}-reason` : undefined}
        />
        <label htmlFor={checkboxId} className={cn("flex min-w-0 flex-1 items-center gap-2.5", disabled ? "cursor-not-allowed" : "cursor-pointer")}>
          <Avatar name={member.displayName} color={member.avatarColor} size="sm" muted={Boolean(reason)} decorative />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{name}</span>
            {reason ? (
              <span id={`${checkboxId}-reason`} className="block text-xs text-muted-foreground">
                {reason}
              </span>
            ) : checked && share && splitType !== "equal" && splitType !== "exact" ? (
              <span className="block text-xs tabular-nums text-muted-foreground">= {formatMinor(share.amountMinor, currency)}</span>
            ) : null}
          </span>
        </label>

        {checked ? (
          splitType === "equal" ? (
            <EqualShareAmount amountMinor={share?.amountMinor} currency={currency} />
          ) : splitType === "exact" ? (
            <ExactAmountInput
              name={name}
              currency={currency}
              value={values.exact[id] ?? ""}
              invalid={Boolean(rowError)}
              onChange={(v) => onValuesChange({ ...values, exact: { ...values.exact, [id]: v } })}
            />
          ) : splitType === "percent" ? (
            <PercentInput
              name={name}
              value={values.percent[id] ?? ""}
              invalid={Boolean(rowError)}
              onChange={(v) => onValuesChange({ ...values, percent: { ...values.percent, [id]: v } })}
            />
          ) : (
            <ShareStepper
              name={name}
              value={shareValue(values, id)}
              invalid={Boolean(rowError)}
              onChange={(v) => onValuesChange({ ...values, shares: { ...values.shares, [id]: v } })}
            />
          )
        ) : null}
      </div>
      {rowError ? <p className="mt-1 pl-8 text-xs font-medium text-danger">{rowError}</p> : null}
      {note ? (
        <p className="mt-1.5 flex items-start gap-1.5 rounded-md bg-warning/10 px-2.5 py-1.5 text-xs font-medium leading-relaxed text-warning">
          <ShieldAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          <span>{note}</span>
        </p>
      ) : null}
    </li>
  );
}
