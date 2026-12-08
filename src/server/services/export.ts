import "server-only";
import { CATEGORY_LABELS, type Currency } from "@/lib/contracts";
import { buildSummary, currencyExponent } from "@/lib/domain";
import { collections } from "@/server/db";
import { toExpenseDTO, toPaymentDTO } from "@/server/dto";
import type { MemberContext } from "@/server/guards";

/** Minor units → fixed-decimal major units ("2400.00", "-12.50", JPY "1200"). Formatting only. */
export function minorToDecimal(minor: number, currency: Currency): string {
  const exp = currencyExponent(currency);
  const abs = Math.abs(minor);
  const scale = 10 ** exp;
  const major = Math.floor(abs / scale);
  const frac = abs - major * scale;
  const body = exp === 0 ? String(major) : `${major}.${String(frac).padStart(exp, "0")}`;
  return minor < 0 ? `-${body}` : body;
}

/**
 * Quotes a cell per RFC 4180. User-provided text that starts with a formula
 * trigger is prefixed with `'` so spreadsheets don't execute it.
 */
export function csvCell(value: string | number, opts: { text?: boolean } = {}): string {
  let s = String(value);
  if (opts.text && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
}

const row = (cells: string[]) => cells.join(",");
const text = (s: string) => csvCell(s, { text: true });

export async function buildTripCsv(ctx: MemberContext): Promise<{ filename: string; csv: string }> {
  const { trip } = ctx;
  const cur = trip.baseCurrency;
  const { expenses, payments, memberships, users } = await collections();
  const [expenseDocs, paymentDocs, mems] = await Promise.all([
    expenses.find({ tripId: trip._id }).sort({ date: 1, createdAt: 1 }).toArray(),
    // Pending payments haven't been confirmed by the receiver, so they don't move balances yet.
    payments.find({ tripId: trip._id, status: { $ne: "pending" } }).toArray(),
    memberships.find({ tripId: trip._id }).sort({ joinedAt: 1, _id: 1 }).toArray(),
  ]);
  const userDocs = await users
    .find({ _id: { $in: mems.map((m) => m.userId) } }, { projection: { displayName: 1, username: 1 } })
    .toArray();
  const nameById = new Map(userDocs.map((u) => [u._id.toHexString(), u.displayName]));
  const memberIds = mems.map((m) => m.userId.toHexString());
  const name = (id: string) => nameById.get(id) ?? "Former member";

  const expenseDTOs = expenseDocs.map((e) => toExpenseDTO(e));
  const summary = buildSummary({
    currency: cur,
    memberIds,
    expenses: expenseDTOs,
    payments: paymentDocs.map(toPaymentDTO),
  });

  const lines: string[] = [];
  lines.push(row([text(trip.name), csvCell(`${trip.startDate} to ${trip.endDate}`), csvCell(`Currency: ${cur}`)]));
  lines.push("");
  lines.push("Expenses");
  lines.push(
    row([
      "Date",
      "Title",
      "Category",
      "Paid by",
      `Amount (${cur})`,
      "Split type",
      "Fixed cost",
      ...memberIds.map((id) => text(`${name(id)} share`)),
    ]),
  );
  for (const e of expenseDTOs) {
    const share = new Map(e.splits.map((s) => [s.userId, s.amountMinor]));
    lines.push(
      row([
        csvCell(e.date),
        text(e.title),
        csvCell(CATEGORY_LABELS[e.category]),
        text(name(e.paidBy)),
        csvCell(minorToDecimal(e.amountMinor, cur)),
        csvCell(e.splitType),
        e.isFixed ? "yes" : "no",
        ...memberIds.map((id) => csvCell(minorToDecimal(share.get(id) ?? 0, cur))),
      ]),
    );
  }
  lines.push(row(["", "Total", "", "", csvCell(minorToDecimal(summary.totalMinor, cur))]));
  lines.push("");
  lines.push("Balances");
  lines.push(row(["Member", "Paid", "Share", "Settled sent", "Settled received", "Net (+ gets back / - owes)"]));
  for (const b of summary.balances) {
    lines.push(
      row([
        text(name(b.userId)),
        csvCell(minorToDecimal(b.paidMinor, cur)),
        csvCell(minorToDecimal(b.shareMinor, cur)),
        csvCell(minorToDecimal(b.settledSentMinor, cur)),
        csvCell(minorToDecimal(b.settledReceivedMinor, cur)),
        csvCell(minorToDecimal(b.netMinor, cur)),
      ]),
    );
  }
  lines.push("");
  lines.push("Settlement plan");
  lines.push(row(["From", "To", `Amount (${cur})`]));
  if (summary.settlementPlan.length === 0) lines.push("All settled up");
  for (const t of summary.settlementPlan) {
    lines.push(row([text(name(t.fromUserId)), text(name(t.toUserId)), csvCell(minorToDecimal(t.amountMinor, cur))]));
  }

  const slug =
    trip.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "trip";
  // BOM so Excel opens the file as UTF-8 (₹, names in any script).
  return { filename: `tripsplit-${slug}.csv`, csv: `﻿${lines.join("\r\n")}\r\n` };
}
