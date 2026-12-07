"use client";

import * as React from "react";
import type { Category } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { CATEGORY_OPTIONS } from "@/components/ui/category-icon";

interface CategoryPickerProps {
  value: Category;
  /** True when `value` is a guess from the title rather than the user's pick. */
  guessed: boolean;
  onChange: (c: Category) => void;
  labelId: string;
}

/** One-tap icon grid with radiogroup semantics and arrow-key navigation. */
export function CategoryPicker({ value, guessed, onChange, labelId }: CategoryPickerProps) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const move = (from: number, dir: number) => {
    const n = CATEGORY_OPTIONS.length;
    const i = (from + dir + n) % n;
    const opt = CATEGORY_OPTIONS[i];
    if (opt) {
      onChange(opt.value);
      refs.current[i]?.focus();
    }
  };

  return (
    <div role="radiogroup" aria-labelledby={labelId} className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {CATEGORY_OPTIONS.map((opt, i) => {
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
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(opt.value)}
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
              "flex min-h-[3.75rem] flex-col items-center justify-center gap-1 rounded-md border px-1 py-2 text-xs font-semibold transition-[background-color,border-color,color] duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              selected
                ? cn("border-transparent ring-2 ring-inset", opt.className.softBg, "text-foreground ring-primary/60")
                : "border-input/60 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
              selected && guessed && "ring-primary/30",
            )}
          >
            <span className={cn("[&_svg]:size-5", opt.className.text)}>
              <Icon aria-hidden />
            </span>
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
