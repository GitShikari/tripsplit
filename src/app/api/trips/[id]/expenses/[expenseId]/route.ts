import { updateExpenseSchema, type ExpenseResponse } from "@/lib/contracts";
import { requireTripMember } from "@/server/guards";
import { handler, parseBody, parseObjectId } from "@/server/http";
import { deleteExpense, updateExpense } from "@/server/services/expenses";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type P = { id: string; expenseId: string };

export const PATCH = handler<P>(async (req, { params }): Promise<ExpenseResponse> => {
  const ctx = await requireTripMember(req, params.id);
  const expenseId = parseObjectId(params.expenseId, "Expense not found");
  const input = await parseBody(req, updateExpenseSchema);
  return { expense: await updateExpense(ctx, expenseId, input) };
});

export const DELETE = handler<P>(async (req, { params }) => {
  const ctx = await requireTripMember(req, params.id);
  const expenseId = parseObjectId(params.expenseId, "Expense not found");
  await deleteExpense(ctx, expenseId);
  return { ok: true };
});
