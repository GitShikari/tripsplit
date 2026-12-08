"use client";

import * as React from "react";
import { Check, ChevronDown, Compass, FlaskConical } from "lucide-react";
import { api } from "@/lib/client/api";
import { toastError } from "@/lib/client/errors";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTour } from "@/components/tour/tour-provider";
import { useTripContext } from "./trip-context";

/** Slim banner for sandbox trips with a "view as" persona switcher. */
export function DemoBanner() {
  const { members, me, memberById } = useTripContext();
  const [pending, setPending] = React.useState(false);
  const tour = useTour();
  const current = memberById(me.userId);

  const switchTo = async (userId: string) => {
    if (userId === me.userId || pending) return;
    setPending(true);
    try {
      await api.demoSwitch(userId);
      // A full reload is the simplest way to drop every cached, user-specific response.
      window.location.reload();
    } catch (e) {
      toastError(e, "Couldn't switch person");
      setPending(false);
    }
  };

  return (
    <div className="border-b bg-accent/15">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2 sm:px-6 lg:px-8">
        <p className="flex min-w-0 items-center gap-2 text-sm">
          <FlaskConical aria-hidden className="size-4 shrink-0" />
          <span>
            <span className="font-semibold">Demo trip</span> — you&apos;re viewing as{" "}
            <span className="font-semibold">{current?.displayName ?? "a member"}</span>
          </span>
        </p>
        <div className="ml-auto flex items-center gap-2 sm:ml-0">
          <Button variant="ghost" size="sm" className="h-8 px-2.5" onClick={tour.start}>
            <Compass aria-hidden />
            Take the tour
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" loading={pending} className="h-8 bg-card/80" data-tour="persona">
                Switch person
                {pending ? null : <ChevronDown aria-hidden />}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-64">
              <DropdownMenuLabel>View the trip as</DropdownMenuLabel>
              {members.map((m) => (
                <DropdownMenuItem key={m.userId} onSelect={() => void switchTo(m.userId)}>
                  <Avatar name={m.displayName} color={m.avatarColor} size="xs" decorative />
                  <span className="min-w-0 flex-1 truncate">{m.displayName}</span>
                  {m.role === "admin" ? <span className="text-xs text-muted-foreground">Admin</span> : null}
                  {m.userId === me.userId ? <Check aria-hidden className="!text-primary" /> : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
