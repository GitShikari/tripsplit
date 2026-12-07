import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Avatar } from "@/components/ui/avatar";
import { Money } from "@/components/ui/money";
import { TravelModeChip } from "@/components/ui/travel-mode-icon";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <BrandPanel />
      <div className="relative flex min-h-dvh flex-col">
        <header className="pt-safe flex h-16 items-center justify-between px-4 sm:px-6 lg:justify-end">
          <Link href="/" aria-label="TripSplit home" className="-ml-1 rounded-md p-1 lg:hidden">
            <Logo />
          </Link>
          <ThemeToggle />
        </header>
        <main id="main" className="flex flex-1 items-start justify-center px-4 pb-12 pt-4 sm:items-center sm:px-6">
          <div className="w-full max-w-sm animate-fade-up">{children}</div>
        </main>
      </div>
    </div>
  );
}

const PEOPLE = [
  { name: "Aman", color: "#0f766e" },
  { name: "Riya", color: "#e8702a" },
  { name: "Karan", color: "#2563eb" },
];

/** Desktop-only side panel with a glimpse of the product. */
function BrandPanel() {
  return (
    <aside className="relative hidden overflow-hidden bg-primary text-primary-foreground lg:flex lg:flex-col">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_90%_10%,hsl(var(--accent)/0.22),transparent_70%),radial-gradient(50%_50%_at_0%_100%,hsl(var(--primary-foreground)/0.10),transparent_70%)]"
      />
      <div className="relative flex flex-1 flex-col justify-between p-10 xl:p-14">
        <Link
          href="/"
          aria-label="TripSplit home"
          className="w-fit rounded-md"
        >
          <Logo inverted />
        </Link>

        <div className="max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">
            Plan together.
            <br />
            Split fairly.
            <br />
            Settle in fewer payments.
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-primary-foreground/80">
            One live plan for the route and the money — fair to whoever joined late or left early.
          </p>

          <div aria-hidden className="mt-10 flex flex-col gap-3">
            <div className="flex items-center gap-3 rounded-xl bg-card p-3.5 text-card-foreground shadow-float">
              <TravelModeChip mode="train" />
              <span className="text-sm font-semibold">Jaipur → Ajmer</span>
              <span className="ml-auto text-xs text-muted-foreground">2 h 10 m</span>
            </div>
            <div className="ml-8 flex items-center gap-3 rounded-xl bg-card p-3.5 text-card-foreground shadow-float">
              <span className="flex -space-x-2">
                {PEOPLE.map((p) => (
                  <Avatar key={p.name} name={p.name} color={p.color} size="sm" decorative className="ring-2 ring-card" />
                ))}
              </span>
              <span className="text-sm font-semibold">Haveli, 2 nights</span>
              <Money minor={1_200_000} currency="INR" className="ml-auto text-sm font-bold" />
            </div>
            <div className="flex items-center gap-3 rounded-xl bg-card p-3.5 text-card-foreground shadow-float">
              <span className="text-sm">
                <span className="font-semibold">Karan</span> <span className="text-muted-foreground">pays</span>{" "}
                <span className="font-semibold">Aman</span>
              </span>
              <ArrowRight className="size-4 text-primary" />
              <Money minor={290_000} currency="INR" className="ml-auto text-sm font-bold text-primary" />
            </div>
          </div>
        </div>

        <p className="text-sm text-primary-foreground/70">Exact to the paisa. Every split adds up.</p>
      </div>
    </aside>
  );
}
