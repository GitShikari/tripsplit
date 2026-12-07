/**
 * Pure state logic for the add/edit expense form: participant selection under
 * the late-joiner rule, split value parsing, and the live preview. All split
 * maths is delegated to the domain library (`computeSplits`); the server
 * recomputes and is authoritative.
 */
import type {
  Category,
  Currency,
  DateStr,
  ExpenseDTO,
  MemberDTO,
  ParticipantInput,
  SplitDTO,
  SplitType,
} from "@/lib/contracts";
import type { ExpenseBody } from "@/lib/client/api";
import {
  computeSplits,
  defaultParticipantIds,
  isDomainError,
  isEligibleOn,
  minorToInputString,
  parseAmountToMinor,
  toHundredths,
} from "@/lib/domain";
import { clampDate } from "@/components/money/format";

export type MemberWindow = Pick<MemberDTO, "userId" | "effectiveFrom" | "effectiveTo">;

// ───────────────────────── participant selection ─────────────────────────

export interface SelectionState {
  /** Selected user ids, kept in member order. */
  selected: string[];
  /** True once the user (or an existing expense) chose the people explicitly. */
  touched: boolean;
}

export interface SelectionContext {
  members: MemberWindow[];
  date: DateStr;
  isAdmin: boolean;
  /**
   * Ineligible people already on the expense being edited (`overrideUserIds`).
   * The server lets anyone allowed to edit keep them, so they stay selectable.
   */
  keptOverrides: readonly string[];
}

function inMemberOrder(members: MemberWindow[], ids: Iterable<string>): string[] {
  const set = new Set(ids);
  return members.filter((m) => set.has(m.userId)).map((m) => m.userId);
}

export function isEligible(ctx: Pick<SelectionContext, "members" | "date">, userId: string): boolean {
  const m = ctx.members.find((x) => x.userId === userId);
  return m ? isEligibleOn(m, ctx.date) : false;
}

/** Whether the current user may tick this person for the chosen date. */
export function canSelectParticipant(ctx: SelectionContext, userId: string): boolean {
  const m = ctx.members.find((x) => x.userId === userId);
  if (!m) return false;
  return isEligibleOn(m, ctx.date) || ctx.isAdmin || ctx.keptOverrides.includes(userId);
}

/** Selected people who are outside their trip dates on the chosen date. */
export function selectedOverrides(state: SelectionState, ctx: SelectionContext): string[] {
  return state.selected.filter((id) => !isEligible(ctx, id));
}

export function defaultSelection(ctx: Pick<SelectionContext, "members" | "date">): SelectionState {
  return { selected: defaultParticipantIds(ctx.members, ctx.date), touched: false };
}

export function toggleParticipant(state: SelectionState, ctx: SelectionContext, userId: string): SelectionState {
  if (state.selected.includes(userId)) {
    return { selected: state.selected.filter((id) => id !== userId), touched: true };
  }
  if (!canSelectParticipant(ctx, userId)) return state;
  return { selected: inMemberOrder(ctx.members, [...state.selected, userId]), touched: true };
}

/** "Select all" applies to eligible members; explicit overrides are left as they are. */
export function selectAllEligible(state: SelectionState, ctx: SelectionContext): SelectionState {
  const eligible = defaultParticipantIds(ctx.members, ctx.date);
  return { selected: inMemberOrder(ctx.members, [...state.selected, ...eligible]), touched: true };
}

/** "Select none" applies to eligible members; explicit overrides are left as they are. */
export function clearEligible(state: SelectionState, ctx: SelectionContext): SelectionState {
  return { selected: state.selected.filter((id) => !isEligible(ctx, id)), touched: true };
}

/**
 * Re-derives the selection after the date changes (`ctx.date` is the NEW date).
 * Untouched → the new date's defaults. Touched → keep the user's choices, minus
 * people who aren't eligible on the new date — unless the user is an admin
 * (explicit override) or the person was already an override on this expense.
 */
export function selectionForDate(state: SelectionState, ctx: SelectionContext): SelectionState {
  if (!state.touched) return defaultSelection(ctx);
  return { selected: state.selected.filter((id) => canSelectParticipant(ctx, id)), touched: true };
}

/** "Joined 12 Dec" / "Left 9 Dec" for a member who isn't on the trip on `date`. */
export function ineligibleReason(
  m: MemberWindow,
  date: DateStr,
  formatDate: (d: DateStr) => string,
): string | null {
  if (isEligibleOn(m, date)) return null;
  if (date < m.effectiveFrom) return `Joined ${formatDate(m.effectiveFrom)}`;
  if (m.effectiveTo !== null && date > m.effectiveTo) return `Left ${formatDate(m.effectiveTo)}`;
  return null;
}

// ───────────────────────── split values ─────────────────────────

export interface SplitValues {
  /** Typed amount per person (major units, as typed). */
  exact: Record<string, string>;
  /** Typed percentage per person. */
  percent: Record<string, string>;
  /** Share weight per person (defaults to "1"). */
  shares: Record<string, string>;
}

export const EMPTY_SPLIT_VALUES: SplitValues = { exact: {}, percent: {}, shares: {} };

const DECIMAL_2 = /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/;

/** "12.5" → 12.5; null for anything that isn't a non-negative number with ≤ 2 decimals. */
export function parseDecimal2(input: string): number | null {
  const s = input.trim();
  if (!DECIMAL_2.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function shareValue(values: SplitValues, userId: string): string {
  return values.shares[userId] ?? "1";
}

export interface BuiltParticipants {
  participants: ParticipantInput[];
  /** Per-person input errors (unparseable values), keyed by userId. */
  rowErrors: Record<string, string>;
}

/** Turns the form's split inputs into ParticipantInput[] as the API expects. */
export function buildParticipants(
  splitType: SplitType,
  selected: string[],
  values: SplitValues,
  currency: Currency,
): BuiltParticipants {
  const rowErrors: Record<string, string> = {};
  const participants = selected.map((userId): ParticipantInput => {
    switch (splitType) {
      case "equal":
        return { userId };
      case "exact": {
        const raw = (values.exact[userId] ?? "").trim();
        if (raw === "") return { userId, value: 0 };
        const minor = parseAmountToMinor(raw, currency);
        if (minor === null) {
          rowErrors[userId] = "Enter a valid amount";
          return { userId };
        }
        return { userId, value: minor };
      }
      case "percent": {
        const raw = (values.percent[userId] ?? "").trim();
        if (raw === "") return { userId };
        const n = parseDecimal2(raw);
        if (n === null) {
          rowErrors[userId] = "Use a number with up to 2 decimals";
          return { userId };
        }
        return { userId, value: n };
      }
      case "shares": {
        const raw = shareValue(values, userId).trim();
        if (raw === "") return { userId };
        const n = parseDecimal2(raw);
        if (n === null) {
          rowErrors[userId] = "Use a number with up to 2 decimals";
          return { userId };
        }
        return { userId, value: n };
      }
    }
  });
  return { participants, rowErrors };
}

export type SplitPreview =
  | { kind: "idle"; message: string }
  | { kind: "error"; message: string }
  | { kind: "ok"; splits: SplitDTO[] };

/** Live per-person shares from the domain library, or the reason they can't be computed. */
export function computePreview(input: {
  amountMinor: number | null;
  splitType: SplitType;
  selected: string[];
  values: SplitValues;
  currency: Currency;
}): SplitPreview {
  const { amountMinor, splitType, selected, values, currency } = input;
  if (amountMinor === null || amountMinor <= 0) {
    return { kind: "idle", message: "Enter an amount to see each person's share." };
  }
  if (selected.length === 0) {
    return { kind: "error", message: "Choose at least one person to split this expense with." };
  }
  const { participants, rowErrors } = buildParticipants(splitType, selected, values, currency);
  const firstRowError = Object.values(rowErrors)[0];
  if (firstRowError) return { kind: "error", message: `${firstRowError} for everyone in the split.` };
  try {
    return { kind: "ok", splits: computeSplits({ amountMinor, splitType, participants, currency }) };
  } catch (e) {
    if (isDomainError(e)) return { kind: "error", message: e.message };
    throw e;
  }
}

/** Assigned / remaining for exact splits (only valid, non-empty rows count). */
export function exactProgress(
  amountMinor: number | null,
  selected: string[],
  values: SplitValues,
  currency: Currency,
): { assignedMinor: number; remainingMinor: number } {
  let assignedMinor = 0;
  for (const id of selected) {
    const raw = (values.exact[id] ?? "").trim();
    if (!raw) continue;
    const v = parseAmountToMinor(raw, currency);
    if (v !== null) assignedMinor += v;
  }
  return { assignedMinor, remainingMinor: (amountMinor ?? 0) - assignedMinor };
}

/**
 * "Split the rest equally": hands the unassigned amount to the selected people
 * whose exact field is empty or zero, using the domain's equal split (so the
 * remainder rule is the same as everywhere else). Null when there's nothing to do.
 */
export function splitRestEqually(
  amountMinor: number | null,
  selected: string[],
  values: SplitValues,
  currency: Currency,
): SplitValues | null {
  if (amountMinor === null || amountMinor <= 0) return null;
  const { remainingMinor } = exactProgress(amountMinor, selected, values, currency);
  if (remainingMinor <= 0) return null;
  const targets = selected.filter((id) => {
    const raw = (values.exact[id] ?? "").trim();
    return raw === "" || parseAmountToMinor(raw, currency) === 0;
  });
  if (targets.length === 0) return null;
  const splits = computeSplits({
    amountMinor: remainingMinor,
    splitType: "equal",
    participants: targets.map((userId) => ({ userId })),
  });
  const exact = { ...values.exact };
  for (const s of splits) exact[s.userId] = minorToInputString(s.amountMinor, currency);
  return { ...values, exact };
}

/** Sum of typed percentages in hundredths (exact, no float drift); invalid rows are skipped. */
export function percentTotalHundredths(selected: string[], values: SplitValues): number {
  let total = 0;
  for (const id of selected) {
    const n = parseDecimal2(values.percent[id] ?? "");
    const h = n === null ? null : toHundredths(n);
    if (h !== null) total += h;
  }
  return total;
}

/** 3333 → "33.33", 10000 → "100". */
export function hundredthsToString(h: number): string {
  const whole = Math.trunc(h / 100);
  const frac = Math.abs(h % 100);
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(2, "0").replace(/0$/, "")}`;
}

/** Fills 100% evenly across the selected people (largest-remainder via the domain). */
export function evenPercentages(selected: string[], values: SplitValues): SplitValues {
  if (selected.length === 0) return values;
  const splits = computeSplits({
    amountMinor: 10_000,
    splitType: "equal",
    participants: selected.map((userId) => ({ userId })),
  });
  const percent = { ...values.percent };
  for (const s of splits) percent[s.userId] = hundredthsToString(s.amountMinor);
  return { ...values, percent };
}

// ───────────────────────── whole form ─────────────────────────

export interface ExpenseFormState {
  amount: string;
  title: string;
  /** null until the user picks one; the effective category may be guessed from the title. */
  category: Category | null;
  date: DateStr;
  paidBy: string;
  splitType: SplitType;
  selection: SelectionState;
  values: SplitValues;
  isFixed: boolean;
  notes: string;
  stopId: string | null;
}

/** Today, clamped into the trip's dates when today is outside them. */
export function defaultExpenseDate(today: DateStr, startDate: DateStr, endDate: DateStr): DateStr {
  return endDate >= startDate ? clampDate(today, startDate, endDate) : today;
}

export function initialCreateState(input: {
  members: MemberWindow[];
  meId: string;
  today: DateStr;
  startDate: DateStr;
  endDate: DateStr;
}): ExpenseFormState {
  const date = defaultExpenseDate(input.today, input.startDate, input.endDate);
  return {
    amount: "",
    title: "",
    category: null,
    date,
    paidBy: input.meId,
    splitType: "equal",
    selection: defaultSelection({ members: input.members, date }),
    values: EMPTY_SPLIT_VALUES,
    isFixed: false,
    notes: "",
    stopId: null,
  };
}

/** Form state for editing an existing expense; its people count as an explicit choice. */
export function initialEditState(expense: ExpenseDTO, currency: Currency): ExpenseFormState {
  const values: SplitValues = { exact: {}, percent: {}, shares: {} };
  for (const s of expense.splits) {
    if (expense.splitType === "exact") values.exact[s.userId] = minorToInputString(s.value ?? s.amountMinor, currency);
    else if (expense.splitType === "percent" && s.value !== null) values.percent[s.userId] = String(s.value);
    else if (expense.splitType === "shares" && s.value !== null) values.shares[s.userId] = String(s.value);
  }
  return {
    amount: minorToInputString(expense.amountMinor, currency),
    title: expense.title,
    category: expense.category,
    date: expense.date,
    paidBy: expense.paidBy,
    splitType: expense.splitType,
    selection: { selected: expense.splits.map((s) => s.userId), touched: true },
    values,
    isFixed: expense.isFixed,
    notes: expense.notes,
    stopId: expense.stopId,
  };
}

const CATEGORY_KEYWORDS: [Category, RegExp][] = [
  ["stay", /\b(hotel|hostel|haveli|resort|stay|room|airbnb|homestay|lodge|camp|tent|villa|guest ?house)\b/i],
  [
    "transport",
    /\b(cab|taxi|uber|ola|auto|rickshaw|bus|train|flight|fuel|petrol|diesel|toll|parking|metro|ferry|rental|car|bike|scooty|ticket to|airport)\b/i,
  ],
  [
    "food",
    /\b(food|dinner|lunch|breakfast|brunch|snacks?|chai|tea|coffee|cafe|restaurant|dhaba|meal|drinks?|beer|pizza|thali|ice ?cream|groceries|water)\b/i,
  ],
  [
    "activities",
    /\b(entry|tickets?|museum|fort|palace|safari|tour|guide|show|boat ride|trek|rafting|activity|park|zoo|camel|paragliding|temple)\b/i,
  ],
  ["shopping", /\b(shopping|souvenirs?|gifts?|market|bazaar|clothes|saree|jewell?ery|handicrafts?)\b/i],
];

/** A best guess from the title so the default category is usually right without a tap. */
export function guessCategory(title: string): Category | null {
  const t = title.trim();
  if (!t) return null;
  for (const [cat, re] of CATEGORY_KEYWORDS) if (re.test(t)) return cat;
  return null;
}

export function effectiveCategory(state: Pick<ExpenseFormState, "category" | "title">): Category {
  return state.category ?? guessCategory(state.title) ?? "other";
}

export type FormErrors = Partial<Record<"amount" | "title" | "date" | "paidBy" | "participants" | "stopId" | "notes", string>>;

/** Client-side checks that mirror the contract; returns the body when valid. */
export function validateForm(
  state: ExpenseFormState,
  currency: Currency,
): { ok: true; body: ExpenseBody } | { ok: false; errors: FormErrors; splitError?: string } {
  const errors: FormErrors = {};
  const amountMinor = parseAmountToMinor(state.amount, currency);
  if (state.amount.trim() === "") errors.amount = "Enter the amount";
  else if (amountMinor === null) errors.amount = "Enter a valid amount, like 1200 or 1,200.50";
  else if (amountMinor <= 0) errors.amount = "The amount must be more than zero";

  const title = state.title.trim();
  if (!title) errors.title = "Add a short title, like “Dinner”";
  else if (title.length > 80) errors.title = "Keep the title under 80 characters";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(state.date)) errors.date = "Pick a date";
  if (!state.paidBy) errors.paidBy = "Choose who paid";
  if (state.selection.selected.length === 0) errors.participants = "Choose at least one person";
  if (state.notes.length > 500) errors.notes = "Keep notes under 500 characters";

  let splitError: string | undefined;
  if (amountMinor !== null && amountMinor > 0 && state.selection.selected.length > 0) {
    const preview = computePreview({
      amountMinor,
      splitType: state.splitType,
      selected: state.selection.selected,
      values: state.values,
      currency,
    });
    if (preview.kind === "error") splitError = preview.message;
  }

  if (Object.keys(errors).length > 0 || splitError || amountMinor === null) {
    return { ok: false, errors, splitError };
  }

  const { participants } = buildParticipants(state.splitType, state.selection.selected, state.values, currency);
  return {
    ok: true,
    body: {
      title,
      amountMinor,
      category: effectiveCategory(state),
      date: state.date,
      paidBy: state.paidBy,
      splitType: state.splitType,
      participants,
      isFixed: state.isFixed,
      notes: state.notes.trim(),
      stopId: state.stopId,
    },
  };
}

/** Narrows `details.latest` from a 409 CONFLICT into an ExpenseDTO. */
export function latestExpenseFromConflict(details: unknown): ExpenseDTO | null {
  if (typeof details !== "object" || details === null || !("latest" in details)) return null;
  const latest = (details as { latest: unknown }).latest;
  if (typeof latest !== "object" || latest === null) return null;
  const l = latest as Partial<ExpenseDTO>;
  if (
    typeof l.id !== "string" ||
    typeof l.version !== "number" ||
    typeof l.amountMinor !== "number" ||
    !Array.isArray(l.splits)
  ) {
    return null;
  }
  return latest as ExpenseDTO;
}
