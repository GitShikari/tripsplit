import "server-only";
import type { ObjectId } from "mongodb";
import type { Category, Currency, DateStr, LocalDateTime, PaymentMethod, PaymentStatus, Role, SplitType, TravelMode } from "@/lib/contracts";

/** MongoDB document shapes. User/trip references are ObjectIds; stop ids are opaque strings. */

export interface UserDoc {
  _id: ObjectId;
  /** Always lowercase; unique. */
  username: string;
  displayName: string;
  passwordHash: string;
  upiId: string | null;
  avatarColor: string;
  isDemo: boolean;
  demoGroup?: string;
  createdAt: Date;
}

export interface StopDoc {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
  arrivalAt: LocalDateTime | null;
  departureAt: LocalDateTime | null;
  stayMinutes: number | null;
  notes: string;
  modeToNext: TravelMode;
}

export interface TripDoc {
  _id: ObjectId;
  name: string;
  startDate: DateStr;
  endDate: DateStr;
  baseCurrency: Currency;
  timezone: string;
  joinCode: string;
  status: "active" | "closed";
  closedAt: Date | null;
  closedBy: ObjectId | null;
  stops: StopDoc[];
  routeVersion: number;
  rev: number;
  isDemo: boolean;
  createdBy: ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface MembershipDoc {
  _id: ObjectId;
  tripId: ObjectId;
  userId: ObjectId;
  role: Role;
  joinedAt: Date;
  effectiveFrom: DateStr;
  effectiveTo: DateStr | null;
  createdAt: Date;
}

export interface SplitDoc {
  userId: ObjectId;
  amountMinor: number;
  value: number | null;
}

export interface ExpenseDoc {
  _id: ObjectId;
  tripId: ObjectId;
  title: string;
  amountMinor: number;
  category: Category;
  date: DateStr;
  paidBy: ObjectId;
  splitType: SplitType;
  splits: SplitDoc[];
  isFixed: boolean;
  notes: string;
  stopId: string | null;
  overrideUserIds: ObjectId[];
  createdBy: ObjectId;
  updatedBy: ObjectId;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentDoc {
  _id: ObjectId;
  tripId: ObjectId;
  fromUserId: ObjectId;
  toUserId: ObjectId;
  amountMinor: number;
  method: PaymentMethod;
  note: string;
  date: DateStr;
  createdBy: ObjectId;
  createdAt: Date;
  /** Absent on payments stored before confirmation existed — those count as confirmed. */
  status?: PaymentStatus;
  confirmedAt?: Date | null;
  confirmedBy?: ObjectId | null;
}

export interface ActivityDoc {
  _id: ObjectId;
  tripId: ObjectId;
  actorId: ObjectId;
  actorName: string;
  type: string;
  message: string;
  createdAt: Date;
}

export interface CacheDoc {
  /** `${namespace}:${key}` */
  _id: string;
  namespace: string;
  key: string;
  value: unknown;
  expiresAt: Date;
  createdAt: Date;
}

export interface RateLimitDoc {
  _id: string;
  count: number;
  expiresAt: Date;
}
