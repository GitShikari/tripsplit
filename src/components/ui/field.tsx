"use client";

import * as React from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { Label } from "./label";

interface FieldContextValue {
  id: string;
  hintId: string;
  errorId: string;
  hasHint: boolean;
  invalid: boolean;
  required: boolean;
}

const FieldContext = React.createContext<FieldContextValue | null>(null);

/**
 * Inside a <Field>, returns the id / aria-* props the control should carry.
 * Input, Textarea, SelectTrigger, PasswordInput and Checkbox call this automatically;
 * custom controls can spread it themselves.
 */
export function useFieldControl(props: {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: React.AriaAttributes["aria-invalid"];
  required?: boolean;
} = {}) {
  const ctx = React.useContext(FieldContext);
  if (!ctx) return {};
  const describedBy = [props["aria-describedby"], ctx.hasHint ? ctx.hintId : null, ctx.invalid ? ctx.errorId : null]
    .filter(Boolean)
    .join(" ");
  return {
    id: props.id ?? ctx.id,
    "aria-describedby": describedBy || undefined,
    "aria-invalid": props["aria-invalid"] ?? (ctx.invalid || undefined),
    "aria-required": props.required ?? (ctx.required || undefined),
  };
}

export interface FieldProps {
  label: React.ReactNode;
  children: React.ReactNode;
  hint?: React.ReactNode;
  /** Error message; when set the control is marked aria-invalid and described by it. */
  error?: string | null;
  required?: boolean;
  /** Explicit id for the control; generated otherwise. */
  id?: string;
  /** Right-aligned element on the label row (e.g. "Forgot password?" link or a char counter). */
  labelAside?: React.ReactNode;
  /** Visually hide the label (it's still announced). Use sparingly — labels should be visible. */
  hideLabel?: boolean;
  className?: string;
}

/** Label + control + hint + error, wired together with ids and aria attributes. */
export function Field({
  label,
  children,
  hint,
  error,
  required = false,
  id,
  labelAside,
  hideLabel,
  className,
}: FieldProps) {
  const autoId = React.useId();
  const controlId = id ?? `field-${autoId}`;
  const value: FieldContextValue = {
    id: controlId,
    hintId: `${controlId}-hint`,
    errorId: `${controlId}-error`,
    hasHint: Boolean(hint),
    invalid: Boolean(error),
    required,
  };
  return (
    <FieldContext.Provider value={value}>
      <div className={cn("flex flex-col gap-1.5", className)}>
        <div className={cn("flex items-baseline justify-between gap-3", hideLabel && "sr-only")}>
          <Label htmlFor={controlId}>
            {label}
            {required ? (
              <span aria-hidden className="ml-0.5 text-danger">
                *
              </span>
            ) : null}
          </Label>
          {labelAside}
        </div>
        {children}
        {hint && !error ? (
          <p id={value.hintId} className="text-xs leading-relaxed text-muted-foreground">
            {hint}
          </p>
        ) : null}
        {hint && error ? (
          <span id={value.hintId} className="sr-only">
            {hint}
          </span>
        ) : null}
        {error ? (
          <p
            id={value.errorId}
            role="alert"
            className="flex items-start gap-1.5 text-xs font-medium leading-relaxed text-danger animate-in fade-in-0 slide-in-from-top-1"
          >
            <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
            {error}
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}
