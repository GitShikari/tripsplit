/**
 * Typed client for every endpoint in docs/ARCHITECTURE.md "API surface".
 * Request bodies use `z.input<>` of the contract schemas so fields with
 * server-side defaults (e.g. `isFixed`, `notes`) stay optional.
 */
import type { z } from "zod";
import type {
  ActivityListResponse,
  AuthResponse,
  createStopSchema,
  createTripSchema,
  ExpenseListResponse,
  ExpenseResponse,
  expenseInputSchema,
  GeoSearchResponse,
  JoinPreviewResponse,
  JoinResponse,
  loginSchema,
  NotificationsResponse,
  PaymentListResponse,
  PaymentResponse,
  paymentInputSchema,
  reorderStopsSchema,
  RevResponse,
  signupSchema,
  SuggestionsResponse,
  SummaryResponse,
  TripDetailResponse,
  TripListResponse,
  TripResponse,
  updateExpenseSchema,
  updateMemberSchema,
  updateProfileSchema,
  updateStopSchema,
  updateTripSchema,
} from "@/lib/contracts";
import { apiFetch } from "./http";

export type SignupBody = z.input<typeof signupSchema>;
export type LoginBody = z.input<typeof loginSchema>;
export type UpdateProfileBody = z.input<typeof updateProfileSchema>;
export type CreateTripBody = z.input<typeof createTripSchema>;
export type UpdateTripBody = z.input<typeof updateTripSchema>;
export type UpdateMemberBody = z.input<typeof updateMemberSchema>;
export type CreateStopBody = z.input<typeof createStopSchema>;
export type UpdateStopBody = z.input<typeof updateStopSchema>;
export type ReorderStopsBody = z.input<typeof reorderStopsSchema>;
export type ExpenseBody = z.input<typeof expenseInputSchema>;
export type UpdateExpenseBody = z.input<typeof updateExpenseSchema>;
export type PaymentBody = z.input<typeof paymentInputSchema>;

export interface OkResponse {
  ok: true;
}
export interface DemoResponse {
  tripId: string;
}

const seg = encodeURIComponent;
const trip = (tripId: string) => `/api/trips/${seg(tripId)}`;

export const api = {
  // ── auth ──
  signup: (body: SignupBody) => apiFetch<AuthResponse>("/api/auth/signup", { method: "POST", body }),
  login: (body: LoginBody) => apiFetch<AuthResponse>("/api/auth/login", { method: "POST", body }),
  logout: () => apiFetch<OkResponse>("/api/auth/logout", { method: "POST" }),
  me: () => apiFetch<AuthResponse>("/api/auth/me"),
  updateMe: (body: UpdateProfileBody) => apiFetch<AuthResponse>("/api/auth/me", { method: "PATCH", body }),

  // ── demo sandbox ──
  demo: () => apiFetch<DemoResponse>("/api/demo", { method: "POST" }),
  demoSwitch: (userId: string) =>
    apiFetch<AuthResponse>("/api/demo/switch", { method: "POST", body: { userId } }),

  // ── trips ──
  listTrips: () => apiFetch<TripListResponse>("/api/trips"),
  createTrip: (body: CreateTripBody) => apiFetch<TripDetailResponse>("/api/trips", { method: "POST", body }),
  getTrip: (tripId: string) => apiFetch<TripDetailResponse>(trip(tripId)),
  updateTrip: (tripId: string, body: UpdateTripBody) =>
    apiFetch<TripDetailResponse>(trip(tripId), { method: "PATCH", body }),
  deleteTrip: (tripId: string) => apiFetch<OkResponse>(trip(tripId), { method: "DELETE" }),
  getRev: (tripId: string, signal?: AbortSignal) => apiFetch<RevResponse>(`${trip(tripId)}/rev`, { signal }),
  closeTrip: (tripId: string) => apiFetch<TripDetailResponse>(`${trip(tripId)}/close`, { method: "POST" }),
  reopenTrip: (tripId: string) => apiFetch<TripDetailResponse>(`${trip(tripId)}/reopen`, { method: "POST" }),
  regenerateJoinCode: (tripId: string) =>
    apiFetch<TripDetailResponse>(`${trip(tripId)}/join-code`, { method: "POST" }),
  leaveTrip: (tripId: string) => apiFetch<TripDetailResponse>(`${trip(tripId)}/leave`, { method: "POST" }),

  // ── joining ──
  joinPreview: (code: string) => apiFetch<JoinPreviewResponse>(`/api/join/${seg(code)}`),
  join: (code: string) =>
    apiFetch<JoinResponse>(`/api/join/${seg(code)}`, { method: "POST", redirectOn401: true }),

  // ── members ──
  updateMember: (tripId: string, userId: string, body: UpdateMemberBody) =>
    apiFetch<TripDetailResponse>(`${trip(tripId)}/members/${seg(userId)}`, { method: "PATCH", body }),

  // ── route ──
  createStop: (tripId: string, body: CreateStopBody) =>
    apiFetch<TripResponse>(`${trip(tripId)}/stops`, { method: "POST", body }),
  updateStop: (tripId: string, stopId: string, body: UpdateStopBody) =>
    apiFetch<TripResponse>(`${trip(tripId)}/stops/${seg(stopId)}`, { method: "PATCH", body }),
  deleteStop: (tripId: string, stopId: string) =>
    apiFetch<TripResponse>(`${trip(tripId)}/stops/${seg(stopId)}`, { method: "DELETE" }),
  reorderStops: (tripId: string, body: ReorderStopsBody) =>
    apiFetch<TripResponse>(`${trip(tripId)}/stops/order`, { method: "PUT", body }),

  // ── expenses ──
  listExpenses: (tripId: string) => apiFetch<ExpenseListResponse>(`${trip(tripId)}/expenses`),
  createExpense: (tripId: string, body: ExpenseBody) =>
    apiFetch<ExpenseResponse>(`${trip(tripId)}/expenses`, { method: "POST", body }),
  updateExpense: (tripId: string, expenseId: string, body: UpdateExpenseBody) =>
    apiFetch<ExpenseResponse>(`${trip(tripId)}/expenses/${seg(expenseId)}`, { method: "PATCH", body }),
  deleteExpense: (tripId: string, expenseId: string) =>
    apiFetch<OkResponse>(`${trip(tripId)}/expenses/${seg(expenseId)}`, { method: "DELETE" }),

  // ── money summary, payments, activity ──
  getSummary: (tripId: string) => apiFetch<SummaryResponse>(`${trip(tripId)}/summary`),
  listPayments: (tripId: string) => apiFetch<PaymentListResponse>(`${trip(tripId)}/payments`),
  createPayment: (tripId: string, body: PaymentBody) =>
    apiFetch<PaymentResponse>(`${trip(tripId)}/payments`, { method: "POST", body }),
  deletePayment: (tripId: string, paymentId: string) =>
    apiFetch<OkResponse>(`${trip(tripId)}/payments/${seg(paymentId)}`, { method: "DELETE" }),
  /** Receiver (or admin) confirms a pending payment. Declining is `deletePayment`. */
  confirmPayment: (tripId: string, paymentId: string) =>
    apiFetch<PaymentResponse>(`${trip(tripId)}/payments/${seg(paymentId)}/confirm`, { method: "POST" }),
  listActivity: (tripId: string, limit = 50) =>
    apiFetch<ActivityListResponse>(`${trip(tripId)}/activity?limit=${limit}`),

  /** URL for `<a href download>` — the CSV is a file download, not JSON. */
  exportUrl: (tripId: string) => `${trip(tripId)}/export`,

  // ── notifications ──
  notifications: () => apiFetch<NotificationsResponse>("/api/notifications"),

  // ── geo + AI ──
  geoSearch: (q: string, signal?: AbortSignal) =>
    apiFetch<GeoSearchResponse>(`/api/geo/search?q=${encodeURIComponent(q)}`, { signal }),
  suggestions: (tripId: string, stopId: string) =>
    apiFetch<SuggestionsResponse>(`${trip(tripId)}/stops/${seg(stopId)}/suggestions`, { method: "POST" }),
};

export type Api = typeof api;
