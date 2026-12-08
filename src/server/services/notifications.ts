import "server-only";
import type { ObjectId } from "mongodb";
import type { NotificationDTO, NotificationsResponse } from "@/lib/contracts";
import { collections } from "@/server/db";
import { toPaymentDTO } from "@/server/dto";
import type { PaymentDoc, UserDoc } from "@/server/types";

const RECENT_DAYS = 7;
const MAX_PENDING = 50;
const MAX_RECENT = 20;

/**
 * Payments awaiting the caller's confirmation, plus the caller's own payments confirmed
 * by the receiver in the last week. A fixed number of batched queries regardless of trip count.
 */
export async function listNotifications(user: UserDoc): Promise<NotificationsResponse> {
  const { memberships, payments, trips, users } = await collections();
  const tripIds = (await memberships.find({ userId: user._id }, { projection: { tripId: 1 } }).toArray()).map(
    (m) => m.tripId,
  );
  if (tripIds.length === 0) return { pending: [], recent: [], pendingCount: 0 };

  const since = new Date(Date.now() - RECENT_DAYS * 86_400_000);
  const [pendingDocs, recentDocs] = await Promise.all([
    payments
      .find({ toUserId: user._id, status: "pending", tripId: { $in: tripIds } })
      .sort({ createdAt: -1 })
      .limit(MAX_PENDING)
      .toArray(),
    payments
      .find({
        fromUserId: user._id,
        createdBy: user._id,
        status: "confirmed",
        confirmedAt: { $gte: since },
        // An admin who confirms their own payment doesn't need telling.
        confirmedBy: { $ne: user._id },
        tripId: { $in: tripIds },
      })
      .sort({ confirmedAt: -1 })
      .limit(MAX_RECENT)
      .toArray(),
  ]);

  const all = [...pendingDocs, ...recentDocs];
  if (all.length === 0) return { pending: [], recent: [], pendingCount: 0 };
  const uniq = (ids: ObjectId[]) => Array.from(new Map(ids.map((id) => [id.toHexString(), id])).values());
  const [tripDocs, userDocs] = await Promise.all([
    trips
      .find({ _id: { $in: uniq(all.map((p) => p.tripId)) } }, { projection: { name: 1, baseCurrency: 1 } })
      .toArray(),
    users
      .find({ _id: { $in: uniq(all.flatMap((p) => [p.fromUserId, p.toUserId])) } }, { projection: { displayName: 1 } })
      .toArray(),
  ]);
  const tripById = new Map(tripDocs.map((t) => [t._id.toHexString(), t]));
  const nameById = new Map(userDocs.map((u) => [u._id.toHexString(), u.displayName]));
  const name = (id: ObjectId) => nameById.get(id.toHexString()) ?? "Former member";

  const toDTO = (p: PaymentDoc, kind: NotificationDTO["kind"]): NotificationDTO | null => {
    const trip = tripById.get(p.tripId.toHexString());
    if (!trip) return null;
    const at = kind === "payment_confirmed" && p.confirmedAt ? p.confirmedAt : p.createdAt;
    const payment = toPaymentDTO(p);
    return {
      id: `${kind}:${payment.id}`,
      kind,
      tripId: payment.tripId,
      tripName: trip.name,
      currency: trip.baseCurrency,
      payment,
      fromName: name(p.fromUserId),
      toName: name(p.toUserId),
      createdAt: at.toISOString(),
    };
  };
  const present = (n: NotificationDTO | null): n is NotificationDTO => n !== null;
  const pending = pendingDocs.map((p) => toDTO(p, "payment_pending")).filter(present);
  const recent = recentDocs.map((p) => toDTO(p, "payment_confirmed")).filter(present);
  return { pending, recent, pendingCount: pending.length };
}
