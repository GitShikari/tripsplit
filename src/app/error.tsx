"use client";

import * as React from "react";
import Link from "next/link";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function GlobalRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="pt-safe mx-auto flex h-16 w-full max-w-7xl items-center px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label="TripSplit home" className="-ml-1 rounded-md p-1">
          <Logo />
        </Link>
      </header>
      <main id="main" className="flex flex-1 items-center justify-center px-4 pb-16">
        <div role="alert" className="flex max-w-md flex-col items-center text-center animate-fade-up">
          <span className="flex size-16 items-center justify-center rounded-2xl bg-danger/10 text-danger">
            <TriangleAlert aria-hidden className="size-8" />
          </span>
          <h1 className="mt-6 text-3xl font-extrabold tracking-tight">Something went wrong</h1>
          <p className="mt-3 text-pretty text-muted-foreground">
            We hit an unexpected problem loading this page. Your trip data is safe — try again, or head back to your
            trips.
          </p>
          {error.digest ? (
            <p className="mt-3 font-mono text-xs text-muted-foreground">Reference: {error.digest}</p>
          ) : null}
          <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Button size="lg" onClick={reset}>
              <RefreshCw aria-hidden />
              Try again
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/trips">Go to your trips</Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
