# TripSplit design system — reference for feature work

Warm, calm surfaces, one strong brand colour (deep teal), a sunset coral accent used sparingly, warm stone neutrals. Plus Jakarta Sans, tabular numbers for money. Everything below already exists — compose it rather than restyling.

## Tokens

Defined as HSL channels in `src/app/globals.css` (`:root` = light, `.dark` = dark) and mapped in `tailwind.config.ts`, so opacity modifiers work (`bg-primary/10`). **Never hard-code hex colours in feature code.** (The one exception: a member's `avatarColor`, which is data — pass it to `<Avatar>`.)

| Token | Use |
|---|---|
| `background` / `foreground` | page canvas and body text |
| `card` / `popover` | raised surfaces (cards, sheets, menus) |
| `muted` / `muted-foreground` | subtle fills, hover backgrounds, secondary text |
| `border`, `input`, `ring` | hairlines, control borders, focus rings |
| `primary` | brand teal: primary buttons, links, selected states |
| `secondary` | soft teal tint: secondary buttons, icon tiles |
| `accent` | coral: **sparingly** — highlights, one hero CTA on a teal band. Not for hover states |
| `success` / `danger` | money direction ("gets back" / "owes"), success/destructive actions |
| `warning` / `info` | notices, "fixed cost" and similar badges |
| `cat-{stay,food,transport,activities,shopping,other}` | expense categories |
| `mode-{car,bus,train,flight,bike,walk,ferry,other}` | travel modes (route legs, map lines) |

Each semantic colour has `-foreground` for text on a solid fill. For soft fills use `bg-<token>/10` with `text-<token>` (that's what `Badge` does). Contrast was checked to WCAG AA in both themes for: body/muted text on background/card/muted, every `-foreground` on its fill, and `primary/success/warning/danger/info` text on card and on their own 10 % tint. Opacity modifiers must be on Tailwind's scale (5, 10, 15, 20 …) — `/12` silently generates nothing.

- **Radius**: `rounded-lg` = 16 px (cards), `rounded-md` = 12 px (buttons, inputs), `rounded-sm` = 8 px, `rounded-xl`/`2xl` = 20/24 px (sheets, hero blocks), `rounded-full` for pills/avatars.
- **Shadows** (warm, layered): `shadow-soft` (controls), `shadow-card` (cards), `shadow-elevated` (menus, popovers, hover), `shadow-float` (dialogs, sheets).
- **Type**: page title `text-2xl sm:text-3xl font-extrabold tracking-tight` (via `PageHeader`); section title `text-lg font-bold`; body `text-sm`/`text-base`; captions `text-xs text-muted-foreground`. Money always `tabular-nums` (use `<Money>`).
- **Motion**: `tailwindcss-animate` (`animate-in fade-in-0 …`) plus `animate-fade-up` (entrances), `animate-shimmer` (skeletons), `animate-live-ping`. Keep it short and purposeful. `prefers-reduced-motion` is honoured globally (CSS) and in framer-motion (`MotionConfig reducedMotion="user"`).
- **Theme**: `.dark` on `<html>`, system preference by default, toggle persisted in `localStorage["ts-theme"]`, no flash (inline script). `useTheme()` from `components/layout/theme-provider` gives `{ theme, resolvedTheme, setTheme }`.

## Primitives (`src/components/ui/*`, import per file)

| Component | Usage |
|---|---|
| `Button` | `variant`: primary · secondary · accent · outline · ghost · danger · link; `size`: sm · md (44 px, default) · lg · icon · icon-sm; `loading` (spinner + disabled + aria-busy); `block`; `asChild` to wrap a `<Link>`. Icon-only buttons need `aria-label`. |
| `Input`, `Textarea`, `PasswordInput` | 44 px controls. `Input` takes `leading`/`trailing` adornments (`leading="₹"`, a search icon). Use `inputMode="decimal"` for amounts. |
| `Field` | `<Field label hint error required labelAside><Input/></Field>` — wires id, `aria-describedby`, `aria-invalid` automatically into Input/Textarea/PasswordInput/SelectTrigger/Checkbox/Switch. Custom controls: spread `useFieldControl()`. |
| `Label` | Standalone label (e.g. next to a Checkbox). |
| `Select` | Radix: `Select > SelectTrigger > SelectValue` + `SelectContent > SelectItem`. |
| `Checkbox`, `Switch` | Radix; 44 px hit area built in. |
| `SegmentedControl` | 2–5 short options, radiogroup semantics: `<SegmentedControl aria-label="Split type" options={[…]} value onValueChange block />`. |
| `Tabs` | Radix; `TabsList variant="pill" \| "underline"`. |
| `Card` (+ Header/Title/Description/Content/Footer) | `variant`: default · flat · muted · interactive (hover lift, for clickable cards). |
| `Badge` | `variant`: neutral · primary · accent · success · warning · danger · info · outline · solid; `size` sm/md. |
| `Avatar`, `AvatarStack` | `<Avatar name color={member.avatarColor} size muted decorative />` — initials, text colour auto-picked for contrast. `AvatarStack people max size`. |
| `Dialog` | Centred modal for short confirmations/content. |
| `ResponsiveSheet` | **The form container.** Bottom sheet on phones (swipe-down to dismiss, safe-area padding), centred dialog from `md`. `ResponsiveSheetContent` props: `title`, `description`, `footer` (sticky action row; primary action last), `onSubmit` (wraps body + footer in a `<form>` so `type="submit"` works), `size` sm/md/lg, `initialFocusRef` (e.g. the amount input). Body scrolls; header and footer stay put. |
| `ConfirmDialog`, `useConfirm()` | `const confirm = useConfirm(); if (await confirm({ title, description, confirmLabel, tone: "danger" })) …`. `ConfirmDialog` (controlled) accepts an async `onConfirm` and shows pending. |
| `DropdownMenu` | Radix; `DropdownMenuItem tone="danger"` for destructive items. |
| `Popover`, `Tooltip` | `<Tooltip content="…"><Button …/></Tooltip>`. Never put essential info only in a tooltip. |
| `Skeleton`, `SkeletonRegion` | Mirror the real layout; wrap in one `SkeletonRegion label="Loading expenses"`. |
| `Spinner` | Inline only (buttons, tiny areas). Not for page loading. |
| `EmptyState` | `image={{ src: "/images/empty-expenses.png" }}` or `icon`, `title`, `description`, `action`, `compact` inside cards. |
| `ErrorState` | `<ErrorState error={error} onRetry={() => mutate()} />` — offline-aware copy. |
| `PageHeader` | One per page (`<h1>`): `title`, `description`, `eyebrow`, `back={{ href, label }}`, `actions`. |
| `StatCard` | KPI tile: `label`, `value` (usually `<Money>`), `hint`, `icon`, `tone`. |
| `Money` | `<Money minor currency />`; `compact`, `sign`. **Balances**: `<Money minor={net} currency balance />` → coloured amount + "gets back" / "owes" / "settled up" label (`labelLayout="stacked"`, custom `labels`). Never show balance direction by colour alone. |
| `CategoryIcon`, `CATEGORY_META`, `CATEGORY_OPTIONS` | Tile or plain icon per category. Meta has `label`, `icon`, `color` (`hsl(var(--cat-food))` — usable as SVG fill in Recharts), `cssVar`, literal Tailwind classes. |
| `TravelModeIcon`, `TravelModeChip`, `TRAVEL_MODE_META`, `TRAVEL_MODE_OPTIONS` | Same for modes, plus `shortLabel` and `dashArray` (use for map polylines so modes differ by shape too). |
| `CopyButton` | `<CopyButton value={link} label="Copy link" />` (icon-only without `label`), toasts on success. |
| `Toaster` | Already mounted. Use `toast.success("Expense added")` from `sonner`, `toastError(e, "Couldn't save expense")` for failures. |

Canvas renderers (e.g. Leaflet's canvas mode) can't read CSS variables: use `cssVarColor("mode-train")` from `@/lib/utils`.

Layout helpers (`src/components/layout/*`): `PageContainer` (`size` narrow 672 px · default 1024 px · wide 1280 px; standard gutters `px-4 sm:px-6 lg:px-8`, `py-6 sm:py-8`), `LiveIndicator` (`<LiveIndicator {...useTripSync(tripId)} />`), `ThemeToggle`, `DemoButton`, `useCurrentUser()` (from `app-shell`, never null inside `(app)`), brand `Logo` / `LogoMark` (`components/brand/logo`).

## Client data (`src/lib/client/*`)

- `api.*` — one typed function per endpoint; bodies use the contract schemas' input types. `api.exportUrl(tripId)` for the CSV `<a href download>`.
- Hooks: `useMe`, `useTrips`, `useTrip`, `useExpenses`, `useSummary`, `usePayments`, `useActivity`. Keys live in `keys`; after a mutation call `revalidateTrip(tripId)` (or `mutate(keys.x(tripId), data, { revalidate: false })` for an instant update, then revalidate).
- `useTripSync(tripId)` — call once in the trip layout; it polls `rev` and revalidates everything for that trip.
- Errors: `ApiClientError { code, message, status, details }`; `errorMessage(e)`, `toastError(e, title)`, `applyFieldErrors(e, setError)` for server `VALIDATION` field errors, `zodFieldErrors(zodError)` for client-side validation. 401s on non-auth calls redirect to `/login?next=…` automatically. A 409 `CONFLICT` means "someone else changed this" — refetch and tell the user.

## Layout patterns

- **Shell**: `(app)/layout.tsx` renders a sticky top bar (56 px mobile / 64 px desktop) and `<main>`. Pages render inside `PageContainer`; don't add another `<main>`.
- **Spacing rhythm**: 4 px grid. Inside cards `p-5 sm:p-6`; between page sections `gap-6 sm:gap-8`; between form fields `gap-4`/`gap-5`; list rows `py-3`.
- **Trip pages with the mobile bottom tab bar**: the bar is `fixed bottom-0 inset-x-0 md:hidden` with `pb-safe` (safe-area) and ~64 px tall. Pages above it add `className="pb-bottom-nav"` to their container (88 px + safe area on phones, 40 px from `md`). A FAB should sit at `bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4` on phones.
- **Forms on mobile**: open in `ResponsiveSheet`. Field order = most important first (amount, title), primary action in the sticky footer, full-width on phones. Disable submit while pending, toast on result, keep the sheet open on error with inline field errors.
- **Lists**: rows in a `Card` with `divide-y`; each row ≥ 44 px tall, whole row tappable when it opens something.
- **Responsive**: design at 375 px first; at `md` consider two columns (list + summary/map); `lg` max widths via `PageContainer size="wide"`.
- **States**: every data view has a skeleton (layout-shaped), an `EmptyState` (with one of the illustrations in `public/images`: `empty-trips`, `empty-expenses`, `empty-route`, `settled`), and an `ErrorState` with retry.

## Dos and don'ts

- Do use `Money` for every amount and `formatMinor`-based formatting only. Don't format money by hand or with floats.
- Do pair colour with text or icon (balances, categories, modes, status). Don't rely on colour alone.
- Do use lucide icons. Don't use emoji as icons.
- Do keep one primary button per view; the rest are outline/ghost.
- Do write sentence-case, specific copy: "Expense added", "Couldn't save — check your connection and try again".
- Don't add new colours, shadows or radii in feature code; if something is missing, add a token here first.
- Don't put `transition-all` on large containers, and don't animate layout on every SWR revalidation.
