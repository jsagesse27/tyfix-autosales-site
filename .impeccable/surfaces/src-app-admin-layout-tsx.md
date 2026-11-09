---
version: 1
slug: "src-app-admin-layout-tsx"
primary_target: "src/app/admin/layout.tsx"
related_targets: ["src/app/admin/page.tsx","src/app/admin/inventory/page.tsx","src/app/admin/leads"]
---

# Surface brief: TyFix admin (`/admin`, all screens)

**Mode:** Operate. **Users:** Ty (phone, on the lot and at auction) and Suave. **Scope:** shell, Home, Leads, Quick Buy, Cars with bulk bar, Ask. Phone first (390), desktop 1440.

**Job:** Home answers "how's the month, what needs me today" in ten seconds; Quick Buy records a purchase in about half a minute; bulk edit changes many cars at once.

**Path:** code-led, built in Phase 2 straight from the design brief `JOVIS/outputs/tyfix-autosales/2026-11-09-admin-prototype-design-brief-ai-studio.md` and this contract (Suave, 2026-11-09). A Gemini prototype was made and set aside so its flaws are not copied; it is not a reference for the build.

**Unresolved:** where Home's profit trend reads from before the Phase 3 car ledger exists; web font vs system Helvetica stack on Android.

## Direction contract

THESIS: The lot read like the train you ride every day. Refuses the white-card SaaS dashboard with a blue accent that the reference shots and every admin template ship.

OWN-WORLD: NYC subway sign system. Black `#111` sign bands with a thin white outer rule for header, phone bottom bar and desktop rail; bold tight Helvetica stack in white on the band, ink on an off-white `#F2F2EF` ground; flat white panels, 1px `#D9D9D4` hairlines, 6px radius, no soft shadows; round letter bullets for navigation, dark red `#8B0000` TyFix bullet; green/yellow/red only as auction-light state.

STORY: Ty opens Home and reads the month in four tiles, each carrying its receipt; the Lot Line shows which cars to push or cut; he taps through to call a lead, record a buy, or reprice a batch.

FIRST VIEWPORT: Phone: black band with TyFix bullet, title, SAMPLE/owner switch (Ty · Suave · Both); 2×2 money tiles with change and receipt lines; the Lot Line begins; black bottom band of five bullets with Buy as the white "+". Primary action: Buy in the bottom bar.

FORM: Lot Line, candidate 7 of 7 on the grounded list (key board, windshield marker, auction run list, Buyers Guide, temp-tag paper, bodega awning, subway signage). Signature move: cars as stations on a days-on-lot strip map. Raises: every number carries its receipt; whole-cell widget snapping; one control remaps every figure; dense car list keyed by stock number; fixed first-screen budget; one motion constant (~240ms ease-out). seed:5508fd998735358f

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
