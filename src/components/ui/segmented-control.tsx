"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  disabled?: boolean;
  /** Accessible name when `label` is visual-only. */
  ariaLabel?: string;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  /** Required: names the group for screen readers ("Split type"). */
  "aria-label": string;
  size?: "sm" | "md";
  /** Stretch segments to fill the container width. */
  block?: boolean;
  className?: string;
  id?: string;
}

/**
 * Single-choice pill selector (radiogroup semantics, arrow-key navigation,
 * sliding thumb). Use for 2–5 short options; use Select beyond that.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  size = "md",
  block = false,
  className,
  id,
  ...aria
}: SegmentedControlProps<T>) {
  const layoutId = React.useId();
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);

  const move = (from: number, dir: 1 | -1) => {
    const n = options.length;
    for (let step = 1; step <= n; step++) {
      const i = (from + dir * step + n) % n;
      if (!options[i].disabled) {
        onValueChange(options[i].value);
        refs.current[i]?.focus();
        return;
      }
    }
  };

  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={aria["aria-label"]}
      className={cn(
        "relative inline-flex items-center gap-1 rounded-[calc(var(--radius)-2px)] bg-muted p-1",
        block && "flex w-full",
        className,
      )}
    >
      {options.map((opt, i) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={opt.ariaLabel}
            disabled={opt.disabled}
            tabIndex={selected ? 0 : -1}
            onClick={() => onValueChange(opt.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                move(i, 1);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                move(i, -1);
              }
            }}
            className={cn(
              "relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[calc(var(--radius)-6px)] font-semibold transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4",
              size === "sm" ? "h-8 px-2.5 text-xs" : "h-10 px-3.5 text-sm",
              block && "flex-1",
              selected ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {selected ? (
              <motion.span
                layoutId={layoutId}
                aria-hidden
                className="absolute inset-0 rounded-[inherit] bg-card shadow-card ring-1 ring-border/60"
                transition={{ type: "spring", bounce: 0.15, duration: 0.35 }}
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {opt.icon}
              {opt.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
