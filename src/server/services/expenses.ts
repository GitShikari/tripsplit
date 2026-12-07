import "server-only";
import { ObjectId } from "mongodb";
import type { ExpenseDTO, ExpenseInput, UpdateExpenseInput } from "@/lib/contracts";
import { addDays, computeSplits, formatMinor, ineligibleParticipantIds, isDomainError } from "@/lib/domain";
import { logActivity, q } from "@/server/activity";
import { collections } from "@/server/db";
import { isValidDateStr, prettyDate } from "@/server/dates";
import { toExpenseDTO } from "@/server/dto";
import { ApiError, validation } from "@/server/errors";
import { assertActive, assertOpen, bumpRev, type MemberContext } from "@/server/guards";
import type { ExpenseDoc, MembershipDoc, SplitDoc, TripDoc } from "@/server/types";

interface MemberInfo {
  membership: MembershipDoc;
  displayName: string;
}

async function loadMembers(tripId: ObjectId): Promise<Map<string, MemberInfo>> {
  const { memberships, users } = await collections();
  const mems = await memberships.find({ tripId }).toArray();
  const userDocs = await users
    .find({ _id: { $in: mems.map((m) => m.userId) } }, { projection: { displayName: 1 } })
    .toArray();
  const names = new Map(userDocs.map((u) => [u._id.toHexString(), u.displayName]));
  return new Map(
    mems.map((m) => {
      const id = m.userId.toHexString();
      return [id, { membership: m, displayName: names.get(id) ?? "A member" }];
    }),
  );
}

function ineligibleReason(m: MembershipDoc, date: string): string {
  if (date < m.effectiveFrom) return `joined on ${prettyDate(m.effectiveFrom)}`;
  return `left after ${prettyDate(m.effectiveTo ?? date)}`;
}

interface Validated {
  splits: SplitDoc[];
  overrideUserIds: ObjectId[];
  paidBy: ObjectId;
  stopId: string | null;
}

const EXPENSE_DATE_SLACK_DAYS = 366;

/**
 * Shared create/edit validation: membership of payer and participants, the
 * late-joiner rule, stop existence, and server-side split computation.
 * `allowedOverrides` are ineligible users already on the expense being edited,
 * whom a non-admin may keep.
 */
function validateExpense(
  ctx: MemberContext,
  trip: TripDoc,
  members: Map<string, MemberInfo>,
  input: ExpenseInput,
  allowedOverrides: Set<string>,
): Validated {
  if (!isValidDateStr(input.date)) throw validation("date: not a real calendar date", { date: ["Not a real calendar date"] });
  // A mistyped year would otherwise stretch the day-wise report across centuries and break it for everyone.
  const earliest = addDays(trip.startDate, -EXPENSE_DATE_SLACK_DAYS);
  const latest = addDays(trip.endDate, EXPENSE_DATE_SLACK_DAYS);
  if (input.date < "2000-01-01" || input.date > "2100-12-31" || input.date < earliest || input.date > latest) {
    const message = `The date must be within a year of the trip (${prettyDate(trip.startDate)} – ${prettyDate(trip.endDate)}).`;
    throw validation(message, { date: [message] });
  }

  if (!members.has(input.paidBy)) {
    throw validation("The payer must be a member of this trip.", { paidBy: ["Not a member of this trip"] });
  }
  const ids = input.participants.map((p) => p.userId);
  if (new Set(ids).size !== ids.length) {
    throw validation("Each person can appear in the split only once.", { participants: ["Duplicate participant"] });
  }
  const strangers = ids.filter((id) => !members.has(id));
  if (strangers.length > 0) {
    throw validation("Everyone in the split must be a member of this trip.", {
      participants: ["Includes someone who isn't a member of this trip"],
    });
  }

  const windows = Array.from(members.entries()).map(([userId, m]) => ({
    userId,
    effectiveFrom: m.membership.effectiveFrom,
    effectiveTo: m.membership.effectiveTo,
  }));
  const ineligible = ineligibleParticipantIds(windows, ids, input.date);
  if (!ctx.isAdmin) {
    const blocked = ineligible.filter((id) => !allowedOverrides.has(id));
    if (blocked.length > 0) {
      const detail = blocked
        .map((id) => {
          const m = members.get(id);
          return m ? `${m.displayName} ${ineligibleReason(m.membership, input.date)}` : id;
        })
        .join("; ");
      throw new ApiError(
        "FORBIDDEN",
        `${detail}, so they aren't part of expenses on ${prettyDate(input.date)}. Only a trip admin can include them.`,
        { ineligibleUserIds: blocked },
      );
    }
  }

  let stopId: string | null = null;
  if (input.stopId) {
    if (!trip.stops.some((s) => s.id === input.stopId)) {
      throw validation("That stop isn't on this trip's route.", { stopId: ["Unknown stop"] });
    }
    stopId = input.stopId;
  }

  let computed;
  try {
    computed = computeSplits({
      amountMinor: input.amountMinor,
      splitType: input.splitType,
      participants: input.participants,
      currency: trip.baseCurrency,
    });
  } catch (err) {
    if (isDomainError(err)) throw new ApiError("VALIDATION", err.message, { code: err.code, ...(err.details ?? {}) });
    throw err;
  }

  return {
    splits: computed.map((s) => ({ userId: new ObjectId(s.userId), amountMinor: s.amountMinor, value: s.value })),
    overrideUserIds: ineligible.map((id) => new ObjectId(id)),
    paidBy: new ObjectId(input.paidBy),
    stopId,
  };
}

const stopIdSet = (trip: TripDoc) => new Set(trip.stops.map((s) => s.id));

export async function listExpenses(ctx: MemberContext): Promise<ExpenseDTO[]> {
  const { expenses } = await collections();
  const docs = await expenses.find({ tripId: ctx.trip._id }).sort({ date: -1, createdAt: -1, _id: -1 }).toArray();
  const valid = stopIdSet(ctx.trip);
  return docs.map((d) => toExpenseDTO(d, valid));
}

export async function createExpense(ctx: MemberContext, input: ExpenseInput): Promise<ExpenseDTO> {
  assertActive(ctx);
  assertOpen(ctx.trip);
  const members = await loadMembers(ctx.trip._id);
  const v = validateExpense(ctx, ctx.trip, members, input, new Set());
  const now = new Date();
  const doc: ExpenseDoc = {
    _id: new ObjectId(),
    tripId: ctx.trip._id,
    title: input.title,
    amountMinor: input.amountMinor,
    category: input.category,
    date: input.date,
    paidBy: v.paidBy,
    splitType: input.splitType,
    splits: v.splits,
    isFixed: input.isFixed,
    notes: input.notes,
    stopId: v.stopId,
    overrideUserIds: v.overrideUserIds,
    createdBy: ctx.user._id,
    updatedBy: ctx.user._id,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
  const { expenses } = await collections();
  await expenses.insertOne(doc);
  await bumpRev(ctx.trip._id);
  await logActivity(
    ctx.trip._id,
    ctx.user,
    "expense.created",
    `${ctx.user.displayName} added ${q(doc.title)} (${formatMinor(doc.amountMinor, ctx.trip.baseCurrency)})`,
  );
  return toExpenseDTO(doc, stopIdSet(ctx.trip));
}

async function loadExpenseForEdit(ctx: MemberContext, expenseId: ObjectId, verb: string): Promise<ExpenseDoc> {
  const { expenses } = await collections();
  const existing = await expenses.findOne({ _id: expenseId, tripId: ctx.trip._id });
  if (!existing) throw new ApiError("NOT_FOUND", "Expense not found");
  const uid = ctx.user._id;
  if (!ctx.isAdmin && !existing.createdBy.equals(uid) && !existing.paidBy.equals(uid)) {
    throw new ApiError("FORBIDDEN", `Only the person who added or paid for this expense, or an admin, can ${verb} it.`);
  }
  assertOpen(ctx.trip);
  assertActive(ctx);
  return existing;
}

export async function updateExpense(
  ctx: MemberContext,
  expenseId: ObjectId,
  input: UpdateExpenseInput,
): Promise<ExpenseDTO> {
  const existing = await loadExpenseForEdit(ctx, expenseId, "edit");
  const valid = stopIdSet(ctx.trip);
  if (existing.version !== input.version) {
    throw new ApiError("CONFLICT", "Someone else changed this expense. Review the latest version and try again.", {
      latest: toExpenseDTO(existing, valid),
    });
  }
  const members = await loadMembers(ctx.trip._id);
  const previousOverrides = new Set(existing.overrideUserIds.map((id) => id.toHexString()));
  const v = validateExpense(ctx, ctx.trip, members, input, previousOverrides);

  const { expenses } = await collections();
  const updated = await expenses.findOneAndUpdate(
    { _id: existing._id, tripId: ctx.trip._id, version: input.version },
    {
      $set: {
        title: input.title,
        amountMinor: input.amountMinor,
        category: input.category,
        date: input.date,
        paidBy: v.paidBy,
        splitType: input.splitType,
        splits: v.splits,
        isFixed: input.isFixed,
        notes: input.notes,
        stopId: v.stopId,
        overrideUserIds: v.overrideUserIds,
        updatedBy: ctx.user._id,
        updatedAt: new Date(),
      },
      $inc: { version: 1 },
    },
    { returnDocument: "after" },
  );
  if (!updated) {
    const latest = await expenses.findOne({ _id: existing._id, tripId: ctx.trip._id });
    if (!latest) throw new ApiError("NOT_FOUND", "This expense was deleted by someone else.");
    throw new ApiError("CONFLICT", "Someone else changed this expense. Review the latest version and try again.", {
      latest: toExpenseDTO(latest, valid),
    });
  }
  await bumpRev(ctx.trip._id);
  await logActivity(
    ctx.trip._id,
    ctx.user,
    "expense.updated",
    `${ctx.user.displayName} edited ${q(updated.title)} (${formatMinor(updated.amountMinor, ctx.trip.baseCurrency)})`,
  );
  return toExpenseDTO(updated, valid);
}

export async function deleteExpense(ctx: MemberContext, expenseId: ObjectId): Promise<void> {
  const existing = await loadExpenseForEdit(ctx, expenseId, "delete");
  const { expenses } = await collections();
  const res = await expenses.deleteOne({ _id: existing._id, tripId: ctx.trip._id });
  if (res.deletedCount === 0) return; // already gone: delete is idempotent
  await bumpRev(ctx.trip._id);
  await logActivity(
    ctx.trip._id,
    ctx.user,
    "expense.deleted",
    `${ctx.user.displayName} deleted ${q(existing.title)} (${formatMinor(existing.amountMinor, ctx.trip.baseCurrency)})`,
  );
}
