"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useMe } from "@/lib/client/hooks";
import { cn } from "@/lib/utils";
import { DemoButton } from "@/components/layout/demo-button";
import { Button } from "@/components/ui/button";

/** Primary landing CTAs; swap to "Go to your trips" for signed-in visitors. */
export function HeroActions({
  signedInHint,
  className,
  align = "start",
  tone = "default",
}: {
  signedInHint: boolean;
  className?: string;
  align?: "start" | "center";
  /** "inverted" for use on a solid brand-colour band. */
  tone?: "default" | "inverted";
}) {
  const inverted = tone === "inverted";
  const { user } = useMe();
  const signedIn = user === undefined ? signedInHint : user !== null;

  return (
    <div
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center",
        align === "center" && "sm:justify-center",
        className,
      )}
    >
      {signedIn ? (
        <Button asChild size="lg" variant={inverted ? "accent" : "primary"} className="shadow-elevated">
          <Link href="/trips">
            Go to your trips
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      ) : (
        <>
          <DemoButton size="lg" variant={inverted ? "accent" : "primary"} className="shadow-elevated" />
          <Button
            asChild
            size="lg"
            variant="outline"
            className={cn(
              inverted &&
                "border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground shadow-none hover:border-primary-foreground/50 hover:bg-primary-foreground/15",
            )}
          >
            <Link href="/signup">Create account</Link>
          </Button>
          {inverted ? null : (
            <Button asChild variant="link" className="justify-center sm:ml-1">
              <Link href="/login">Log in</Link>
            </Button>
          )}
        </>
      )}
    </div>
  );
}
