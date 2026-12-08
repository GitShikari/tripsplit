/** Sub-path within a trip; "" is the overview. */
export type TourPath = "" | "/route" | "/expenses" | "/balances" | "/analysis" | "/members";

export type TourPlacement = "auto" | "top" | "bottom" | "left" | "right";

export interface TourStep {
  id: string;
  path: TourPath;
  /** CSS selector, normally `[data-tour="…"]`. No target = centred card without a spotlight. */
  target?: string;
  title: string;
  body: string;
  placement: TourPlacement;
}

const t = (name: string) => `[data-tour="${name}"]`;

/** The demo walkthrough, in order. Anchors are `data-tour` attributes on existing elements. */
export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: "welcome",
    path: "",
    title: "Welcome to TripSplit",
    body: "Plan a multi-stop trip, log shared expenses and settle up fairly. This demo trip is your private sandbox, so add, edit and delete anything you like.",
    placement: "auto",
  },
  {
    id: "persona",
    path: "",
    target: t("persona"),
    title: "See it through anyone's eyes",
    body: "Switch person to view the trip as Aman, the admin, or as Neha, who joined on day 4 and only shares costs from then on.",
    placement: "bottom",
  },
  {
    id: "overview",
    path: "",
    target: t("overview-stats"),
    title: "The trip at a glance",
    body: "Total spend, your own balance, members and stops. Your balance shows straight away whether you get money back or owe it.",
    placement: "bottom",
  },
  {
    id: "nav",
    path: "",
    target: t("trip-nav"),
    title: "Everything in five tabs",
    body: "Overview, Route, Expenses, Balances and Report. Every change syncs to the whole group within seconds.",
    placement: "auto",
  },
  {
    id: "route-timeline",
    path: "/route",
    target: t("route-timeline"),
    title: "Plan the route, stop by stop",
    body: 'Each leg has its own travel mode with distance and time. Use "Add stop here" between two stops, or drag to reorder.',
    placement: "right",
  },
  {
    id: "route-map",
    path: "/route",
    target: t("route-map"),
    title: "See it on the map",
    body: "Numbered stops with each leg drawn in its travel mode's colour and line style. On a phone, tap Map above the timeline.",
    placement: "left",
  },
  {
    id: "expense-list",
    path: "/expenses",
    target: t("expense-list"),
    title: "Every expense, by day",
    body: "Tap any expense to see who paid and exactly who owes what. Filter by person or category.",
    placement: "top",
  },
  {
    id: "add-expense",
    path: "/expenses",
    target: t("add-expense"),
    title: "Add one in a few taps",
    body: "Split equally, by exact amounts, percentages or shares. Late joiners are left out of earlier costs by default; only an admin can include them.",
    placement: "auto",
  },
  {
    id: "balances",
    path: "/balances",
    target: t("balances"),
    title: "Live balances for everyone",
    body: "Who's ahead and who's behind, recalculated the moment an expense changes.",
    placement: "right",
  },
  {
    id: "settle-up",
    path: "/balances",
    target: t("settle-up"),
    title: "Settle up in the fewest payments",
    body: "The plan uses the minimum number of transfers. Mark one as paid, or pay by UPI link or QR code.",
    placement: "left",
  },
  {
    id: "notifications",
    path: "/balances",
    target: t("notifications"),
    title: "Payments get confirmed",
    body: "When you mark a payment as paid, the person who received it gets a notification here and confirms it.",
    placement: "bottom",
  },
  {
    id: "report",
    path: "/analysis",
    target: t("report-header"),
    title: "The trip report",
    body: "Charts by person, category and day, plus the minimised settlement. Export a CSV or save the page as a PDF.",
    placement: "bottom",
  },
  {
    id: "members",
    path: "/members",
    target: t("members-list"),
    title: "Fair for late joiners",
    body: "Each member's join date sets their cost-sharing window, so nobody pays for days they weren't there.",
    placement: "bottom",
  },
  {
    id: "finish",
    path: "",
    title: "Try it yourself",
    body: "Add an expense and watch the balances move, or switch person in the banner to see the trip from someone else's side. Restart this tour from the banner any time.",
    placement: "auto",
  },
];
