"use client";

import * as React from "react";
import { CalendarClock, CalendarPlus, Ellipsis, LogOut, ShieldCheck, ShieldOff, UserCheck, UserPlus, UserRoundX } from "lucide-react";
import { toast } from "sonner";
import type { MemberDTO } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { revalidateTrip } from "@/lib/client/hooks";
import { PageContainer } from "@/components/layout/page-container";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/ui/page-header";
import { formatDateRange, formatDateStr, formatInstantDate } from "./dates";
import { InviteSheet } from "./invite-sheet";
import { MemberActionSheet, type MemberActionTarget } from "./member-action-sheet";
import { useTripContext } from "./trip-context";

/** Plain-language cost-sharing window. */
export function sharingWindowText(m: Pick<MemberDTO, "effectiveFrom" | "effectiveTo">): string {
  return m.effectiveTo
    ? `Shared costs ${formatDateRange(m.effectiveFrom, m.effectiveTo)}`
    : `Shares costs from ${formatDateStr(m.effectiveFrom)}`;
}

function sortMembers(members: MemberDTO[]): MemberDTO[] {
  const rank = (m: MemberDTO) => (m.status === "left" ? 2 : m.role === "admin" ? 0 : 1);
  return [...members].sort((a, b) => rank(a) - rank(b) || a.joinedAt.localeCompare(b.joinedAt));
}

export function MembersView() {
  const { tripId, members, me, isAdmin, isClosed } = useTripContext();
  const [target, setTarget] = React.useState<MemberActionTarget | null>(null);
  const [leaving, setLeaving] = React.useState(false);

  const sorted = sortMembers(members);
  const active = members.filter((m) => m.status === "active").length;
  const left = members.length - active;
  const iAmActive = me.status === "active";

  const leave = async () => {
    await api.leaveTrip(tripId);
    await revalidateTrip(tripId);
    toast.success("You left the trip");
  };

  return (
    <PageContainer size="narrow" className="pb-bottom-nav flex flex-col gap-6">
      <PageHeader
        back={{ href: `/trips/${encodeURIComponent(tripId)}`, label: "Overview" }}
        title="Members"
        description={`${active} active${left > 0 ? ` · ${left} left` : ""}. Each person shares costs only for the days they're on the trip.`}
        actions={
          <InviteSheet>
            <Button variant="outline" disabled={isClosed && !isAdmin}>
              <UserPlus aria-hidden />
              Invite
            </Button>
          </InviteSheet>
        }
      />

      <Card className="overflow-hidden" data-tour="members-list">
        <ul className="divide-y">
          {sorted.map((m) => (
            <MemberRow key={m.userId} member={m} isMe={m.userId === me.userId} canManage={isAdmin} onAction={setTarget} />
          ))}
        </ul>
      </Card>

      {iAmActive ? (
        <Card variant="muted" className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold">Leave this trip</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              You&apos;ll stop being included in new expenses from today. You keep read access and can still record payments.
            </p>
          </div>
          <Button variant="outline" onClick={() => setLeaving(true)} className="shrink-0">
            <LogOut aria-hidden />
            Leave trip
          </Button>
        </Card>
      ) : null}

      <MemberActionSheet target={target} onOpenChange={(o) => !o && setTarget(null)} />
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="Leave this trip?"
        description="You'll stop sharing costs from today, and expenses you were already part of don't change. You'll still be able to see the trip. An admin can re-activate you later."
        confirmLabel="Leave trip"
        tone="danger"
        onConfirm={leave}
      />
    </PageContainer>
  );
}

function MemberRow({
  member: m,
  isMe,
  canManage,
  onAction,
}: {
  member: MemberDTO;
  isMe: boolean;
  canManage: boolean;
  onAction: (t: MemberActionTarget) => void;
}) {
  const left = m.status === "left";
  return (
    <li className="flex items-start gap-3 p-4 sm:p-5">
      <Avatar name={m.displayName} color={m.avatarColor} muted={left} size="lg" decorative className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="truncate text-base font-bold">
            {m.displayName}
            {isMe ? <span className="font-medium text-muted-foreground"> (you)</span> : null}
          </p>
          <Badge variant={m.role === "admin" ? "primary" : "neutral"} size="sm">
            {m.role === "admin" ? <ShieldCheck aria-hidden /> : null}
            {m.role === "admin" ? "Admin" : "Member"}
          </Badge>
          <Badge variant={left ? "warning" : "success"} size="sm">
            {left ? "Left" : "Active"}
          </Badge>
        </div>
        <p className="truncate text-sm text-muted-foreground">@{m.username}</p>
        <p className="mt-2 text-sm font-medium">{sharingWindowText(m)}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Joined {formatInstantDate(m.joinedAt)}
          {m.effectiveTo ? ` · left ${formatDateStr(m.effectiveTo)}` : ""}
        </p>
      </div>
      {canManage ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Actions for ${m.displayName}`} className="-mr-2 -mt-1 shrink-0">
              <Ellipsis aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-60">
            <DropdownMenuItem onSelect={() => onAction({ member: m, action: "role" })}>
              {m.role === "admin" ? <ShieldOff aria-hidden /> : <ShieldCheck aria-hidden />}
              {m.role === "admin" ? "Make member" : "Make admin"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAction({ member: m, action: "from" })}>
              <CalendarPlus aria-hidden />
              Change join date
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {left ? (
              <>
                <DropdownMenuItem onSelect={() => onAction({ member: m, action: "left" })}>
                  <CalendarClock aria-hidden />
                  Change leave date
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onAction({ member: m, action: "reactivate" })}>
                  <UserCheck aria-hidden />
                  Re-activate
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuItem tone="danger" onSelect={() => onAction({ member: m, action: "left" })}>
                <UserRoundX aria-hidden />
                Mark as left
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </li>
  );
}
