import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-muted text-muted-foreground",
  primary: "bg-primary/10 text-primary",
  accent: "bg-accent/15 text-accent",
  success: "bg-success/10 text-success",
  danger: "bg-danger/10 text-danger",
  info: "bg-info/10 text-info",
} as const;

export interface StatCardProps {
  label: string;
  /** Usually a <Money> or a number. */
  value: React.ReactNode;
  /** Small supporting line under the value ("across 24 expenses"). */
  hint?: React.ReactNode;
  icon?: LucideIcon;
  tone?: keyof typeof tones;
  className?: string;
}

/** Compact KPI tile: label, big value, optional hint and icon. */
export function StatCard({ label, value, hint, icon: Icon, tone = "neutral", className }: StatCardProps) {
  return (
    <div className={cn("flex flex-col gap-3 rounded-lg border bg-card p-4 shadow-card sm:p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        {Icon ? (
          <span className={cn("flex size-8 items-center justify-center rounded-[10px] [&_svg]:size-4", tones[tone])}>
            <Icon aria-hidden />
          </span>
        ) : null}
      </div>
      <div className="text-2xl font-extrabold leading-none tracking-tight tabular-nums">{value}</div>
      {hint ? <div className="text-xs leading-relaxed text-muted-foreground">{hint}</div> : null}
    </div>
  );
}
