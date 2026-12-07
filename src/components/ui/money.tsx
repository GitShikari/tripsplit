import * as React from "react";
import type { Currency } from "@/lib/contracts";
import { formatMinor } from "@/lib/domain";
import { cn } from "@/lib/utils";

export interface MoneyProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Integer minor units. */
  minor: number;
  currency: Currency;
  /** Abbreviate large values ("₹1.2L"). The full value is kept in the title attribute. */
  compact?: boolean;
  /** Prefix "+" on positive values. */
  sign?: boolean;
  /**
   * Balance mode: shows the absolute amount coloured by direction plus a text
   * label — positive "gets back" (success), negative "owes" (danger), zero
   * "settled up". Never colour alone.
   */
  balance?: boolean;
  /** Balance label placement: inline after the amount, or stacked under it. */
  labelLayout?: "inline" | "stacked";
  /** Custom labels for balance mode, e.g. { positive: "you get back", negative: "you owe" }. */
  labels?: { positive?: string; negative?: string; zero?: string };
}

/** Formats money with the domain formatter and tabular figures. */
export function Money({
  minor,
  currency,
  compact,
  sign,
  balance,
  labelLayout = "inline",
  labels,
  className,
  ...props
}: MoneyProps) {
  if (!balance) {
    const text = formatMinor(minor, currency, { compact, sign });
    return (
      <span
        className={cn("whitespace-nowrap tabular-nums", className)}
        title={compact ? formatMinor(minor, currency) : undefined}
        {...props}
      >
        {text}
      </span>
    );
  }

  const tone = minor > 0 ? "positive" : minor < 0 ? "negative" : "zero";
  const label =
    tone === "positive"
      ? (labels?.positive ?? "gets back")
      : tone === "negative"
        ? (labels?.negative ?? "owes")
        : (labels?.zero ?? "settled up");
  const color = tone === "positive" ? "text-success" : tone === "negative" ? "text-danger" : "text-muted-foreground";

  return (
    <span
      className={cn(
        "inline-flex whitespace-nowrap",
        labelLayout === "stacked" ? "flex-col items-end gap-0.5" : "items-baseline gap-1.5",
        className,
      )}
      {...props}
    >
      {labelLayout === "inline" && tone !== "zero" ? (
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
      ) : null}
      <span
        className={cn("font-semibold tabular-nums", color)}
        title={compact ? formatMinor(Math.abs(minor), currency) : undefined}
      >
        {tone === "zero" ? formatMinor(0, currency, { compact }) : formatMinor(Math.abs(minor), currency, { compact })}
      </span>
      {labelLayout === "stacked" || tone === "zero" ? (
        <span className={cn("text-xs font-medium", tone === "zero" ? "text-muted-foreground" : color)}>
          {label}
        </span>
      ) : null}
    </span>
  );
}
