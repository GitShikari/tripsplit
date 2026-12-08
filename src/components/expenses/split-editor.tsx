"use client";

import { CircleAlert } from "lucide-react";
import type { Currency, DateStr, MemberDTO, SplitDTO, SplitType } from "@/lib/contracts";
import { isEligibleOn } from "@/lib/domain";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { MemberLookup } from "@/components/money/use-member-lookup";
import { buildParticipants, type SplitPreview, type SplitValues } from "./expense-form-logic";
import { EligibleParticipants, IneligibleParticipants } from "./split/participant-lists";
import { PreviewFooter } from "./split/preview-footer";
import { SplitStatus } from "./split/split-status";

export { OverrideBadge } from "./split/override-badge";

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

  const rowProps = { lookup, currency, splitType, values, onValuesChange, shares, rowErrors };
  const listProps = { selectedSet, isAdmin, onToggle, rowProps };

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

      <SplitStatus
        splitType={splitType}
        amountMinor={amountMinor}
        selected={selected}
        values={values}
        currency={currency}
        onValuesChange={onValuesChange}
      />

      <div className="rounded-lg border">
        <EligibleParticipants members={eligible} onSelectAll={onSelectAll} onSelectNone={onSelectNone} {...listProps} />
        {ineligible.length > 0 ? (
          <IneligibleParticipants members={ineligible} date={date} keptOverrides={keptOverrides} {...listProps} />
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
