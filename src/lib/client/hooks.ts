"use client";

import useSWR, { mutate as globalMutate, type SWRConfiguration } from "swr";
import type {
  ActivityListResponse,
  ExpenseListResponse,
  NotificationsResponse,
  PaymentListResponse,
  SummaryResponse,
  TripDetailResponse,
  TripListResponse,
  UserDTO,
} from "@/lib/contracts";
import { api } from "./api";
import { ApiClientError, apiFetch } from "./http";

/**
 * SWR keys are the API paths themselves, so the shared fetcher is just `apiFetch(key)`
 * and every key for a trip starts with `/api/trips/<id>`.
 */
export const keys = {
  me: "/api/auth/me",
  trips: "/api/trips",
  notifications: "/api/notifications",
  trip: (tripId: string) => `/api/trips/${encodeURIComponent(tripId)}`,
  expenses: (tripId: string) => `/api/trips/${encodeURIComponent(tripId)}/expenses`,
  summary: (tripId: string) => `/api/trips/${encodeURIComponent(tripId)}/summary`,
  payments: (tripId: string) => `/api/trips/${encodeURIComponent(tripId)}/payments`,
  activity: (tripId: string, limit = 50) =>
    `/api/trips/${encodeURIComponent(tripId)}/activity?limit=${limit}`,
} as const;

export const fetcher = <T>(key: string) => apiFetch<T>(key);

/** Global SWR config used by <Providers>. */
export const swrConfig: SWRConfiguration = {
  fetcher,
  dedupingInterval: 2_000,
  focusThrottleInterval: 5_000,
  revalidateOnFocus: true,
  keepPreviousData: true,
  onErrorRetry: (error, _key, _config, revalidate, { retryCount }) => {
    // 4xx are answers, not glitches — retrying a 403/404/422 just delays the error state.
    if (error instanceof ApiClientError && error.status >= 400 && error.status < 500) return;
    if (retryCount >= 3) return;
    setTimeout(() => revalidate({ retryCount }), Math.min(1_000 * 2 ** retryCount, 8_000));
  },
};

/**
 * Revalidates every SWR key belonging to a trip (detail, expenses, summary,
 * payments, activity) plus the trip list, whose totals depend on it, and the
 * notifications, which list that trip's pending payments.
 */
export function revalidateTrip(tripId: string): Promise<unknown> {
  const prefix = keys.trip(tripId);
  return globalMutate(
    (key) =>
      typeof key === "string" &&
      (key === keys.trips || key === keys.notifications || key === prefix || key.startsWith(`${prefix}/`)),
  );
}

export function revalidateNotifications(): Promise<unknown> {
  return globalMutate(keys.notifications);
}

/** Drops all cached data, e.g. after logout or persona switch. */
export function clearCache(): Promise<unknown> {
  return globalMutate(() => true, undefined, { revalidate: false });
}

/** `user` is `undefined` while loading and `null` when signed out. */
export function useMe() {
  const { data, error, isLoading, mutate } = useSWR<UserDTO | null>(
    keys.me,
    async () => {
      try {
        const res = await api.me();
        return res.user;
      } catch (e) {
        if (e instanceof ApiClientError && e.status === 401) return null;
        throw e;
      }
    },
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );
  return { user: data, error: error as ApiClientError | undefined, isLoading, mutate };
}

export function useTrips() {
  return useSWR<TripListResponse, ApiClientError>(keys.trips);
}

export function useTrip(tripId: string | null | undefined) {
  return useSWR<TripDetailResponse, ApiClientError>(tripId ? keys.trip(tripId) : null);
}

export function useExpenses(tripId: string | null | undefined) {
  return useSWR<ExpenseListResponse, ApiClientError>(tripId ? keys.expenses(tripId) : null);
}

export function useSummary(tripId: string | null | undefined) {
  return useSWR<SummaryResponse, ApiClientError>(tripId ? keys.summary(tripId) : null);
}

export function usePayments(tripId: string | null | undefined) {
  return useSWR<PaymentListResponse, ApiClientError>(tripId ? keys.payments(tripId) : null);
}

export function useActivity(tripId: string | null | undefined, limit = 50) {
  return useSWR<ActivityListResponse, ApiClientError>(tripId ? keys.activity(tripId, limit) : null);
}

/** Payments awaiting my confirmation across all my trips. Polls every 15 s while the tab is visible. */
export function useNotifications(enabled = true) {
  return useSWR<NotificationsResponse, ApiClientError>(enabled ? keys.notifications : null, {
    refreshInterval: 15_000,
    refreshWhenHidden: false,
    revalidateOnFocus: true,
  });
}
