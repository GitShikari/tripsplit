import type { TourPlacement } from "./steps";

export interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

/** "/trips/abc/expenses/" → "/expenses"; null when the pathname isn't inside this trip. */
export function tripSubPath(pathname: string, tripId: string): string | null {
  const base = `/trips/${encodeURIComponent(tripId)}`;
  if (pathname !== base && !pathname.startsWith(`${base}/`)) return null;
  return pathname.slice(base.length).replace(/\/+$/, "");
}

export function tripHref(tripId: string, path: string): string {
  return `/trips/${encodeURIComponent(tripId)}${path}`;
}

/** Clamps a step index into range; the tour has no wrap-around. */
export function clampStep(index: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(Math.max(index, 0), total - 1);
}

/** Grows a rect by `pad` and keeps it inside the viewport (tall targets would otherwise spill off-screen). */
export function spotlightRect(target: Rect, viewport: Size, pad = 8, margin = 4): Rect {
  const top = Math.max(target.top - pad, margin);
  const left = Math.max(target.left - pad, margin);
  const bottom = Math.min(target.top + target.height + pad, viewport.height - margin);
  const right = Math.min(target.left + target.width + pad, viewport.width - margin);
  return {
    top,
    left,
    width: Math.max(right - left, 0),
    height: Math.max(bottom - top, 0),
  };
}

export interface CardPosition {
  top: number;
  left: number;
  placement: Exclude<TourPlacement, "auto"> | "center";
}

const OPPOSITE = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
} as const;

/**
 * Places the tooltip card next to the spotlight. Tries the preferred side, then its opposite,
 * then the rest; if nothing fits (huge target, tiny window) it overlaps the bottom of the viewport.
 */
export function placeCard(
  spot: Rect,
  card: Size,
  viewport: Size,
  preferred: TourPlacement,
  gap = 12,
  margin = 12,
): CardPosition {
  const order: Exclude<TourPlacement, "auto">[] =
    preferred === "auto"
      ? ["bottom", "top", "right", "left"]
      : [
          preferred,
          OPPOSITE[preferred],
          ...(["bottom", "top", "right", "left"] as const).filter((p) => p !== preferred && p !== OPPOSITE[preferred]),
        ];

  const clampX = (x: number) => Math.min(Math.max(x, margin), Math.max(viewport.width - card.width - margin, margin));
  const clampY = (y: number) => Math.min(Math.max(y, margin), Math.max(viewport.height - card.height - margin, margin));
  const centreX = spot.left + spot.width / 2 - card.width / 2;
  const centreY = spot.top + spot.height / 2 - card.height / 2;

  for (const p of order) {
    if (p === "bottom") {
      const top = spot.top + spot.height + gap;
      if (top + card.height <= viewport.height - margin) return { top, left: clampX(centreX), placement: p };
    } else if (p === "top") {
      const top = spot.top - gap - card.height;
      if (top >= margin) return { top, left: clampX(centreX), placement: p };
    } else if (p === "right") {
      const left = spot.left + spot.width + gap;
      if (left + card.width <= viewport.width - margin) return { top: clampY(centreY), left, placement: p };
    } else {
      const left = spot.left - gap - card.width;
      if (left >= margin) return { top: clampY(centreY), left, placement: p };
    }
  }
  return {
    top: clampY(viewport.height - card.height - margin),
    left: clampX(centreX),
    placement: "center",
  };
}

/**
 * Where to scroll so the target sits in the visible band between fixed chrome (`topInset`, `bottomInset`).
 * Returns null when it is already fully inside the band.
 */
export function scrollTargetY(
  target: Rect,
  scrollY: number,
  viewportHeight: number,
  topInset: number,
  bottomInset: number,
): number | null {
  const bandTop = topInset;
  const bandBottom = viewportHeight - bottomInset;
  const band = Math.max(bandBottom - bandTop, 0);
  if (target.top >= bandTop && target.top + target.height <= bandBottom) return null;
  const offset = target.height <= band ? bandTop + (band - target.height) / 2 : bandTop;
  return Math.max(scrollY + target.top - offset, 0);
}

/** Whether two vertical ranges overlap (used to move the phone sheet out of the target's way). */
export function overlapsY(a: { top: number; bottom: number }, b: { top: number; bottom: number }): boolean {
  return a.top < b.bottom && a.bottom > b.top;
}
