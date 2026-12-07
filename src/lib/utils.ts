import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Teach tailwind-merge about our custom shadow scale so `shadow-card shadow-float` resolves to the last one.
const twMerge = extendTailwindMerge({
  extend: {
    theme: { shadow: ["soft", "card", "elevated", "float"] },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Up to two initials from a display name ("Riya Sharma" → "RS", "aman" → "A"). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = Array.from(parts[0])[0] ?? "";
  const last = parts.length > 1 ? (Array.from(parts[parts.length - 1])[0] ?? "") : "";
  return (first + last).toUpperCase();
}

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  const n = Number.parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Picks near-black or white text for a user-chosen background colour,
 * whichever gives the higher WCAG contrast ratio.
 */
export function readableTextColor(bgHex: string): string {
  const rgb = parseHex(bgHex);
  if (!rgb) return "#ffffff";
  const L = relativeLuminance(rgb);
  const DARK = "#1c1917";
  const darkL = 0.0103; // relative luminance of #1c1917
  const onWhite = 1.05 / (L + 0.05);
  const onDark = (L + 0.05) / (darkL + 0.05);
  return onDark > onWhite ? DARK : "#ffffff";
}

/** A safe CSS colour for a member avatar; falls back to a neutral if the stored value is malformed. */
export function safeHexColor(hex: string | null | undefined, fallback = "#78716c"): string {
  return hex && parseHex(hex) ? (hex.startsWith("#") ? hex : `#${hex}`) : fallback;
}

/**
 * Resolves a design-token CSS variable to a concrete `hsl()` string at runtime.
 * Needed where CSS variables can't be used directly (e.g. canvas renderers).
 * Pass the variable name without `--`, e.g. `cssVarColor("cat-food")`.
 */
export function cssVarColor(name: string, alpha = 1): string {
  if (typeof window === "undefined") return `hsl(var(--${name}) / ${alpha})`;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
  if (!raw) return "currentColor";
  return `hsl(${raw} / ${alpha})`;
}

/**
 * Returns `next` only if it is a same-origin relative path ("/trips/abc?x=1").
 * Guards the post-login redirect against open redirects ("//evil.com", "/\\evil.com", "https://…").
 */
export function safeRedirectPath(next: string | null | undefined, fallback = "/trips"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  try {
    const base = "http://local.invalid";
    const url = new URL(next, base);
    if (url.origin !== base) return fallback;
    const path = url.pathname + url.search + url.hash;
    // URL parsing collapses dot segments ("/.//evil.com" → "//evil.com"), so re-check the normalised path.
    if (path.startsWith("//") || path.startsWith("/\\")) return fallback;
    // Don't bounce back into the auth pages themselves.
    if (path.startsWith("/login") || path.startsWith("/signup")) return fallback;
    return path;
  } catch {
    return fallback;
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
