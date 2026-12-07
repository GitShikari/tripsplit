# AGENTS.md — working rules for anyone (human or AI) building TripSplit

TripSplit is a collaborative group-trip planner: multi-stop routes, shared expenses, fair settlement. Read `plan.md` for the roadmap, `docs/ARCHITECTURE.md` for rules, and `src/lib/contracts.ts` for every API shape before writing code.

## Ground rules

1. **Contracts are law.** Request/response shapes come from `src/lib/contracts.ts`. Don't invent parallel types. If a shape is genuinely wrong or missing, make the smallest additive change there and say so in your final report.
2. **Stay in your lane.** Only create/edit files in the directories your task assigns. Several agents work in this tree at once; touching shared files (`package.json`, `tailwind.config.ts`, `globals.css`, `contracts.ts`, root layout) outside your assignment causes collisions.
3. **Money is integer minor units**, computed only by `src/lib/domain`. Never use floats for money, never re-implement split/balance maths in UI or API code, never involve an LLM in money.
4. **Node 18.19 is the runtime.** Don't install packages needing Node ≥ 20. Avoid new dependencies; everything you should need is already in `package.json`. If one is truly required, install it with `npm i <pkg> --no-audit --no-fund` and report it.
5. **Never commit secrets.** Config comes from env vars documented in `.env.example`.

## Commands

```
npm run typecheck      # tsc --noEmit — run before you finish
npm run lint           # next lint
npm test               # vitest run (single fork)
npx vitest run <path>  # just your tests
```

- **Do not run `next build` or `next dev`** unless your task says so — they share `.next/` and port 3000 with other agents, and the machine has under 4 GB RAM. Verify with typecheck, lint and tests.
- Run heavy commands one at a time and not in a loop.
- Don't `git commit`, `git stash`, `git checkout` or otherwise change git state; the orchestrator commits.
- Typecheck errors in files you don't own (another agent mid-edit) are not yours to fix — note them and move on.

## Code conventions

- TypeScript strict, no `any` (use `unknown` + narrowing), no non-null `!` on external data.
- Imports use the `@/` alias (`@/lib/contracts`, `@/server/db`).
- Server-only modules start with `import "server-only";` — except `src/lib/domain`, which must stay pure and isomorphic. (The `server-only` package ships with Next.)
- Route handlers are thin: parse with zod → auth/permission guard → service function → DTO. Business logic lives in `src/server/services/*`.
- API errors are thrown as `ApiError(code, message, details?)` and rendered by the shared handler wrapper into `{ error: { code, message, details } }`.
- Client components fetch through `src/lib/client` (typed `api.*` functions and SWR hooks); no raw `fetch` in components.
- Comments explain *why*, not what. No commented-out code, no TODOs left behind without a reason.

## UI conventions

- Mobile-first. Design at 375 px, then scale up at `sm`/`md`/`lg`. Tap targets ≥ 44 px. No horizontal page scroll.
- Use the tokens (CSS variables / Tailwind theme colours) and the primitives in `src/components/ui`. No hard-coded hex colours in feature code, no ad-hoc buttons/inputs.
- Light and dark themes both work.
- Every data view has a loading state (skeletons, not spinners on blank pages), an empty state (illustration/icon + one-line explanation + primary action) and an error state (message + retry).
- Money uses `formatMinor` and `tabular-nums`. Positive balance ("gets back") = success colour, negative ("owes") = danger colour, with a text label — never colour alone.
- Forms: labels always visible, inline field errors from zod, submit buttons show pending state and are disabled while pending, toast on success/failure (sonner).
- Accessible: semantic HTML, `aria-label` on icon-only buttons, visible focus rings, dialogs via Radix, drag-and-drop always has a button alternative.
- Copy is plain and specific: say what happened and what to do next. Sentence case. Use the user's words: trip, stop, expense, balance, settle up.

## Final report

When you finish, report: what you built (files), what you verified (commands + results), anything you could not verify, any contract change, any dependency added, and anything the next agent needs to know. State failures plainly.
