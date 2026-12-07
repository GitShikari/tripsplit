"use client";

import * as React from "react";
import type { MemberDTO } from "@/lib/contracts";

export const FORMER_MEMBER = "Former member";

export interface MemberLookup {
  /** The member record, if the user is (still) listed. */
  get: (userId: string) => MemberDTO | undefined;
  /** Display name, falling back to "Former member". */
  name: (userId: string) => string;
  /** "You" for the current user, otherwise the display name. */
  label: (userId: string) => string;
  /** Avatar colour (data, not a token). */
  color: (userId: string) => string | null;
  isMe: (userId: string) => boolean;
  meId: string | null;
}

/** Resolves user ids to members for every money screen. */
export function useMemberLookup(members: MemberDTO[] | undefined, meId: string | null | undefined): MemberLookup {
  return React.useMemo(() => buildMemberLookup(members ?? [], meId ?? null), [members, meId]);
}

export function buildMemberLookup(members: MemberDTO[], meId: string | null): MemberLookup {
  const byId = new Map(members.map((m) => [m.userId, m] as const));
  const name = (id: string) => byId.get(id)?.displayName ?? FORMER_MEMBER;
  return {
    get: (id) => byId.get(id),
    name,
    label: (id) => (meId !== null && id === meId ? "You" : name(id)),
    color: (id) => byId.get(id)?.avatarColor ?? null,
    isMe: (id) => meId !== null && id === meId,
    meId,
  };
}
