"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { useFieldControl } from "./field";

/** Shared look for text-like controls (Input, Textarea, SelectTrigger). */
export const controlClasses = cn(
  "w-full rounded-md border border-input/70 bg-card text-base text-foreground shadow-soft sm:text-sm",
  "placeholder:text-muted-foreground/80",
  "transition-[border-color,box-shadow] duration-150",
  "hover:border-input",
  "focus-visible:border-ring focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/15 focus-visible:ring-offset-0",
  "disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70",
  "aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:ring-danger/15",
);

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Adornment inside the left edge (icon, currency symbol). Decorative unless you label it. */
  leading?: React.ReactNode;
  /** Adornment inside the right edge (icon button, unit). */
  trailing?: React.ReactNode;
  /** Classes for the wrapper when an adornment is present. */
  wrapperClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", leading, trailing, wrapperClassName, ...props }, ref) => {
    const field = useFieldControl(props);
    const input = (
      <input
        ref={ref}
        type={type}
        className={cn(
          controlClasses,
          "h-11 px-3.5",
          leading ? "pl-10" : null,
          trailing ? "pr-11" : null,
          type === "number" || props.inputMode === "decimal" ? "tabular-nums" : null,
          className,
        )}
        {...props}
        {...field}
      />
    );
    if (!leading && !trailing) return input;
    return (
      <div className={cn("relative", wrapperClassName)}>
        {leading ? (
          <span className="pointer-events-none absolute inset-y-0 left-0 flex w-10 items-center justify-center text-muted-foreground [&_svg]:size-4">
            {leading}
          </span>
        ) : null}
        {input}
        {trailing ? (
          <span className="absolute inset-y-0 right-0 flex items-center pr-1 text-muted-foreground [&_svg]:size-4">
            {trailing}
          </span>
        ) : null}
      </div>
    );
  },
);
Input.displayName = "Input";
