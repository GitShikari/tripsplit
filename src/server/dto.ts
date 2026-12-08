import "server-only";
import type {
  ActivityDTO,
  ExpenseDTO,
  MemberDTO,
  PaymentDTO,
  StopDTO,
  TripDTO,
  UserDTO,
} from "@/lib/contracts";
import type { ActivityDoc, ExpenseDoc, MembershipDoc, PaymentDoc, StopDoc, TripDoc, UserDoc } from "@/server/types";

/** Explicit field lists so passwordHash (or any future secret) can never leak. */
export function toUserDTO(u: UserDoc): UserDTO {
  return {
    id: u._id.toHexString(),
    username: u.username,
    displayName: u.displayName,
    upiId: u.upiId ?? null,
    avatarColor: u.avatarColor,
    isDemo: Boolean(u.isDemo),
  };
}

export function toStopDTO(s: StopDoc): StopDTO {
  return {
    id: s.id,
    name: s.name,
    lat: s.lat ?? null,
    lng: s.lng ?? null,
    arrivalAt: s.arrivalAt ?? null,
    departureAt: s.departureAt ?? null,
    stayMinutes: s.stayMinutes ?? null,
    notes: s.notes ?? "",
    modeToNext: s.modeToNext,
  };
}

export function toTripDTO(t: TripDoc): TripDTO {
  const stops = t.stops.map(toStopDTO);
  return {
    id: t._id.toHexString(),
    name: t.name,
    origin: stops[0]?.name ?? "",
    destination: stops[stops.length - 1]?.name ?? "",
    startDate: t.startDate,
    endDate: t.endDate,
    baseCurrency: t.baseCurrency,
    timezone: t.timezone,
    joinCode: t.joinCode,
    status: t.status,
    closedAt: t.closedAt ? t.closedAt.toISOString() : null,
    stops,
    routeVersion: t.routeVersion,
    rev: t.rev,
    isDemo: Boolean(t.isDemo),
    createdBy: t.createdBy.toHexString(),
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export function memberStatus(m: Pick<MembershipDoc, "effectiveTo">): "active" | "left" {
  return m.effectiveTo === null ? "active" : "left";
}

export function toMemberDTO(m: MembershipDoc, u: UserDoc | undefined): MemberDTO {
  return {
    userId: m.userId.toHexString(),
    username: u?.username ?? "deleted",
    displayName: u?.displayName ?? "Former member",
    avatarColor: u?.avatarColor ?? "#64748b",
    upiId: u?.upiId ?? null,
    role: m.role,
    status: memberStatus(m),
    joinedAt: m.joinedAt.toISOString(),
    effectiveFrom: m.effectiveFrom,
    effectiveTo: m.effectiveTo,
  };
}

/** `validStopIds` lets a deleted stop degrade to `stopId: null` instead of a dangling reference. */
export function toExpenseDTO(e: ExpenseDoc, validStopIds?: Set<string>): ExpenseDTO {
  const stopId = e.stopId && (!validStopIds || validStopIds.has(e.stopId)) ? e.stopId : null;
  return {
    id: e._id.toHexString(),
    tripId: e.tripId.toHexString(),
    title: e.title,
    amountMinor: e.amountMinor,
    category: e.category,
    date: e.date,
    paidBy: e.paidBy.toHexString(),
    splitType: e.splitType,
    splits: e.splits.map((s) => ({ userId: s.userId.toHexString(), amountMinor: s.amountMinor, value: s.value ?? null })),
    isFixed: e.isFixed,
    notes: e.notes ?? "",
    stopId,
    overrideUserIds: (e.overrideUserIds ?? []).map((id) => id.toHexString()),
    createdBy: e.createdBy.toHexString(),
    version: e.version,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

export function toPaymentDTO(p: PaymentDoc): PaymentDTO {
  return {
    id: p._id.toHexString(),
    tripId: p.tripId.toHexString(),
    fromUserId: p.fromUserId.toHexString(),
    toUserId: p.toUserId.toHexString(),
    amountMinor: p.amountMinor,
    method: p.method,
    note: p.note ?? "",
    date: p.date,
    createdBy: p.createdBy.toHexString(),
    createdAt: p.createdAt.toISOString(),
    status: p.status ?? "confirmed",
    confirmedAt: p.confirmedAt ? p.confirmedAt.toISOString() : null,
    confirmedBy: p.confirmedBy ? p.confirmedBy.toHexString() : null,
  };
}

export function toActivityDTO(a: ActivityDoc): ActivityDTO {
  return {
    id: a._id.toHexString(),
    actorId: a.actorId.toHexString(),
    actorName: a.actorName,
    type: a.type,
    message: a.message,
    createdAt: a.createdAt.toISOString(),
  };
}
