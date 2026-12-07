"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useMe } from "@/lib/client/hooks";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "./theme-toggle";

const NAV = [
  { href: "/#features", label: "Features" },
  { href: "/#fairness", label: "Fair splits" },
  { href: "/#settle", label: "Settling up" },
];

/**
 * Public top bar (landing, 404). `signedInHint` comes from a server-side cookie check
 * so signed-in visitors don't see the logged-out CTAs flash before /me answers.
 */
export function SiteHeader({ signedInHint = false }: { signedInHint?: boolean }) {
  const { user } = useMe();
  const signedIn = user === undefined ? signedInHint : user !== null;

  return (
    <header className="pt-safe sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-lg supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label="TripSplit home" className="-ml-1 rounded-md p-1">
          <Logo />
        </Link>
        <nav aria-label="Sections" className="ml-6 hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {n.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          {signedIn ? (
            <Button asChild size="sm" className="h-10">
              <Link href="/trips">
                Your trips
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="h-10">
                <Link href="/login">Log in</Link>
              </Button>
              <Button asChild size="sm" className="hidden h-10 sm:inline-flex">
                <Link href="/signup">Create account</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
