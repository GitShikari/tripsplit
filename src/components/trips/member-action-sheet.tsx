"use client";

import * as React from "react";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import type { MemberDTO } from "@/lib/contracts";
import { api, type UpdateMemberBody } from "@/lib/client/api";
import { errorMessage } from "@/lib/client/errors";
import { revalidateTrip } from "@/lib/client/hooks";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ResponsiveSheet, ResponsiveSheetContent } from "@/components/ui/responsive-sheet";
import { formatDateLong, todayDateStr } from "./dates";
import { useTripContext } from "./trip-context";

export type MemberAction = "role" | "from" | "left" | "reactivate";

export interface MemberActionTarget {
  member: MemberDTO;
  action: MemberAction;
}

/** One admin change to one member, with a plain-language consequence line. Server errors are shown verbatim. */
export function MemberActionSheet({
  target,
  onOpenChange,
}: {
  target: MemberActionTarget | null;
  onOpenChange: (open: boolean) => void;
}) {
  // Keep the last target while the close animation plays.
  const last = React.useRef<MemberActionTarget | null>(null);
  if (target) last.current = target;
  const current = target ?? last.current;

  return (
    <ResponsiveSheet open={Boolean(target)} onOpenChange={onOpenChange}>
      {current ? <SheetBody key={`${current.member.userId}-${current.action}`} {...current} onDone={() => onOpenChange(false)} /> : null}
    </ResponsiveSheet>
  );
}

function SheetBody({ member, action, onDone }: MemberActionTarget & { onDone: () => void }) {
  const { tripId } = useTripContext();
  const name = member.displayName;
  const today = todayDateStr();

  const defaultLeft = member.effectiveFrom > today ? member.effectiveFrom : today;
  const [date, setDate] = React.useState(
    action === "from" ? member.effectiveFrom : action === "left" ? (member.effectiveTo ?? defaultLeft) : "",
  );
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  const makeAdmin = member.role !== "admin";

  const copy = (() => {
    switch (action) {
      case "role":
        return makeAdmin
          ? {
              title: `Make ${name} an admin`,
              consequence: `${name} will be able to edit trip settings, manage members, regenerate the invite code and close the trip.`,
              cta: "Make admin",
              success: `${name} is now an admin`,
            }
          : {
              title: `Make ${name} a member`,
              consequence: `${name} will no longer be able to manage members or trip settings. Their expenses and balance don't change.`,
              cta: "Make member",
              success: `${name} is now a member`,
            };
      case "from":
        return {
          title: "Change join date",
          consequence: date
            ? `${name} will be included by default in expenses dated ${formatDateLong(date)} or later. Existing expenses don't change.`
            : `Pick the first day ${name} shares costs. Existing expenses don't change.`,
          cta: "Save date",
          success: `${name} shares costs from ${date ? formatDateLong(date) : "the new date"}`,
        };
      case "left":
        return {
          title: member.status === "left" ? "Change leave date" : "Mark as left",
          consequence: date
            ? `${name} won't be included by default in expenses after ${formatDateLong(date)}. Existing expenses don't change.`
            : `Pick the last day ${name} shares costs. Existing expenses don't change.`,
          cta: member.status === "left" ? "Save date" : "Mark as left",
          success: `${name} marked as left`,
        };
      case "reactivate":
        return {
          title: `Re-activate ${name}`,
          consequence: `${name} will be included by default in new expenses again. Existing expenses don't change.`,
          cta: "Re-activate",
          success: `${name} is active again`,
        };
    }
  })();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    let body: UpdateMemberBody;
    if (action === "role") body = { role: makeAdmin ? "admin" : "member" };
    else if (action === "reactivate") body = { effectiveTo: null };
    else {
      if (!date) {
        setFieldError("Pick a date");
        return;
      }
      if (action === "left" && date < member.effectiveFrom) {
        setFieldError(`That's before ${name} joined (${formatDateLong(member.effectiveFrom)}). Pick a later date.`);
        return;
      }
      if (action === "from" && member.effectiveTo && date > member.effectiveTo) {
        setFieldError(`That's after ${name} left (${formatDateLong(member.effectiveTo)}). Pick an earlier date.`);
        return;
      }
      body = action === "from" ? { effectiveFrom: date } : { effectiveTo: date };
    }
    setPending(true);
    try {
      await api.updateMember(tripId, member.userId, body);
      await revalidateTrip(tripId);
      toast.success(copy.success);
      onDone();
    } catch (err) {
      // Server messages (e.g. the last-admin rule) are written for users; show them as they are.
      setServerError(errorMessage(err));
      setPending(false);
    }
  };

  return (
    <ResponsiveSheetContent
      title={copy.title}
      size="sm"
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onDone} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            {copy.cta}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {action === "from" || action === "left" ? (
          <Field
            label={action === "from" ? "Shares costs from" : "Last day sharing costs"}
            error={fieldError}
            hint={
              action === "left"
                ? `Joined ${formatDateLong(member.effectiveFrom)}.`
                : member.effectiveTo
                  ? `Left after ${formatDateLong(member.effectiveTo)}.`
                  : undefined
            }
          >
            <Input
              type="date"
              value={date}
              min={action === "left" ? member.effectiveFrom : undefined}
              max={action === "from" && member.effectiveTo ? member.effectiveTo : undefined}
              onChange={(e) => {
                setDate(e.target.value);
                setFieldError(null);
                setServerError(null);
              }}
              className="min-w-0"
            />
          </Field>
        ) : null}
        <p className="text-sm leading-relaxed text-muted-foreground">{copy.consequence}</p>
        {serverError ? (
          <p role="alert" className="flex items-start gap-2 rounded-md bg-danger/10 px-3 py-2.5 text-sm text-danger">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
            {serverError}
          </p>
        ) : null}
      </div>
    </ResponsiveSheetContent>
  );
}
