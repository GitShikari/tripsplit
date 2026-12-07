import type { ExpenseDTO, TripDetailResponse } from "@/lib/contracts";

export type Permission = { ok: true } | { ok: false; reason: string };

/** Adding expenses: active members of an active trip (docs/ARCHITECTURE.md "Permissions"). */
export function canAddExpense(detail: Pick<TripDetailResponse, "trip" | "me">): Permission {
  if (detail.trip.status === "closed") {
    return { ok: false, reason: "This trip is closed, so expenses can't be added. An admin can reopen it in settings." };
  }
  if (detail.me.status !== "active") {
    return { ok: false, reason: "You've left this trip, so you can't add expenses. You can still view them and settle up." };
  }
  return { ok: true };
}

/** Editing/deleting: the expense's creator, its payer, or an admin — trip not closed. */
export function canEditExpense(
  detail: Pick<TripDetailResponse, "trip" | "me">,
  expense: Pick<ExpenseDTO, "createdBy" | "paidBy">,
): Permission {
  if (detail.trip.status === "closed") {
    return { ok: false, reason: "This trip is closed, so expenses can't be changed." };
  }
  const { userId, role } = detail.me;
  if (role === "admin" || expense.createdBy === userId || expense.paidBy === userId) return { ok: true };
  return {
    ok: false,
    reason: "Only the person who added or paid for this expense, or a trip admin, can change it.",
  };
}

export const isAdmin = (detail: Pick<TripDetailResponse, "me">): boolean => detail.me.role === "admin";
