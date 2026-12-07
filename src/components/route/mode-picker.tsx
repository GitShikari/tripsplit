"use client";

import * as React from "react";
import { Check } from "lucide-react";
import type { TravelMode } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { ResponsiveSheet, ResponsiveSheetContent } from "@/components/ui/responsive-sheet";
import { TRAVEL_MODE_OPTIONS } from "@/components/ui/travel-mode-icon";

/** 4×2 grid of travel modes as radio buttons. Shared by the leg picker and the stop form. */
export function ModeGrid({
  value,
  onChange,
  label,
  className,
}: {
  value: TravelMode;
  onChange: (mode: TravelMode) => void;
  label: string;
  className?: string;
}) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const move = (from: number, delta: number) => {
    const n = TRAVEL_MODE_OPTIONS.length;
    const i = (from + delta + n) % n;
    const opt = TRAVEL_MODE_OPTIONS[i];
    if (!opt) return;
    onChange(opt.value);
    refs.current[i]?.focus();
  };

  return (
    <div role="radiogroup" aria-label={label} className={cn("grid grid-cols-4 gap-2", className)}>
      {TRAVEL_MODE_OPTIONS.map((opt, i) => {
        const selected = opt.value === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={opt.label}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") move(i, 1);
              else if (e.key === "ArrowLeft") move(i, -1);
              else if (e.key === "ArrowDown") move(i, 4);
              else if (e.key === "ArrowUp") move(i, -4);
              else return;
              e.preventDefault();
            }}
            className={cn(
              "relative flex min-h-[4.5rem] flex-col items-center justify-center gap-1.5 rounded-md border px-1 py-2 text-xs font-semibold transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
              selected
                ? cn(opt.className.border, opt.className.softBg, "text-foreground")
                : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <span
              className={cn(
                "flex size-8 items-center justify-center rounded-full",
                selected ? cn(opt.className.solidBg, "text-card") : cn(opt.className.softBg, opt.className.text),
              )}
            >
              <Icon aria-hidden className="size-4" />
            </span>
            {opt.shortLabel}
            {selected ? (
              <Check aria-hidden className={cn("absolute right-1.5 top-1.5 size-3.5", opt.className.text)} />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export interface ModePickerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fromName: string;
  toName: string;
  value: TravelMode;
  onSelect: (mode: TravelMode) => void;
}

/** Choosing a mode applies immediately and closes — one tap to change a leg. */
export function ModePickerSheet({ open, onOpenChange, fromName, toName, value, onSelect }: ModePickerSheetProps) {
  return (
    <ResponsiveSheet open={open} onOpenChange={onOpenChange}>
      <ResponsiveSheetContent
        size="sm"
        title="How are you travelling?"
        description={
          <>
            {fromName} <span aria-hidden>→</span>
            <span className="sr-only">to</span> {toName}
          </>
        }
      >
        <ModeGrid
          label="Travel mode"
          value={value}
          onChange={(mode) => {
            onSelect(mode);
            onOpenChange(false);
          }}
        />
      </ResponsiveSheetContent>
    </ResponsiveSheet>
  );
}
