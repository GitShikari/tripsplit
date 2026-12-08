/**
 * TripSplit shared contracts — the single source of truth for API request
 * schemas and response DTOs. Imported by the server (validation), the domain
 * library (types only) and the client (types + form validation).
 *
 * Conventions
 *  - Money is ALWAYS an integer in minor units (paise/cents): `...Minor`.
 *  - Calendar dates are "YYYY-MM-DD" strings (DateStr). No timezone maths on them.
 *  - Stop times are local wall-clock "YYYY-MM-DDTHH:mm" strings (LocalDateTime).
 *  - Instants (createdAt, joinedAt...) are ISO-8601 UTC strings.
 *  - Ids are opaque strings.
 *
 * Owned by the orchestrator. Do not change shapes without updating
 * docs/ARCHITECTURE.md; additive optional fields are fine.
 */
import { z } from "zod";

// ───────────────────────────── enums ─────────────────────────────

export const TRAVEL_MODES = ["car", "bus", "train", "flight", "bike", "walk", "ferry", "other"] as const;
export type TravelMode = (typeof TRAVEL_MODES)[number];
export const TRAVEL_MODE_LABELS: Record<TravelMode, string> = {
  car: "Car / Cab",
  bus: "Bus",
  train: "Train",
  flight: "Flight",
  bike: "Bike / Two-wheeler",
  walk: "Walking",
  ferry: "Ferry / Boat",
  other: "Other",
};

export const CATEGORIES = ["stay", "food", "transport", "activities", "shopping", "other"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABELS: Record<Category, string> = {
  stay: "Stay",
  food: "Food",
  transport: "Transport",
  activities: "Activities",
  shopping: "Shopping",
  other: "Other",
};

export const SPLIT_TYPES = ["equal", "exact", "percent", "shares"] as const;
export type SplitType = (typeof SPLIT_TYPES)[number];

export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "SGD", "THB", "JPY", "AUD", "CAD", "NPR", "LKR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const ROLES = ["admin", "member"] as const;
export type Role = (typeof ROLES)[number];

export const PAYMENT_METHODS = ["upi", "cash", "bank", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

// ───────────────────────────── primitives ─────────────────────────────

export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
export type DateStr = string;
export const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Use YYYY-MM-DDTHH:mm");
export type LocalDateTime = string;

/** Max 1e11 minor units (₹1,000,000,000.00) keeps all sums inside safe integers. */
export const amountMinor = z.number().int().positive().max(100_000_000_000);
const id = z.string().min(1).max(64);

// ───────────────────────────── auth ─────────────────────────────

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_.]{3,24}$/, "3–24 characters: letters, numbers, _ or .");
export const passwordSchema = z.string().min(8, "At least 8 characters").max(128);
export const displayNameSchema = z.string().trim().min(1, "Name is required").max(40);
export const upiIdSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$/, "Looks like name@bank");

export const signupSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
});
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({ username: usernameSchema, password: z.string().min(1).max(128) });
export type LoginInput = z.infer<typeof loginSchema>;

export const updateProfileSchema = z.object({
  displayName: displayNameSchema.optional(),
  upiId: upiIdSchema.nullable().optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export interface UserDTO {
  id: string;
  username: string;
  displayName: string;
  upiId: string | null;
  /** Hex colour used for the avatar chip, assigned at signup. */
  avatarColor: string;
  /** True for sandbox accounts created by "Try the demo". */
  isDemo: boolean;
}
export interface AuthResponse {
  user: UserDTO;
}

// ───────────────────────────── trips ─────────────────────────────

export const createTripSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    origin: z.string().trim().min(1).max(80),
    destination: z.string().trim().min(1).max(80),
    /** Optional coordinates if the user picked the place from search. */
    originGeo: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).optional(),
    destinationGeo: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).optional(),
    startDate: dateStr,
    endDate: dateStr,
    baseCurrency: z.enum(CURRENCIES),
    /** IANA timezone from the creator's browser; used to stamp "today" on join/leave. */
    timezone: z.string().min(1).max(64).default("Asia/Kolkata"),
  })
  .refine((v) => v.endDate >= v.startDate, { message: "End date must be on or after start date", path: ["endDate"] });
export type CreateTripInput = z.infer<typeof createTripSchema>;

export const updateTripSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  startDate: dateStr.optional(),
  endDate: dateStr.optional(),
  /** Only allowed while the trip has no expenses. */
  baseCurrency: z.enum(CURRENCIES).optional(),
});
export type UpdateTripInput = z.infer<typeof updateTripSchema>;

export interface StopDTO {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
  arrivalAt: LocalDateTime | null;
  departureAt: LocalDateTime | null;
  /** Duration of stay in minutes (may be entered directly or derived from arrival/departure). */
  stayMinutes: number | null;
  notes: string;
  /** Travel mode for the journey from this stop to the NEXT stop. Ignored on the last stop. */
  modeToNext: TravelMode;
}

export interface TripDTO {
  id: string;
  name: string;
  /** Derived: name of the first stop. */
  origin: string;
  /** Derived: name of the last stop. */
  destination: string;
  startDate: DateStr;
  endDate: DateStr;
  baseCurrency: Currency;
  timezone: string;
  joinCode: string;
  status: "active" | "closed";
  closedAt: string | null;
  /** Ordered route. Always at least 2 stops (origin, destination). */
  stops: StopDTO[];
  /** Incremented on structural route changes (add/remove/reorder). */
  routeVersion: number;
  /** Incremented on EVERY change to anything in the trip; clients poll it to sync. */
  rev: number;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemberDTO {
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
  upiId: string | null;
  role: Role;
  /** "left" once effectiveTo is set. Left members keep read access. */
  status: "active" | "left";
  /** Instant the user actually joined. */
  joinedAt: string;
  /** First calendar day the member shares costs by default (inclusive). */
  effectiveFrom: DateStr;
  /** Last calendar day the member shares costs by default (inclusive); null while active. */
  effectiveTo: DateStr | null;
}

export interface TripDetailResponse {
  trip: TripDTO;
  members: MemberDTO[];
  me: { userId: string; role: Role; status: "active" | "left" };
}

export interface TripListItemDTO {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: DateStr;
  endDate: DateStr;
  baseCurrency: Currency;
  status: "active" | "closed";
  isDemo: boolean;
  memberCount: number;
  stopCount: number;
  myRole: Role;
  totalMinor: number;
  /** My net balance: positive = I am owed, negative = I owe. */
  myNetMinor: number;
}
export interface TripListResponse {
  trips: TripListItemDTO[];
}
export interface RevResponse {
  rev: number;
}

/** Public preview shown on the join page before/after login. */
export interface JoinPreviewResponse {
  tripId: string;
  name: string;
  origin: string;
  destination: string;
  startDate: DateStr;
  endDate: DateStr;
  status: "active" | "closed";
  memberCount: number;
  memberNames: string[];
  /** Present when the caller is logged in. */
  alreadyMember?: boolean;
}
export interface JoinResponse {
  tripId: string;
}

export const updateMemberSchema = z
  .object({
    role: z.enum(ROLES).optional(),
    effectiveFrom: dateStr.optional(),
    /** A date marks the member as left after that day; null re-activates them. */
    effectiveTo: dateStr.nullable().optional(),
  })
  .refine((v) => !(v.effectiveFrom && v.effectiveTo) || v.effectiveTo >= v.effectiveFrom, {
    message: "Leave date must be on or after join date",
    path: ["effectiveTo"],
  });
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;

// ───────────────────────────── route ─────────────────────────────

const stopFields = {
  name: z.string().trim().min(1).max(80),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  arrivalAt: localDateTime.nullable(),
  departureAt: localDateTime.nullable(),
  stayMinutes: z.number().int().min(0).max(60 * 24 * 365).nullable(),
  notes: z.string().max(2000),
  modeToNext: z.enum(TRAVEL_MODES),
};

export const createStopSchema = z.object({
  name: stopFields.name,
  lat: stopFields.lat.optional(),
  lng: stopFields.lng.optional(),
  arrivalAt: stopFields.arrivalAt.optional(),
  departureAt: stopFields.departureAt.optional(),
  stayMinutes: stopFields.stayMinutes.optional(),
  notes: stopFields.notes.optional(),
  modeToNext: stopFields.modeToNext.optional(),
  /**
   * Insert after this stop. `null` inserts at the very start (new origin).
   * Omitted = insert just before the destination (the usual "add a stop").
   * The new stop inherits the previous stop's modeToNext unless given.
   */
  afterStopId: id.nullable().optional(),
});
export type CreateStopInput = z.infer<typeof createStopSchema>;

/** Field-level patch; only sent fields change, so concurrent edits to different fields/stops never clobber. */
export const updateStopSchema = z.object(stopFields).partial();
export type UpdateStopInput = z.infer<typeof updateStopSchema>;

export const reorderStopsSchema = z.object({
  /** Every current stop id exactly once, in the new order. */
  orderedIds: z.array(id).min(2),
  /** The routeVersion the client based the reorder on; mismatch → 409 CONFLICT. */
  routeVersion: z.number().int().nonnegative(),
});
export type ReorderStopsInput = z.infer<typeof reorderStopsSchema>;

/** All route mutations return the fresh trip. */
export interface TripResponse {
  trip: TripDTO;
}

// ───────────────────────────── expenses ─────────────────────────────

export const participantSchema = z.object({
  userId: id,
  /**
   * Meaning depends on splitType:
   *  equal   → ignored
   *  exact   → this person's share in minor units (integer ≥ 0); must sum to amountMinor
   *  percent → percentage, up to 2 decimals (0–100); must sum to 100
   *  shares  → weight, up to 2 decimals (> 0)
   */
  value: z.number().nonnegative().finite().optional(),
});
export type ParticipantInput = z.infer<typeof participantSchema>;

export const expenseInputSchema = z.object({
  title: z.string().trim().min(1).max(80),
  amountMinor,
  category: z.enum(CATEGORIES),
  date: dateStr,
  paidBy: id,
  splitType: z.enum(SPLIT_TYPES),
  participants: z.array(participantSchema).min(1).max(100),
  /** Inherent/fixed cost known up front (hotel booking, tickets, rental...). */
  isFixed: z.boolean().default(false),
  notes: z.string().max(500).default(""),
  /** Optional link to a route stop. */
  stopId: id.nullable().default(null),
});
export type ExpenseInput = z.infer<typeof expenseInputSchema>;

export const updateExpenseSchema = expenseInputSchema.extend({
  /** Version the edit was based on; mismatch → 409 CONFLICT with the latest expense in details. */
  version: z.number().int().positive(),
});
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;

export interface SplitDTO {
  userId: string;
  /** Final share in minor units. Sum over splits === expense.amountMinor, always. */
  amountMinor: number;
  /** The raw input for percent/shares/exact, null for equal. */
  value: number | null;
}

export interface ExpenseDTO {
  id: string;
  tripId: string;
  title: string;
  amountMinor: number;
  category: Category;
  date: DateStr;
  paidBy: string;
  splitType: SplitType;
  splits: SplitDTO[];
  isFixed: boolean;
  notes: string;
  stopId: string | null;
  /** Participants who were outside their active window on `date` and explicitly included by an admin. */
  overrideUserIds: string[];
  createdBy: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}
export interface ExpenseListResponse {
  expenses: ExpenseDTO[];
}
export interface ExpenseResponse {
  expense: ExpenseDTO;
}

// ───────────────────────────── settlement payments ─────────────────────────────

export const paymentInputSchema = z
  .object({
    fromUserId: id,
    toUserId: id,
    amountMinor,
    method: z.enum(PAYMENT_METHODS).default("other"),
    note: z.string().max(200).default(""),
    date: dateStr,
  })
  .refine((v) => v.fromUserId !== v.toUserId, { message: "Payer and receiver must differ", path: ["toUserId"] });
export type PaymentInput = z.infer<typeof paymentInputSchema>;

export interface PaymentDTO {
  id: string;
  tripId: string;
  fromUserId: string;
  toUserId: string;
  amountMinor: number;
  method: PaymentMethod;
  note: string;
  date: DateStr;
  createdBy: string;
  createdAt: string;
  /**
   * "pending" until the receiver (or an admin) confirms it. Only confirmed payments
   * count towards balances and the settlement plan. Recorded by the receiver → confirmed at once.
   */
  status: PaymentStatus;
  confirmedAt: string | null;
  confirmedBy: string | null;
}
export const PAYMENT_STATUSES = ["pending", "confirmed"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export interface PaymentListResponse {
  payments: PaymentDTO[];
}
export interface PaymentResponse {
  payment: PaymentDTO;
}

// ───────────────────────────── notifications ─────────────────────────────

export interface NotificationDTO {
  /** Stable per item: `${kind}:${payment.id}`. */
  id: string;
  /** payment_pending: someone says they paid you and awaits your confirmation. payment_confirmed: your payment was confirmed. */
  kind: "payment_pending" | "payment_confirmed";
  tripId: string;
  tripName: string;
  currency: Currency;
  payment: PaymentDTO;
  fromName: string;
  toName: string;
  /** When the event happened: payment recorded (pending) or confirmed. */
  createdAt: string;
}
export interface NotificationsResponse {
  /** Payments awaiting the caller's confirmation, newest first. */
  pending: NotificationDTO[];
  /** The caller's own payments confirmed by the receiver in the last 7 days (informational). */
  recent: NotificationDTO[];
  pendingCount: number;
}

// ───────────────────────────── summary / analysis ─────────────────────────────

export interface BalanceDTO {
  userId: string;
  /** Total of expenses this person paid for. */
  paidMinor: number;
  /** Total of this person's shares (what they actually consumed). */
  shareMinor: number;
  /** Settlement payments this person has sent / received. */
  settledSentMinor: number;
  settledReceivedMinor: number;
  /** paid − share + settledSent − settledReceived. Positive = is owed, negative = owes. Sums to 0 over all users. */
  netMinor: number;
}
export interface TransferDTO {
  fromUserId: string;
  toUserId: string;
  amountMinor: number;
}
export interface SummaryDTO {
  currency: Currency;
  totalMinor: number;
  expenseCount: number;
  fixedMinor: number;
  variableMinor: number;
  /** One entry per member that appears in the trip (including left members). */
  balances: BalanceDTO[];
  /** Minimised list of transfers that settles every outstanding netMinor to zero. */
  settlementPlan: TransferDTO[];
  /** How many pairwise debts existed before simplification (for "12 debts → 3 payments"). */
  rawDebtCount: number;
  byCategory: { category: Category; amountMinor: number; count: number }[];
  /** Every calendar day from first to last expense (gaps filled with 0), ascending. */
  byDay: { date: DateStr; amountMinor: number; cumulativeMinor: number }[];
  /** Each person's consumption per category. */
  shareByCategory: { userId: string; category: Category; amountMinor: number }[];
}
export interface SummaryResponse {
  summary: SummaryDTO;
  payments: PaymentDTO[];
}

// ───────────────────────────── activity ─────────────────────────────

export interface ActivityDTO {
  id: string;
  actorId: string;
  actorName: string;
  /** e.g. "expense.created", "stop.added", "member.joined", "trip.closed". */
  type: string;
  /** Human-readable sentence, e.g. `Riya added "Dinner in Jaipur" (₹2,400.00)`. */
  message: string;
  createdAt: string;
}
export interface ActivityListResponse {
  activity: ActivityDTO[];
}

// ───────────────────────────── geo + AI ─────────────────────────────

export interface GeoResult {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
}
export interface GeoSearchResponse {
  results: GeoResult[];
}

export interface SuggestionsDTO {
  /** "unavailable" when no API key is configured or the provider failed; lists are then empty. */
  source: "ai" | "cache" | "unavailable";
  place: string;
  summary: string;
  placesToVisit: { name: string; description: string }[];
  localFood: { name: string; description: string }[];
  tips: string[];
  /** Present when source === "unavailable". */
  reason?: string;
}
export interface SuggestionsResponse {
  suggestions: SuggestionsDTO;
}

// ───────────────────────────── errors ─────────────────────────────

export const ERROR_CODES = [
  "UNAUTHENTICATED", // 401
  "FORBIDDEN", // 403
  "NOT_FOUND", // 404
  "VALIDATION", // 422  details: { fieldErrors?: Record<string,string[]>, ... }
  "CONFLICT", // 409  stale version / username taken / concurrent edit
  "TRIP_CLOSED", // 409  mutation on a closed trip
  "RATE_LIMITED", // 429
  "INTERNAL", // 500
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
export interface ApiErrorBody {
  error: { code: ErrorCode; message: string; details?: unknown };
}
