import * as React from "react";
import { cn } from "@/lib/utils";

export interface LogoMarkProps extends React.SVGProps<SVGSVGElement> {
  /** Accessible title; omit when a visible wordmark sits next to it. */
  title?: string;
}

// Same geometry as public/logo.svg and src/app/icon.svg: a map pin whose stem forks — one trip, split fairly.
const PIN_PATH =
  "M32 3C18.7 3 8.5 13 8.5 26c0 16 23.5 35 23.5 35s23.5-19 23.5-35C55.5 13 45.3 3 32 3ZM26.35 17.84L26.16 17.28L25.90 16.75L25.57 16.26L25.18 15.82L24.74 15.43L24.25 15.10L23.72 14.84L23.16 14.65L22.59 14.54L22.00 14.50L21.41 14.54L20.84 14.65L20.28 14.84L19.75 15.10L19.26 15.43L18.82 15.82L18.43 16.26L18.10 16.75L17.84 17.28L17.65 17.84L17.54 18.41L17.50 19.00L17.54 19.59L17.65 20.16L17.84 20.72L18.10 21.25L18.43 21.74L18.82 22.18L19.26 22.57L19.75 22.90L20.28 23.16L20.84 23.35L21.41 23.46L22.00 23.50L22.87 23.41L30.00 32.68L30.00 43.00L30.04 43.39L30.15 43.77L30.34 44.11L30.59 44.41L30.89 44.66L31.23 44.85L31.61 44.96L32.00 45.00L32.39 44.96L32.77 44.85L33.11 44.66L33.41 44.41L33.66 44.11L33.85 43.77L33.96 43.39L34.00 43.00L34.00 32.68L41.13 23.41L42.00 23.50L42.59 23.46L43.16 23.35L43.72 23.16L44.25 22.90L44.74 22.57L45.18 22.18L45.57 21.74L45.90 21.25L46.16 20.72L46.35 20.16L46.46 19.59L46.50 19.00L46.46 18.41L46.35 17.84L46.16 17.28L45.90 16.75L45.57 16.26L45.18 15.82L44.74 15.43L44.25 15.10L43.72 14.84L43.16 14.65L42.59 14.54L42.00 14.50L41.41 14.54L40.84 14.65L40.28 14.84L39.75 15.10L39.26 15.43L38.82 15.82L38.43 16.26L38.10 16.75L37.84 17.28L37.65 17.84L37.54 18.41L37.50 19.00L37.54 19.59L37.65 20.16L37.96 20.97L32.00 28.72L26.04 20.97L26.35 20.16L26.46 19.59L26.50 19.00L26.46 18.41L26.35 17.84Z";

/** Square brand mark: the forked pin on the brand tile, drawn with theme tokens. */
export function LogoMark({ className, title, inverted, ...props }: LogoMarkProps & { inverted?: boolean }) {
  const titleId = React.useId();
  return (
    <svg
      viewBox="0 0 64 64"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-labelledby={title ? titleId : undefined}
      className={cn("size-8 shrink-0", className)}
      {...props}
    >
      {title ? <title id={titleId}>{title}</title> : null}
      <rect width="64" height="64" rx="16" className={inverted ? "fill-primary-foreground" : "fill-primary"} />
      <path
        transform="translate(6.4 6.4) scale(0.8)"
        fillRule="evenodd"
        d={PIN_PATH}
        className={inverted ? "fill-primary" : "fill-primary-foreground"}
      />
    </svg>
  );
}

export interface LogoProps {
  className?: string;
  markClassName?: string;
  /** Hide the wordmark below `sm` (compact top bars). */
  compactOnMobile?: boolean;
  /** For use on a solid brand-colour background. */
  inverted?: boolean;
}

/** Mark + "TripSplit" wordmark. Inline SVG so it never waits on a network request. */
export function Logo({ className, markClassName, compactOnMobile, inverted }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className={markClassName} inverted={inverted} />
      <span
        className={cn(
          "text-lg font-extrabold tracking-tight",
          inverted ? "text-primary-foreground" : "text-foreground",
          compactOnMobile && "sr-only sm:not-sr-only",
        )}
      >
        Trip<span className={inverted ? "text-primary-foreground/75" : "text-primary"}>Split</span>
      </span>
    </span>
  );
}
