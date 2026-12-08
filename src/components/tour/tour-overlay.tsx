"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TourStep } from "./steps";
import {
  overlapsY,
  placeCard,
  scrollTargetY,
  spotlightRect,
  tripHref,
  tripSubPath,
  type Rect,
  type Size,
} from "./tour-logic";

/** After navigating, pages show skeletons first; give their data this long to arrive. */
const NAV_TIMEOUT_MS = 4000;
/** Same page: the target is either there already or not coming (e.g. a feature not shipped yet). */
const SAME_PAGE_TIMEOUT_MS = 700;
/** Matches exist but are all hidden (e.g. the map behind the phone's Timeline/Map toggle). */
const HIDDEN_TIMEOUT_MS = 900;
const POLL_MS = 80;

/** Phone layout: fixed bottom tab bar height and the gap kept around the sheet. */
const PHONE_NAV_PX = 64;
const SHEET_GAP_PX = 12;

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = React.useState(false);
  React.useEffect(() => {
    const mql = window.matchMedia(query);
    const update = () => setMatches(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, [query]);
  return matches;
}

function isVisible(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && window.getComputedStyle(el).visibility !== "hidden";
}

/** The nav (and the add-expense button) exist twice, one per breakpoint: take the one on screen. */
function findTarget(selector: string): {
  el: HTMLElement | null;
  anyMatch: boolean;
} {
  const all = Array.from(document.querySelectorAll<HTMLElement>(selector));
  return { el: all.find(isVisible) ?? null, anyMatch: all.length > 0 };
}

/** Fixed/sticky things (nav, top bar, FAB) are always on screen; scrolling for them only jolts the page. */
function isPinned(el: HTMLElement): boolean {
  for (let node: HTMLElement | null = el; node && node !== document.body; node = node.parentElement) {
    const pos = window.getComputedStyle(node).position;
    if (pos === "fixed" || pos === "sticky") return true;
  }
  return false;
}

function sameRect(a: Rect | null, b: Rect | null): boolean {
  if (!a || !b) return a === b;
  return (
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

interface TourOverlayProps {
  tripId: string;
  step: TourStep;
  index: number;
  total: number;
  onNext: () => void;
  onBack: () => void;
  onStop: () => void;
}

export function TourOverlay({ tripId, step, index, total, onNext, onBack, onStop }: TourOverlayProps) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const isPhone = useMediaQuery("(max-width: 639px)");
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  const [phase, setPhase] = React.useState<"seeking" | "ready">("seeking");
  const [target, setTarget] = React.useState<HTMLElement | null>(null);
  const [rect, setRect] = React.useState<Rect | null>(null);
  const [viewport, setViewport] = React.useState<Size>({ width: 0, height: 0 });
  const [cardSize, setCardSize] = React.useState<Size | null>(null);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const titleId = React.useId();
  const bodyId = React.useId();

  // Read inside the step effect without re-running it when navigation lands.
  const pathRef = React.useRef(pathname);
  pathRef.current = pathname;
  const phoneRef = React.useRef(isPhone);
  phoneRef.current = isPhone;
  const reducedRef = React.useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  // Resolve the step: navigate if needed, wait for the target, scroll it into view.
  React.useEffect(() => {
    setPhase("seeking");
    setTarget(null);
    setRect(null);

    const onPage = () => tripSubPath(pathRef.current, tripId) === step.path;
    const navigated = !onPage();
    if (navigated) router.push(tripHref(tripId, step.path));

    const startedAt = Date.now();
    let hiddenSince: number | null = null;
    let cancelled = false;

    const finish = (el: HTMLElement | null) => {
      if (cancelled) return;
      cancelled = true;
      window.clearInterval(timer);
      if (el && !isPinned(el)) {
        const r = el.getBoundingClientRect();
        const phone = phoneRef.current;
        // Keep clear of the sticky top bar (+ desktop tab row) and, on phones, the sheet and bottom bar.
        const topInset = phone ? 68 : 128;
        const bottomInset = phone ? PHONE_NAV_PX + 260 : 24;
        const y = scrollTargetY(r, window.scrollY, window.innerHeight, topInset, bottomInset);
        if (y !== null)
          window.scrollTo({
            top: y,
            behavior: reducedRef.current ? "auto" : "smooth",
          });
      }
      setTarget(el);
      setPhase("ready");
    };

    const tick = () => {
      const elapsed = Date.now() - startedAt;
      if (!onPage()) {
        if (elapsed > NAV_TIMEOUT_MS) finish(null);
        return;
      }
      if (!step.target) return finish(null);
      const { el, anyMatch } = findTarget(step.target);
      if (el) return finish(el);
      if (anyMatch) {
        hiddenSince ??= Date.now();
        if (Date.now() - hiddenSince > HIDDEN_TIMEOUT_MS) return finish(null);
      }
      if (elapsed > (navigated ? NAV_TIMEOUT_MS : SAME_PAGE_TIMEOUT_MS)) finish(null);
    };

    const timer = window.setInterval(tick, POLL_MS);
    tick();
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [step, tripId, router]);

  // Track the target while it's shown: scrolling, resizing, and content shifting as data loads.
  React.useEffect(() => {
    if (phase !== "ready") return;
    let current = target;
    const measure = () => {
      setViewport((v) =>
        v.width === window.innerWidth && v.height === window.innerHeight
          ? v
          : { width: window.innerWidth, height: window.innerHeight },
      );
      if (step.target && (!current || !current.isConnected || !isVisible(current))) {
        // Re-rendered (skeleton → content) or swapped for the other breakpoint's variant.
        current = findTarget(step.target).el;
      }
      if (!current) {
        setRect(null);
        return;
      }
      const r = current.getBoundingClientRect();
      const next = {
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
      };
      setRect((prev) => (sameRect(prev, next) ? prev : next));
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, {
      capture: true,
      passive: true,
    });
    const timer = window.setInterval(measure, 250);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, { capture: true });
      window.clearInterval(timer);
    };
  }, [phase, target, step]);

  // Measure the card so it can be placed; it re-measures when copy wraps differently.
  React.useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const update = () => {
      const { offsetWidth: width, offsetHeight: height } = card;
      setCardSize((s) => (s && s.width === width && s.height === height ? s : { width, height }));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(card);
    return () => ro.disconnect();
  }, [phase, step]);

  // Focus the card on every step so screen readers announce it and the keys below work.
  React.useEffect(() => {
    if (phase === "ready") cardRef.current?.focus({ preventScroll: true });
  }, [phase, step]);

  // Give focus back to wherever it was when the tour closes.
  React.useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => previous?.focus({ preventScroll: true });
  }, []);

  const handlersRef = React.useRef({ onNext, onBack, onStop });
  handlersRef.current = { onNext, onBack, onStop };
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const card = cardRef.current;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        handlersRef.current.onStop();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handlersRef.current.onNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlersRef.current.onBack();
      } else if (e.key === "Tab") {
        // Keep focus inside the card: the page behind is off-limits while the tour runs.
        e.preventDefault();
        if (!card) return;
        const items = Array.from(card.querySelectorAll<HTMLElement>("button:not([disabled])"));
        if (items.length === 0) return card.focus();
        const at = items.indexOf(document.activeElement as HTMLElement);
        const nextAt = e.shiftKey
          ? at <= 0
            ? items.length - 1
            : at - 1
          : at === -1 || at === items.length - 1
            ? 0
            : at + 1;
        items[nextAt]?.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, []);

  if (typeof document === "undefined") return null;

  const spot = rect && viewport.width > 0 ? spotlightRect(rect, viewport) : null;
  const isLast = index === total - 1;
  const ready = phase === "ready";

  // Card position: phone = sheet above the tab bar (or at the top if the target is down there).
  let cardStyle: React.CSSProperties = {};
  if (isPhone) {
    const sheetBottomEdge = viewport.height - PHONE_NAV_PX - SHEET_GAP_PX;
    const sheetTopEdge = sheetBottomEdge - (cardSize?.height ?? 240);
    const atTop = spot
      ? overlapsY({ top: spot.top, bottom: spot.top + spot.height }, { top: sheetTopEdge, bottom: sheetBottomEdge })
      : false;
    cardStyle = atTop
      ? { top: `calc(env(safe-area-inset-top) + ${SHEET_GAP_PX}px)` }
      : {
          bottom: `calc(${PHONE_NAV_PX + SHEET_GAP_PX}px + env(safe-area-inset-bottom))`,
        };
  } else if (cardSize && viewport.width > 0) {
    const pos = spot
      ? placeCard(spot, cardSize, viewport, step.placement)
      : {
          top: Math.max((viewport.height - cardSize.height) / 2, 12),
          left: Math.max((viewport.width - cardSize.width) / 2, 12),
        };
    cardStyle = { top: pos.top, left: pos.left };
  } else {
    cardStyle = { top: 0, left: 0, visibility: "hidden" };
  }

  const motion = "motion-safe:transition-[top,left,width,height] motion-safe:duration-300 motion-safe:ease-out";

  return createPortal(
    <div className="fixed inset-0 z-[100] overflow-hidden" data-tour-overlay="">
      {/* Captures every click so a stray tap can't change the demo while the tour is open. */}
      <div className="absolute inset-0" aria-hidden />
      {spot ? (
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute rounded-lg outline outline-2 outline-offset-0 outline-primary",
            "shadow-[0_0_0_200vmax_rgb(0_0_0/0.5)] dark:shadow-[0_0_0_200vmax_rgb(0_0_0/0.7)]",
            motion,
          )}
          style={{
            top: spot.top,
            left: spot.left,
            width: spot.width,
            height: spot.height,
          }}
        />
      ) : (
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-black/50 dark:bg-black/70" />
      )}

      {ready ? (
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={bodyId}
          tabIndex={-1}
          style={cardStyle}
          className={cn(
            "absolute flex flex-col gap-3 rounded-xl border bg-popover p-4 text-popover-foreground shadow-float outline-none sm:p-5",
            "focus-visible:ring-2 focus-visible:ring-ring",
            isPhone ? "inset-x-3" : "w-[22rem] max-w-[calc(100vw-1.5rem)]",
            !isPhone && motion,
            "motion-safe:animate-in motion-safe:fade-in-0",
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-muted-foreground">
              Step {index + 1} of {total}
            </p>
            {isLast ? null : (
              <Button variant="ghost" size="sm" className="-my-1 -mr-2 h-11 text-muted-foreground" onClick={onStop}>
                Skip tour
              </Button>
            )}
          </div>
          <div aria-hidden className="h-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${((index + 1) / total) * 100}%` }} />
          </div>
          <div>
            <h2 id={titleId} className="text-base font-bold leading-snug sm:text-lg">
              {step.title}
            </h2>
            <p id={bodyId} className="mt-1 text-sm text-muted-foreground">
              {step.body}
            </p>
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            {index > 0 ? (
              <Button variant="outline" onClick={onBack}>
                <ArrowLeft aria-hidden />
                Back
              </Button>
            ) : null}
            <Button onClick={onNext}>
              {isLast ? "Finish" : index === 0 ? "Start the tour" : "Next"}
              {isLast ? <Check aria-hidden /> : <ArrowRight aria-hidden />}
            </Button>
          </div>
        </div>
      ) : (
        <p className="sr-only" role="status">
          Loading the next step
        </p>
      )}
    </div>,
    document.body,
  );
}
