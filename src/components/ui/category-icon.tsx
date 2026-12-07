import * as React from "react";
import { BedDouble, Bus, Shapes, ShoppingBag, Ticket, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { CATEGORIES, CATEGORY_LABELS, type Category } from "@/lib/contracts";
import { cn } from "@/lib/utils";

export interface CategoryMeta {
  label: string;
  icon: LucideIcon;
  /** CSS colour usable anywhere (SVG fill/stroke, inline style): `hsl(var(--cat-food))`. */
  color: string;
  /** Token name without `--`, for `cssVarColor()` when a concrete value is needed (canvas). */
  cssVar: string;
  /** Static Tailwind classes (kept literal so the JIT sees them). */
  className: { text: string; softBg: string; solidBg: string };
}

export const CATEGORY_META: Record<Category, CategoryMeta> = {
  stay: {
    label: CATEGORY_LABELS.stay,
    icon: BedDouble,
    color: "hsl(var(--cat-stay))",
    cssVar: "cat-stay",
    className: { text: "text-cat-stay", softBg: "bg-cat-stay/15", solidBg: "bg-cat-stay" },
  },
  food: {
    label: CATEGORY_LABELS.food,
    icon: UtensilsCrossed,
    color: "hsl(var(--cat-food))",
    cssVar: "cat-food",
    className: { text: "text-cat-food", softBg: "bg-cat-food/15", solidBg: "bg-cat-food" },
  },
  transport: {
    label: CATEGORY_LABELS.transport,
    icon: Bus,
    color: "hsl(var(--cat-transport))",
    cssVar: "cat-transport",
    className: { text: "text-cat-transport", softBg: "bg-cat-transport/15", solidBg: "bg-cat-transport" },
  },
  activities: {
    label: CATEGORY_LABELS.activities,
    icon: Ticket,
    color: "hsl(var(--cat-activities))",
    cssVar: "cat-activities",
    className: { text: "text-cat-activities", softBg: "bg-cat-activities/15", solidBg: "bg-cat-activities" },
  },
  shopping: {
    label: CATEGORY_LABELS.shopping,
    icon: ShoppingBag,
    color: "hsl(var(--cat-shopping))",
    cssVar: "cat-shopping",
    className: { text: "text-cat-shopping", softBg: "bg-cat-shopping/15", solidBg: "bg-cat-shopping" },
  },
  other: {
    label: CATEGORY_LABELS.other,
    icon: Shapes,
    color: "hsl(var(--cat-other))",
    cssVar: "cat-other",
    className: { text: "text-cat-other", softBg: "bg-cat-other/15", solidBg: "bg-cat-other" },
  },
};

/** Categories in display order with their metadata — handy for pickers and chart legends. */
export const CATEGORY_OPTIONS = CATEGORIES.map((value) => ({ value, ...CATEGORY_META[value] }));

const tileSizes = {
  sm: "size-8 rounded-[10px] [&_svg]:size-4",
  md: "size-10 rounded-md [&_svg]:size-5",
  lg: "size-12 rounded-lg [&_svg]:size-6",
} as const;

export interface CategoryIconProps {
  category: Category;
  size?: keyof typeof tileSizes;
  /** `tile` = tinted rounded square (lists), `plain` = icon only in the category colour. */
  variant?: "tile" | "plain";
  /** Announce the category name (default) or hide when a visible label is next to it. */
  decorative?: boolean;
  className?: string;
}

export function CategoryIcon({ category, size = "md", variant = "tile", decorative, className }: CategoryIconProps) {
  const meta = CATEGORY_META[category] ?? CATEGORY_META.other;
  const Icon = meta.icon;
  const a11y = decorative ? { "aria-hidden": true } : { role: "img", "aria-label": meta.label };
  if (variant === "plain") {
    return (
      <span {...a11y} className={cn("inline-flex", meta.className.text, className)}>
        <Icon aria-hidden className="size-[1.1em]" />
      </span>
    );
  }
  return (
    <span
      {...a11y}
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        tileSizes[size],
        meta.className.softBg,
        meta.className.text,
        className,
      )}
    >
      <Icon aria-hidden />
    </span>
  );
}
