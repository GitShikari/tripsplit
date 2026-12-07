"use client";

import * as React from "react";
import { CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import { errorMessage } from "@/lib/client/errors";
import { ApiClientError } from "@/lib/client/http";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export interface ErrorStateProps {
  /** The thrown value; its message is shown unless `message` is given. */
  error?: unknown;
  title?: string;
  message?: string;
  /** Shows a "Try again" button. May return a promise (button shows pending). */
  onRetry?: () => unknown;
  compact?: boolean;
  className?: string;
}

/** Message + retry, for a data view that failed to load. */
export function ErrorState({ error, title, message, onRetry, compact, className }: ErrorStateProps) {
  const [retrying, setRetrying] = React.useState(false);
  const offline = error instanceof ApiClientError && error.isNetwork;
  const Icon = offline ? CloudOff : TriangleAlert;

  const retry = async () => {
    if (!onRetry) return;
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center text-center",
        compact ? "gap-3 px-4 py-6" : "gap-4 px-6 py-12",
        className,
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center rounded-2xl bg-danger/10 text-danger",
          compact ? "size-11 [&_svg]:size-5" : "size-14 [&_svg]:size-7",
        )}
      >
        <Icon aria-hidden />
      </span>
      <div className="flex max-w-sm flex-col gap-1.5">
        <h3 className={cn("font-bold tracking-tight", compact ? "text-base" : "text-lg")}>
          {title ?? (offline ? "You're offline" : "Couldn't load this")}
        </h3>
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
          {message ?? errorMessage(error)}
        </p>
      </div>
      {onRetry ? (
        <Button variant="outline" size={compact ? "sm" : "md"} onClick={retry} loading={retrying}>
          {retrying ? null : <RefreshCw aria-hidden />}
          Try again
        </Button>
      ) : null}
    </div>
  );
}
