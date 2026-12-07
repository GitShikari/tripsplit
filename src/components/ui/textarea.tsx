"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { useFieldControl } from "./field";
import { controlClasses } from "./input";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, rows = 3, ...props }, ref) => {
    const field = useFieldControl(props);
    return (
      <textarea
        ref={ref}
        rows={rows}
        className={cn(controlClasses, "min-h-[5.5rem] resize-y px-3.5 py-2.5 leading-relaxed", className)}
        {...props}
        {...field}
      />
    );
  },
);
Textarea.displayName = "Textarea";
