"use client";

import Link from "next/link";
import { Check, MapPin, Receipt, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { InviteSheet } from "../invite-sheet";
import { useTripContext } from "../trip-context";

export function GettingStarted() {
  const { trip, tripId, members } = useTripContext();
  const base = `/trips/${encodeURIComponent(tripId)}`;
  const steps = [
    {
      done: trip.stops.length > 2,
      icon: MapPin,
      title: "Add your stops",
      body: "Fill in the cities between start and end and pick how you travel each leg.",
      href: `${base}/route`,
      cta: "Plan route",
    },
    {
      done: members.length > 1,
      icon: UserPlus,
      title: "Invite your friends",
      body: "Share the code or link so everyone can follow the plan and log expenses.",
      invite: true,
      cta: "Invite",
    },
    {
      done: false,
      icon: Receipt,
      title: "Add the first expense",
      body: "Log who paid and who it's for. Balances update for everyone instantly.",
      href: `${base}/expenses?add=1`,
      cta: "Add expense",
    },
  ] as const;
  return (
    <section aria-label="Get started" className="rounded-xl border bg-gradient-to-br from-primary/10 via-card to-accent/10 p-5 sm:p-6">
      <h2 className="text-lg font-bold">Your trip is ready. What&apos;s next?</h2>
      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-soft">
            <div className="flex items-center gap-3">
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full",
                  s.done ? "bg-success/10 text-success" : "bg-primary/10 text-primary",
                )}
              >
                {s.done ? <Check aria-hidden className="size-4" /> : <s.icon aria-hidden className="size-4" />}
              </span>
              <h3 className="text-sm font-bold">
                <span className="sr-only">Step {i + 1}: </span>
                {s.title}
                {s.done ? <span className="sr-only"> (done)</span> : null}
              </h3>
            </div>
            <p className="text-sm text-muted-foreground">{s.body}</p>
            <div className="mt-auto">
              {"invite" in s ? (
                <InviteSheet>
                  <Button variant={s.done ? "ghost" : "outline"} size="sm">
                    {s.cta}
                  </Button>
                </InviteSheet>
              ) : (
                <Button asChild variant={s.done ? "ghost" : "outline"} size="sm">
                  <Link href={s.href}>{s.cta}</Link>
                </Button>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
