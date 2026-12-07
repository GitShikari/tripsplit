/**
 * Landing-page "product vignettes": small, static slices of the real UI built
 * from the design-system primitives, using the Rajasthan sample trip.
 */
import { ArrowRight, CalendarDays, Plus, Users } from "lucide-react";
import type { Category, TravelMode } from "@/lib/contracts";
import { cn } from "@/lib/utils";
import { Avatar, AvatarStack } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { CATEGORY_META, CategoryIcon } from "@/components/ui/category-icon";
import { Money } from "@/components/ui/money";
import { TravelModeChip } from "@/components/ui/travel-mode-icon";

// Sample member data (stands in for each member's stored avatarColor).
export const PEOPLE = {
  aman: { name: "Aman", color: "#0f766e" },
  riya: { name: "Riya", color: "#e8702a" },
  karan: { name: "Karan", color: "#2563eb" },
  neha: { name: "Neha", color: "#c0397a" },
} as const;
type PersonKey = keyof typeof PEOPLE;

function VignetteFrame({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "relative w-full rounded-2xl border bg-card p-4 shadow-elevated sm:p-5",
        "before:pointer-events-none before:absolute before:inset-0 before:rounded-[inherit] before:ring-1 before:ring-inset before:ring-foreground/[0.03]",
        className,
      )}
    >
      {children}
    </div>
  );
}

// ───────────────────────── route ─────────────────────────

const ROUTE: { name: string; detail: string; mode?: TravelMode; leg?: string }[] = [
  { name: "Delhi", detail: "Start · Fri 3 Jan, 6:00", mode: "car", leg: "268 km · ~4 h 40 m" },
  { name: "Jaipur", detail: "2 nights · Amber Fort, Hawa Mahal", mode: "train", leg: "135 km · ~2 h 10 m" },
  { name: "Ajmer", detail: "Half day", mode: "bus", leg: "15 km · ~40 m" },
  { name: "Pushkar", detail: "1 night · camel safari", mode: "car", leg: "280 km · ~5 h" },
  { name: "Udaipur", detail: "End · Wed 8 Jan" },
];

export function RouteVignette() {
  return (
    <VignetteFrame>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Route</p>
          <p className="font-bold">Rajasthan loop</p>
        </div>
        <Badge variant="primary">
          <CalendarDays aria-hidden />5 stops · 6 days
        </Badge>
      </div>
      <ol className="relative">
        {ROUTE.map((stop, i) => {
          const last = i === ROUTE.length - 1;
          return (
            <li key={stop.name} className="relative pl-9">
              {!last ? (
                <span aria-hidden className="absolute bottom-0 left-[11px] top-6 w-0.5 rounded-full bg-border" />
              ) : null}
              <span
                aria-hidden
                className={cn(
                  "absolute left-0 top-0.5 flex size-6 items-center justify-center rounded-full border-2 bg-card text-[10px] font-bold",
                  i === 0 || last ? "border-primary bg-primary text-primary-foreground" : "border-primary/60 text-primary",
                )}
              >
                {i + 1}
              </span>
              <div className="pb-1">
                <p className="text-sm font-semibold leading-6">{stop.name}</p>
                <p className="text-xs text-muted-foreground">{stop.detail}</p>
              </div>
              {stop.mode ? (
                <div className="flex flex-wrap items-center gap-2 py-3">
                  <TravelModeChip mode={stop.mode} />
                  <span className="text-xs tabular-nums text-muted-foreground">{stop.leg}</span>
                  {i === 1 ? (
                    <span className="ml-auto inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-primary/50 px-2.5 text-xs font-semibold text-primary">
                      <Plus aria-hidden className="size-3.5" />
                      Add stop here
                    </span>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </VignetteFrame>
  );
}

// ───────────────────────── fairness timeline ─────────────────────────

const DAYS = ["3", "4", "5", "6", "7", "8"];
const WINDOWS: { who: PersonKey; from: number; to: number; note?: string }[] = [
  { who: "aman", from: 0, to: 5 },
  { who: "riya", from: 0, to: 5 },
  { who: "karan", from: 0, to: 4, note: "until 7 Jan" },
  { who: "neha", from: 3, to: 5, note: "from 6 Jan" },
];

export function FairnessVignette() {
  return (
    <VignetteFrame>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Who was there</p>
          <p className="font-bold">Active windows, January</p>
        </div>
        <Badge variant="neutral">
          <Users aria-hidden />4 members
        </Badge>
      </div>
      <div className="grid grid-cols-[4.5rem_1fr] items-center gap-x-3 gap-y-2.5">
        <span />
        <div className="grid grid-cols-6 text-center text-[11px] font-semibold tabular-nums text-muted-foreground">
          {DAYS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        {WINDOWS.map((w) => (
          <div key={w.who} className="contents">
            <span className="flex items-center gap-2 text-sm font-medium">
              <Avatar name={PEOPLE[w.who].name} color={PEOPLE[w.who].color} size="xs" decorative />
              {PEOPLE[w.who].name}
            </span>
            <div className="relative grid h-7 grid-cols-6 rounded-full bg-muted">
              <span
                className="flex items-center justify-end rounded-full bg-primary/85 px-2 text-[10px] font-semibold text-primary-foreground"
                style={{ gridColumn: `${w.from + 1} / ${w.to + 2}` }}
              >
                {w.note ?? ""}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
        <ExpenseChip
          category="stay"
          title="Haveli in Jaipur"
          when="3 Jan"
          minor={1_200_000}
          people={["aman", "riya", "karan"]}
          note="Neha not included — joined 6 Jan"
        />
        <ExpenseChip
          category="food"
          title="Dinner in Pushkar"
          when="6 Jan"
          minor={240_000}
          people={["aman", "riya", "karan", "neha"]}
          note="Split 4 ways · ₹600 each"
        />
      </div>
    </VignetteFrame>
  );
}

function ExpenseChip({
  category,
  title,
  when,
  minor,
  people,
  note,
}: {
  category: Category;
  title: string;
  when: string;
  minor: number;
  people: PersonKey[];
  note: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-background/60 p-3">
      <div className="flex items-center gap-2.5">
        <CategoryIcon category={category} size="sm" decorative />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{title}</p>
          <p className="text-xs text-muted-foreground">{when}</p>
        </div>
        <Money minor={minor} currency="INR" compact className="text-sm font-bold" />
      </div>
      <div className="flex items-center justify-between gap-2">
        <AvatarStack size="xs" people={people.map((p) => PEOPLE[p])} />
        <span className="text-right text-[11px] font-medium text-muted-foreground">{note}</span>
      </div>
    </div>
  );
}

// ───────────────────────── expenses ─────────────────────────

const EXPENSES: {
  title: string;
  category: Category;
  minor: number;
  paidBy: PersonKey;
  split: PersonKey[];
  date: string;
  fixed?: boolean;
}[] = [
  { title: "Haveli, 2 nights", category: "stay", minor: 1_200_000, paidBy: "aman", split: ["aman", "riya", "karan"], date: "3 Jan", fixed: true },
  { title: "Shatabdi to Ajmer", category: "transport", minor: 186_000, paidBy: "karan", split: ["aman", "riya", "karan"], date: "5 Jan" },
  { title: "Dal baati churma", category: "food", minor: 240_000, paidBy: "riya", split: ["aman", "riya", "karan", "neha"], date: "6 Jan" },
  { title: "Camel safari", category: "activities", minor: 320_000, paidBy: "neha", split: ["riya", "neha"], date: "6 Jan" },
];

const BREAKDOWN: { category: Category; minor: number }[] = [
  { category: "stay", minor: 1_200_000 },
  { category: "activities", minor: 320_000 },
  { category: "food", minor: 240_000 },
  { category: "transport", minor: 186_000 },
];

export function ExpensesVignette() {
  const total = BREAKDOWN.reduce((s, b) => s + b.minor, 0);
  return (
    <VignetteFrame>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Trip total</p>
          <Money minor={total} currency="INR" className="text-2xl font-extrabold tracking-tight" />
        </div>
        <Badge variant="success">Live balances</Badge>
      </div>
      <div className="mb-4 flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label="Spending by category: mostly stay, then activities, food and transport">
        {BREAKDOWN.map((b) => (
          <span
            key={b.category}
            className={cn("h-full first:rounded-l-full last:rounded-r-full", CATEGORY_META[b.category].className.solidBg)}
            style={{ width: `${(b.minor / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="-mx-1 divide-y">
        {EXPENSES.map((e) => (
          <li key={e.title} className="flex items-center gap-3 px-1 py-2.5">
            <CategoryIcon category={e.category} size="md" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                {e.title}
                {e.fixed ? (
                  <Badge variant="info" size="sm">
                    Fixed
                  </Badge>
                ) : null}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {PEOPLE[e.paidBy].name} paid · {e.date} · {e.split.length === 4 ? "everyone" : `${e.split.length} people`}
              </p>
            </div>
            <Money minor={e.minor} currency="INR" compact className="text-sm font-bold" />
          </li>
        ))}
      </ul>
    </VignetteFrame>
  );
}

// ───────────────────────── settlement ─────────────────────────

const BALANCES: { who: PersonKey; net: number }[] = [
  { who: "aman", net: 290_000 },
  { who: "riya", net: 260_000 },
  { who: "karan", net: -290_000 },
  { who: "neha", net: -260_000 },
];

const PLAN: { from: PersonKey; to: PersonKey; minor: number }[] = [
  { from: "karan", to: "aman", minor: 290_000 },
  { from: "neha", to: "riya", minor: 260_000 },
];

export function SettlementVignette() {
  return (
    <VignetteFrame className="overflow-hidden">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Settle up</p>
          <p className="font-bold">
            5 debts <ArrowRight aria-label="become" className="inline size-4 align-[-2px] text-muted-foreground" />{" "}
            <span className="text-primary">2 payments</span>
          </p>
        </div>
        <Badge variant="primary">Provably minimal</Badge>
      </div>
      <ul className="mb-4 grid gap-2 sm:grid-cols-2">
        {BALANCES.map((b) => (
          <li key={b.who} className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2.5">
            <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
              <Avatar name={PEOPLE[b.who].name} color={PEOPLE[b.who].color} size="sm" decorative />
              {PEOPLE[b.who].name}
            </span>
            <Money minor={b.net} currency="INR" balance labelLayout="stacked" compact className="text-sm" />
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2">
        {PLAN.map((p) => (
          <div
            key={p.from}
            className="flex items-center gap-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-3"
          >
            <Avatar name={PEOPLE[p.from].name} color={PEOPLE[p.from].color} size="sm" decorative />
            <div className="min-w-0 flex-1 text-sm">
              <span className="font-semibold">{PEOPLE[p.from].name}</span>
              <span className="text-muted-foreground"> pays </span>
              <span className="font-semibold">{PEOPLE[p.to].name}</span>
            </div>
            <Money minor={p.minor} currency="INR" className="text-sm font-bold" />
            <ArrowRight aria-hidden className="size-4 text-primary" />
            <Avatar name={PEOPLE[p.to].name} color={PEOPLE[p.to].color} size="sm" decorative />
          </div>
        ))}
      </div>
    </VignetteFrame>
  );
}
