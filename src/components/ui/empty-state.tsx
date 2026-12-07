import * as React from "react";
import Image from "next/image";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  title: string;
  description?: React.ReactNode;
  /** Spot illustration from /public/images (square). Takes precedence over `icon`. */
  image?: { src: string; alt?: string };
  icon?: LucideIcon;
  /** Primary action (usually a <Button>). */
  action?: React.ReactNode;
  /** Secondary action shown next to the primary one. */
  secondaryAction?: React.ReactNode;
  /** Smaller variant for use inside cards and sheets. */
  compact?: boolean;
  className?: string;
}

/** Illustration/icon + one-line explanation + primary action. */
export function EmptyState({
  title,
  description,
  image,
  icon: Icon,
  action,
  secondaryAction,
  compact,
  className,
}: EmptyStateProps) {
  const imgSize = compact ? 112 : 168;
  return (
    <div
      className={cn(
        "flex flex-col items-center text-center animate-fade-up",
        compact ? "gap-3 px-4 py-8" : "gap-4 px-6 py-12 sm:py-16",
        className,
      )}
    >
      {image ? (
        <div
          className="relative overflow-hidden rounded-2xl bg-muted/60"
          style={{ width: imgSize, height: imgSize }}
        >
          <Image
            src={image.src}
            alt={image.alt ?? ""}
            width={imgSize}
            height={imgSize}
            className="size-full object-contain"
          />
        </div>
      ) : Icon ? (
        <span
          className={cn(
            "flex items-center justify-center rounded-2xl bg-primary/10 text-primary",
            compact ? "size-12 [&_svg]:size-6" : "size-16 [&_svg]:size-8",
          )}
        >
          <Icon aria-hidden />
        </span>
      ) : null}
      <div className="flex max-w-sm flex-col gap-1.5">
        <h3 className={cn("font-bold tracking-tight", compact ? "text-base" : "text-lg")}>{title}</h3>
        {description ? (
          <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action || secondaryAction ? (
        <div className="mt-1 flex flex-col items-center gap-2 sm:flex-row">
          {action}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  );
}
