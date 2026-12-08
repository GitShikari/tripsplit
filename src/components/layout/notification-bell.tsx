"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, BellCheck, Check, CircleCheck, X } from "lucide-react";
import type { NotificationDTO } from "@/lib/contracts";
import { useNotifications } from "@/lib/client/hooks";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Money } from "@/components/ui/money";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { usePaymentActions } from "@/components/money/use-payment-actions";
import { formatRelative } from "@/components/trips/dates";

/**
 * Top-bar bell: payments across all my trips that await my confirmation (counted in the badge,
 * with Confirm / Didn't receive inline), plus my own payments confirmed in the last week.
 */
export function NotificationBell() {
  const [open, setOpen] = React.useState(false);
  const { data, error, isLoading, mutate } = useNotifications();
  const count = data?.pendingCount ?? 0;
  const label = count > 0 ? `Notifications, ${count} awaiting your confirmation` : "Notifications";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} className="relative" data-tour="notifications">
          <Bell aria-hidden />
          {count > 0 ? (
            <span
              aria-hidden
              className="absolute right-1.5 top-1.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-danger px-1 text-[0.6875rem] font-bold leading-none text-danger-foreground ring-2 ring-background tabular-nums"
            >
              {count > 9 ? "9+" : count}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex max-h-[min(32rem,calc(100dvh-6rem))] w-[23rem] flex-col overflow-hidden p-0"
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-sm font-bold">Notifications</h2>
          {count > 0 ? <span className="text-xs text-muted-foreground">{count} to confirm</span> : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {error && !data ? (
            <div className="p-4">
              <ErrorState error={error} title="Couldn't load notifications" onRetry={() => mutate()} />
            </div>
          ) : isLoading || !data ? (
            <SkeletonRegion label="Loading notifications" className="flex flex-col gap-3 p-4">
              {Array.from({ length: 2 }, (_, i) => (
                <div key={i} className="flex flex-col gap-2">
                  <Skeleton className="h-4 w-4/5" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-9 w-40" />
                </div>
              ))}
            </SkeletonRegion>
          ) : data.pending.length === 0 && data.recent.length === 0 ? (
            <EmptyState
              compact
              icon={BellCheck}
              title="You're all caught up"
              description="When someone says they've paid you, it shows up here for you to confirm."
            />
          ) : (
            <NotificationList pending={data.pending} recent={data.recent} onNavigate={() => setOpen(false)} />
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function NotificationList({
  pending,
  recent,
  onNavigate,
}: {
  pending: NotificationDTO[];
  recent: NotificationDTO[];
  onNavigate: () => void;
}) {
  const actions = usePaymentActions();
  return (
    <div className="flex flex-col">
      {pending.length > 0 ? (
        <section aria-label="Awaiting your confirmation">
          <ul className="divide-y">
            {pending.map((n) => {
              const p = n.payment;
              const names = { fromName: n.fromName, toName: n.toName, currency: n.currency };
              return (
                <li key={n.id} className="flex flex-col gap-2.5 px-4 py-3">
                  <div className="flex flex-col gap-0.5">
                    <p className="text-sm leading-snug">
                      <span className="font-semibold">{n.fromName}</span> says they paid you{" "}
                      <Money minor={p.amountMinor} currency={n.currency} className="font-semibold" />
                    </p>
                    <Meta n={n} onNavigate={onNavigate} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      loading={actions.isBusy(p, "confirm")}
                      disabled={actions.isBusy(p)}
                      onClick={() => actions.run(p, "confirm", names)}
                    >
                      <Check aria-hidden />
                      Confirm
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={actions.isBusy(p, "decline")}
                      disabled={actions.isBusy(p)}
                      onClick={() => actions.run(p, "decline", names)}
                    >
                      <X aria-hidden />
                      Didn&apos;t receive
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <p className="flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground">
          <BellCheck aria-hidden className="size-4 shrink-0" />
          Nothing waiting for your confirmation.
        </p>
      )}

      {recent.length > 0 ? (
        <section aria-labelledby="notif-recent" className="border-t">
          <h3 id="notif-recent" className="px-4 pb-1 pt-3 text-xs font-semibold text-muted-foreground">
            Recently confirmed
          </h3>
          <ul className="divide-y">
            {recent.map((n) => {
              const byReceiver = n.payment.confirmedBy === n.payment.toUserId;
              return (
                <li key={n.id} className="flex gap-2.5 px-4 py-3">
                  <CircleCheck aria-label="Confirmed" className="mt-0.5 size-4 shrink-0 text-success" />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <p className="text-sm leading-snug">
                      {byReceiver ? (
                        <>
                          <span className="font-semibold">{n.toName}</span> confirmed your{" "}
                          <Money minor={n.payment.amountMinor} currency={n.currency} className="font-semibold" /> payment
                        </>
                      ) : (
                        <>
                          Your <Money minor={n.payment.amountMinor} currency={n.currency} className="font-semibold" />{" "}
                          payment to <span className="font-semibold">{n.toName}</span> was confirmed
                        </>
                      )}
                    </p>
                    <Meta n={n} onNavigate={onNavigate} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Meta({ n, onNavigate }: { n: NotificationDTO; onNavigate: () => void }) {
  return (
    <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
      <Link
        href={`/trips/${encodeURIComponent(n.tripId)}/balances`}
        onClick={onNavigate}
        className="max-w-[12rem] truncate font-medium text-primary underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {n.tripName}
      </Link>
      <span aria-hidden>·</span>
      <time dateTime={n.createdAt}>{formatRelative(n.createdAt)}</time>
    </p>
  );
}
