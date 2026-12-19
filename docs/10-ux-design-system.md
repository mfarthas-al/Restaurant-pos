# 10 — UI/UX Design System & Screen Structure

Status: Draft for review · Visual mockups/wireframes follow in Phase 2 (clickable prototype); this document sets the system and the information architecture.

## 1. Design principles
1. **Speed first** (POS): primary actions reachable in one tap; no modal stacks deeper than one; optimistic UI with local engine.
2. **Glanceable status**: colour + icon + label, never colour alone; timers everywhere time matters.
3. **Role-specific surfaces**: each app shows only what that role needs.
4. **Calm density**: back office is information-dense but structured (tables, filters, drill-down), not card soup.
5. **Forgiving**: undo for non-financial actions; clear confirmation for irreversible financial ones (void/refund) with reason capture.
6. **Bilingual-ready**: layouts tolerate 30–40% longer Sinhala/Tamil strings; fonts with full Sinhala/Tamil coverage.
7. **Works in harsh environments**: kitchens (glare, distance, greasy fingers) → large type, dark theme, big bump targets.

## 2. Design tokens
### 2.1 Colour (light theme; dark theme mirrors with adjusted luminance — KDS defaults to dark)
| Token | Value | Use |
|---|---|---|
| `brand-600` | #0F766E (deep teal) | Primary actions, focus |
| `brand-700` | #115E59 | Pressed |
| `brand-50` | #F0FDFA | Selected backgrounds |
| `accent-500` | #F59E0B (saffron) | Highlights, promos (sparingly) |
| `neutral-950…50` | slate scale #0B1220 → #F8FAFC | Text, surfaces, borders |
| `success-600` | #16A34A | Paid, Ready, Available |
| `warning-500` | #EAB308 / text #854D0E | Waiting, approaching delay |
| `danger-600` | #DC2626 | Void, delayed, errors |
| `info-600` | #2563EB | Sent, in progress |
| `purple-600` | #7C3AED | Reserved |
| Table status | Available green · Ordering blue · Waiting amber · Served teal · Ready-to-close purple · Cleaning grey-striped · Reserved purple outline | |
All text/background pairs ≥ 4.5:1 (body) / 3:1 (large, ≥ 24 px); validated in CI with token contrast tests.

### 2.2 Typography
- UI: **Inter** (Latin) + **Noto Sans Sinhala** + **Noto Sans Tamil** (fallback stack, matched x-height); numerals tabular for prices/totals (`font-variant-numeric: tabular-nums`).
- Scale (rem @16px): 12 caption · 14 body-sm · 16 body · 18 POS item · 20 title · 24 h2 · 30 h1 · 36 totals · KDS 20–28 base adjustable.
- Weight: 400 body, 500 labels, 600 headings/prices, 700 totals.

### 2.3 Spacing, radius, elevation, motion
- 4-pt grid (4, 8, 12, 16, 24, 32, 48).
- Radius: 6 (inputs), 10 (cards/tiles), 16 (sheets).
- Elevation: 3 levels (flat, raised, overlay) — kitchen screens flat only.
- Motion: 120–200 ms ease-out; no motion on KDS except new-ticket flash; respects reduced-motion.
- Touch targets: ≥ 48 px (back office touch), **≥ 56 px POS**, ≥ 64 px KDS bump.

## 3. Component library (`packages/ui`)
Primitives: Button (primary/secondary/ghost/danger; sizes sm/md/lg/xl-touch), IconButton, Input, NumberPad, MoneyInput, QuantityStepper, Select/Combobox, Checkbox, Radio, Switch, SegmentedControl, Tabs, Badge/StatusPill, Tooltip, Toast, Dialog, Sheet (side/bottom), Drawer, Popover, Menu, DataTable (virtualised, column config, sticky totals), Pagination, DateRangePicker (presets: today, yesterday, this week, business day), EmptyState, Skeleton, ErrorState, Banner (connectivity), Avatar, Timer, Kbd.
Domain components: ProductTile, CategoryRail, ModifierSheet (groups with min/max validation), CartLine, CartTotals, TenderPad, OrderTab, HeldOrdersList, TableTile & FloorPlanCanvas, KotCard, KdsColumn, DeliveryCard, DispatchBoard, RiderChip, ShiftSummary, DenominationCounter, ReceiptPreview, JournalLinesTable, ReconcileMatcher, SyncStatusIndicator, ManagerOverrideDialog, PermissionGate, BranchSwitcher.
States for every data view: loading (skeleton), empty (with next action), error (retry + support code), offline (cached data badge), no-permission.

## 4. Applications & navigation
| App | Device | Navigation |
|---|---|---|
| **POS** | 15" touchscreen 1366×768+ / 1920×1080; tablet landscape | Single main screen; top bar (branch, user, shift, sync status, order tabs); left: order-type switch + category rail; centre: product grid; right: cart & totals & Pay; secondary screens via top-bar icons: Tables, Orders (active/held/ready), Deliveries, Shift, More |
| **Waiter** | Phone/tablet portrait | Bottom tabs: Tables · Orders · Ready · Me |
| **KDS** | 21–32" landscape, tablets | Full-screen ticket columns; header: station, clock, counts, all-day toggle; footer: recall/history |
| **Order-ready display** (QSR) | TV | Two columns: Preparing / Ready numbers |
| **Rider** | Phone | List of assignments → detail (call, map link, status buttons, COD confirm) |
| **Back office** | Desktop/laptop/tablet | Left sidebar grouped by role: Dashboard · Sales/Orders · Menu · Inventory · Purchasing · Customers · Delivery · Staff · Expenses · Accounting · Reports · Settings · Integrations; branch switcher; global search (⌘K) |
| **Platform admin** | Desktop | Tenants · Plans · Billing · Support · System health |

## 5. Screen inventory (wireframe list for Phase 2)
**POS:** Login/PIN · Shift open · Main order screen (counter mode / dine-in mode / delivery mode) · Modifier sheet · Combo builder · Customer lookup & address (delivery) · Discount sheet · Split bill · Payment (tender pad, split tender) · Receipt/print/share · Held & active orders · Ready queue · Tables floor plan · Table detail · Void/refund with reason + manager override · Shift drawer actions · X/Z report · Shift close (blind count) · Settings (printer test) · Offline banner states.
**KDS:** Station view · Expo view · All-day counts · History/recall · Settings (layout, sounds).
**Delivery:** Dispatch board · Zone editor (list + map) · Rider list/profile · Rider settlement.
**Back office:** Owner dashboard (multi-branch sales today vs last week, labour %, food cost %, top items, alerts) · Branch manager dashboard · Orders explorer · Menu editor (product form with variants/modifiers/recipe/price lists/branch overrides tabs) · Menus & schedules · Price change approvals · Inventory items · Stock on hand · Stock documents (receive, adjust, waste, transfer, count) · Recipe editor with live costing · Suppliers · Requisitions/POs/GRNs/Bills/Payments · Customers & profile · Loyalty · Employees & roles matrix editor · Expenses & approvals · Reports catalogue + report viewer · Accounting: CoA, journals, journal entry form, GL, AR, AP, bank accounts & reconciliation, periods, tax settings, tax invoices, VAT report, posting exceptions · Integrations: QBO settings (connection, preferences, mappings, history, errors, reconciliation) · Settings: business, branches, order types, taxes & charges, receipts templates, numbering, printers/devices/stations/routing, payment methods, notifications, business hours.

## 6. Key interaction specs
- **Add item:** tap tile → if no required modifiers: added (qty +1 on repeat tap, haptic/visual pulse); else ModifierSheet opens with required groups first, "Add" disabled until valid, price updates live.
- **Pay:** Pay button shows total; TenderPad with quick amounts; split tender adds rows; "Card" asks for approval code (optional/required by config) + last 4; completion auto-prints and returns to fresh order in counter mode (< 1 s).
- **Manager override:** inline dialog "Manager approval needed for: Void 1× Chicken Burger (Rs 1,200)" → PIN pad → reason → done; no navigation.
- **Connectivity banner:** green dot online; amber "LAN mode — 23 items waiting to sync"; red "Standalone — kitchen screens unavailable, printing tickets".
- **KDS:** tap item to mark done (tap again to undo); full-width 64 px Bump button per ticket with Undo; recall from the Completed screen with a reason; timers amber at 75 % / red at 100 % of target; new ticket chime + 2 s highlight; void/cancel tickets ask Not started / Made → waste and the tone repeats until answered; allergy notes as a red banner (DEC-067, DEC-071, DEC-072).

## 7. Responsive & accessibility
- Breakpoints: 360 (phone), 768 (tablet), 1024 (small POS), 1366 (POS/laptop), 1920 (large).
- POS optimised 1024–1920 landscape; waiter & rider mobile-first; back office fully usable ≥ 1024, read-mostly on tablet/phone (owner dashboard mobile-first).
- WCAG 2.2 AA: keyboard navigation in back office, focus rings, aria labels, screen-reader names for status pills, no colour-only status.

## Phase 2 · Group 1 (cashier POS) design notes, revision 2

Designs: https://claude.ai/artifact/Avk2WXETwNr1zSqMQo3YEJ (22 boards, clickable). Review outcomes recorded as DEC-056 to DEC-059 (doc 13).

**Kitchen-send and line-state rule (DEC-056):** pay-first orders go to the kitchen when payment completes; pay-later orders on **Send to kitchen**. Not sent → Remove (no approval); sent, not paid → Void (reason + manager PIN); paid → Refund (reason + manager PIN). The cart line editor shows this rule with the current state highlighted.

**Tap counts** (terminal default order type Takeaway, Meals category open; a "tap" is one touch on a target; typing a code is listed separately):

| Scenario | Taps | Sequence |
|---|---|---|
| A · Single meal, cash | **4** | Meal tile → Add meal → Pay → note handed over (sale completes, receipt prints, drawer opens, kitchen gets it, next order opens) |
| B · Family order: 2 meals + extras, card, dine-in | **19** + approval code | Dine-in → meal → Large → Cola → Customise burger → extra cheese → Save → Add meal → 2nd meal → Orange soda → Add meal → Sides → Cheese fries → Desserts → Sundae ×2 → Pay → Card → Approved |
| C · Takeaway with hold and resume | **14** (13 without a hold label) | Burgers → Spicy burger → No onion → Add → Drinks → Cola → Hold → label → Hold and start next … later: order tab → Sides → Fries → Pay → Exact |

The card approval code stays required (DEC-060). If B is too slow in the pilot, add "same meal again" (saves 3–4 taps per repeated meal) or a "×2" on the meal builder.

**Screen size:** the order screen is designed for 1366×768 and checked at 1024×768 (rail 150 px, cart 350 px, 3 product columns, branch and user names hidden in the top bar).

**Failure states in R1:** branch hub down (selling paused, open order kept on screen), receipt printer out of paper (sale stays complete, receipt queued, station tickets shown on the Packing KDS), card declined (attempt logged, amount still due), PIN locked after 5 wrong tries (manager unlocks).

## Phase 2 · Group 2 (kitchen) design notes

Canvas (15 boards, revision 2): https://claude.ai/artifact/GUkgCGd5azLw6frNRu5oni. Decisions DEC-065–073 (approved).

- **Screens:** Grill station, Packing/expo, Completed and recall, ticket kinds, customer Preparing/Ready TV, printed 80 mm tickets, station routing (back office), first-start pairing, kitchen foundations; states: kitchen screen offline, station printer failure, customer screen offline.
- **Kitchen screens:** 1920×1080, dark (ground #0F172A, ticket #1E293B, bars #020617). Ticket header colour always paired with a word: teal on time, amber #B45309 warning, red #B91C1C late, blue #1D4ED8 add-on/recalled, purple #6D28D9 void/cancel.
- **Type on a ticket:** order no. 30/800, item 22/700, add 18/800 teal, remove 18/800 red, note 18/500 yellow, meal context 15.
- **Targets:** Bump/Seen 64 px full width; item rows ≥ 56 px; header buttons 56 px; customer-screen numbers 84–104 px.
- **Printed tickets:** big order number, one item per line, extras and NO lines in capitals; Void and Cancel print reversed; reprints and rerouted tickets carry a boxed mark; every slip ends with a ticket code (order · station · send).
- **Customer screen:** numbers only; Sinhala and Tamil headings pending native-speaker check (V-13).
- **Revision 2:** Packing confirms printer-based parts with a 56 px station button that records name and time (DEC-070); 1280×800 layouts for station and Packing screens with paging (oldest first) and collapsible All-day / Ready panels (DEC-073); void/cancel tickets end in two 64 px answers, Not started / Made → waste (DEC-071); allergy banner #B91C1C with the word ALLERGY, reversed on paper (DEC-072). Group 1's void screen no longer asks whether food was made; its options screen gains an Allergy switch.

## Phase 2 · Group 3 (restaurant operations) design notes

Canvas, revision 2 (12 boards, clickable): https://claude.ai/artifact/TFnXbxP9rPc9Tg3jtna2LV. Decisions DEC-074–084 (approved; DEC-082 tax treatment pending V-15).

- **Revision 2:** platform order has a promotion line with funder and a manager override when the total still differs from the tablet, a 7-day duplicate ID check and a Platform cancelled it action; split by item supports up to 10 checks and the last check takes the rounding so checks add up exactly; new board 12, shift close step for riders holding cash (Settle now / Leave with rider).

- **Screens:** Dine-in (tents and tables floor), table check (batches, send add-ons, print bill, transfer items), split bill (by item, equal parts), Pickups queue (counter and phone pickups, not collected), phone order for a new caller (zone, outside-zone, pickup), platform order entered by hand, Delivery dispatch board with riders, delivery update (delivered, failed, cancelled), rider cash settlement (matches; short with manager approval), operations foundations.
- **Style:** same light POS theme as Group 1 (1366×768, dark 60 px top bar, white cards, 56 px targets). Top-bar tabs Pickups / Dine-in / Delivery switch between the three operations boards.
- **Status colours always carry a word:** table and delivery status sets are on the foundations board; Food ready · serve is solid green because it asks staff to act.
- **Assigning:** pick the order first, then the target (free table, free rider); everything else dims and the targets get a dashed blue outline. A busy target explains why it can't be used.
- **Money on screen:** COD and pay-at-collection amounts show as amber tags on every card until paid; platform-paid orders show an indigo tag.

## Phase 2 · Group 4 (back office) design notes

Canvas (11 boards + shared sidebar, clickable): https://claude.ai/artifact/BU7aeVDGHZBhdDgWavqUgk. Decisions DEC-085–090 (proposed).

- **Screens:** dashboard (today / this week, hourly or daily bars against the last period, channels, payments, top items, needs-attention list), reports (daily sales summary and the R1 report list), platform payout check, menu items and item editor, modifier groups, combos and meals (with the DEC-061 price split), price lists (base and platform lists, rule and hand-set prices, dated commission rates, scheduled versions), users, roles and PINs, branch settings (the doc 15 register), day close on the POS, foundations.
- **Style:** light, ground #F8FAFC, white cards, teal #0F766E for primary actions and selection; 248 px sidebar and fluid content; 40 px controls, 44–48 px main actions; Inter; tabular figures. Day close keeps the POS style (1366×768, 56 px targets) because it runs on a till.
- **History everywhere:** every save names the new version and when it applies; orders keep their version. Unavailable buttons are grey and their label says what is missing ("Add a note to reconcile").
- **Charts:** bars in #0D9488 for the current period, a grey line marker for the comparison, legend, hover figures and a table view switch.
- **Data:** the same Nugegoda Saturday as Groups 1–3, with Group 1 menu prices; platform prices that differ from the rule are shown as set by hand.
