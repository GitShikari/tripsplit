"use client";

import * as React from "react";
import type { MemberDTO, TripDetailResponse, TripDTO } from "@/lib/contracts";

export interface TripContextValue {
  tripId: string;
  trip: TripDTO;
  members: MemberDTO[];
  me: TripDetailResponse["me"];
  /** The signed-in user's own member record (always present for a member). */
  meMember: MemberDTO | null;
  isAdmin: boolean;
  isClosed: boolean;
  /** Active member of an open trip: may add expenses and edit the route. */
  canContribute: boolean;
  memberById: (userId: string) => MemberDTO | undefined;
}

const TripContext = React.createContext<TripContextValue | null>(null);

/** Provided by the trip layout once the trip has loaded; use it in any page under /trips/[tripId]. */
export function TripProvider({ data, children }: { data: TripDetailResponse; children: React.ReactNode }) {
  const value = React.useMemo<TripContextValue>(() => {
    const byId = new Map(data.members.map((m) => [m.userId, m]));
    const isAdmin = data.me.role === "admin" && data.me.status === "active";
    const isClosed = data.trip.status === "closed";
    return {
      tripId: data.trip.id,
      trip: data.trip,
      members: data.members,
      me: data.me,
      meMember: byId.get(data.me.userId) ?? null,
      isAdmin,
      isClosed,
      canContribute: data.me.status === "active" && !isClosed,
      memberById: (id) => byId.get(id),
    };
  }, [data]);
  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}

export function useTripContext(): TripContextValue {
  const ctx = React.useContext(TripContext);
  if (!ctx) throw new Error("useTripContext must be used inside the trip layout");
  return ctx;
}
