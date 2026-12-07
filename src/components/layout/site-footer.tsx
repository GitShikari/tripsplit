import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function SiteFooter() {
  return (
    <footer className="pb-safe border-t bg-card/50">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr] lg:px-8">
        <div className="flex max-w-sm flex-col gap-3">
          <Logo />
          <p className="text-sm leading-relaxed text-muted-foreground">
            Plan the route together, track every shared cost, and settle up in the fewest payments. Fair to
            whoever joined late or left early.
          </p>
        </div>
        <nav aria-label="Product" className="flex flex-col gap-2.5 text-sm">
          <span className="font-semibold">Product</span>
          <a href="/#features" className="text-muted-foreground hover:text-foreground">
            Features
          </a>
          <a href="/#fairness" className="text-muted-foreground hover:text-foreground">
            The late-joiner rule
          </a>
          <a href="/#settle" className="text-muted-foreground hover:text-foreground">
            Minimal settlement
          </a>
        </nav>
        <nav aria-label="Account" className="flex flex-col gap-2.5 text-sm">
          <span className="font-semibold">Account</span>
          <Link href="/signup" className="text-muted-foreground hover:text-foreground">
            Create account
          </Link>
          <Link href="/login" className="text-muted-foreground hover:text-foreground">
            Log in
          </Link>
          <Link href="/trips" className="text-muted-foreground hover:text-foreground">
            Your trips
          </Link>
        </nav>
      </div>
      <div className="border-t">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>© 2026 TripSplit. Built for GDG IIT Patna × Hack2Skill.</span>
          <span>Amounts are exact to the paisa — every split adds up.</span>
        </div>
      </div>
    </footer>
  );
}
