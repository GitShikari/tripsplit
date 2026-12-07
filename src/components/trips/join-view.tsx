"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR, { mutate } from "swr";
import { toast } from "sonner";
import { ArrowRight, CalendarDays, CircleCheck, Lock, SearchX, Users } from "lucide-react";
import type { JoinPreviewResponse } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { toastError } from "@/lib/client/errors";
import { keys, useMe } from "@/lib/client/hooks";
import type { ApiClientError } from "@/lib/client/http";
import { SiteHeader } from "@/components/layout/site-header";
import { AvatarStack } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { formatDateLong, formatDateRange, todayDateStr } from "./dates";
import { JoinCodeDialog } from "./join-code-dialog";
import { TripStatusBadge } from "./trip-status-badge";

/** Public invite landing page: trip preview, then log in / create account / join. */
export function JoinView({ code }: { code: string }) {
  const { user } = useMe();
  const userKnown = user !== undefined;
  const { data, error, isLoading, mutate: refetch } = useSWR<JoinPreviewResponse, ApiClientError>(
    userKnown ? ["join-preview", code, user?.id ?? "anon"] : null,
    () => api.joinPreview(code),
    { revalidateOnFocus: false },
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main" className="bg-brand-wash flex flex-1 items-start justify-center px-4 py-8 sm:items-center sm:py-12">
        <div className="w-full max-w-md animate-fade-up">
          {!userKnown || (isLoading && !data) ? (
            <PreviewSkeleton />
          ) : error && !data ? (
            error.status === 404 ? (
              <InvalidCode />
            ) : (
              <Card>
                <ErrorState error={error} title="Couldn't open this invite" onRetry={() => refetch()} />
              </Card>
            )
          ) : data ? (
            <Preview code={code} preview={data} loggedIn={Boolean(user)} />
          ) : null}
        </div>
      </main>
    </div>
  );
}

function InvalidCode() {
  return (
    <Card>
      <EmptyState
        icon={SearchX}
        title="This invite link doesn't work"
        description="The code may be mistyped, or the trip admin generated a new one. Ask them to send the latest link."
        action={
          <JoinCodeDialog>
            <Button>Enter a different code</Button>
          </JoinCodeDialog>
        }
        secondaryAction={
          <Button asChild variant="ghost">
            <Link href="/">Back to home</Link>
          </Button>
        }
      />
    </Card>
  );
}

function PreviewSkeleton() {
  return (
    <SkeletonRegion label="Loading invite">
      <Card className="flex flex-col gap-5 p-6">
        <Skeleton className="size-14 rounded-2xl" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <Skeleton className="h-16 w-full rounded-lg" />
        <Skeleton className="h-12 w-full" />
      </Card>
    </SkeletonRegion>
  );
}

function peopleLine(names: string[], total: number): string {
  if (names.length === 0) return "No one yet";
  const shown = names.slice(0, 3);
  const others = total - shown.length;
  if (others > 0) return `${shown.join(", ")} and ${others} ${others === 1 ? "other" : "others"}`;
  if (shown.length === 1) return shown[0];
  return `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
}

function Preview({ code, preview, loggedIn }: { code: string; preview: JoinPreviewResponse; loggedIn: boolean }) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const next = encodeURIComponent(`/join/${code}`);
  const tripHref = `/trips/${encodeURIComponent(preview.tripId)}`;
  const closed = preview.status === "closed";
  const member = Boolean(preview.alreadyMember);

  const join = async () => {
    setPending(true);
    try {
      const res = await api.join(code);
      await mutate(keys.trips);
      toast.success(`You joined ${preview.name}`);
      router.push(`/trips/${encodeURIComponent(res.tripId)}`);
    } catch (e) {
      toastError(e, "Couldn't join the trip");
      setPending(false);
    }
  };

  return (
    <Card className="flex flex-col gap-5 p-6 shadow-elevated sm:p-8">
      <div className="flex items-start justify-between gap-3">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Users aria-hidden className="size-7" />
        </span>
        <TripStatusBadge status={preview.status} />
      </div>
      <div>
        <p className="text-sm font-medium text-muted-foreground">You&apos;re invited to</p>
        <h1 className="mt-1 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">{preview.name}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{preview.origin}</span>
          <ArrowRight aria-hidden className="size-3.5" />
          <span className="font-medium text-foreground">{preview.destination}</span>
        </p>
        <p className="mt-1.5 flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarDays aria-hidden className="size-4" />
          {formatDateRange(preview.startDate, preview.endDate)}
        </p>
      </div>

      <div className="flex items-center gap-3 rounded-lg bg-muted/60 p-3.5">
        <AvatarStack people={preview.memberNames.map((n) => ({ name: n }))} max={4} size="md" />
        <p className="min-w-0 text-sm">
          <span className="font-semibold">
            {preview.memberCount} {preview.memberCount === 1 ? "person" : "people"}
          </span>{" "}
          <span className="text-muted-foreground">· {peopleLine(preview.memberNames, preview.memberCount)}</span>
        </p>
      </div>

      {member ? (
        <>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CircleCheck aria-hidden className="size-4 text-success" />
            You&apos;re already part of this trip.
          </p>
          <Button asChild size="lg" block>
            <Link href={tripHref}>
              Open trip
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </>
      ) : closed ? (
        <div role="status" className="flex items-start gap-2.5 rounded-lg bg-warning/10 p-3.5 text-sm">
          <Lock aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <p>
            <span className="font-semibold">This trip is closed</span> and isn&apos;t accepting new members. Ask the admin if
            they can reopen it.
          </p>
        </div>
      ) : loggedIn ? (
        <>
          <Button size="lg" block onClick={join} loading={pending}>
            {pending ? "Joining…" : "Join trip"}
          </Button>
          <JoinDateNote />
        </>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <Button asChild size="lg" block>
              <Link href={`/login?next=${next}`}>Log in to join</Link>
            </Button>
            <Button asChild size="lg" variant="outline" block>
              <Link href={`/signup?next=${next}`}>Create account</Link>
            </Button>
          </div>
          <JoinDateNote />
        </>
      )}

      {closed && !member ? (
        <Button asChild variant="ghost" block>
          <Link href={loggedIn ? "/trips" : "/"}>{loggedIn ? "Back to your trips" : "Back to home"}</Link>
        </Button>
      ) : null}
    </Card>
  );
}

function JoinDateNote() {
  // Computed on the client only (see JoinView): the preview never renders during SSR.
  return (
    <p className="text-center text-xs leading-relaxed text-muted-foreground">
      Your join date is recorded. You&apos;ll share costs from today, {formatDateLong(todayDateStr())}.
    </p>
  );
}
