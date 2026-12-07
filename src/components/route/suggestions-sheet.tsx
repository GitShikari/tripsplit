"use client";

import * as React from "react";
import { Info, Landmark, Lightbulb, RefreshCw, Sparkles, UtensilsCrossed } from "lucide-react";
import type { StopDTO, SuggestionsDTO, SuggestionsResponse } from "@/lib/contracts";
import { api } from "@/lib/client/api";
import { errorMessage } from "@/lib/client/errors";
import { ApiClientError } from "@/lib/client/http";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet, ResponsiveSheetContent } from "@/components/ui/responsive-sheet";
import { Skeleton, SkeletonRegion } from "@/components/ui/skeleton";

export type SuggestionsCache = Map<string, SuggestionsDTO>;

const cacheKey = (stop: StopDTO) => `${stop.id}:${stop.name}`;

// Shares one request between React's double-invoked effects and quick close/reopen,
// because the endpoint is rate-limited.
const inflight = new Map<string, Promise<SuggestionsResponse>>();
function fetchSuggestions(tripId: string, stopId: string, key: string): Promise<SuggestionsResponse> {
  const existing = inflight.get(key);
  if (existing) return existing;
  const p = api.suggestions(tripId, stopId).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export interface SuggestionsSheetProps {
  tripId: string;
  stop: StopDTO | null;
  onClose: () => void;
  /** Lives in the page so reopening a stop's ideas doesn't spend another rate-limited call. */
  cache: React.MutableRefObject<SuggestionsCache>;
}

type State =
  | { status: "loading" }
  | { status: "done"; data: SuggestionsDTO }
  | { status: "error"; error: unknown };

export function SuggestionsSheet({ tripId, stop, onClose, cache }: SuggestionsSheetProps) {
  const [shown, setShown] = React.useState<StopDTO | null>(stop);
  if (stop && stop !== shown) setShown(stop);

  return (
    <ResponsiveSheet open={Boolean(stop)} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      {shown ? (
        <ResponsiveSheetContent
          size="lg"
          title={
            <span className="inline-flex items-center gap-2">
              <Sparkles aria-hidden className="size-5 text-accent" />
              Ideas for {shown.name}
            </span>
          }
          description="Things to see, eat and know — a starting point for the group."
        >
          <SuggestionsBody key={cacheKey(shown)} tripId={tripId} stop={shown} cache={cache} />
        </ResponsiveSheetContent>
      ) : null}
    </ResponsiveSheet>
  );
}

function SuggestionsBody({
  tripId,
  stop,
  cache,
}: {
  tripId: string;
  stop: StopDTO;
  cache: React.MutableRefObject<SuggestionsCache>;
}) {
  const key = cacheKey(stop);
  const [state, setState] = React.useState<State>(() => {
    const hit = cache.current.get(key);
    return hit ? { status: "done", data: hit } : { status: "loading" };
  });
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    if (cache.current.has(key) && attempt === 0) return;
    let cancelled = false;
    setState({ status: "loading" });
    fetchSuggestions(tripId, stop.id, key)
      .then((res) => {
        if (cancelled) return;
        if (res.suggestions.source !== "unavailable") cache.current.set(key, res.suggestions);
        setState({ status: "done", data: res.suggestions });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: "error", error });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, cache, key, stop.id, tripId]);

  if (state.status === "loading") return <SuggestionsSkeleton />;

  if (state.status === "error") {
    const limited = state.error instanceof ApiClientError && state.error.code === "RATE_LIMITED";
    return (
      <CalmNote
        title={limited ? "Lots of ideas requested just now" : "Couldn't fetch ideas"}
        message={
          limited
            ? "Give it a minute, then try again."
            : errorMessage(state.error, "Something went wrong. Please try again.")
        }
        action={
          <Button variant="outline" size="sm" onClick={() => setAttempt((a) => a + 1)}>
            <RefreshCw aria-hidden />
            Try again
          </Button>
        }
      />
    );
  }

  const d = state.data;
  if (d.source === "unavailable") {
    return (
      <CalmNote
        title="Ideas aren't available right now"
        message={d.reason ?? "The suggestions service isn't set up or didn't respond. Everything else works as usual."}
      />
    );
  }

  const empty = !d.summary && d.placesToVisit.length === 0 && d.localFood.length === 0 && d.tips.length === 0;
  if (empty) {
    return <CalmNote title="No ideas for this place" message="Try a more specific place name, like a city." />;
  }

  return (
    <div className="flex flex-col gap-6">
      {d.summary ? <p className="text-pretty text-sm leading-relaxed sm:text-base">{d.summary}</p> : null}
      <IdeaList icon={Landmark} title="Places to visit" items={d.placesToVisit} />
      <IdeaList icon={UtensilsCrossed} title="Local food" items={d.localFood} />
      {d.tips.length > 0 ? (
        <section className="flex flex-col gap-2.5">
          <SectionTitle icon={Lightbulb} title="Tips" />
          <ul className="flex flex-col gap-2">
            {d.tips.map((t, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-relaxed">
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
                {t}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="flex items-start gap-1.5 border-t pt-4 text-xs text-muted-foreground">
        <Info aria-hidden className="mt-px size-3.5 shrink-0" />
        AI-generated — double-check opening hours and prices.
      </p>
    </div>
  );
}

function SectionTitle({ icon: Icon, title }: { icon: React.ComponentType<{ className?: string }>; title: string }) {
  return (
    <h3 className="flex items-center gap-2 text-sm font-bold">
      <span className="flex size-7 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
        <Icon aria-hidden className="size-3.5" />
      </span>
      {title}
    </h3>
  );
}

function IdeaList({
  icon,
  title,
  items,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  items: { name: string; description: string }[];
}) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-2.5">
      <SectionTitle icon={icon} title={title} />
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((it, i) => (
          <li key={`${it.name}-${i}`} className="rounded-md border bg-muted/40 px-3.5 py-3">
            <p className="text-sm font-semibold">{it.name}</p>
            {it.description ? (
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{it.description}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function CalmNote({ title, message, action }: { title: string; message: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg bg-muted/70 p-4">
      <div className="flex gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-info/10 text-info">
          <Info aria-hidden className="size-4" />
        </span>
        <div>
          <p className="text-sm font-semibold">{title}</p>
          <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{message}</p>
        </div>
      </div>
      {action ? <div className="pl-12">{action}</div> : null}
    </div>
  );
}

function SuggestionsSkeleton() {
  return (
    <SkeletonRegion label="Finding ideas" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-2/3" />
      </div>
      {[0, 1].map((s) => (
        <div key={s} className="flex flex-col gap-2.5">
          <Skeleton className="h-6 w-36 rounded-full" />
          <div className="grid gap-2 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 rounded-md" />
            ))}
          </div>
        </div>
      ))}
    </SkeletonRegion>
  );
}
