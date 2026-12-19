# 16 · Final screen inventory

Status: design-to-development package (DEC-092) · Source: the four approved design canvases · Doc 13 is authoritative for rules.

| Group | Canvas | Boards |
|---|---|---|
| G1 Cashier POS | https://claude.ai/artifact/Avk2WXETwNr1zSqMQo3YEJ | 22 |
| G2 Kitchen | https://claude.ai/artifact/GUkgCGd5azLw6frNRu5oni | 15 |
| G3 Restaurant operations | https://claude.ai/artifact/TFnXbxP9rPc9Tg3jtna2LV | 12 |
| G4 Back office | https://claude.ai/artifact/BU7aeVDGHZBhdDgWavqUgk | 11 + sidebar |

**How to read this.** Every screen has a stable ID used in docs 17–22 and in code (route names, test names). "Board" is the design board to build from (group-number). "Kind": **Screen** (its own route), **Sheet** (overlay on a screen, no route of its own), **State** (a condition of a screen, shown in place), **Print** (a printed document). Sizes are the designed sizes; all POS screens must also work at 1024×768 (P-04 shows how).

## 1. POS (Electron till, light theme, 1366×768 and 1024×768, 56 px targets)

| ID | Screen | Board | Kind | Who uses it | Key states and rules | Release |
|---|---|---|---|---|---|---|
| P-01 | PIN sign-in | G1-1 | Screen | All staff | Wrong PIN counter; paired devices of the user's branch only (DEC-019) | R1 |
| P-02 | PIN locked | G1-2 | State of P-01 | All staff | After 5 wrong tries (S-10); manager resets from back office B-08 | R1 |
| P-03 | Open shift | G1-3 | Screen | Cashier+ | Opening float Rs 10,000 by denomination (S-09) | R1 |
| P-04 | Order screen | G1-4, G1-5 (1024) | Screen | Cashier+ | Order type tabs Dine-in / Takeaway / Delivery (DEC-057); pay-first vs pay-later footer (DEC-056); hold, clear, discount; amounts never wrap | R1 |
| P-05 | Cart line edit | G1-6 | Sheet | Cashier+ | Not sent: change/remove freely · Sent not paid: void (P-14) · Paid: refund only (DEC-056) | R1 |
| P-06 | Item options | G1-7 | Sheet | Cashier+ | Size, extras, remove; required groups block Add; allergy note (DEC-072) | R1 |
| P-07 | Make it a meal (meal builder) | G1-8 | Sheet | Cashier+ | Choice slots, upgrades, ×2 quantity (DEC-060, DEC-061) | R1 |
| P-08 | Discount | G1-9 | Sheet | Cashier+ | Presets with windows (DEC-063); manual needs approval within the approver's limit (DEC-058, DEC-091) | R1 |
| P-09 | Payment | G1-10 | Screen | Cashier+ | Smart cash amounts; card needs approval code (DEC-060); completes automatically at zero due | R1 |
| P-09a | Card declined | G1-11 | State of P-09 | Cashier+ | Remove tender; try another method | R1 |
| P-10 | Order placed | G1-12 | Screen | Cashier+ | Call number, receipt printed, next order | R1 |
| P-11 | Orders and collection | G1-14 | Screen | Cashier+ | Ready queue; Handed over with 2-min undo (S-08) | R1 |
| P-12 | Order lookup and reprint | G1-15 | Screen | Cashier+ | Reprint "COPY · reprint n"; second reprint needs approval (S-07) | R1 |
| P-13 | Refund | G1-16 | Screen | Requested by cashier+, approved by shift manager+ | Lines or amount, reason never pre-selected, refund tender, cancel ticket if not handed over | R1 |
| P-14 | Approval sheet | G1-17 | Sheet (shared) | Approver ≠ requester (DEC-091) | Used for void, refund, discount, paid-out, safe drop, recount, reprint, carry-over, platform override, rider shortage; "A different manager must approve" | R1 |
| P-15 | Delivery capture (returning customer) | G1-18 | Screen | Cashier+ | Phone lookup, address, zone charge, pay later | R1 |
| P-16 | Cash movement | G1-19 | Sheet | Cashier+ (approval over limits) | Paid-out, safe drop (witness), pay-in; drawer limit prompt (S-03) | R1 |
| P-17 | Close shift | G3-12 then G1-20 | Screen (3 steps) | Cashier (own), recount needs approval | Step 1 riders holding cash: Settle now / Leave with rider (DEC-081); step 2 blind count; step 3 report; variance note over S-05 | R1 |
| P-18 | Dine-in: tents and tables | G3-1 | Screen | Cashier+ | Tents view (pay-first) and Tables view (table service); move table, Food ready · serve (DEC-074) | R1 |
| P-19 | Table check | G3-2 | Screen | Cashier+ | Batches, send add-ons, print bill, transfer items | R1 |
| P-20 | Split bill | G3-3 | Screen | Cashier+ | By item up to 10 checks, last check takes rounding; equal 2–10 parts (DEC-075) | R1 |
| P-21 | Pickups queue | G3-4 | Screen | Cashier+ | Preparing / Ready / Not collected after 20 min (S-43); Keep 10 min | R1 |
| P-22 | Phone order: new caller | G3-5 | Screen | Cashier+ | +94 normalisation, area → zone, outside zone → switch to pickup (DEC-077) | R1 |
| P-23 | Platform order (by hand) | G3-6 | Screen | Cashier+; override approved by shift manager+ | 7-day duplicate ID check, promotion with funder, manager override, Platform cancelled it (DEC-080, 082, 083) | R1 |
| P-24 | Delivery dispatch | G3-7 | Screen | Cashier+ | Lanes; pick order then free rider; float handed out; platform hand-over | R1 |
| P-25 | Delivery update | G3-8 | Sheet | Cashier+ | Delivered / Failed (reason, try again, bring back) / Cancelled (approval) | R1 |
| P-26 | Rider settlement | G3-9 | Screen | Cashier+ | Expected = float + COD delivered; count by denomination | R1 |
| P-26a | Rider settlement short | G3-10 | State of P-26 | Approval over Rs 200 (S-48) | Reason + approver ≠ requester | R1 |
| P-27 | Close business day | G4-10 | Screen | Branch manager, owner; carry-overs approved by a second manager, or single-manager carry-over when none is on duty (DEC-093) | Checklist, carry-overs, cash to safe and bank, card machine totals, Z report, backup (DEC-088) | R1 |
| P-28 | Manager menu | *not drawn* | Screen | Shift manager+ | Entry to P-27, P-16, P-12, reprint X report; build as a tile grid in the P-04 style | R1 |
| P-90 | Receipt printer offline | G1-13 | State (banner) | All | Retry / backup printer; never blocks taking orders | R1 |
| P-91 | Branch hub down | G1-21 | State (full screen) | All | Selling paused; reconnects automatically (DEC-021) | R1 |
| — | POS foundations | G1-22 | Reference | — | Tokens and controls (doc 17 §1) | — |
| — | Operations foundations | G3-11 | Reference | — | Status words and colours, channel tags | — |

## 2. Kitchen and customer screens (hub-served web pages, dark theme, 1920×1080 and 1280×800)

| ID | Screen | Board | Kind | Who | Key states and rules | Release |
|---|---|---|---|---|---|---|
| K-01 | Station screen (Grill, Fry…) | G2-1, G2-1b | Screen | Kitchen device (paired) | Tap item done, Bump 64 px, timers amber/red (S-24, S-25), all-day panel; small layout 3 columns, about 6 tickets a page, cards sized to content | R1 |
| K-02 | Packing / expo | G2-2, G2-2b | Screen | Kitchen device | Whole order, per-station progress, confirms printer-based parts (DEC-070), Mark ready | R1 |
| K-03 | Completed and recall | G2-3 | Screen | Kitchen device | Last 30 min (S-26); recall needs a reason | R1 |
| K-04 | Ticket kinds | G2-4 | Reference (component) | — | New, Add-on, Void, Cancel · refunded, Recalled, Reprint, Allergy (DEC-066, 072) | R1 |
| K-05 | Customer "Preparing / Ready" display | G2-5 | Screen | Display device | Numbers only, three languages (V-13) | R1 |
| K-05a | Customer display offline | G2-10 | State of K-05 | Display device | Numbers freeze and dim, banner | R1 |
| K-06 | Printed kitchen tickets | G2-6 | Print | Printers | Reversed print for Void, Cancel, Allergy; "SCREEN OFFLINE · PRINTED AT" mark | R1 |
| K-07 | Pair a screen | G2-11 | Screen | Manager with a code from B-11 | One-time code, expires in 10 min; pick station (DEC-069) | R1 |
| K-90 | Station lost the hub | G2-8 | State of K-01 | Kitchen device | Red banner, local queue of taps, no new orders | R1 |
| K-91 | Printer failure on Packing | G2-9 | State of K-02 | Kitchen device | "Make here" items, backup printer | R1 |
| K-92 | Packing while a station is offline | G2-8b | State of K-02 | Kitchen device | Station's tickets printed on its backup printer, Packing confirms | R1 |
| — | Kitchen foundations | G2-12 | Reference | — | Dark tokens, timer colours, sizes | — |

## 3. Back office (cloud web app, light theme, fluid from 1024 px, 248 px sidebar)

| ID | Screen | Board | Kind | Who | Key states and rules | Release |
|---|---|---|---|---|---|---|
| B-01 | Dashboard | G4-1 | Screen | Shift manager (read), branch manager, owner | Today / this week, bars vs last period, table view, needs-attention list; "day still open" label | R1 |
| B-02 | Reports | G4-2 | Screen | Same | 14 R1 reports, filters, CSV, print, drill-down (DEC-089) | R1 |
| B-03 | Platform payouts | G4-3 | Screen | Branch manager, owner | Expected vs statement, note needed for a difference | R1 |
| B-04 | Menu items | G4-4 | Screen | Owner (all); branch manager (availability) | Sizes and base price, tax category, station, modifiers, sold out today, version + effective time | R1 |
| B-05 | Modifier groups | G4-5 | Screen | Owner | Choose one / several / remove, min/max, price per size | R1 |
| B-06 | Combos and meals | G4-6 | Screen | Owner | Choice slots, upgrades, DEC-061 split preview | R1 |
| B-07 | Price lists | G4-7 | Screen | Owner | Base + platform lists, rule + hand-set prices, dated commission rates, scheduled versions | R1 |
| B-08 | Users and roles | G4-8 | Screen | Branch manager (below own level), owner | PIN reset, unlock, deactivate, role change limits, owner recovery (DEC-087) | R1 |
| B-09 | Branch settings | G4-9 | Screen | Branch manager (branch rows), owner (business rows) | Doc 15 register, confirm, versioned save, sticky Save bar | R1 |
| B-10 | Station routing | G2-7 | Screen | Owner, branch manager | Categories → stations, item exceptions, station kind, backup printer (DEC-069, 070) | R1 |
| B-11 | Devices and pairing codes | *not drawn* | Screen | Branch manager, owner | List devices, create one-time code, revoke; DataTable + EditorPanel pattern (doc 17) | R1 |
| B-12 | Back-office sign-in, password reset | *not drawn* | Screen | Back-office users | Email + password (+ one-time code for owner, DEC-087 recovery); centred card in B foundations style | R1 |
| B-13 | Riders and delivery zones | *not drawn* (greyed in sidebar) | Screen | Branch manager, owner | Needed in R1: riders list (name, phone, active) and zones (areas, charge, minimum, promise time; S-46). DataTable + EditorPanel pattern | R1 |
| B-14 | Discount presets | *not drawn* | Screen | Owner | Name, % or amount, needs approval or not, availability window (DEC-063, S-02). DataTable + EditorPanel pattern | R1 |
| B-15 | Tax, payment methods, receipt header | *not drawn* | Screen | Owner | Versioned (DEC-055); tax values stay "to confirm" until V-1/V-3 | R1 |
| B-16 | Orders search | *greyed* | Screen | Managers | Read-only order list and detail from the cloud | R1.x |
| B-17 | Customers | *greyed* | Screen | Managers | Search, addresses, PDPA export/anonymise (DEC-044) | R1.x |
| — | Back office foundations | G4-11 | Reference | — | Layout, colours, controls, tags, history, charts | — |

## 4. Gaps to close before the milestone that needs them
The screens marked *not drawn* reuse existing patterns and need no new design round. Each gets a one-page wireframe in the milestone that builds it (doc 22), reviewed with that milestone:

| Screen | Needed by milestone (doc 22) | Pattern |
|---|---|---|
| P-28 Manager menu | M7 Shift close | Tile grid, POS style |
| B-11 Devices and pairing | M3 Hub and pairing | DataTable + EditorPanel |
| B-12 Sign-in | M2 Auth | Centred card |
| B-13 Riders and zones | M10 Delivery | DataTable + EditorPanel |
| B-14 Discount presets | M5 Payments and discounts | DataTable + EditorPanel |
| B-15 Tax, payment methods, receipt header | M4 Catalog and pricing | Settings rows (B-09 style) |

## 5. Count
POS 30 screens, sheets and states (P-01…P-28, P-90, P-91 with sub-states) · Kitchen 11 · Back office 17 (of which 6 not drawn and 2 later) · 4 foundations references.
