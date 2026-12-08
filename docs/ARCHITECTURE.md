# TripSplit — Architecture

Request/response shapes live in [`src/lib/contracts.ts`](../src/lib/contracts.ts). This document covers the rules behind them.

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 14 (App Router), React 18, TypeScript strict. **Node 18** locally — do not add packages that need Node ≥ 20. |
| Styling | Tailwind CSS 3.4 + CSS-variable design tokens, Radix primitives, lucide-react, framer-motion, sonner |
| Data | MongoDB (Atlas in production) via the official `mongodb` driver v6. `mongodb-memory-server` (replica set) for tests and `npm run dev:mem`. |
| Auth | Username + password (bcryptjs), signed JWT (jose, HS256) in an httpOnly, SameSite=Lax cookie `ts_session` |
| Client data | SWR + a `rev` poller for live sync |
| Charts / map | Recharts 2; Leaflet + react-leaflet 4 with OpenStreetMap tiles |
| AI | Gemini REST API via `fetch`, suggestions only |
| Tests | Vitest 2, fast-check |
| Deploy | Vercel + MongoDB Atlas |

## Directory layout and ownership

```
src/lib/contracts.ts        shared zod schemas + DTO types (orchestrator-owned)
src/lib/domain/             pure, isomorphic money logic — no I/O, no Date.now(), no imports outside contracts
src/lib/client/             browser fetch wrapper, SWR hooks, rev poller
src/lib/utils.ts            cn(), small UI helpers
src/server/                 server-only: db, auth, guards, services, activity log, http helpers
src/app/api/**              route handlers — thin: parse → guard → service → DTO
src/app/(marketing)/        landing page
src/app/(auth)/             login, signup
src/app/join/[code]/        invite landing
src/app/(app)/              authenticated shell: /trips, /trips/new, /trips/[tripId]/..., /profile
src/components/ui/          design-system primitives
src/components/<feature>/   feature components
scripts/                    dev-mem, seed
tests/                      API/integration tests
public/images/              generated illustrations
```

## Data model (MongoDB collections)

- **users** `{ _id, username (unique, lowercase), displayName, passwordHash, upiId, avatarColor, isDemo, demoGroup?, createdAt }`
- **trips** `{ _id, name, startDate, endDate, baseCurrency, timezone, joinCode (unique), status, closedAt, closedBy, stops: Stop[], routeVersion, rev, isDemo, createdBy, createdAt, updatedAt }`
  - `Stop { id, name, lat, lng, arrivalAt, departureAt, stayMinutes, notes, modeToNext }` — embedded, ordered. A trip always has ≥ 2 stops. `origin`/`destination` in the DTO are derived from the first/last stop.
- **memberships** `{ _id, tripId, userId, role, joinedAt, effectiveFrom, effectiveTo, createdAt }` — unique `(tripId, userId)`.
- **expenses** `{ _id, tripId, title, amountMinor, category, date, paidBy, splitType, splits[{userId, amountMinor, value}], isFixed, notes, stopId, overrideUserIds, createdBy, updatedBy, version, createdAt, updatedAt }` — index `(tripId, date)`.
- **payments** (recorded settlement payments) `{ _id, tripId, fromUserId, toUserId, amountMinor, method, note, date, createdBy, createdAt }`
- **activity** `{ _id, tripId, actorId, actorName, type, message, createdAt }` — index `(tripId, createdAt desc)`.
- **caches** for geocoding and AI suggestions, keyed by normalised query, TTL index.
- **rate_limits** `{ _id: key, count, expiresAt }` TTL index — login/signup/AI throttling that works on serverless.

## Money rules (deterministic, never LLM)

1. All amounts are integers in minor units. No floats touch money after input parsing.
2. **Splits are computed on the server** by `domain.computeSplits` and stored on the expense; the stored splits always sum exactly to `amountMinor`.
   - `equal`: `floor(amount / n)` each; the remainder `r` is handed out 1 minor unit at a time to the first `r` participants in a deterministic order (documented in the domain lib). 
   - `exact`: values must sum to the amount, otherwise VALIDATION.
   - `percent` / `shares`: largest-remainder method so the total always matches.
3. **Payer in split**: a payer's own share is simply not owed to anyone — `net = paid − share`.
4. **Balances**: `net = paid − share + settledSent − settledReceived`; nets sum to zero.
5. **Settlement plan**: `domain.simplifyDebts(nets)` returns the minimum number of transfers. Exact minimum (zero-sum subset partition, bitmask DP) for up to 12 non-zero balances, greedy largest-creditor/largest-debtor (≤ n−1 transfers) beyond that. Circular debts vanish because we only work from nets. Deterministic tie-breaking.

### Payment confirmation

A recorded payment is `pending` until the person who got paid confirms it; if they record it themself ("I received this") it is `confirmed` at once. An admin may confirm on behalf of a member who never opens the app. Declining ("I didn't receive this") deletes the payment. **Only confirmed payments count**: the server filters out pending ones before calling `buildSummary`, in the trips-list `myNetMinor` aggregation and in the CSV export — the domain maths is unchanged. Summary and payments responses still return every payment with its `status`, so the UI can show "Awaiting Aman's confirmation". Payments stored before this existed have no `status` and count as confirmed. `GET /api/notifications` (indexed on `payments { toUserId, status }`) feeds the top-bar bell: payments awaiting my confirmation across my trips, plus my own payments confirmed in the last 7 days; the client polls it every 15 s while visible.

## Late-joiner / early-leaver rule

Each membership has an inclusive active window `[effectiveFrom, effectiveTo]` of calendar days.

- On join, `effectiveFrom` = today in the trip's timezone, **except** the trip creator, whose `effectiveFrom` = `min(today, trip.startDate)`. `joinedAt` records the real instant.
- A member is **eligible** for an expense iff `effectiveFrom <= expense.date && (effectiveTo === null || expense.date <= effectiveTo)`.
- Default participants of a new expense = eligible members on its date (`domain.defaultParticipantIds`). The UI pre-selects them and shows ineligible members greyed with the reason ("joined 12 Dec").
- **Only an admin may include an ineligible member** in an expense (explicit include). The server enforces this: a non-admin request with an ineligible participant is rejected with FORBIDDEN, *unless* that participant was already an override on the expense being edited. Included ineligible users are recorded in `overrideUserIds` and badged in the UI.
- `paidBy` must be a trip member (any window — someone may pre-pay a booking before "joining").
- Admins can edit a member's `effectiveFrom`/`effectiveTo` (mark as left from a date, re-activate, backdate a join). Changing a window never rewrites existing expenses — history is explicit.
- Members may leave themselves (`effectiveTo` = today). The last admin cannot leave or be demoted. Left members keep read access and can still record settlement payments, but cannot add expenses or edit the route.
- Fixed costs are ordinary expenses with `isFixed: true`, may be dated before the trip starts, with an explicit participant list.

## Permissions

| Action | Who |
|---|---|
| View trip, expenses, summary, activity | any member (active or left) |
| Edit route, add expense | active members, trip not closed |
| Edit/delete expense | its creator, its payer, or an admin; trip not closed |
| Include ineligible member in expense | admin |
| Trip settings, member role/window, regenerate join code, close/reopen, delete trip | admin |
| Record settlement payment | any member (even when closed); delete: creator or admin |
| Confirm a pending payment | its receiver or an admin (even when closed, even if left) |
| Decline a pending payment | its receiver (deletes it) — plus its creator or an admin, as for any payment |

Closed trips reject expense and route mutations with `TRIP_CLOSED`. Joining a closed trip is not allowed.

## Concurrency — "two people editing at the same time"

- **Route**: stops are embedded in the trip document and every mutation is a *single atomic update*.
  - Field edits (`PATCH stop`) use `$set` on `stops.$[s].<field>` with an array filter on the stop id → edits to different stops/fields never clobber each other.
  - Insert uses `$push` with `$position` computed inside a compare-and-set on `routeVersion` (retry up to 5 times server-side, since "insert after stop X" stays meaningful after a concurrent change).
  - Delete uses `$pull` by id (guard: ≥ 2 stops remain).
  - Reorder is a compare-and-set on the client's `routeVersion`; on mismatch → `409 CONFLICT`, client refetches and shows "route changed, try again".
- **Expenses**: optimistic concurrency via `version`; update filter `{_id, version}` with `$inc: {version: 1}`. Stale → `409 CONFLICT` with the latest expense in `details.latest`.
- **Membership**: unique index makes double-join idempotent.
- Every successful mutation `$inc`s `trips.rev`.

## Live sync

`GET /api/trips/:id/rev` is a tiny indexed read. `useTripSync(tripId)` polls it every 3 s while the tab is visible (and on focus/online); when `rev` changes it revalidates all SWR keys for that trip. Mutations revalidate immediately (optimistic where cheap).

## API surface

All bodies JSON. Errors: `{ error: { code, message, details? } }` with the status codes listed in `contracts.ts`. Mutating requests must have `Content-Type: application/json` and a same-origin `Origin` header (CSRF defence).

```
POST   /api/auth/signup                    SignupInput        → AuthResponse (sets cookie)
POST   /api/auth/login                     LoginInput         → AuthResponse
POST   /api/auth/logout                                       → { ok: true }
GET    /api/auth/me                                           → AuthResponse | 401
PATCH  /api/auth/me                        UpdateProfileInput → AuthResponse

POST   /api/demo                                              → { tripId } (creates sandbox users + sample trip, logs in as its admin)
POST   /api/demo/switch                    { userId }         → AuthResponse (demo accounts only, same demoGroup)

GET    /api/trips                                             → TripListResponse
POST   /api/trips                          CreateTripInput    → TripDetailResponse
GET    /api/trips/:id                                         → TripDetailResponse
PATCH  /api/trips/:id                      UpdateTripInput    → TripDetailResponse
DELETE /api/trips/:id                                         → { ok: true }
GET    /api/trips/:id/rev                                     → RevResponse
POST   /api/trips/:id/close | /reopen                         → TripDetailResponse
POST   /api/trips/:id/join-code                               → TripDetailResponse (regenerates)
POST   /api/trips/:id/leave                                   → TripDetailResponse

GET    /api/join/:code                                        → JoinPreviewResponse (public)
POST   /api/join/:code                                        → JoinResponse

PATCH  /api/trips/:id/members/:userId      UpdateMemberInput  → TripDetailResponse

POST   /api/trips/:id/stops                CreateStopInput    → TripResponse
PATCH  /api/trips/:id/stops/:stopId        UpdateStopInput    → TripResponse
DELETE /api/trips/:id/stops/:stopId                           → TripResponse
PUT    /api/trips/:id/stops/order          ReorderStopsInput  → TripResponse

GET    /api/trips/:id/expenses                                → ExpenseListResponse (date desc, createdAt desc)
POST   /api/trips/:id/expenses             ExpenseInput       → ExpenseResponse
PATCH  /api/trips/:id/expenses/:expenseId  UpdateExpenseInput → ExpenseResponse
DELETE /api/trips/:id/expenses/:expenseId                     → { ok: true }

GET    /api/trips/:id/summary                                 → SummaryResponse
GET    /api/trips/:id/payments                                → PaymentListResponse
POST   /api/trips/:id/payments             PaymentInput       → PaymentResponse
DELETE /api/trips/:id/payments/:paymentId                     → { ok: true } (creator, admin, or the receiver of a pending payment = decline)
POST   /api/trips/:id/payments/:paymentId/confirm             → PaymentResponse (receiver or admin; idempotent)
GET    /api/trips/:id/activity?limit=50                       → ActivityListResponse
GET    /api/trips/:id/export                                  → text/csv attachment (expenses + balances + settlement)

GET    /api/notifications                                     → NotificationsResponse { pending, recent, pendingCount }

GET    /api/geo/search?q=                                     → GeoSearchResponse (Nominatim proxy, cached, fails soft to { results: [] })
POST   /api/trips/:id/stops/:stopId/suggestions               → SuggestionsResponse (Gemini, cached, fails soft)
```

## Domain library interface (`src/lib/domain/index.ts`)

```ts
class DomainError extends Error { code: "INVALID_SPLIT" | "INVALID_AMOUNT" | ...; }

currencyExponent(c: Currency): number                       // JPY → 0, others → 2
parseAmountToMinor(input: string, c: Currency): number | null // "1,200.50" → 120050; null if invalid
formatMinor(minor: number, c: Currency, opts?: { sign?: boolean; compact?: boolean }): string  // "₹1,200.50"
minorToInputString(minor: number, c: Currency): string      // 120050 → "1200.50"

computeSplits(input: { amountMinor: number; splitType: SplitType; participants: ParticipantInput[] }): SplitDTO[]
isEligibleOn(m: { effectiveFrom: DateStr; effectiveTo: DateStr | null }, date: DateStr): boolean
defaultParticipantIds(members: Pick<MemberDTO, "userId" | "effectiveFrom" | "effectiveTo">[], date: DateStr): string[]
ineligibleParticipantIds(members, participantIds: string[], date: DateStr): string[]

computeBalances(input: { memberIds: string[]; expenses: Pick<ExpenseDTO, "amountMinor" | "paidBy" | "splits">[]; payments: Pick<PaymentDTO, "fromUserId" | "toUserId" | "amountMinor">[] }): BalanceDTO[]
simplifyDebts(nets: { userId: string; netMinor: number }[]): TransferDTO[]
buildSummary(input: { currency: Currency; memberIds: string[]; expenses: ExpenseDTO[]; payments: PaymentDTO[] }): SummaryDTO
```

## Demo sandbox

`POST /api/demo` creates four throw-away users (Aman, Riya, Karan, Neha — usernames suffixed with a random id, same `demoGroup`) and the PDF's Rajasthan sample trip (Delhi → Jaipur → Ajmer → Pushkar → Udaipur, mixed travel modes, a fixed hotel cost, Neha joining on Day 4, a member-specific expense, a circular debt), then signs the visitor in as Aman. A banner in demo trips lets the visitor switch persona to see the trip as any member. Every visitor gets their own copy, so evaluators can't trample each other.
