"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import type { Category, ExpenseDTO, MemberDTO } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { CATEGORY_OPTIONS } from "@/components/ui/category-icon";
import { Input } from "@/components/ui/input";
import type { MemberLookup } from "@/components/money/use-member-lookup";

export interface ExpenseFilterState {
  query: string;
  category: Category | null;
  /** "me-involved" = I have a share; otherwise a payer userId. */
  who: { kind: "all" } | { kind: "involving-me" } | { kind: "paid-by"; userId: string };
}

export const NO_FILTERS: ExpenseFilterState = { query: "", category: null, who: { kind: "all" } };

export function isFiltering(f: ExpenseFilterState): boolean {
  return f.query.trim() !== "" || f.category !== null || f.who.kind !== "all";
}

export function filterExpenses(expenses: ExpenseDTO[], f: ExpenseFilterState, meId: string): ExpenseDTO[] {
  const q = f.query.trim().toLowerCase();
  return expenses.filter((e) => {
    if (q && !e.title.toLowerCase().includes(q)) return false;
    if (f.category && e.category !== f.category) return false;
    if (f.who.kind === "involving-me" && !e.splits.some((s) => s.userId === meId) && e.paidBy !== meId) return false;
    if (f.who.kind === "paid-by" && e.paidBy !== f.who.userId) return false;
    return true;
  });
}

function Chip({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm font-semibold transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "[&_svg]:size-4",
        // The 36px chip gets a 44px hit area without changing its look.
        "relative before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-input/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function ExpenseFilters({
  value,
  onChange,
  members,
  payerIds,
  lookup,
  categories,
}: {
  value: ExpenseFilterState;
  onChange: (f: ExpenseFilterState) => void;
  members: MemberDTO[];
  /** People who paid at least one expense (others make no sense as a payer filter). */
  payerIds: Set<string>;
  lookup: MemberLookup;
  /** Categories present in the list. */
  categories: Set<Category>;
}) {
  const payers = members.filter((m) => payerIds.has(m.userId));
  const meId = lookup.meId;
  return (
    <div className="flex flex-col gap-3">
      <Input
        type="search"
        aria-label="Search expenses by title"
        placeholder="Search expenses"
        value={value.query}
        onChange={(e) => onChange({ ...value, query: e.target.value })}
        leading={<Search aria-hidden />}
        trailing={
          value.query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => onChange({ ...value, query: "" })}
              className="inline-flex size-9 items-center justify-center rounded-full hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden />
            </button>
          ) : null
        }
        className="[&::-webkit-search-cancel-button]:hidden"
      />
      <div
        role="group"
        aria-label="Filter by category"
        className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0"
      >
        <Chip active={value.category === null} onClick={() => onChange({ ...value, category: null })}>
          All categories
        </Chip>
        {CATEGORY_OPTIONS.filter((c) => categories.has(c.value) || value.category === c.value).map((c) => {
          const Icon = c.icon;
          const active = value.category === c.value;
          return (
            <Chip key={c.value} active={active} onClick={() => onChange({ ...value, category: active ? null : c.value })}>
              <Icon aria-hidden className={active ? undefined : c.className.text} />
              {c.label}
            </Chip>
          );
        })}
      </div>
      <div
        role="group"
        aria-label="Filter by person"
        className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0"
      >
        <Chip active={value.who.kind === "all"} onClick={() => onChange({ ...value, who: { kind: "all" } })}>
          Everyone
        </Chip>
        <Chip
          active={value.who.kind === "involving-me"}
          onClick={() => onChange({ ...value, who: value.who.kind === "involving-me" ? { kind: "all" } : { kind: "involving-me" } })}
        >
          Involving me
        </Chip>
        {payers.map((m) => {
          const active = value.who.kind === "paid-by" && value.who.userId === m.userId;
          return (
            <Chip
              key={m.userId}
              active={active}
              onClick={() => onChange({ ...value, who: active ? { kind: "all" } : { kind: "paid-by", userId: m.userId } })}
            >
              Paid by {m.userId === meId ? "me" : m.displayName}
            </Chip>
          );
        })}
      </div>
    </div>
  );
}
