import * as React from "react";
import { cn } from "@/lib/utils";

const widths = {
  /** Forms, settings, profile. */
  narrow: "max-w-2xl",
  /** Default for most in-app pages. */
  default: "max-w-5xl",
  /** Dashboards and split layouts (list + map). */
  wide: "max-w-7xl",
} as const;

export interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: keyof typeof widths;
  /** Use `as="main"` only outside the app shell (the shell already renders <main>). */
  as?: "div" | "main" | "section";
}

/** Centred page column with the standard side gutters and vertical rhythm. */
export function PageContainer({ size = "default", as: Comp = "div", className, ...props }: PageContainerProps) {
  return (
    <Comp
      className={cn("mx-auto w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8", widths[size], className)}
      {...props}
    />
  );
}
