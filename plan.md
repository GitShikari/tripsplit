# TripSplit — Build Plan

GDG IIT Patna × Hack2Skill. **Deadline: 8 Dec, 18:00 IST.** Deliverables: live public URL, GitHub repo, README (overview, features, stack, setup, env vars, late-joiner + settlement logic, extra features, screenshots), `.env.example`, optional 2-min demo video.

## Problem analysis

A group plans a multi-stop trip, people join and leave mid-trip, expenses are tracked as they happen, and the app produces a fair settlement at the end.

### Must-haves (Section 4) → where they land

| # | Requirement | Solution |
|---|---|---|
| 4.1 | Create trip (name, origin, destination, dates, base currency) | `/trips/new`; origin and destination become the first and last stop |
| 4.1 | Invite by link or join code | 6-char join code, `/join/CODE` link, copy/share sheet, QR |
| 4.1 | Join any time, join time recorded | `joinedAt` instant + `effectiveFrom` day on the membership |
| 4.1 | Mark left/inactive from a point | `effectiveTo` day; admin sets it, or member leaves |
| 4.1 | Admin + Member roles | per-trip role on membership; server-side guards |
| 4.1 | Shared data, visible to others | MongoDB + `rev` polling every 3 s (near-real-time bonus) |
| 4.2 | Origin, destination, any number of stops | ordered `stops[]` embedded in the trip |
| 4.2 | Add / remove / edit / reorder, insert mid-route | drag-and-drop + move buttons + "add stop here" between any two stops |
| 4.2 | Travel mode per leg (car, bus, train, flight, bike, walk) | `modeToNext` on each stop, mode picker on every leg |
| 4.2 | Arrival/departure, stay duration, notes per stop | stop editor sheet |
| 4.3 | Expense: title, amount, category, date, payer, split among | quick-add sheet, smart defaults |
| 4.3 | Equal and exact splits | plus percent and shares as extras |
| 4.3 | Late-joiner / early-leaver rule, admin override | active-window eligibility, enforced server-side |
| 4.3 | Fixed costs up front | `isFixed` flag + explicit participants |
| 4.3 | Rounding always adds up | integer minor units + largest-remainder allocation |
| 4.4 | Live balances | `/balances`, also on the trip overview |
| 4.5 | Close trip → totals, per-person, category chart, day trend, paid vs consumed, minimised settlement | `/analysis` report |
| 4.6 | Modern, responsive, loading/empty/error states, quick entry | design system, mobile-first, bottom nav + FAB |
| 4.7 | Public deployment + GitHub | Vercel + MongoDB Atlas |

### Edge cases (Section 5) → how each is handled and tested

| Scenario | Handling | Test |
|---|---|---|
| Joins mid-trip | not in default participants before `effectiveFrom`; server rejects non-admin include | domain + API |
| Leaves early | same, after `effectiveTo` | domain + API |
| Split among some | only listed participants get a share | domain |
| Payer in split | `net = paid − share` | domain |
| Uneven amounts | remainder distributed, sum invariant | property test |
| Circular debts | settlement works from nets; exact-minimum transfers | property test |
| Simultaneous edits | atomic stop updates, `routeVersion` CAS, expense `version` | API concurrency tests |
| Stop inserted between two | atomic positional insert, everyone re-syncs via `rev` | API |
| Travel mode changed | field-level `$set` on the leg | API |

### Extras (Section 6)

1. Near-real-time sync with a live "synced" indicator.
2. Interactive route map (Leaflet/OSM), place search, per-leg distance and travel-time estimates.
3. AI stop suggestions (Gemini): places to visit, local food, tips — cached, fails soft.
4. Provably minimal settlement for groups up to 12.
5. Record settlement payments ("mark as paid"), UPI deep links + QR codes.
6. Percent and shares split types.
7. CSV export and print-friendly report (save as PDF).
8. Activity log of who changed what.
9. One-click demo sandbox with persona switching.
10. Dark mode.

## Phases

### Phase 0 — Foundation (orchestrator) ✅
Scaffold, dependencies, `contracts.ts`, `ARCHITECTURE.md`, `AGENTS.md`, this plan.

### Phase 1 — Parallel foundations
| Agent | Model | Scope |
|---|---|---|
| Domain | Opus, high | `src/lib/domain/**` + exhaustive unit/property tests |
| Backend | Opus, high | `src/server/**`, `src/app/api/**` (all routes except geo/AI), `scripts/dev-mem`, API tests |
| UI foundation | Opus, high | tokens, `src/components/ui/**`, `src/lib/client/**`, root layout, landing, login/signup, app shell |
| Assets | Sonnet, medium | logo, favicon, OG image, illustrations via Codex → `public/images` |

### Phase 2 — Features (after Phase 1 lands)
| Agent | Model | Scope |
|---|---|---|
| Trips | Sonnet, high | `/trips` dashboard, `/trips/new`, trip shell + overview, members, invite, settings, join page, profile, activity, demo banner |
| Route | Opus, medium | route planner, map, geo search API, AI suggestions API + UI |
| Money | Opus, high | expense list + quick add/edit, balances, analysis report, settlement, payments, UPI/QR, export |

### Phase 3 — Integrate and harden (orchestrator + reviewers)
Build, run against in-memory MongoDB, walk the PDF's sample scenario end-to-end in a real browser at phone and desktop widths, fix what's broken, independent code review of money and auth paths, security pass.

### Phase 4 — Ship
README with screenshots, commit, push to GitHub, MongoDB Atlas + Vercel env vars, deploy, smoke-test the live URL including the demo sandbox.

## Needed from the project owner
- MongoDB Atlas connection string (free M0 cluster, network access `0.0.0.0/0` for Vercel).
- Gemini API key (optional).
- `vercel login` and GitHub authentication on this machine.
