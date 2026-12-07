import { NextResponse } from "next/server";
import { expenseInputSchema, type ExpenseListResponse, type ExpenseResponse } from "@/lib/contracts";
import { assertOpen, requireTripMember } from "@/server/guards";
import { handler, parseBody } from "@/server/http";
import { createExpense, listExpenses } from "@/server/services/expenses";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type P = { id: string };

export const GET = handler<P>(async (req, { params }): Promise<ExpenseListResponse> => {
  const ctx = await requireTripMember(req, params.id);
  return { expenses: await listExpenses(ctx) };
});

export const POST = handler<P>(async (req, { params }) => {
  const ctx = await requireTripMember(req, params.id);
  // A closed trip answers TRIP_CLOSED before any body validation.
  assertOpen(ctx.trip);
  const input = await parseBody(req, expenseInputSchema);
  return NextResponse.json<ExpenseResponse>({ expense: await createExpense(ctx, input) }, { status: 201 });
});
