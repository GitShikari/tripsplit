import Image from "next/image";
import { cookies } from "next/headers";
import {
  FileDown,
  History,
  MapPinned,
  Moon,
  QrCode,
  Radio,
  Route,
  Scale,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Money } from "@/components/ui/money";
import { HeroActions } from "./_components/hero-actions";
import {
  ExpensesVignette,
  FairnessVignette,
  PEOPLE,
  RouteVignette,
  SettlementVignette,
} from "./_components/vignettes";

export default function LandingPage() {
  const signedInHint = cookies().has("ts_session");
  return (
    <>
      <Hero signedInHint={signedInHint} />
      <ProofStrip />
      <div id="features" className="scroll-mt-20">
        <Pillar
          eyebrow="Plan the route"
          icon={Route}
          title="One route, planned together"
          body="Add Delhi to Udaipur and every stop in between. Pick how you travel each leg — car, train, bus, flight, bike, ferry or on foot — and insert a stop anywhere. When someone changes the plan, everyone sees it within seconds."
          points={["Drag to reorder, or use the move buttons", "Arrival, departure, stay length and notes per stop", "Map with distance and time estimates for every leg"]}
          visual={<RouteVignette />}
        />
        <Pillar
          id="fairness"
          eyebrow="Join or leave any time"
          icon={UserPlus}
          title="Fair to whoever wasn't there"
          body="People join late and leave early. TripSplit remembers each person's active days, so a hotel booked before Neha arrived never lands on her share — and nobody has to do that maths by hand."
          points={["Each member has a join day and an optional leave day", "New expenses default to the people present that day", "Admins can override, and the override is visible to all"]}
          visual={<FairnessVignette />}
          reverse
        />
        <Pillar
          eyebrow="Track as you go"
          icon={Wallet}
          title="Log an expense in seconds"
          body="Amount, who paid, who it's for — done. Split equally, by exact amounts, percentages or shares. Fixed costs like bookings and tickets can be added before the trip starts."
          points={["Every split adds up to the paisa", "Six categories with a live breakdown", "Running balances for everyone, always up to date"]}
          visual={<ExpensesVignette />}
        />
        <Pillar
          id="settle"
          eyebrow="Settle up"
          icon={Scale}
          title="The fewest payments, guaranteed"
          body="Instead of everyone paying everyone back, TripSplit works out the smallest set of transfers that clears every balance. Circular debts cancel out. Pay by UPI, scan a QR, then mark it paid."
          points={["Provably minimal plan for groups up to 12", "UPI deep links and QR codes", "Record payments so balances update for everyone"]}
          visual={<SettlementVignette />}
          reverse
        />
      </div>
      <LateJoinerExplainer />
      <FeatureGrid />
      <FinalCta signedInHint={signedInHint} />
    </>
  );
}

// ───────────────────────── hero ─────────────────────────

function Hero({ signedInHint }: { signedInHint: boolean }) {
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden className="bg-brand-wash pointer-events-none absolute inset-0" />
      <div
        aria-hidden
        className="bg-dot-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(70%_60%_at_50%_30%,black,transparent)]"
      />
      <div className="relative mx-auto grid w-full max-w-7xl items-center gap-10 px-4 pb-12 pt-10 sm:px-6 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:gap-8 lg:px-8 lg:pb-20 lg:pt-20">
        <div className="flex flex-col items-start gap-6">
          <Badge variant="outline" className="h-8 gap-2 bg-card/70 px-3 text-xs shadow-soft animate-fade-up">
            <span className="relative flex size-2">
              <span className="absolute inset-0 animate-live-ping rounded-full bg-success" />
              <span className="relative size-2 rounded-full bg-success" />
            </span>
            Live group planning, exact to the paisa
          </Badge>
          <h1
            className="text-[2.5rem] font-extrabold leading-[1.05] tracking-tight animate-fade-up sm:text-5xl lg:text-6xl"
            style={{ animationDelay: "60ms" }}
          >
            Plan the route together.{" "}
            <span className="relative whitespace-nowrap text-primary">
              Split costs fairly.
              <svg
                aria-hidden
                viewBox="0 0 300 12"
                preserveAspectRatio="none"
                className="absolute -bottom-1.5 left-0 h-2.5 w-full text-accent"
              >
                <path d="M2 9c60-6 140-8 296-4" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
              </svg>
            </span>
          </h1>
          <p
            className="max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground animate-fade-up"
            style={{ animationDelay: "120ms" }}
          >
            TripSplit keeps your group&apos;s stops, travel modes and shared expenses in one live plan — then settles
            everyone up in the fewest possible payments, even if people joined late or left early.
          </p>
          <div className="w-full animate-fade-up sm:w-auto" style={{ animationDelay: "180ms" }}>
            <HeroActions signedInHint={signedInHint} />
            <p className="mt-3 text-sm text-muted-foreground">
              The demo opens a private sample trip — no sign-up, nothing to set up.
            </p>
          </div>
        </div>

        <div className="relative animate-fade-up" style={{ animationDelay: "120ms" }}>
          <div
            aria-hidden
            className="absolute inset-x-6 bottom-4 top-10 -z-10 rounded-[2.5rem] bg-gradient-to-br from-primary/15 via-accent/10 to-transparent blur-2xl"
          />
          {/* The artwork has generous transparent margins; crop to its content band. */}
          <div className="relative aspect-[16/9] w-full">
            <Image
              src="/images/hero.png"
              alt="Four friends on a road trip in an open jeep, following a winding route with map pins towards a Rajasthani palace"
              fill
              priority
              sizes="(min-width: 1024px) 600px, 100vw"
              className="object-cover object-[50%_70%]"
            />
          </div>
          {/* Floating UI chips: decorative echoes of the real app. */}
          <div
            aria-hidden
            className="absolute -bottom-2 left-0 hidden w-60 animate-float rounded-xl border bg-card/95 p-3 shadow-float backdrop-blur sm:block lg:-left-6"
          >
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Settle up</p>
            <div className="flex items-center gap-2.5">
              <Avatar name={PEOPLE.karan.name} color={PEOPLE.karan.color} size="sm" decorative />
              <p className="min-w-0 flex-1 text-sm">
                <span className="font-semibold">Karan</span> <span className="text-muted-foreground">pays</span>{" "}
                <span className="font-semibold">Aman</span>
              </p>
              <Money minor={290_000} currency="INR" compact className="text-sm font-bold text-primary" />
            </div>
          </div>
          <div
            aria-hidden
            className="absolute right-0 top-2 hidden animate-float items-center gap-2.5 rounded-xl border bg-card/95 p-2.5 pr-3.5 shadow-float backdrop-blur [animation-delay:1.5s] sm:flex lg:-right-2"
          >
            <CategoryIcon category="food" size="sm" decorative />
            <div className="text-sm leading-tight">
              <p className="font-semibold">Dinner in Jaipur</p>
              <p className="text-xs text-muted-foreground">Riya added · split 4 ways</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ProofStrip() {
  const items = [
    { k: "Every split", v: "adds up exactly" },
    { k: "Late joiners", v: "never pay for days they missed" },
    { k: "Settlement", v: "in the fewest transfers" },
    { k: "Changes", v: "sync to everyone in ~3 s" },
  ];
  return (
    <section aria-label="Highlights" className="border-y bg-card/60">
      <dl className="mx-auto grid w-full max-w-7xl grid-cols-2 gap-x-6 gap-y-5 px-4 py-6 sm:px-6 lg:grid-cols-4 lg:px-8">
        {items.map((i) => (
          <div key={i.k} className="flex flex-col gap-0.5">
            <dt className="text-sm font-bold">{i.k}</dt>
            <dd className="text-sm text-muted-foreground">{i.v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ───────────────────────── pillars ─────────────────────────

function Pillar({
  id,
  eyebrow,
  icon: Icon,
  title,
  body,
  points,
  visual,
  reverse,
}: {
  id?: string;
  eyebrow: string;
  icon: LucideIcon;
  title: string;
  body: string;
  points: string[];
  visual: React.ReactNode;
  reverse?: boolean;
}) {
  return (
    <section id={id} className="scroll-mt-20">
      <div
        className={cn(
          "mx-auto grid w-full max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-2 lg:gap-16 lg:px-8",
        )}
      >
        <div className={cn("flex flex-col gap-5", reverse && "lg:order-2")}>
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            <Icon aria-hidden className="size-4" />
            {eyebrow}
          </span>
          <h2 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{title}</h2>
          <p className="max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">{body}</p>
          <ul className="flex flex-col gap-2.5">
            {points.map((p) => (
              <li key={p} className="flex items-start gap-3 text-sm sm:text-base">
                <span className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
                  <ShieldCheck aria-hidden className="size-3.5" />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <div className={cn("relative mx-auto w-full max-w-lg", reverse && "lg:order-1")}>
          <div
            aria-hidden
            className={cn(
              "absolute -inset-4 -z-10 rounded-[2rem] opacity-70 blur-2xl sm:-inset-8",
              reverse ? "bg-accent/10" : "bg-primary/10",
            )}
          />
          {visual}
        </div>
      </div>
    </section>
  );
}

// ───────────────────────── late-joiner explainer ─────────────────────────

function LateJoinerExplainer() {
  const steps = [
    {
      n: "1",
      title: "Everyone gets an active window",
      body: "From the day they join to the day they leave. The trip creator is counted from day one.",
    },
    {
      n: "2",
      title: "Expenses default to who was there",
      body: "A new expense on 4 Jan is split among the people active on 4 Jan. Others show greyed out, with the reason.",
    },
    {
      n: "3",
      title: "Admins can include anyone — visibly",
      body: "Paid for Neha's ticket before she arrived? An admin can include her, and the expense is badged as an override.",
    },
  ];
  return (
    <section aria-labelledby="rule-title" className="relative border-y bg-muted/40">
      <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-bold uppercase tracking-wider text-primary">How the late-joiner rule works</p>
          <h2 id="rule-title" className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
            You only pay for the days you were there
          </h2>
          <p className="mt-4 text-pretty text-muted-foreground sm:text-lg">
            Simple enough to explain at the dinner table, enforced on the server so nobody can fudge it.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <ol className="flex flex-col gap-4">
            {steps.map((s) => (
              <li key={s.n} className="flex gap-4 rounded-xl border bg-card p-5 shadow-card">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-extrabold text-primary-foreground">
                  {s.n}
                </span>
                <div>
                  <h3 className="font-bold">{s.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>

          <figure className="rounded-2xl border bg-card p-5 shadow-elevated sm:p-6">
            <figcaption className="mb-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Worked example</p>
              <p className="font-bold">Neha joins on day 4</p>
            </figcaption>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[18rem] text-sm">
                <caption className="sr-only">How two expenses are split between four people</caption>
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th scope="col" className="pb-2 font-semibold">
                      Person
                    </th>
                    <th scope="col" className="pb-2 text-right font-semibold">
                      Hotel · day 1
                      <span className="block font-normal">₹12,000</span>
                    </th>
                    <th scope="col" className="pb-2 text-right font-semibold">
                      Dinner · day 4
                      <span className="block font-normal">₹2,400</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(["aman", "riya", "karan", "neha"] as const).map((who) => (
                    <tr key={who}>
                      <th scope="row" className="py-2.5 text-left font-semibold">
                        <span className="flex items-center gap-2">
                          <Avatar name={PEOPLE[who].name} color={PEOPLE[who].color} size="xs" decorative />
                          {PEOPLE[who].name}
                        </span>
                      </th>
                      <td className="py-2.5 text-right">
                        {who === "neha" ? (
                          <span className="text-xs font-medium text-muted-foreground">not yet joined</span>
                        ) : (
                          <Money minor={400_000} currency="INR" className="font-semibold" />
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        <Money minor={60_000} currency="INR" className="font-semibold" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 rounded-lg bg-primary/5 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
              Uneven amounts? The leftover paisa go to specific people in a fixed order, so every split always adds
              up to the exact total.
            </p>
          </figure>
        </div>
      </div>
    </section>
  );
}

// ───────────────────────── extras ─────────────────────────

function FeatureGrid() {
  const features: { icon: LucideIcon; title: string; body: string }[] = [
    { icon: Radio, title: "Live sync", body: "Edits from anyone in the group appear on your screen in about three seconds." },
    { icon: MapPinned, title: "Map and place search", body: "See the whole route on a map with distance and travel-time estimates per leg." },
    { icon: Sparkles, title: "Stop ideas", body: "Get suggestions for places to visit, local food and tips at every stop." },
    { icon: QrCode, title: "UPI and QR", body: "Open a UPI payment in one tap, or show a QR code at the table." },
    { icon: FileDown, title: "Export and print", body: "Download a CSV or print a clean end-of-trip report as a PDF." },
    { icon: History, title: "Activity log", body: "See who added, edited or settled what — and when." },
    { icon: Moon, title: "Dark mode", body: "Easy on the eyes on night buses. Follows your system by default." },
    { icon: ShieldCheck, title: "Safe edits", body: "Two people editing at once never overwrite each other's changes." },
  ];
  return (
    <section aria-labelledby="extras-title" className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-sm font-bold uppercase tracking-wider text-primary">And the details</p>
        <h2 id="extras-title" className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
          Everything a group trip actually needs
        </h2>
      </div>
      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {features.map(({ icon: Icon, title, body }) => (
          <li
            key={title}
            className="group rounded-xl border bg-card p-5 shadow-soft transition-shadow duration-200 hover:shadow-card"
          >
            <span className="flex size-10 items-center justify-center rounded-md bg-secondary text-secondary-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
              <Icon aria-hidden className="size-5" />
            </span>
            <h3 className="mt-4 font-bold">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FinalCta({ signedInHint }: { signedInHint: boolean }) {
  return (
    <section className="px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8">
      <div className="relative mx-auto w-full max-w-5xl overflow-hidden rounded-2xl bg-primary px-6 py-12 text-center text-primary-foreground shadow-float sm:px-12 sm:py-16">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_80%_at_85%_0%,hsl(var(--accent)/0.35),transparent_70%),radial-gradient(40%_60%_at_0%_100%,hsl(var(--primary-foreground)/0.12),transparent_70%)]"
        />
        <div className="relative">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Your next trip, minus the awkward maths</h2>
          <p className="mx-auto mt-4 max-w-xl text-pretty text-primary-foreground/85 sm:text-lg">
            Open the sample Rajasthan trip, switch between the four travellers and see how every rupee is accounted for.
          </p>
          <div className="mt-8 flex justify-center">
            <HeroActions signedInHint={signedInHint} align="center" tone="inverted" className="w-full sm:w-auto" />
          </div>
        </div>
      </div>
    </section>
  );
}
