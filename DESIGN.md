---
name: TyFix Admin (Lot Line)
description: The TyFix Auto Sales back office at /admin, read like the NYC subway sign system.
colors:
  lot-band: "#111111"
  lot-ground: "#F2F2EF"
  lot-panel: "#FFFFFF"
  lot-hair: "#D9D9D4"
  lot-ink: "#111111"
  lot-muted: "#5C5C58"
  lot-line: "#8B0000"
  lot-line-deep: "#6B0000"
  lot-idle: "#333333"
  light-green: "#1E9E4A"
  light-yellow: "#F2B51B"
  light-red: "#D3302F"
  light-yellow-text: "#8A6200"
  trend-previous: "#8A8A85"
typography:
  band-title:
    fontFamily: "\"Helvetica Neue\", Helvetica, Arial, sans-serif"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  figure:
    fontFamily: "\"Helvetica Neue\", Helvetica, Arial, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.025em"
    fontFeature: "\"tnum\""
  panel-title:
    fontFamily: "\"Helvetica Neue\", Helvetica, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 700
  body:
    fontFamily: "\"Helvetica Neue\", Helvetica, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
  caption:
    fontFamily: "\"Helvetica Neue\", Helvetica, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 400
  label:
    fontFamily: "\"Helvetica Neue\", Helvetica, Arial, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    letterSpacing: "0.04em"
rounded:
  panel: "6px"
  round: "9999px"
spacing:
  hair: "1px"
  tile: "12px"
  page: "16px"
  page-desktop: "24px"
  touch: "44px"
components:
  button-primary:
    backgroundColor: "{colors.lot-line}"
    textColor: "{colors.lot-panel}"
    rounded: "{rounded.panel}"
    padding: "8px 20px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.lot-line-deep}"
  button-outline:
    backgroundColor: "{colors.lot-panel}"
    textColor: "{colors.lot-ink}"
    rounded: "{rounded.panel}"
    padding: "8px 20px"
    height: "44px"
  button-outline-hover:
    backgroundColor: "{colors.lot-ground}"
  input-field:
    backgroundColor: "{colors.lot-panel}"
    textColor: "{colors.lot-ink}"
    rounded: "{rounded.panel}"
    padding: "10px 14px"
  panel:
    backgroundColor: "{colors.lot-panel}"
    rounded: "{rounded.panel}"
    padding: "16px"
  money-tile:
    backgroundColor: "{colors.lot-panel}"
    textColor: "{colors.lot-ink}"
    padding: "{spacing.tile}"
  sign-band:
    backgroundColor: "{colors.lot-band}"
    textColor: "{colors.lot-panel}"
  route-bullet:
    backgroundColor: "{colors.lot-idle}"
    textColor: "{colors.lot-panel}"
    rounded: "{rounded.round}"
    size: "30px"
  route-bullet-active:
    backgroundColor: "{colors.lot-line}"
    textColor: "{colors.lot-panel}"
  route-bullet-buy:
    backgroundColor: "{colors.lot-panel}"
    textColor: "{colors.lot-ink}"
    rounded: "{rounded.round}"
    size: "36px"
  pill:
    backgroundColor: "{colors.lot-panel}"
    textColor: "{colors.lot-muted}"
    rounded: "{rounded.round}"
    height: "44px"
  pill-selected:
    backgroundColor: "{colors.lot-ink}"
    textColor: "{colors.lot-panel}"
---

# Design System: TyFix Admin (Lot Line)

**Scope.** This file covers the admin only: `/admin` and everything under it, the "Lot Line" world. The public website has its own reference, `design-system/tyfix-auto-sales/MASTER.md`, and is out of scope here. Lot Line styles live under the `.lot` root in `src/app/globals.css`, so they never reach the public site.

**Recorded from:** the shipped code on branch `feat/admin-phase-2` (2026-11-13). Sources for the world: the direction contract `.impeccable/surfaces/src-app-admin-layout-tsx.md` and the brief `JOVIS/outputs/tyfix-autosales/2026-11-09-admin-prototype-design-brief-ai-studio.md`. Where the build and those two disagree, this file records the build and says so.

## Overview

**Creative North Star: "The Lot Line"**

The admin reads like the subway sign system Ty sees every day: black sign bands with a thin white rule, bold tight Helvetica, round letter bullets for places, and green, yellow and red lights that only ever mean state. Inside the bands it is a plain working tool on an off-white ground, with flat white panels, 1px hairlines and 6px corners. The subway language lives in the type, the colour, the bands and one signature element, the Lot Line strip map. It never turns into costume: no station tiles, no train pictures, no MTA marks.

Density is set for one thumb on a phone at the auction. Every touch target is at least 44px, money and counts use tabular figures, and every number carries a receipt line that says what it counts and what is missing. Desktop widens the same system: the bottom bar becomes a black side rail, sheets become right-hand drawers, and the Lot Line strip runs horizontally.

**Key Characteristics:**
- Black sign bands (header, phone bottom bar, desktop rail) with a thin white rule near the outer edge.
- One type family, the system Helvetica stack, bold and tight for titles and figures.
- Round letter bullets as the navigation mark; dark red marks the TyFix bullet and the current place.
- Auction lights (green, yellow, red) as state only.
- Flat white panels on an off-white ground, 1px hairlines, 6px corners, no shadows on panels.
- One motion speed for transitions, 240ms ease-out, and none when the viewer asks for reduced motion.

## Colors

A near-black and off-white sign palette with one brand red and three state lights.

### Primary
- **TyFix Line Red** (`lot-line`): the TyFix bullet, the active nav bullet, primary buttons, input focus border, every `:focus-visible` outline, the current step on a lead's status path, and the current-period line on the profit trend. Same value as the public site's brand red.
- **Deep Line Red** (`lot-line-deep`): primary button hover only. It comes from the public `--color-primary-dark` through the shared `btn-admin` class.

### Tertiary (state lights)
- **Light Green** (`light-green`): on track. Lot Line cars 0 to 20 days on the lot, leads due later, a rising change.
- **Light Yellow** (`light-yellow`): watch. Lot Line cars 21 to 30 days, leads and appointments due today, cars waiting to be listed.
- **Light Red** (`light-red`): act. Lot Line cars 31 days and over, overdue leads, the leads-due badge, a falling change, loss rows, and failure messages.
- **Light Yellow, text form** (`light-yellow-text`): the readable form of yellow on white, used for data warnings in receipt lines ("3 without cost", "1 row differs") and in the Leads inbox. It is a literal in the components today, not yet a CSS custom property.

### Neutral
- **Sign Band Black** (`lot-band`): header band, phone bottom bar, desktop rail, sheet headers, the trend tooltip and the leads selection bar.
- **Lot Ground** (`lot-ground`): the page behind everything, and the body of the Add widget drawer and lead panel.
- **Panel White** (`lot-panel`): panels, tiles, list rows, sheets, outline buttons.
- **Hairline** (`lot-hair`): every border and divider, always 1px. The tile grid draws its dividers by showing this colour through a 1px gap.
- **Ink** (`lot-ink`): main text, the Lot Line track, station dot rims, the selected pill.
- **Muted** (`lot-muted`): labels, receipt lines, secondary text, axis labels.
- **Idle Grey** (`lot-idle`): bullets that are not the current place.
- **Previous Period Grey** (`trend-previous`): the dashed last-period line on the profit trend.

On the black band, secondary text uses white at 55 to 80 percent opacity; group titles sit at 55 percent, idle links at 70 to 80 percent.

### Named Rules
**The Auction Light Rule.** Green, yellow and red mean state and nothing else. They are never decoration and never tinted toward the brand red. If a colour is not telling Ty that something is fine, needs watching or needs action, it is not a light.

**The One Red Rule.** Dark red belongs to the TyFix line: the brand bullet, the current place, the primary action and focus. A second red for emphasis does not exist.

## Typography

**Display Font:** "Helvetica Neue" (with Helvetica, Arial, sans-serif)
**Body Font:** the same stack. The admin loads no web fonts.

**Character:** one bold grotesk doing every job, the way a sign system does. Hierarchy comes from size and weight, never from a second family.

### Hierarchy
- **Band title** (700, 26px on phone, 20px from 1024px, line-height 1.25, -0.025em): the screen name in the top band, next to its bullet.
- **Figure** (700, 28px, line-height 1.25, -0.025em, tabular): the four money tiles and widget headline numbers.
- **Panel title** (700, 15px): panel headings beside a 26px bullet; car names in the Lot Line.
- **Body** (400 or 700, 14px): list rows, sheet details, buttons.
- **Caption** (400, 12px): sub-lines under list rows; the receipt lines in tiles drop to 11px.
- **Label** (700, 11px, uppercase, 0.04em, muted): the sign-system caption over every field, group and zone (`lot-label`).

All money and counts use tabular figures. Headings inside `.lot` default to -0.02em; the band title and figures set Tailwind's tight tracking (-0.025em).

### Named Rules
**The Receipt Rule.** Every figure carries a receipt line under it in 11px muted text: whose cars, which period, which source ("Ty's sheet profit"), and what is incomplete. A partial total never stands alone.

## Layout

Phone first. The window scrolls; `<main>` never does. A second scroller on `<main>` made iPhone swipes stall unless they began in the right spot, so `<main>` uses `overflow-x: clip`. For the same reason `html` and `body` use `overflow-x: clip`, never `hidden`: `hidden` on both makes `body` the scroll box and unpins every `sticky` element, site-wide. Browsers without `clip` (pre-Safari 16) fall back to `hidden`.

- **Phone:** sticky top band, content with 16px side padding, a fixed five-slot bottom bar. Content carries bottom padding of 6.5rem plus the safe-area inset so the last row clears the bar.
- **Desktop (1024px and up):** a sticky black rail 256px wide on the left, the band across the content area, 24px content padding, no bottom bar.
- **Home:** capped at 1200px wide, sections 16px apart. The four money tiles sit 2 by 2 on phone and 4 across on desktop. Widgets sit one column on phone and two on desktop.
- **Touch:** every control is at least 44px tall; bottom bar slots are 60px.
- **Spacing rhythm:** 4px steps from Tailwind. Tiles pad 12px, panels 16px, gaps between panels 16px.

## Elevation & Depth

Panels are flat. Depth comes from the ground and panel contrast and the 1px hairline. A layer that floats over the page (a bottom sheet, a drawer, the trend tooltip, the leads selection bar) carries one shadow and sits over a 40 percent black scrim when it is modal.

### Shadow Vocabulary
- **Sheet lift** (`box-shadow: 0 -8px 24px rgba(0,0,0,0.25)`): bottom sheets on phone (More, car sheet, Add widget, lead panel, missing-price sheet).
- **Drawer lift** (`box-shadow: -8px 0 24px rgba(0,0,0,0.2)`): the lead panel as a right drawer on desktop.
- **Float** (`box-shadow: 0 6px 16px rgba(0,0,0,0.25)` on the tooltip; `0 8px 24px rgba(0,0,0,0.3)` on the leads selection bar): small layers above content.
- **Highlight ring** (`box-shadow: 0 0 0 3px` TyFix line red, fading to none over 1200ms): a widget just added to Home (`lot-flash`).

### Named Rules
**The Flat Panel Rule.** A panel that sits in the page has no shadow. Only a layer that floats above the page casts one.

## Shapes

One corner: 6px, on panels, buttons, inputs, list rows, photo squares, the tooltip and the top of bottom sheets. Desktop drawers are square because they meet the window edge. Perfect circles are kept for bullets, Lot Line stations, light dots, pills and the badge. Lines are 1px hairlines everywhere except the Lot Line track, which is 6px solid ink.

## Components

### Buttons
- **Shape:** 6px corners, at least 44px tall, bold 14px.
- **Primary** (`btn-admin`): TyFix line red with white text, padding 8px 20px. Hover deepens the red; no lift, no glow.
- **Outline** (`btn-admin-outline`): white with a hairline border and ink text. Hover turns the fill to the ground colour and the border to ink.
- **Focus:** a 2px TyFix red outline, offset 2px, on every focusable element inside `.lot`.
- **Icon buttons:** 44 by 44px, muted or white-at-80-percent on the band, lucide line icons at 16 to 22px.

### Chips
- **Pills** (owner switch: Ty, Suave, Both; Leads filters): 44px tall, fully round, bold 14px. Unselected: white with a hairline border and muted text. Selected: ink fill with white text, `aria-pressed` or `aria-selected` set.
- **Type chip** (Leads rows): ground fill, 11px bold uppercase muted, fully round.

### Cards / Containers
- **Panel** (`admin-card`): white, 1px hairline, 6px corners, no shadow. Home panels pad 16px and open with a 26px idle bullet and a 15px bold title, with an action on the right.
- **Money tile:** four white cells inside one hairline frame, divided by 1px gaps that show the hairline colour. Each tile: label, figure that counts up, a change line ("▲ $1,240 vs Oct" in green or red, "same as Oct" in muted), then the receipt line. A sheet that cannot be read shows "Sheet unreachable", never a stand-in number.

### Inputs / Fields
- **Style** (`input-field`): white, 1px hairline, 6px corners, padding 10px 14px, the Helvetica stack.
- **Focus:** border turns TyFix red with a 2px ring of the same red at 25 percent.
- **Error:** a white panel with a red border and bold red text, `role="alert"`.

### Navigation
- **Sign band** (`lot-band`): black, white text. `lot-band-top` draws a 1px white rule 4px below the top edge; `lot-band-bottom` draws it 4px above the bottom edge, above the safe-area inset. Sheet and drawer headers reuse the top band.
- **Top band:** the current screen's bullet (30px, red) and its title; Clear Cache on the right.
- **Desktop rail:** the TyFix "T" bullet and "TyFix Auto Sales / Admin" at the top, then four groups (Today, Cars, Site, Business), each item a 26px bullet and a bold label. The current item gets a red bullet and a 10 percent white fill. View live site and Sign out at the foot.
- **Phone bottom bar:** five slots in a grid, each a 30px bullet over an 11px bold label: H Home, L Leads, Buy, C Cars, M More. Buy is the white 36px "+" bullet with ink text, larger because recording a purchase is the most urgent job. Leads carries a red count badge of leads due or overdue, capped at "99+", with a screen-reader phrase. More opens a bottom sheet with every nav group.
- **Active item:** `activeItem()` in `src/app/admin/nav.ts` picks the longest matching href, so `/admin/inventory/new` is Buy, not Cars.

### Route Bullets
Perfect circles with one bold white letter, sized 26 to 36px, the letter at half the diameter. Tones: idle grey, TyFix red (the brand bullet and the current place), and white with ink (Buy only). Bullets are `aria-hidden`; the label beside them carries the name.

Letters may repeat across groups (A, C and S each appear twice). The group title tells them apart, and the label beside every bullet carries the name. Within one group a letter is never used twice.

### The Lot Line (signature)
Every car still owned is a station on a strip map, coloured by days on the lot: 0 to 20 days green, 21 to 30 yellow ("push it"), 31 and over red ("cut it"). Cars with no purchase date sit in their own list.
- **Phone:** three zone lists, each headed by a light dot, the zone label and a count, with a 6px ink track down the left. Each station is a 20px circle with a 4px ink rim filled with its light, then the car name in bold, a muted line (stock number, state, owner when not Ty) and the days in bold on the right.
- **Desktop:** the same lists in three columns, plus a horizontal strip above them: the track across the panel, zones shaded at 7 percent of their light, stations placed by days. The strip is `aria-hidden`; the lists carry the names so labels never collide.
- **Car sheet:** tapping a station opens a bottom sheet on phone or a 400px right drawer on desktop, with a band header (stock number and car), a two-column detail list, and "Edit price" and "Open in Cars".

### Sheets and Drawers
On phone a layer rises from the bottom with 6px top corners and safe-area padding; from 1024px the same layer becomes a full-height drawer on the right (400 to 460px) or, for small sheets, a centred panel. All are `role="dialog"` with `aria-modal`, close on Escape and on a scrim tap, and open under a band header. The Add widget drawer slides in with `lot-slide`.

### Home widgets
Widgets are added from the Add widget sheet or drawer and ordered with up, down and remove buttons; a new widget flashes the highlight ring. There is no drag and drop.

### Cars list
`/admin/inventory`. Filter pills (All, Active, Hidden, Sold, To list) in a `role="tablist"` row, the same pill as Leads; To list carries a yellow dot while its count is above zero, the only light on the screen. One flat panel: hairline rows on phone, a table with `lot-label` headers from 768px. Listing status is a plain 44px select reading Active, Hidden, Sold, with no light, because a listing state is a fact, not something to act on. Row actions are 44px muted icons, each with an `aria-label` naming the car. Choosing Sold opens the small sheet. Save results show as typed lines (`Notices.tsx`): a light dot for the tone and ink text, `role="alert"` when any line failed. The bulk edit bar floats as a white panel with the Float shadow.

The car screens (edit, Buy, Batch Add) follow the same rules: 15px panel titles, `lot-label` captions, and status lines through `Notices` with no browser pop-ups; a line stays until the next action. Edit photos carry a black HERO chip and an always-visible 44px delete. The VIN override is the small sheet. Batch Add groups its purchase columns with a ground fill and a hairline, and marks a value to check (price 0, mileage 0 or 100,000) with a yellow-light border.

### Loading skeleton
`admin/loading.tsx` shows the instant a tab is tapped: the four-tile frame and two panel blocks in white with hairlines, pulsing only under `motion-safe`, with `role="status"`, `aria-busy` and a screen-reader "Loading".

### Motion
One constant for transitions and entrances: 240ms ease-out (`lot-reveal`, a 6px rise and fade for tiles, staggered 60ms; `lot-slide`, a 24px rise for sheets; colour transitions on buttons and nav). Under `prefers-reduced-motion: reduce`, every transition and animation inside `.lot` drops to 0ms and the count-up shows the final value at once.

### Screen-reader patterns
- Counted-up figures render the moving number `aria-hidden` and the final value in `sr-only` beside it.
- The profit trend chart is `role="img"`; its data is repeated as a real table inside an `sr-only` wrapper div. Put `sr-only` on the wrapper, never on the `<table>`: a table ignores the 1px height and stretches the page.
- Light dots and bullets are `aria-hidden`; the text next to them says the state.

### App icon
`public/icons/admin-icon.svg` is the source: the red TyFix "T" bullet on the black band with its white rule. `admin-192.png`, `admin-512.png` and `apple-touch-icon.png` are rendered from it with sharp (`density: 300`); the command is in the repo `CLAUDE.md` under "Installable admin". Edit the SVG and re-render; never edit the PNGs. The manifest (`public/admin.webmanifest`) uses the band black as theme colour and the ground as background.

## Do's and Don'ts

### Do:
- **Do** put new admin styles under the `.lot` root so the public site never inherits them.
- **Do** build every panel flat: white, 1px `lot-hair` border, 6px corners.
- **Do** give every money figure tabular numerals and a receipt line naming owner, period, source and what is missing.
- **Do** use 240ms ease-out for every transition, and let `prefers-reduced-motion` take it to zero.
- **Do** open secondary detail as a bottom sheet on phone and a right drawer on desktop, with a band header.
- **Do** keep every control at least 44px tall.
- **Do** put `sr-only` on a wrapper div, never on a `<table>`.
- **Do** use `overflow-x: clip`, never `hidden`, on `html`, `body` and `<main>`.

### Don't:
- **Don't** use green, yellow or red for anything but state.
- **Don't** load a web font; the admin runs on the system Helvetica stack.
- **Don't** put a shadow on a panel that sits in the page.
- **Don't** use blue, gradients, glass or blur.
- **Don't** dress the admin as the subway: no station tiles, train art, MTA letters or logos.
- **Don't** show a backup or partial number as the whole when the sheet cannot be read.

## Known gaps (not part of the system)

These are in the shipped admin but are not rules to copy.

- **Phase 1 pages borrow the look.** Appointments, Sections and other pages built before Phase 2 pick up Lot Line only through the shared `admin-card`, `btn-admin` and `input-field` classes. They still carry emoji status marks, soft shadows (`shadow-sm` to `shadow-lg`) and slate and grey labels.
- **`VinScannerButton.tsx` keeps Phase 1 classes** because the public trade-in form shares it. Its pop-overs need their own pass.
- **Settings is not rebuilt.** It still uses the Phase 1 layout inside the new shell.
- **Green as small text fails contrast.** Light green on white is about 3.5:1, under AA for the 12px change line and the "Later" group label.
- **Change arrows are text glyphs** (▲ ▼), not icons.
- **Motion is not yet one constant.** The figure count-up runs 600ms and the highlight ring 1200ms; most sheets appear without the slide.
- **Red also marks destructive actions** (Delete, Sign out), outside its state role.
