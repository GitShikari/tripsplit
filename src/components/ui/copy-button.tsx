"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "./button";

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export interface CopyButtonProps extends Omit<ButtonProps, "onClick" | "value" | "children"> {
  value: string;
  /** Visible label; omit for an icon-only button (then `aria-label` defaults to "Copy"). */
  label?: string;
  /** Toast text on success. */
  successMessage?: string;
}

export const CopyButton = React.forwardRef<HTMLButtonElement, CopyButtonProps>(
  ({ value, label, successMessage = "Copied to clipboard", variant = "outline", size, ...props }, ref) => {
    const [copied, setCopied] = React.useState(false);
    const timer = React.useRef<ReturnType<typeof setTimeout>>();
    React.useEffect(() => () => clearTimeout(timer.current), []);

    const onClick = async () => {
      const ok = await copyText(value);
      if (ok) {
        setCopied(true);
        toast.success(successMessage);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 2000);
      } else {
        toast.error("Couldn't copy. Select the text and copy it manually.");
      }
    };

    const icon = copied ? <Check aria-hidden className="text-success" /> : <Copy aria-hidden />;
    return (
      <Button
        ref={ref}
        variant={variant}
        size={size ?? (label ? "md" : "icon")}
        onClick={onClick}
        aria-label={label ? undefined : (props["aria-label"] ?? "Copy")}
        {...props}
      >
        {icon}
        {label ? <span>{copied ? "Copied" : label}</span> : null}
      </Button>
    );
  },
);
CopyButton.displayName = "CopyButton";
