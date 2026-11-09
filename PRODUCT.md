# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two people use the admin (`/admin`):

- **Ty**, the dealer and owner of TyFix Auto Sales. He uses it on his phone, on the lot, at auction and between deals. He records car purchases, lists cars, reprices them, marks sales and calls leads. He is not technical and will not open a tool that makes him hunt.
- **Suave**, who builds and runs the system and also buys his own cars through the dealership. Every vehicle carries an owner (`tyfix` or `suave`), so any money figure has to say whose cars it counts.

Both admins get every alert. There is no wider team, and no lead assignment or claim system.

The public site serves car buyers in Brooklyn and NYC. That audience is out of scope for this record, which covers the admin.

## Product Purpose

The admin replaces Ty's hand-kept intake sheet. A car enters the business when Ty records the purchase here, and the Google Sheet row is written from it. Nobody types into the sheet to add a car.

The overhaul (explore doc `JOVIS/plans/explore-2026-11-08-tyfix-admin-overhaul.md`) turns the admin into the place Ty and Suave run the lot from, in six parts:

1. **Home.** Tiles for money in stock, sold this month, profit this month and leads waiting, each with "vs last month" and an owner filter (Ty, Suave, both). A profit trend, a lot board (one light per car by days on the lot), a Today list (calls due, cars to list, appointments), an Ask card and an Add widget drawer.
2. **Fast car entry.** Quick Buy (Step 1 of adding a car) records the purchase: VIN scan, owner, date, source, price, one Fees box. The car is saved hidden and waits in the **To list** view until it has an asking price and photos.
3. **Bulk edit.** Tick cars, then change price (set, raise or lower by dollars or percent), status (Active or Hidden) or label in one action. Price changes reach the sheet's Asking Price.
4. **Leads inbox and push alerts.** Every lead source in one list, tied to its car where one exists, with a status path, one next follow-up date and a call and note log. Push alerts to both phones, with a louder second alert when nobody opens a lead within 15 minutes.
5. **Ask.** A chat box for the two admins. It answers questions such as "most profitable month for Honda?" from the data, always shows the figures it used, and draws a chart where one helps.
6. **Watchtower.** Rule-based checks that speak up on their own: instant alerts, a Monday brief and a monthly read against Ty's bar. Rules decide what is true; the AI only writes the wording.

Success means Ty can open Home on his phone and know in ten seconds:

1. **How the month is going:** money tied up in unsold stock, sales this month, profit this month.
2. **What needs him today:** leads to call, cars to list, cars that have sat too long.

Shipped so far (branch `feat/admin-phase-1`, 2026-11-09): the trimmed purchase card, To list and bulk edit, in the current look. The new look arrives in Phase 2.

## Positioning

This is a used-car flipper's back office. Cars are bought at auction or wholesale (Nepa, Adesa, Mike wholesale, Sonny and others), repaired, listed and sold for cash. Profit per car and days held are the numbers that matter, not a sales pipeline in the SaaS sense. A generic CRM tracks deals. This one tracks cars and the money in each of them.

## Operating Context

- **Phone first.** Layouts start at phone width. Dense tables need a card form on small screens. The admin becomes installable to the home screen in Phase 2; push on iPhone only works after that (iOS 16.4 and later).
- **Customizable Home.** The user adds, removes and orders widgets from a catalog in an Add widget drawer.
- **The Google Sheet.** The intake sheet stays the dealership's book of record and is written by the app. Its formula cells (Total Into Car, days in inventory, profit) are Ty's, and the app never writes numbers into them.
- **Leads** arrive from the site forms, the chatbot, appointment bookings, trade-in requests and AutoConnect. Each can point at a specific vehicle.
- **Sales** are recorded three ways: the bill-of-sale flow, the edit page's sale card, and the inventory list's Sold prompt. Bulk edit never marks a car sold.
- **Jason**, Ty's Grok Bot chief of staff, sits beside the admin. Watchtower's brief and alerts feed a TyFix Google Doc his bots read, with source, auction, seller, buyer and VIN left out.

## Capabilities and Constraints

- Next.js App Router, React, Tailwind CSS v4, Supabase, deployed on Vercel. See `CLAUDE.md` for the client split (public vs admin vs server).
- Installed UI libraries: framer-motion and lucide-react. There is no chart library and no drag-and-drop library yet.
- The purchase card asks for owner, date, source, purchase price, Fees (`extra_fees`) and shows the stock number. Title, title status, what's needed, repair estimate, notes and seller's fee stay in the database and on the sheet but are no longer on the form.
- **Profit of record is Ty's sheet `profit` column** (since 2026-10-02, confirmed 2026-11-09). 42 of 192 sold rows disagree with sold price minus cost; those rows are flagged, never corrected by the app.
- **Known data gaps:** older vehicles and some recent sales are missing prices or dates. A money figure must show when it counts incomplete rows, never present a partial total as the whole.
- Lead statuses move from `new / contacted / closed` to six (new, contacted, appointment, showed, sold, lost with a reason) with one `next_follow_up_at` per lead. Scheduled for Phase 2.
- Ask reads through a structured lookup the app runs, read-only, with lead free text (messages, notes) kept out of what the AI sees. Every answer shows its figures.
- Ty's monthly bar (rent plus payroll) and per-car profit floor are settings he fills in. Neither figure is on record yet.
- **Out of scope:** the public website, anything that messages customers on its own, email alerts (parked 2026-11-08), buyer records, review asks, market pricing data.
- CSP is hand-maintained in `next.config.ts`. Any new external script, font or fetch target needs an entry there.

## Brand Commitments

- Name: **TyFix Auto Sales**, Brooklyn. The admin carries this brand only.
- The logo and live site use dark red (#8B0000). `design-system/tyfix-auto-sales/MASTER.md` lists a blue primary the site never shipped; do not treat it as brand truth.
- **The admin has its own visual world**, designed fresh in the 2026-11 design round. The webinar's Street Type world belongs to the webinar admin only.
- **Auction lights** (green, yellow, red) mark state across the admin and are never recolored into the brand palette.

## Evidence on Hand

- Real vehicle, lead, appointment and bill-of-sale data in Supabase; Ty's intake sheet for money.
- **Layout and interaction references** (third-party, reference only): `JOVIS/reference/Dashboard UI.webp` and `JOVIS/reference/Dashboard UI vid.mp4`, a dashboard shot for a brand called Shopeers. They show a light layout with a sidebar, KPI tiles with change-vs-last-period badges, a trend chart whose hover shows a guide line and a this-period vs last-period tooltip (last period dashed), a data table, a weekday bar chart, an Add Widget drawer from the right where a widget is dragged onto the dashboard, an AI assistant card whose orb changes state when its input is focused, numbers that count up and a staggered load-in. **Never use Shopeers' name, logo, assets, copy or brand colour (its blue).** Take structure and behaviour only.
- No admin mockups exist yet.
- Never fabricate figures in a design. Use real data or placeholders that are plainly marked as such.

## Product Principles

1. **Money first, and honest.** Every money number says what it counts (whose cars, which period) and flags incomplete data.
2. **One thumb, ten seconds.** The primary answers are readable on a phone without scrolling or tapping.
3. **The app writes the sheet, the sheet stays Ty's.** No design may imply the app overrides Ty's formulas or his profit figures.
4. **Cars are the unit.** Leads and follow-ups hang off a vehicle wherever one exists.
5. **Build for two users.** No team features until a third person exists.
