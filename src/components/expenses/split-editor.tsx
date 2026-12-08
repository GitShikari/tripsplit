"use client";

import * as React from "react";
import { CircleAlert, CircleCheck, Minus, Plus, ShieldAlert, Wand2 } from "lucide-react";
import type { Currency, DateStr, MemberDTO, SplitDTO, SplitType } from "@/lib/contracts";
import { currencySymbol, formatMinor, isEligibleOn, toHundredths } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { formatShortDate } from "@/components/money/format";
import type { MemberLookup } from "@/components/money/use-member-lookup";
import {
  buildParticipants,
  evenPercentages,
  exactProgress,
  hundredthsToString,
  ineligibleReason,
  parseDecimal2,
  percentTotalHundredths,
  shareValue,
  splitRestEqually,
  type SplitPreview,
  type SplitValues,
} from "./expense-form-logic";

const SPLIT_OPTIONS: { value: SplitType; label: string }[] = [
  { value: "equal", label: "Equal" },
  { value: "exact", label: "Exact" },
  { value: "percent", label: "Percent" },
  { value: "shares", label: "Shares" },
];

export interface SplitEditorProps {
  members: MemberDTO[];
  lookup: MemberLookup;
  date: DateStr;
  currency: Currency;
  isAdmin: boolean;
  keptOverrides: readonly string[];
  splitType: SplitType;
  onSplitTypeChange: (t: SplitType) => void;
  selected: string[];
  onToggle: (userId: string) => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
  values: SplitValues;
  onValuesChange: (v: SplitValues) => void;
  amountMinor: number | null;
  preview: SplitPreview;
  /** Field error for the participant list (e.g. from the server). */
  error?: string;
  labelId: string;
}

export function SplitEditor(props: SplitEditorProps) {
  const {
    members,
    lookup,
    date,
    currency,
    isAdmin,
    keptOverrides,
    splitType,
    onSplitTypeChange,
    selected,
    onToggle,
    onSelectAll,
    onSelectNone,
    values,
    onValuesChange,
    amountMinor,
    preview,
    error,
    labelId,
  } = props;

  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const eligible = validDate ? members.filter((m) => isEligibleOn(m, date)) : members;
  const ineligible = validDate ? members.filter((m) => !isEligibleOn(m, date)) : [];
  const selectedSet = new Set(selected);
  const shares = new Map<string, SplitDTO>(preview.kind === "ok" ? preview.splits.map((s) => [s.userId, s]) : []);
  const { rowErrors } = buildParticipants(splitType, selected, values, currency);
  const eligibleSelected = eligible.filter((m) => selectedSet.has(m.userId)).length;
  const fmtDate = (d: DateStr) => formatShortDate(d);

  const rowProps = { lookup, currency, splitType, values, onValuesChange, shares, rowErrors };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <span id={labelId} className="text-sm font-semibold">
          Split
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {selected.length} {selected.length === 1 ? "person" : "people"}
        </span>
      </div>
      <SegmentedControl aria-label="Split type" options={SPLIT_OPTIONS} value={splitType} onValueChange={onSplitTypeChange} block />

      <SplitStatus {...props} />

      <div className="rounded-lg border">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            On the trip that day · {eligibleSelected}/{eligible.length}
          </span>
          <div className="flex items-center">
            <Button
              variant="ghost"
              size="sm"
              className="h-9 px-2.5 text-xs"
              onClick={onSelectAll}
              disabled={eligible.length === 0 || eligibleSelected === eligible.length}
            >
              All
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-9 px-2.5 text-xs"
              onClick={onSelectNone}
              disabled={eligibleSelected === 0}
            >
              None
            </Button>
          </div>
        </div>
        {eligible.length === 0 ? (
          <p className="px-3 py-4 text-sm text-muted-foreground">
            Nobody was on the trip on this date. Check the date{isAdmin ? ", or include people below" : ""}.
          </p>
        ) : (
          <ul className="divide-y">
            {eligible.map((m) => (
              <ParticipantRow
                key={m.userId}
                member={m}
                checked={selectedSet.has(m.userId)}
                disabled={false}
                onToggle={() => onToggle(m.userId)}
                {...rowProps}
              />
            ))}
          </ul>
        )}

        {ineligible.length > 0 ? (
          <>
            <div className="border-y bg-muted/50 px-3 py-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Not on the trip that day
              </span>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {isAdmin
                  ? "As an admin you can still include someone — only do it if they really shared this cost."
                  : "Only a trip admin can include them."}
              </p>
            </div>
            <ul className="divide-y">
              {ineligible.map((m) => {
                const checked = selectedSet.has(m.userId);
                const kept = keptOverrides.includes(m.userId);
                const reason = ineligibleReason(m, date, fmtDate) ?? "Outside their trip dates";
                const beforeJoin = date < m.effectiveFrom;
                const name = lookup.isMe(m.userId) ? "yourself" : m.displayName;
                return (
                  <ParticipantRow
                    key={m.userId}
                    member={m}
                    checked={checked}
                    disabled={!checked && !isAdmin && !kept}
                    reason={reason}
                    onToggle={() => onToggle(m.userId)}
                    note={
                      checked ? (
                        isAdmin ? (
                          <>
                            You&apos;re including {name} in an expense from {beforeJoin ? "before they joined" : "after they left"}.
                          </>
                        ) : kept ? (
                          <>An admin included {name} earlier. You can keep them or remove them.</>
                        ) : (
                          <>Only an admin can include {name}. Untick to save.</>
                        )
                      ) : null
                    }
                    {...rowProps}
                  />
                );
              })}
            </ul>
          </>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="flex items-start gap-1.5 text-xs font-medium text-danger">
          <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          {error}
        </p>
      ) : null}

      <PreviewFooter preview={preview} amountMinor={amountMinor} currency={currency} />
    </div>
  );
}

function SplitStatus({ splitType, amountMinor, selected, values, currency, onValuesChange }: SplitEditorProps) {
  if (splitType === "exact") {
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
  if (splitType === "percent") {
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
  if (splitType === "shares") {
    return (
      <p className="text-xs leading-relaxed text-muted-foreground">
        Give someone 2 shares if they had twice as much (e.g. a couple sharing one room counts as 2).
      </p>
    );
  }
  return null;
}

function PreviewFooter({ preview, amountMinor, currency }: { preview: SplitPreview; amountMinor: number | null; currency: Currency }) {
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

interface ParticipantRowProps {
  member: MemberDTO;
  checked: boolean;
  disabled: boolean;
  reason?: string;
  note?: React.ReactNode;
  onToggle: () => void;
  lookup: MemberLookup;
  currency: Currency;
  splitType: SplitType;
  values: SplitValues;
  onValuesChange: (v: SplitValues) => void;
  shares: Map<string, SplitDTO>;
  rowErrors: Record<string, string>;
}

function ParticipantRow({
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
            <span className="shrink-0 text-sm font-semibold tabular-nums">
              {share ? formatMinor(share.amountMinor, currency) : "—"}
            </span>
          ) : splitType === "exact" ? (
            <Input
              aria-label={`Amount for ${name}`}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={values.exact[id] ?? ""}
              onChange={(e) => onValuesChange({ ...values, exact: { ...values.exact, [id]: e.target.value } })}
              leading={<span className="text-xs">{currencySymbol(currency)}</span>}
              wrapperClassName="w-28 shrink-0"
              className="h-10 pl-8 text-right"
              aria-invalid={rowError ? true : undefined}
            />
          ) : splitType === "percent" ? (
            <Input
              aria-label={`Percentage for ${name}`}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={values.percent[id] ?? ""}
              onChange={(e) => onValuesChange({ ...values, percent: { ...values.percent, [id]: e.target.value } })}
              trailing={<span className="pr-2.5 text-xs">%</span>}
              wrapperClassName="w-24 shrink-0"
              className="h-10 pr-8 text-right"
              aria-invalid={rowError ? true : undefined}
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

function ShareStepper({
  name,
  value,
  invalid,
  onChange,
}: {
  name: string;
  value: string;
  invalid: boolean;
  onChange: (v: string) => void;
}) {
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

export function OverrideBadge() {
  return (
    <Badge variant="warning" size="sm">
      <ShieldAlert aria-hidden />
      Included by admin — outside their trip dates
    </Badge>
  );
}
