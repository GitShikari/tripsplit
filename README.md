# TripSplit

Plan a multi-stop trip together, track shared expenses as you go, and settle up in the fewest possible payments — even when friends join late, leave early, or skip part of the trip.

Built for the **GDG IIT Patna × Hack2Skill** TripSplit challenge.

- **Live site:** https://tripsplit-gdg-tawny.vercel.app
- **Demo:** click **Try the live demo** on the landing page. You get a private, pre-filled Rajasthan trip (Delhi → Jaipur → Ajmer → Pushkar → Udaipur) and can switch between its four members to see the trip through each person's eyes. No sign-up needed.

![Landing page](docs/screenshots/landing.png)

## Features

### Core
- **Trips and groups** — create a trip with name, origin, destination, dates and base currency; invite by link, 6-character code or QR; Trip Admin and Member roles.
- **Join and leave any time** — the join time is recorded; an admin can mark someone as left from a date, re-activate them, or correct a join date.
- **Multi-stop route** — origin, destination and any number of stops; add, edit, remove and reorder (drag-and-drop or move buttons); insert a stop between any two existing stops; arrival/departure, stay duration and notes per stop.
- **Travel mode per leg** — car/cab, bus, train, flight, bike, walking, ferry or other, set independently for each journey between consecutive stops.
- **Expenses** — title, amount, category, date, who paid and who it's split among; equal and exact splits; fixed/pre-booked costs entered up front with an explicit list of people.
- **Late-joiner rule** enforced on the server (see below).
- **Live balances** — everyone's running net position at any point in the trip.
- **End-of-trip report** — total and per-person spend, category breakdown, day-wise trend, paid vs consumed, and a minimised settlement plan.
- **Responsive, mobile-first UI** with a consistent design system, light and dark themes, and loading, empty and error states throughout.

### Extra features
1. **Near-real-time sync** — every open device picks up changes within about 3 seconds, with a live indicator. No refresh needed.
2. **Interactive route map** — Leaflet + OpenStreetMap with numbered stops and legs coloured by travel mode, place search when adding stops, and estimated distance and travel time for each leg.
3. **AI stop ideas (Gemini)** — places to visit, local food and practical tips for any stop. Suggestions only: cached, rate-limited, and the app works fully without a key.
4. **Provably minimal settlement** — exact minimum number of payments for groups of up to 12 people with open balances (not just a greedy approximation).
5. **Record and confirm payments** — mark a suggested payment as paid (full or partial); the person who got paid confirms it (or taps "Didn't receive") before balances and the plan update. A notification bell in the top bar shows payments awaiting your confirmation across all your trips, with Confirm right there.
6. **UPI pay links and QR codes** — one tap to pay the person you owe, or scan from another phone (INR trips, when the receiver has added a UPI ID).
7. **Percent and shares splits** in addition to equal and exact, with a live per-person preview.
8. **Admin override, made explicit** — an admin can include someone in an expense outside their trip dates; the expense is badged so the group can see it.
9. **CSV export** and a print-friendly report (save as PDF).
10. **Activity log** — who added, changed or removed what.
11. **One-click demo sandbox** with persona switching.
12. **Dark mode.**
13. **Guided tour of the demo workspace** — a spotlight walkthrough of every tab that starts on your first visit to the demo trip; restart it any time with "Take the tour" in the demo banner.

## Screenshots

| Trip overview | Route (mobile) | Expenses | Add expense |
|---|---|---|---|
| ![Overview](docs/screenshots/overview-mobile.png) | ![Route](docs/screenshots/route-mobile.png) | ![Expenses](docs/screenshots/expenses-mobile.png) | ![Add expense](docs/screenshots/add-expense-mobile.png) |

**Route planner with map**
![Route planner](docs/screenshots/route.png)

**Balances and settle-up**
![Balances](docs/screenshots/balances.png)

**End-of-trip report**
![Report](docs/screenshots/report.png)

**Payment confirmation and notifications**
![Notifications](docs/screenshots/notifications.png)

**Guided tour of the demo trip**
![Guided tour](docs/screenshots/tour.png)

**Members and cost-sharing windows**
![Members](docs/screenshots/members.png)

**Dark mode**
![Dark mode](docs/screenshots/dark-overview.png)

## Tech stack

| | |
|---|---|
| Framework | Next.js 14 (App Router), React 18, TypeScript (strict) |
| Database | MongoDB (Atlas) with the official Node driver |
| Auth | Username + password (bcrypt), signed JWT in an httpOnly cookie |
| UI | Tailwind CSS, Radix UI primitives, lucide icons, Recharts, Leaflet / react-leaflet, dnd-kit |
| Data fetching | SWR with revision polling for live sync |
| Validation | zod schemas shared by client and server (`src/lib/contracts.ts`) |
| AI / maps | Gemini REST API (optional), OpenStreetMap tiles and Nominatim search (no key) |
| Tests | Vitest, fast-check (property tests), mongodb-memory-server |
| Hosting | Vercel |

Open-source libraries only; no boilerplate beyond `create-next-app`. Illustrations were generated with an AI image tool. The project was built with AI coding assistance.

## How the money logic works

All money logic is deterministic TypeScript in [`src/lib/domain`](src/lib/domain) — pure functions with no I/O, covered by 240+ unit and property tests. No LLM is ever involved in a calculation.

### Amounts and rounding
- Every amount is stored as an **integer in minor units** (paise). Floats never touch money.
- Splits are computed on the server and stored with the expense, and they **always sum exactly to the expense total**:
  - **Equal** — each person gets `floor(amount ÷ n)`; the leftover paise are handed out one each to the participants whose ids sort first. ₹100 among 3 → ₹33.34, ₹33.33, ₹33.33.
  - **Exact** — the amounts entered must add up to the total, otherwise the expense is rejected.
  - **Percent / shares** — largest-remainder method using integer (BigInt) arithmetic: everyone gets the floor of their portion and the leftover paise go to the largest fractional remainders.
- The result never depends on the order in which people were selected.

### The late-joiner (and early-leaver) rule
Each member has a cost-sharing window of calendar days: **from** the day they joined **until** the day they left (both inclusive; open-ended while active).

- A member is **eligible** for an expense only if the expense date falls inside their window.
- When adding an expense, the app pre-selects exactly the eligible members for that date. Someone who joined on Day 4 is not selected for a Day 2 dinner, and is shown separately as "not on the trip that day".
- **Only a Trip Admin can explicitly include an ineligible member** (for example, a late joiner who agreed to chip in for a booking). The server enforces this — a non-admin request that includes an ineligible member is rejected — and the expense is badged "included by admin".
- The same rule applies after someone leaves: expenses dated after their last day don't include them by default.
- Changing someone's window never rewrites existing expenses; history stays explicit.
- Fixed costs (hotel, tickets, rentals) are normal expenses flagged as fixed, entered up front with an explicit list of who pays.
- The trip creator's window starts at the trip start date; everyone else's starts on the day they join. An admin can correct a date (e.g. someone who was there from Day 1 but only opened the link on Day 3).

### Balances
For each person: `net = paid − share + payments sent − payments received`.

A payer's own share is never "owed" to anyone — it simply reduces what the others owe them. Nets always sum to zero. Positive means the person gets money back; negative means they owe.

### Settlement (debt simplification)
The settlement plan is computed from the nets, not from individual debts, so chains and circular debts (A→B→C→A) cancel out automatically.

Finding the fewest payments is equivalent to splitting the group into the **maximum number of subgroups whose balances sum to zero** — a subgroup of *k* people settles in *k − 1* payments. TripSplit solves this exactly with a bitmask dynamic programme for up to 12 people with open balances, and falls back to a greedy largest-debtor → largest-creditor match (at most *n − 1* payments) for larger groups. Ties are broken deterministically, so everyone sees the same plan.

Recorded payments feed back into the balances, so the plan always shows only what is still outstanding.

### Worked example (the sample scenario)
Aman, Riya and Karan start on Day 1; Neha joins on Day 4.

| Expense | Paid by | Split among |
|---|---|---|
| Jaipur hotel ₹9,000 (fixed) | Aman | Aman, Riya, Karan |
| Dinner ₹2,400 (Day 2) | Riya | Aman, Riya, Karan |
| Scooter ₹1,200 (Day 4) | Karan | all four |

Result: Aman +₹4,900, Riya −₹1,700, Karan −₹2,900, Neha −₹300. Neha owes only her ₹300 scooter share. Settlement: Karan → Aman ₹2,900, Riya → Aman ₹1,700, Neha → Aman ₹300.

## Concurrent editing

- **Route** — stops live inside the trip document and every change is a single atomic MongoDB update. Edits to different stops or fields never overwrite each other; inserts compute their position at write time; a reorder based on a stale route is rejected and the client reloads the latest.
- **Expenses** — optimistic concurrency with a version number. If two people edit the same expense, the second save gets a conflict, sees the latest version and can retry — nothing is silently lost.
- **Sync** — every change bumps a trip revision counter that all clients poll.

## Getting started

Requirements: Node.js 18.18+.

```bash
git clone <repo-url>
cd tripsplit
npm install
```

### Quickest: no database setup

```bash
npm run dev:mem
```

Starts an in-memory MongoDB, seeds a sample trip and runs the app at http://localhost:3000. Log in as `demo` / `demo12345`. Data is discarded when you stop it.

### With your own MongoDB

```bash
cp .env.example .env.local   # then fill in the values
npm run dev
```

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | yes | MongoDB connection string (Atlas free tier works) |
| `MONGODB_DB` | no | Database name, default `tripsplit` |
| `AUTH_SECRET` | yes in production | Random string of 32+ characters used to sign sessions (`openssl rand -base64 48`) |
| `GEMINI_API_KEY` | no | Enables AI stop ideas; without it that feature shows as unavailable |
| `GEMINI_MODEL` | no | Override the Gemini model |
| `NEXT_PUBLIC_APP_URL` | no | Public base URL used in invite links; defaults to the current origin |

No secrets are committed. `.env*` files are gitignored except `.env.example`.

### Scripts

| Command | |
|---|---|
| `npm run dev` | Development server (needs `MONGODB_URI`) |
| `npm run dev:mem` | Development server with in-memory MongoDB and seed data |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | All unit, property and API tests |
| `npm run typecheck` / `npm run lint` | Static checks |
| `npm run seed` | Create the sample trip for a `demo` account in your database |

### Deploying

1. Create a MongoDB Atlas cluster and allow network access from anywhere (Vercel uses dynamic IPs).
2. Import the repository into Vercel and set `MONGODB_URI`, `AUTH_SECRET` and, optionally, `GEMINI_API_KEY`.
3. Deploy. Indexes are created automatically on first request.

## Project structure

```
src/lib/contracts.ts   shared request schemas and response types
src/lib/domain/        money logic: splits, eligibility, balances, settlement, report
src/lib/client/        typed API client, SWR hooks, live sync
src/server/            database, auth, permission guards, services
src/app/api/           route handlers
src/app/               pages: landing, auth, join, trips, route, expenses, balances, report
src/components/        design-system primitives and feature components
tests/                 API and integration tests
docs/ARCHITECTURE.md   data model, rules, API surface
```

## Edge cases covered

| Scenario | Behaviour |
|---|---|
| Person joins mid-trip | Not charged for earlier expenses unless an admin includes them |
| Person leaves early | Not charged for expenses after their last day |
| Split among only some people | Only those people are affected |
| Payer is part of the split | Their own share isn't owed to themselves |
| Amounts that don't divide evenly | Leftover paise distributed; totals always match |
| Circular debts | Cancelled out in the settlement |
| Two people editing at once | Atomic updates and version checks; no lost data |
| Stop added between two stops | Order updates for everyone |
| Travel mode changed | Saved on that leg and shown to everyone |

Each of these has automated tests (`src/lib/domain/*.test.ts`, `tests/api/*.test.ts`).
