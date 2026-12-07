import { CATEGORIES } from "@/lib/contracts";
import type { Category, Currency, DateStr, ExpenseDTO, PaymentDTO, SummaryDTO } from "@/lib/contracts";
import { computeBalances } from "./balances";
import { eachDay } from "./dates";
import { simplifyDebts } from "./settle";
import { compareIds } from "./util";

export interface BuildSummaryInput {
  currency: Currency;
  memberIds: string[];
  expenses: Pick<ExpenseDTO, "amountMinor" | "paidBy" | "splits" | "category" | "date" | "isFixed">[];
  payments: Pick<PaymentDTO, "fromUserId" | "toUserId" | "amountMinor">[];
}

const CATEGORY_ORDER = new Map<Category, number>(CATEGORIES.map((c, i) => [c, i]));
const categoryRank = (c: Category): number => CATEGORY_ORDER.get(c) ?? CATEGORIES.length;

/**
 * "Before simplification" debt count: every split owes its payer, debts are
 * netted per pair of people, and each pair left with a non-zero amount counts
 * once. Recorded payments are deliberately ignored — this is the size of the
 * raw IOU graph that the settlement plan replaces.
 */
export function countRawDebts(expenses: Pick<ExpenseDTO, "paidBy" | "splits">[]): number {
  // key "a\u0000b" with a < b → amount b owes a minus amount a owes b
  const pair = new Map<string, number>();
  for (const e of expenses) {
    for (const s of e.splits) {
      if (s.userId === e.paidBy || s.amountMinor === 0) continue;
      const debtor = s.userId;
      const creditor = e.paidBy;
      const [lo, hi, sign] = compareIds(debtor, creditor) < 0 ? [debtor, creditor, -1] : [creditor, debtor, 1];
      const key = `${lo}\u0000${hi}`;
      pair.set(key, (pair.get(key) ?? 0) + sign * s.amountMinor);
    }
  }
  let count = 0;
  pair.forEach((v) => {
    if (v !== 0) count++;
  });
  return count;
}

/** Everything the summary/analysis screens need, from raw expenses + payments. */
export function buildSummary(input: BuildSummaryInput): SummaryDTO {
  const { currency, memberIds, expenses, payments } = input;

  let totalMinor = 0;
  let fixedMinor = 0;
  const catTotals = new Map<Category, { amountMinor: number; count: number }>();
  const dayTotals = new Map<DateStr, number>();
  const shareCat = new Map<string, Map<Category, number>>();

  for (const e of expenses) {
    totalMinor += e.amountMinor;
    if (e.isFixed) fixedMinor += e.amountMinor;

    const c = catTotals.get(e.category) ?? { amountMinor: 0, count: 0 };
    c.amountMinor += e.amountMinor;
    c.count += 1;
    catTotals.set(e.category, c);

    dayTotals.set(e.date, (dayTotals.get(e.date) ?? 0) + e.amountMinor);

    for (const s of e.splits) {
      const m = shareCat.get(s.userId) ?? new Map<Category, number>();
      m.set(e.category, (m.get(e.category) ?? 0) + s.amountMinor);
      shareCat.set(s.userId, m);
    }
  }

  const balances = computeBalances({ memberIds, expenses, payments });
  const settlementPlan = simplifyDebts(balances.map((b) => ({ userId: b.userId, netMinor: b.netMinor })));

  const byCategory = Array.from(catTotals.entries())
    .filter(([, v]) => v.amountMinor > 0)
    .map(([category, v]) => ({ category, amountMinor: v.amountMinor, count: v.count }))
    .sort((a, b) => b.amountMinor - a.amountMinor || categoryRank(a.category) - categoryRank(b.category));

  const byDay: SummaryDTO["byDay"] = [];
  if (dayTotals.size > 0) {
    const dates = Array.from(dayTotals.keys()).sort();
    const first = dates[0] as DateStr;
    const last = dates[dates.length - 1] as DateStr;
    let cumulative = 0;
    for (const date of eachDay(first, last)) {
      const amountMinor = dayTotals.get(date) ?? 0;
      cumulative += amountMinor;
      byDay.push({ date, amountMinor, cumulativeMinor: cumulative });
    }
  }

  // Same person order as `balances`, categories in their canonical order.
  const shareByCategory: SummaryDTO["shareByCategory"] = [];
  for (const b of balances) {
    const m = shareCat.get(b.userId);
    if (!m) continue;
    for (const category of CATEGORIES) {
      const amountMinor = m.get(category) ?? 0;
      if (amountMinor !== 0) shareByCategory.push({ userId: b.userId, category, amountMinor });
    }
  }

  return {
    currency,
    totalMinor,
    expenseCount: expenses.length,
    fixedMinor,
    variableMinor: totalMinor - fixedMinor,
    balances,
    settlementPlan,
    rawDebtCount: countRawDebts(expenses),
    byCategory,
    byDay,
    shareByCategory,
  };
}
