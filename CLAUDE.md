# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # Next.js dev server (http://localhost:3000)
npm run build    # Production build
npm run start    # Serve production build
npm run lint     # ESLint (eslint-config-next). 80 errors predate Phase 3 (2026-11-14 baseline); add none.
npm run check:consent | check:trade-in | check:bulk-price | check:ny-time | check:lead-rules | check:quo | check:ledger | check:sweep | check:vehicle-payload | check:batch-rows | check:canon | check:watch
```

No test suite exists. The `check:*` scripts are pure self-checks run under bare node
(`node --experimental-strip-types`), which is why `tsconfig.json` sets
`allowImportingTsExtensions`: pure modules import each other as `./x.ts`. Supabase migrations live in `supabase/migrations/` (numbered SQL files, applied via the Supabase CLI/dashboard).

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Supabase (Postgres + Auth + Storage) · Vercel AI SDK · Resend (email) · deployed on Vercel. Path alias `@/*` → `src/*`.

## Architecture

Public dealership site + `/admin` dashboard for a used-car dealer (TyFix Auto Sales, Brooklyn NYC).

### Supabase clients — pick the right one (`src/lib/supabase/`)
This is the most important distinction in the codebase:
- **`public.ts` (`createPublicClient`)** — cookie-less, anon key, read-only public data. Cookie-less on purpose so pages stay static/ISR-eligible and don't hammer the DB. Use for all public inventory/content reads.
- **`admin.ts` (`createAdminClient`)** — service_role key, **bypasses RLS, server-only**. Never import into client components.
- **`server.ts`** — cookie-bound SSR client for authenticated admin request context.
- **`client.ts`** — browser client for admin UI auth flows.

### Caching (`src/lib/cache.ts`)
Public data is fetched through `unstable_cache` wrappers (`getCachedVehicles`, etc.) over `createPublicClient`. One Supabase read per revalidate window regardless of traffic. Tagged for on-demand revalidation from the admin dashboard. Add new public reads here, not ad-hoc.

### Auth & the "vault" (`src/proxy.ts`, `src/app/api/auth/`, `src/hooks/useSessionLock.ts`)
`proxy.ts` is the Next.js middleware guarding `/admin/*` and `/login`. Beyond normal Supabase auth there's a session-lock/vault layer: after inactivity, the admin session is AES-256-GCM encrypted (`src/lib/encryption.ts`, key derived from `SUPABASE_SERVICE_ROLE_KEY`) and stashed in the HTTP-only `_secure_admin_vault` cookie. `/api/auth/vault` encrypts, `/api/auth/unvault` restores. `useSessionLock` drives the timeout and cross-tab `BroadcastChannel` locking.

### AI chatbot (`src/lib/ai/`, `src/app/api/chat/`)
Triple-LLM failover router (`llm-router.ts`): **Groq → Gemini → Cerebras**, falling through on 429/errors with per-provider rate-limit tracking. `system-prompt.ts` holds the bot persona, `tools.ts` its tool definitions (inventory lookup, etc.). Streamed via Vercel AI SDK.

### API routes (`src/app/api/`)
Appointments (booking/slots/reschedule/cancel with email confirmations via `src/lib/emails/`), leads, subscribers, trade-in, VIN scan (`vpic.ts` → NHTSA vPIC decode), bill-of-sale PDF generation (`bill-of-sale-pdf.ts` + jsPDF, e-signature via react-signature-canvas), and the AutoConnect lead-forwarding flow.

### SEO landing pages
Several hardcoded route folders are location/intent SEO pages (`affordable-cars-nyc`, `cash-cars-brooklyn`, `no-credit-check-cars-brooklyn`, `used-cars-under-5000-brooklyn`). `sitemap.ts` and `robots.ts` are generated. SEO components in `src/components/seo/`.

### Admin dashboard (`src/app/admin/`)
Server actions in `actions.ts`. Sections: inventory (CRUD + photo upload with `browser-image-compression`), leads, appointments, blog, testimonials, bot config, analytics, content/sections (editable homepage), file-cabinet (bills of sale), settings, changelog.
The car screens are three routes: `inventory/[id]` (edit), `inventory/new` (Buy) and `inventory/batch` (Batch Add), sharing `src/lib/vehicle-payload.ts` (the save payload, `check:vehicle-payload`), `inventory/vehicle-io.ts` (photo upload, intake-sheet write) and `inventory/useVinLookup.ts`. Batch Add's rows and VIN dedupe live in `src/lib/batch-rows.ts` (`check:batch-rows`); after a save, saved rows leave the grid so a second Save cannot insert them again.

## Conventions & constraints

- **Security headers / CSP** are hand-maintained in `next.config.ts`. When adding a new external script, style, image host, iframe, or fetch target, update the corresponding CSP directive there or it will be blocked in production.
- **Images are `unopt­imized`** (`next.config.ts`); remote hosts must be allowlisted in `remotePatterns`. `/storage/*` rewrites to Supabase storage.
- **Rate limiting** via `src/lib/rate-limiter.ts`; bot protection via Cloudflare Turnstile (`src/lib/turnstile.ts`).
- Vehicle dropdown/filter options are centralized in `src/lib/constants.ts` (shared by admin forms and public filters). New listings default to `hidden` status; stock numbers prefixed `TF-`.
- Shared types live in `src/lib/types.ts`.
- **SMS + email consent.** The disclosure lives once in `src/lib/consent.ts` and is rendered by
  `<ConsentCheckbox>` on every public form that collects a phone number; the five routes those
  forms post to reject `consent !== true` server-side. `npm run check:consent` (`consent.selfcheck.mts`) fails if a
  phone-collecting form drops the checkbox or a route drops the guard. `/privacy` and `/terms` are
  the public legal pages carriers check at number registration (added 2026-09-16).
- **Leads enter only through server routes** (2026-11-13). `/api/leads`, `/api/trade-in`,
  `/api/autoconnect`, `/api/subscribers`, `/api/appointments` and the chat bot's tools insert
  with the service role after their own rate limit, Turnstile and consent checks. The public
  insert policy on `leads` is dropped (migration `20261113_01`), so a browser insert fails, and
  `check:consent` fails on any `'use client'` file that tries one. The `/autoconnect` page form
  posted straight to the table until then, with no Turnstile and no consent checkbox.
- **Trade-in form (2026-10-13).** Built to find motivated sellers. It asks for motivation (asking
  price, reason, timeline, other offers) and buyability (title, title status, keys, runs, warning
  lights, major problems). Warning lights, major problems and reasons are multi-select; "None"
  stands alone, and "Other" needs its text box filled. Step 2 also asks whether the car is stock or modified; anything but
  stock needs a description. Photos are required (at least one, both outside and inside asked for,
  enforced in the form only, so a storage listing error never costs a lead). Answers are kept in the seller's browser (`localStorage`,
  key `tyfix-trade-in-draft`) so a seller who leaves for photos can resume: never contact details
  or consent, never the database, dropped on submit, "Start over" or after 14 days. Each step change scrolls back to the top of
  the form, because steps differ in height and Continue otherwise left sellers below it. The VIN is encouraged, not required (2026-10-15, for fewer drop-offs): a
  seller can skip it and type year, make and model, with a note that a VIN gets a more accurate
  offer. A VIN that is given must be 17 characters with no I, O or Q. After a decode the seller
  confirms or edits the details; when the decode fails they type them. The lead's `vinCheck` says
  which happened, including "No VIN, typed by seller". Every rule lives in
  `src/lib/trade-in.ts` through `validateTradeIn()`, which the route trusts and the form does not
  replace. Option values are the labels shown, and the server rejects anything outside them. The
  asking price rides in `vehicle_of_interest` (`Trade-In: 2015 Honda Civic · asks $3,000`), so the
  admin list shows it; the admin Seller box reads `SELLER_KEYS`, which the detail tiles skip.
- **Trade-in photos (2026-10-12).** Up to 10 per trade-in, in the **private** `trade-in-photos`
  bucket (JPEG only, 1 MB per file, migration `20261012_01`). The browser compresses each photo to
  JPEG, asks `/api/trade-in/photos` for upload tokens by count, and never picks a path: the server
  chooses the folder (a UUID) and the names. `/api/trade-in` lists that folder itself and stores
  what it finds in `extra_data.photos` (+ `photo_submission`). A failed upload stops the submit and
  offers a retry (same tokens first, a fresh set if that fails too), or sending with the ones that
  uploaded when at least one did. The
  admin lead popup signs them for one hour; deleting a lead removes its files. No cleanup job yet,
  so abandoned uploads stay. Rules live in `src/lib/trade-in-photos.ts` and `src/lib/trade-in.ts`;
  run `npm run check:trade-in` after touching either. Trade-ins save `lead_type: 'trade-in'` and
  `contact_consent: true`.
- **Inventory list: To list and bulk edit (2026-11-09).** The status filter has a **To list**
  option: hidden cars with no price or no photos, with a count. Row checkboxes plus "Select all
  shown" (the filtered list; the selection clears when the filter or search changes) open
  `BulkEditBar.tsx`, fixed to the bottom of the screen right of the sidebar, and above the phone bottom bar (`fixed`, not
  `sticky`, so it stays above the bottom bar wherever the window is scrolled). **Prices are edited in the list
  (2026-11-18):** tap a price to type a new one; edits are held unsaved in the page's `pending`
  map (kept across filter and search changes), and bulk **Price** (set, raise or lower by dollars
  or percent) only fills that map. `PriceChangesBar.tsx` (shown when nothing is selected, so one
  fixed bar is on screen) reviews every before → after, marks `bigJump()` rows (double, half or
  $0) "Check this one" without blocking, and **Save all** runs `savePrices()` in
  `inventory/price-io.ts`: one update per car, then the changed cars with a stock number go to
  `/api/sheet/intake` as one summary line, so the sheet's Asking Price follows; a stock number
  not yet on the sheet gets appended, exactly as a single-car save does. Failed cars stay pending.
  **Undo** in the notice card (until the next save, dismissing it or leaving the page) calls
  `revert_price_changes()` (migration `20261118_03`, `SECURITY INVOKER`, signed-in only): it
  reverts only cars still at the new price and deletes both history rows (the change and the
  revert the trigger writes) in one transaction, then re-syncs the sheet.
  **Status** is Active or Hidden only (bulk); a car leaving **In repair** that way re-syncs its sheet row. Price and status skip sold cars and name them. (The
  **Label** action went with `featured_label`, 2026-11-18.) Every action clears the `vehicles` cache. The price
  math, `pendingChanges()` and `bigJump()` live in `src/lib/bulk-price.ts`; run `npm run check:bulk-price` after touching it.
- **Dynamic labels (2026-11-18).** Nobody picks a label: `getCachedVehicles()` attaches
  `labels` to every active car through the pure `src/lib/vehicle-labels.ts` (`check:labels`),
  and `getCachedVehicleBySlug()` reads from that lot so the car page and the cards agree
  (Featured needs the whole lot). **Just Arrived** = 4 days from `listed_at`. **Price Reduced** =
  the latest `vehicle_price_history` row is a drop to today's price; the card crosses out the
  last price and the car page shows Price History (this drop, total from the highest price).
  **Low Miles** = under 10k per year of age, capped at 130k (90k when the year is unreadable;
  mileage 0 means not entered, never low). **Best Deal** is decided in SQL by
  `best_deal_vehicle_ids()`: at least 15% under the median `sold_price` of sold cars within 2
  model years and 30k miles, with 3+ comparables; it returns ids only, because the public
  can't read sold cars. **Featured** = top 3 with 5+ photos and at least one of Best Deal, Low
  Miles, Price Reduced, ranked in that order, then newer year; the homepage section shows them
  first. The trigger `vehicles_track_listing` stamps `listed_at` the first time a car is Active
  and logs price changes once a car has been listed and is not sold, so every write path (edit
  page, bulk price, list dropdown) is covered. `SimilarVehicles` now filters the cached lot.
  A typo'd price is fixed by deleting its rows on the edit page's `PriceHistoryCard.tsx`
  (audit 2026-11-18 #1); nothing filters short-lived prices automatically. `getCachedVehicles()`
  throws when the vehicles read fails, so ISR keeps the last good page instead of caching an
  empty lot (audit #2).
  Migration `20261118_01` before the deploy; `20261118_02` (drops `featured_label`,
  `inspection_status`, `history_report_url`) only **after** it is live.
- **In repair (2026-11-18, migration `20261118_04`).** A fourth `listing_status`, `in_repair`,
  offered on the edit page, the list dropdown, the list filters and Batch Add; never public.
  **The lot clock pauses:** `vehicles.repair_since` (the current repair's start, New York date,
  set on the edit page, default today) and `repair_days` (finished repair days) are kept by the
  `vehicles_track_listing` trigger on every write path: leaving repair banks the days and clears
  the start, and the save payload never sends `repair_days`. `ledger.ts` joins both onto the
  sheet's cars by stock number, and `daysOnLot()` subtracts them, so Lot Line, the aging alerts,
  the floor rule and the brief all skip repair time. A car in repair on the sheet with no start
  in the admin (no stock number, like the Infiniti Q50 bought 2026-03-13) has no count: Lot Line says "paused". The
  sheet's sold "days in inventory" formula and JOVIS's average days held stay raw purchase to
  sale. **The sheet follows the status:** `/api/sheet/intake` reads `listing_status` and
  `withRepair()` in `intake-sheet.ts` writes `IN REPAIR` at the front of What's Needed (kept as
  typed if already there, any note after it kept) or strips it when the car leaves repair. That
  strip is the one place an update may blank a cell. The list dropdown and bulk Status call the
  sheet sync for any change into or out of repair. Mark repairs in the admin, not on the sheet:
  an admin save of a car that is not `in_repair` strips a marker Ty typed by hand.
- Design reference for the **public site**: `design-system/tyfix-auto-sales/MASTER.md`. The **admin**
  has its own look, Lot Line (below); `MASTER.md`'s blue primary was never shipped.

### Admin overhaul, Phase 2 (2026-11-12)

Plan: `JOVIS/plans/2026-11-08-tyfix-admin-phase-2.md`. Design: the brief
`JOVIS/outputs/tyfix-autosales/2026-11-09-admin-prototype-design-brief-ai-studio.md` and the
contract `.impeccable/surfaces/src-app-admin-layout-tsx.md`.

- **Shell.** `admin/layout.tsx` is a server component (manifest, Apple web app, theme colour)
  around the client `AdminShell.tsx` (session lock, timeout, cache clear, sign-out, leads badge).
  Nav lives in `admin/nav.ts`; `activeItem()` picks the longest matching href. **The window
  scrolls, never `<main>`** (`overflow-x-clip`, not `overflow-y-auto`): a second scroller made
  iPhone swipes stall unless they started in the right spot (fixed 2026-11-13). Same reason
  `html` and `body` use `overflow-x: clip` in `globals.css`, never `hidden`: `hidden` on both
  makes `body` the scroll box, which also unpins every `sticky` element, site-wide. `admin/loading.tsx`
  shows a skeleton the instant a tab is tapped, because Home's sheet read takes seconds. Phones get
  `BottomBar.tsx` (Home, Leads, Buy, Cars, More sheet). **Lot Line** styles apply only inside the
  `.lot` root (`globals.css`), so the public site is untouched and admin pages not rebuilt pick
  the look up through `admin-card`, `btn-admin` and `input-field`. Tokens: `--color-lot-*` and
  the auction lights `--color-light-{green,yellow,red}`, which only ever mean state.
- **Leads.** Six statuses (`new contacted appointment showed sold lost`) plus legacy `closed`
  ("Handled · before new system", allowed by the database, set by no button). One
  `next_follow_up_at` per lead and a `lead_activity` log. Rules in `src/lib/lead-rules.ts`
  (`check:lead-rules`); "today" is New York's, from `src/lib/ny-time.ts` (`check:ny-time`).
  Status changes and logs go through server actions in `admin/leads/actions.ts`, which call
  `requireAdmin()` and read the row back so a write row security blocks is reported.
  **Newsletter sign-ups** (`lead_type 'subscriber'`) are not sales leads: no light, no due count,
  no badge, no push. Call and Text open Quo on phones (`src/lib/quo.ts`, `check:quo`), from the
  website's `phone_number`; desktop falls back to `tel:` / `sms:`.
- **Home** reads money from Ty's sheet, never Supabase: `src/lib/ledger.ts` (`getLedger()`,
  `unstable_cache` 5 min, tag `ledger`) over the existing `readGrid()`, through
  `src/lib/ledger-rules.ts`, a port of JOVIS's `collect_car_intake.py` + `generate_metrics.py`
  (`check:ledger` carries the collector's own fixture). On 2026-11-12 both readers gave identical
  per-owner figures on the live sheet. **Change a rule only together with those two scripts.**
  `/api/sheet/intake` and `/api/sheet/link` call `revalidateTag('ledger', { expire: 0 })` so a
  save shows at once; the header's Clear Cache does the same. Sheet down = "Sheet unreachable", never a backup number. Sold To (buyer
  names, phones) is stripped before cars reach the browser. Lot Line bands: 0–20 / 21–30 / 31+
  days. Widget layout and owner filter per admin in `admin_preferences`.
- **Installable admin.** `public/admin.webmanifest`, scope `/admin` (not `/admin/`: the start URL
  must sit inside the scope, and Next redirects `/admin/` to `/admin`). Icons are rendered from
  `public/icons/admin-icon.svg` with sharp:
  `node -e "const s=require('sharp');[['admin-192.png',192],['admin-512.png',512],['apple-touch-icon.png',180]].forEach(([f,n])=>s('public/icons/admin-icon.svg',{density:300}).resize(n,n).png().toFile('public/icons/'+f))"`.
- **Push.** `public/admin-sw.js` (push and click only, no fetch handler), `src/lib/push.ts`
  (`web-push` pinned 3.6.7; deletes 404/410 subscriptions; refuses endpoints outside the known
  push services), `AlertsToggle.tsx` on Settings and as a dismissible prompt on Home. iPhone push
  needs the admin added to the Home Screen first (iOS 16.4+).
- **The sweep.** `POST /api/alerts/sweep` with an `x-sweep-secret` header, called two ways
  (2026-11-15, migration `20261115_01`): by the `leads_ping_alert_sweep` trigger through `pg_net`
  the moment a non-subscriber lead is inserted (secret read from Vault; a failed ping only warns,
  never blocks the insert), and by **cron-job.org every 5 minutes** (Suave's account; job fails
  email him). **No pg_cron job calls it any more:** the every-minute job's own run-history writes
  starved the database on 2026-11-14 (2–5 s per insert into `cron.job_run_details`), so keep the
  clock outside Postgres. New leads, one "waiting 15 min" push for leads still new
  and unopened, and a reminder in the hour before each live appointment. Every send claims its
  row first (`alerted_at`, `escalated_at`, `reminded_at`), so runs can't double-send; a claim
  whose every device failed, or whose subscription read or VAPID setup failed, is released. More
  than 3 new leads (or escalations) in one run become one summary alert. Those decisions and the
  lock-screen text live in the pure `src/lib/sweep-rules.ts` (`check:sweep`), which Phase 3's
  Watchtower reuses. Payloads carry a first name and the car only; logs carry counts only. A failed
  database read answers 500 (never `ok` with zero counts), which cron-job.org records as a failed
  run, and trigger pings land in `net._http_response` (kept 6 hours). Its database calls stop after 5 s and each push after 8 s (`DB_TIMEOUT_MS`, `PUSH_TIMEOUT_MS` in `sweep-rules.ts`, through `createAdminClient({ timeoutMs })`), so a stalled connection becomes a 500 or a released claim instead of a run that hangs until cron-job.org reports a timeout (2026-11-17). Other admin clients set no limit on purpose: uploads may run long. The proxy matcher (`/admin/:path*`, `/login`) must keep leaving `/api/alerts/*` alone.
- **Order of the manual steps:** apply migrations `20261112_01`–`_03` before the deploy that ships
  this; set the env vars below in Vercel; deploy; create the two Vault secrets
  (`alert_sweep_url`, `alert_sweep_secret`) in the SQL editor; set up the cron-job.org job; then
  apply `20261115_01`. (`20261112_04` scheduled the old minute job and is superseded by `_01`
  apart from its daily `job-run-details-cleanup`.)

### Admin overhaul, Phase 3 (2026-11-14): Watchtower, the Jason feed

Plan: `JOVIS/plans/2026-11-08-tyfix-admin-phase-3.md`. Migrations `20261113_02_watchtower`
(apply before the deploy) and `20261113_03_watchtower_retention` (after `_02`).

- **Makes and sources are folded at read time** in `ledger-rules.ts` through `src/lib/canon.ts`
  (`check:canon`); the sheet is never rewritten. `canonMake` is a copy of JOVIS
  `scripts/stock_match.py` `MAKE_ALIASES`: change both together. `canonSource` holds the source
  groups Suave confirmed 2026-11-08; an unknown spelling passes through title-cased, with
  "wholesaler" read as "wholesale". `make` is lowercase; `displayMake()` puts the capitals back
  on screen (`carName`). The raw source stays on the server as `sourceRaw`: one sheet row once
  held a phone number. `toFacts()` drops `soldTo` and `sourceRaw` before a car reaches the
  browser, the model, or the snapshot.
- **Ledger snapshot.** Every good sheet read (at most one per 5 minutes, the cache) overwrites the
  one-row `ledger_snapshot`. When the sheet throws, `getLedger()` returns the snapshot with
  `source: 'snapshot'`, and Home says "From the last good copy, <time>". No snapshot
  either = the old "Sheet unreachable". Watchtower treats a snapshot differently (audit
  2026-11-15): a brief built from it opens with "Numbers as of <date>: … Check Home now for live
  numbers." (`staleNote()` in `watch/rules.ts`, added after the model's rewording so it can't be
  dropped), and car alerts (aging, floor, no price) skip until the live sheet is back, since a saved
  copy would alert on cars sold since.
- **Ask was pulled before the merge (2026-11-18)** because it timed out after a couple of
  questions on the preview. The full build (engine, tools, route, page, Home card, `check:ask`)
  is parked on branch `feat/ask` at `c6bf26c` for a future build. Its privacy rule carries over:
  leads reach the model only as named columns, never names, phones, emails or free text.
- **Watchtower** (`src/lib/watch/`), run at the end of the sweep in its own try/catch, **only when the body is `{"watch":true}`** (cron-job.org sends it; the lead trigger sends `{}`), so a burst of public leads never drives a full pass.
  Pure rules in `rules.ts` (`check:watch`); `run.ts` claims each event's key in `watch_events`
  (`ON CONFLICT DO NOTHING`), then sends unsent ones through `pushPlan()`/`shouldRelease()`.
  | Rule | Fires | Key |
  |---|---|---|
  | Aging | a car still owned at day 30, 45 or 60 (window 7 days) | `age:<stock>:<30\|45\|60>` |
  | Lead a day old | status new, no logged activity, 24 h after creation | `lead24:<id>` |
  | Overdue follow-up | `next_follow_up_at` passed by 24 h, not sold/lost/closed | `followup:<id>:<date>` |
  | No-show | 2 h past a pending or confirmed appointment | `noshow:<id>` |
  | Sold, no price | site `sold` with no `sold_price`, or a sheet sale with no profit, within 14 days of the sale date | `noprice:<stock>` |
  | Bought, not listed | `needsListing()` on day 3 to 9 after purchase | `unlisted:<stock>` |
  | Below the floor | price minus Total Into Car under `profit_floor`, first 90 days | `floor:<stock>:<price>` |
  Every rule fires only inside a window shorter than the 120-day prune, so a pruned key can never
  match again. Newsletter sign-ups never alert. **Quiet hours:** rule alerts wait 9 pm to 8 am New
  York (stored with `sent_at` null, sent at 8 am, dropped if older than 18 hours); lead rules
  push any time. **The first pass after deploy seeds itself:** with `watch_events` empty it claims
  everything already true without sending, plus a `seeded:` marker. Aging pushes at 30 and Home's
  red band at 31+ are different on purpose.
- **Briefs.** Monday from 8 am New York (`brief:weekly:<YYYY-Www>`) and the 1st
  (`brief:monthly:<YYYY-MM>`), Ty's cars only, saved in `briefs`, read on `/admin/brief`. The
  rules compute every number and write a template; the model only rewords it, and its version is
  thrown away for the template if it contains any number the template doesn't. Empty settings
  give "Set your monthly bar in Settings".
- **Business numbers** (Settings card, `saveBusinessSettings` in `admin/home-actions.ts`): one
  shared `business_settings` row, `monthly_bar` and `profit_floor` in whole dollars. Home's
  "Monthly bar" widget reads it.
- **The Jason feed** (`src/lib/jason-feed.ts`): each sent alert and brief is appended to the
  "TyFix Watchtower" sheet in TyFix's Drive (`Date | Kind | Title | Text`) with the existing
  service account, `valueInputOption=RAW` so no text can become a formula. Rows carry each
  event's `jason` text, built without names, sources, buyers or VINs (the Lot cut the Grokbot
  Lot bot already follows); the brief's best-source line is left out. Unset
  `JASON_FEED_SHEET_ID` = silent no-op. The sweep has `maxDuration = 60` for the sheet read and
  the brief's model call.
- **Order of the manual steps:** apply `20261113_02`; set `JASON_FEED_SHEET_ID` in Vercel (after
  creating the sheet and sharing it with the service account's email as Editor and the Jason
  bots as Viewer); deploy; apply `20261113_03`; set the two business numbers in Settings.

## Environment variables

`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (also the encryption seed), `GROQ_API_KEY`, `GEMINI_API_KEY`, `CEREBRAS_API_KEY`, `RESEND_API_KEY`, Turnstile keys, `GOOGLE_SERVICE_ACCOUNT_JSON`.

Phase 2 adds `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (a `mailto:`
address), generated with `npx web-push generate-vapid-keys`, and `ALERT_SWEEP_SECRET`
(`openssl rand -hex 32`, the same value as the Vault secret `alert_sweep_secret`). Without the
VAPID keys the Alerts switch says alerts are not set up; without the sweep secret the sweep
answers 401.

Phase 3 adds `JASON_FEED_SHEET_ID`, the id of the "TyFix Watchtower" sheet. Optional: without it
the Jason feed is off and everything else works.

### Intake sheet (`src/lib/intake-sheet.ts`, `src/app/api/sheet/`)

The dealership's car-intake Google Sheet is Ty's book of record: it holds the
acquisition and money columns the site never sees (purchase price, source,
title, repairs, profit). `stock_number` is the shared key between it and the
`vehicles` table, backfilled across all 83 vehicles on 2026-09-06.

`GOOGLE_SERVICE_ACCOUNT_JSON` holds the full service account JSON and the
account needs **Editor** on the sheet. Server-only — it must never reach the
browser, which is why the admin page calls `/api/sheet/link` instead of the
Sheets API directly.

Writes are governed by two rules that live in `checkLink()` so no caller can
skip them: **fill-only** (never overwrite a cell Ty typed) and **unique** (a
stock number links to exactly one row, checked case-insensitively). Run
`node --experimental-strip-types src/lib/intake-sheet.selfcheck.mts` after
touching anything in `intake-sheet.ts` — the self-check covers the write rules,
row building, the formulas and the appended-range parsing, with no network and
no credential.

#### Acquisition — the admin creates the row

A car enters the business when Ty **buys** it. Recording that purchase in the
admin (`/admin/inventory/new`, `AcquisitionStep.tsx`) is what creates both the
Supabase row and the intake-sheet row, so nobody types into the sheet to add a
car. The vehicle is saved `hidden`: it is a car the dealership owns, not yet a
car the public should see.

**Trimmed purchase card (2026-11-09).** `PurchaseFields.tsx` (Step 1, the edit
page and the batch grid) shows owner, date, source, purchase price, **Fees**
and stock # only. Title on hand, title status, what's needed, repair estimate,
notes and seller's fee came off the form: each was filled on under a quarter
of 208 sheet rows. Fees writes `extra_fees`, which Total Into Car already sums.
The six columns **stay** in the database and on the sheet, and the save payload
**omits** them rather than sending `null`, so editing an old car never wipes
what Ty recorded. The edit page shows any old values as one grey read-only line
(`legacy` state, kept out of `form` so `...form` cannot carry them).

`POST /api/sheet/intake` takes `{ vehicleIds: string[] }` and nothing else. It
re-reads every value from Supabase server-side, so nothing the browser claims
about a purchase price can reach Ty's money columns. Single is an array of one;
the batch grid sends the whole batch in one call.

Three things about the write that are easy to undo by accident:

- **`valueInputOption=USER_ENTERED`, never `RAW`.** Under `RAW` a formula is
  stored as the literal text `=SUM(...)` and a date as the string `9/7/2026`.
  Both look right in the cell and are dead to anything that adds them up.
- **Two API calls, not one.** A formula needs its own row number, and the row
  number is not known until the append returns. `syncIntakeRows()` appends,
  reads `updates.updatedRange`, then writes the formula cells. A batch pays the
  same two calls however many rows it writes.
- **The app never writes Total Into Car, days in inventory or profit as
  values.** Those three cells get formulas. The app must not assert a number Ty
  could disagree with — 44 of his 173 historical profit figures already
  disagree with the arithmetic, and those rows are left exactly as he typed
  them.

Repeat saves are safe: every stock number is checked against the sheet before
appending. One already present has its row **updated cell by cell** instead
(the edit page carries the same purchase fields, so details filled in later
reach Ty's row): a value the app knows is written, a blank in the app never
blanks a sheet cell, formula and sold columns are never touched, and where the
two disagree the app wins (decided 2026-09-14). A sync that changed nothing
reports "already matched" rather than nothing. There is no
`sheet_synced_at` column on purpose — a local flag is a second source of truth
that can disagree with the sheet, and the lookup happens in the same request
anyway. Skips and failures are always shown; a sheet write that reports nothing
looks exactly like one that worked.

**Owner (2026-09-14).** Suave buys his own cars through the dealership, so
every vehicle carries `owner` (`'tyfix'` | `'suave'`, CHECK constraint, default
`'tyfix'` because every legacy row is Ty's). The database stores the value;
the sheet's `Owner` column (Z, appended last so nothing shifted) shows the
label, mapped in `route.ts` from `VEHICLE_OWNERS` so `intake-sheet.ts` keeps
no app imports and its self-check runs under bare node. Blank on the sheet
means Ty. The sheet has no total formulas, so Suave's rows pollute nothing;
JOVIS's collector reads the column and reports one block per owner.

**The sale (2026-09-14).** `sold_price`, `sold_date`, `sold_to` live on
`vehicles`. The edit page shows "The sale" card (`SaleFields.tsx`) once a car
is marked sold; the bill-of-sale modal fills the three FILL-ONLY (a value
typed on the edit page is never overwritten by the PDF flow) and then calls
`/api/sheet/intake`. Either path writes the sheet's Sold Price / Sold Date /
Sold To cells, and Ty's `profit` and `days in inventory` formulas compute on
that row with nobody typing in the sheet. Still no profit column anywhere.

**Sold rows colour themselves (2026-09-24).** The sheet carries two
conditional-format rules, set by JOVIS's `sheet_writeback.py --fix-sold`: red
when `profit` is a negative number, else green (#b6d7a8) when Sold Price or
Sold Date holds anything. The app writes no colour. Because the sheet decides,
a sale typed by Ty colours the same way, and a sale cleared later loses its
green by itself. The inventory list's status dropdown is the third sale path:
choosing Sold opens a prompt for the sold price and writes the sheet on yes;
"only change the status" is the old behaviour.

Stock numbers come from `public.next_stock_number()` (a `security definer`
function taking a transaction-scoped advisory lock), not from `max + 1` in the
browser. The lock only serialises the read, so the **partial unique index on
`stock_number`** is what actually makes a collision impossible — a batch must
insert each vehicle before asking for the next number.

`SheetLink.tsx` and `/api/sheet/link` stay as the path for a car that entered
outside this flow. Anything added through the admin writes its own row.
