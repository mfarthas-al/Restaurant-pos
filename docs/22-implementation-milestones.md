# 22 · Implementation milestones (R1)

Status: **approved** (DEC-092, with DEC-093–095) · Detailed plan for Phases 3–5 of doc 11; these milestones replace doc 11 §3 (mapping in §3 below) · Screen IDs doc 16 · Data and API doc 19 · Permissions doc 20 · Database doc 21.

## 1. Rules for every milestone
- **One milestone at a time, in order.** A milestone starts only when the previous one is approved by the product owner.
- **Definition of done** (doc 11 §5) plus: the milestone's automated tests pass in CI; its manual check below has been done by the product owner on the local setup (real hardware from M13); `PROJECT_STATUS.md` is updated (what was built, test counts, open issues, next milestone).
- **Sample data** in every environment is the Nugegoda branch used in the designs (menu prices from Group 1, riders, zones, platform rates), so manual checks can follow the boards.
- **Settings** use the doc 15 example values until the real values are confirmed; a milestone never hard-codes a value from doc 15.
- **Offline first.** From M3 on, every till and kitchen manual check is done twice: cloud reachable, and cloud unreachable with the hub running. While everything runs on one PC (DEC-095), "cloud unreachable" means stopping the local cloud API (`pnpm cloud:stop`) or switching on the hub's sync block (`pnpm hub:offline`); unplugging the network cable becomes the test once the cloud is hosted (M14).
- **Local only until there is a client (DEC-095).** Postgres runs in Docker, the hub runs on the development PC, the back office runs on localhost. No milestone up to M13 may depend on a hosting provider or cloud region (V-11 is needed before M14).
- **Virtual printer (DEC-095).** Every print goes through one printer interface (`packages/printing`: `Printer.print(PrintDocument)`, `Printer.kickDrawer()`, `Printer.status()`). In development and demos the implementation is the **virtual printer**: each print becomes a file at 80 mm layout (PDF, plus PNG for screenshots) listed on a local "Printed" page with a download link; a drawer kick is written to the print log. Real ESC/POS network and USB printers are added in M13 as a second implementation of the same interface, with no change to callers.

### 1.1 Working agreement (DEC-094)
1. **Each milestone starts with a task list in `PROJECT_STATUS.md`** (task ID, what it delivers, branch, status, tests).
2. **One branch and one pull request per task**, named `m<milestone>/<task-id>-<short-name>` (e.g. `m1/t3-db-tenancy`), each with its own tests. **No merge without CI green.** Until the repository has a GitHub remote, the "pull request" is the branch plus a written summary in `PROJECT_STATUS.md`, and "CI green" means `pnpm run ci` (the same steps as the GitHub Actions workflow) passing before the branch is merged into `main` with a merge commit.
3. **Test-first** for pricing, money, line-state and sync logic: the failing test is committed before or with the code that makes it pass, never after.
4. **Each milestone report** has Playwright screenshots of the built screens next to the matching design boards, the test counts per suite, and a list of anything not done or done differently.
5. **A milestone is done only when the product owner approves it** after running its manual check. Until then it stays "Presented for approval" in `PROJECT_STATUS.md`.

## 2. Milestones
### M1 · Repo and foundations
- **Builds:** monorepo (doc 04 §13), CI (lint, type check, unit, integration), local environment (Postgres, hub in dev mode), `packages/contracts`, `packages/domain` skeleton, `packages/db` with first migrations (tenancy, identity, roles with levels, audit log, config versions; doc 21 §6.1), RLS from migration 1, tenant/branch isolation test harness, seed data.
- **Automated tests:** migration up/down; RLS isolation suite (tenant A never sees tenant B; branch scope); money and rounding unit tests; seed loads.
- **Manual check:** run the one-line setup command from the README on a clean Windows machine; see CI green on a pull request; open the seeded database and confirm two tenants exist and a query as tenant A returns no tenant B rows.
- **Exit:** isolation suite green; setup works from scratch in under 30 minutes.

### M2 · Sign-in, roles and approvals
- **Builds:** B-12 back-office sign-in (email, password, one-time code for owner), users and roles API, role levels and user-management limits (DEC-087), PIN hashing and lockout, `/auth/override` with requester ≠ approver (DEC-091), permission codes (doc 20), audit of every approval and refusal. B-08 Users screen (list, reset PIN, unlock, deactivate, role change, role matrix tab).
- **Automated tests:** the doc 20 matrix as API tests (every action × role); own-PIN refused for every "Ask" action; cannot manage own account, same level or above; last owner protected; lockout after 5 tries; recovery flow states.
- **Manual check:** sign in as Kumari (branch manager): reset Sanduni's PIN, try to change Dilan (owner) and yourself (both refused with the B-08 messages), promote Nimal to shift manager; sign in as Dilan and reset Kumari.
- **Exit:** matrix tests green; manual check matches board B-08.

### M3 · Branch hub, sync, pairing and printing (walking skeleton)
- **Builds:** Electron till shell with the embedded hub (SQLite, single writer), sequenced outbound log, `/sync/push` and `/sync/pull` with master-data snapshots, device pairing (B-11 codes, K-07 pair screen), LAN TLS, printer interface with the virtual printer (receipt as an 80 mm PDF/PNG file, drawer kick logged; DEC-095), P-01 PIN sign-in on a paired till, P-91 hub-down state, a minimal order → kitchen ticket → receipt path.
- **Automated tests:** sync replay and duplicate tests (same sequence twice → one record); snapshot version applied once; kill the hub mid-transaction → no partial rows; pairing code expiry (10 min) and revoke.
- **Manual check:** pair a till and a kitchen screen with codes from B-11; sign in on the till; ring one item; see the ticket on the kitchen screen; open the hub's Printed page and download the receipt file (80 mm layout, correct items and total) and see "drawer kick" in the print log; stop the local cloud API and do it again; start it again and see the orders in the cloud database.
- **Exit:** walking skeleton works with the internet cut mid-flow (doc 11 old M2).

### M4 · Menu, prices and pricing engine
- **Builds:** B-04 items, B-05 modifier groups, B-06 meals, B-07 price lists (rule + hand-set, commission rates, scheduled versions), B-10 station routing, B-15 tax / payment methods / receipt header (values "to confirm"), versioning and effective times (DEC-055, DEC-085, DEC-086); snapshot to the hub; pricing engine in `packages/domain` (test-first): line totals, modifiers per size, meal allocation (DEC-061), discounts, service charge, split rounding (DEC-075), VAT as example config.
- **Automated tests:** pricing engine table tests incl. the DEC-061 example (Rs 973.08 / 380.77 / 296.15), Large meal Rs 1,850, odd prices still adding up; platform rule (PickMe +15%, Uber Eats +18%, rounded up to Rs 10) and hand-set prices kept when the rule changes; a saved version never changes; scheduled version applies at its time on the hub.
- **Manual check:** change Double Beef Burger to Rs 1,490 in B-04 and see version 13; check the PickMe price follows the rule; schedule a price list for tomorrow 06:00 and confirm today's till still shows the old price; check the meal split on B-06 matches the numbers above.
- **Exit:** engine tests green; the same quote from the cloud (B-06 preview) and the hub.

### M5 · Counter orders, payments and discounts
- **Builds:** P-03 open shift, P-04 order screen (1366 and 1024 layouts), P-05 line edit, P-06 options, P-07 meal builder, P-08 discount, B-14 discount presets, P-09/P-09a payment, P-10 order placed, P-11 orders and collection, P-12 lookup and reprint, P-13 refund, P-14 approval sheet, P-16 cash movements, P-90 printer offline; line-state rules (DEC-056); auto-send to the kitchen on payment.
- **Automated tests:** end-to-end Scenario A (doc 06) on the real hub with a virtual printer; line-state rules (not sent / sent not paid / paid); approval refusals; reprint counter; payment idempotency (double tap → one payment); card approval code required.
- **Manual check:** at 1024×768 and 1366×768, ring a Crispy Chicken Meal Large with extra cheese, pay cash, check the receipt, reprint twice (second asks for a different manager); try to approve your own void as a shift manager and see "A different manager must approve".
- **Exit:** Scenario A passes online and offline; counter checkout median under 25 s in a timed run with a cashier.

### M6 · Kitchen screens
- **Builds:** K-01 station screen (both sizes), K-02 Packing, K-03 completed and recall, K-04 ticket kinds, K-05 customer display, K-06 printed tickets, failover (K-90, K-91, K-92, DEC-065), Packing confirms printer parts (DEC-070), kitchen answers on void/cancel (DEC-071), allergy banner (DEC-072).
- **Automated tests:** routing (category + item exceptions, meal parts by item); void → void ticket → answer recorded; 30 s heartbeat failover prints on the backup printer exactly once; offline taps replayed once (client action ids); customer display shows numbers only.
- **Manual check:** on a 1280×800 tablet see about 6 tickets a page and "6 open" chips; close the Grill screen's browser tab (or block it) for 40 s and see its tickets appear as files on the virtual Packing printer marked "SCREEN OFFLINE · PRINTED AT"; reopen it and bump them; download a Void ticket file and check it prints reversed (white on black); void a sent line from the till and answer "Made → waste" on the kitchen screen.
- **Exit:** kitchen failure drills pass; no ticket ever lost or cooked twice in the chaos test.

### M7 · Shift close and manager menu
- **Builds:** P-17 close shift (riders step, blind count, recount with approval, variance note, report), P-28 manager menu, X report, cash-up print.
- **Automated tests:** Scenario E (doc 06); expected cash formula incl. floats out and safe drops; recount keeps both counts; variance note over S-05.
- **Manual check:** run Nimal's shift from the G3-12 board numbers and confirm the expected drawer and the counted difference; try a recount and see it needs another manager.
- **Exit:** Scenarios A + E pass online and offline (doc 11 old M3: counter-service complete).

### M8 · Dine-in, table check and split bill
- **Builds:** P-18 tents and tables, P-19 table check, P-20 split bill (up to 10 checks, equal parts).
- **Automated tests:** Scenario B; table status derivation incl. Food ready · serve; move only to a free table; split checks always add up to the bill incl. service charge, last check takes rounding, paid checks never change.
- **Manual check:** seat table 6, send add-ons, transfer an item to table 9, split into 4 checks and pay each with a different method; confirm the totals match the bill to the cent.
- **Exit:** Scenario B passes online and offline.

### M9 · Pickups and phone orders
- **Builds:** P-21 pickups queue, P-22 phone order for a new caller, P-15 delivery capture for returning callers; customers cache on the hub; zone resolution.
- **Automated tests:** +94 normalisation; zone, charge, minimum and promise time; outside zone → pickup only; not collected after 20 min; keep 10 min; close/cancel needs approval.
- **Manual check:** take a phone pickup for a new caller in Kirulapone, let it pass 20 minutes (or shorten the setting in a test branch) and close it as not collected with another manager's PIN.
- **Exit:** pickup and phone flows pass offline.

### M10 · Delivery, riders and platform orders
- **Builds:** B-13 riders and zones, P-24 dispatch, P-25 delivery update, P-26/26a rider settlement, P-23 platform order (7-day duplicate check, promotion with funder, override, cancel after sending).
- **Automated tests:** Scenario C (delivery-lite); rider balance = floats + COD delivered − settlements; one order per trip; settlement difference over Rs 200 needs approval; platform totals with platform- and restaurant-funded promotions; duplicate platform ID within 7 days blocked; platform cancel sends cancel tickets and creates no receivable.
- **Manual check:** dispatch #137 (cash on delivery, Rs 3,240) to Chathura with a Rs 2,000 float, mark it delivered, settle Rs 5,240; enter PickMe order PF-88342 with a Rs 500 platform-funded promotion and confirm it matches the tablet; enter PF-88217 (already used by #140 today) and see the duplicate message.
- **Exit:** Scenarios B + C pass online and offline (doc 11 old M4: full front of house).

### M11 · Day close and backups
- **Builds:** P-27 day close (checklist, carry-overs approved by a second manager, cash to safe and bank, card machine totals, Z report), local backups every 15 min and at shift/day close (DEC-053), cloud confirmation of locally closed days (DEC-051).
- **Automated tests:** blockers (open shift cannot be carried over); carry-over needs a reason and approver ≠ requester; single-manager carry-over allowed only when no other manager is on duty, flagged on the record and Z report, owner notified (queued offline), listed on Needs attention until an owner reviews it (DEC-093); second-day rider carry-over notifies the owner; cash-to-bank formula; card difference per machine; day closed locally during an outage, then synced and confirmed; two days closed offline then resync.
- **Manual check:** follow the G4-10 board: settle Chathura, carry over Kavindu with Ruwan's PIN (your own refused); then sign Ruwan out, carry over a second item as a single-manager carry-over with your own PIN and check it is flagged on the Z report and shows on the back-office Needs attention list until you sign in as Dilan (owner) and mark it reviewed; enter card machine totals 98,350 and 35,420 and see −Rs 180.00, close the day with the internet unplugged; plug in and see the day confirmed in the cloud.
- **Exit:** offline day close and multi-day outage tests green.

### M12 · Back office reports and admin
- **Builds:** B-01 dashboard, B-02 reports (14), B-03 platform payouts, B-09 branch settings (register, confirm, versioned save, sticky Save bar), B-11 devices completed, audit log view.
- **Automated tests:** report totals equal the hub's Z report for the same day (zero difference); payout expected values (PickMe example: expected Rs 144,916.20); settings versions apply from the next shift; dashboard "day still open" label.
- **Manual check:** compare the Z report printed at M11 with B-02's daily summary line by line; reconcile a PickMe week with a note; confirm a setting and change another, then open a new shift and see the new value used.
- **Exit:** reports reconcile with the hub at zero difference.

### M13 · Offline, recovery drills and release readiness
- **Builds:** recovery runbook, restore procedures (DEC-053), Electron auto-update, monitoring and alerts, accounting-readiness checks (doc 14 §4); **ESC/POS printer implementation** (network and USB) behind the existing printer interface (DEC-023, DEC-095), once a client has chosen the printer model.
- **Automated tests:** chaos suite (kill hub, replay, duplicate pushes) with zero duplicates; accounting reconstruction, immutability and field-completeness tests (doc 14 §4.8); isolation suites.
- **Manual check:** recovery drills RD-1 to RD-7 (doc 14 §6.1) on the pilot hardware incl. UPS, with RD-7 done by the restaurant manager using only the runbook; every print kind (receipt, refund, kitchen tickets incl. reversed Void/Allergy, X/Z report, settlement slip) on the real printer, and the drawer kick opening a real drawer.
- **Exit:** R1 gate (doc 14 §6).

### M14 · Pilot
- **Before it starts:** cloud region and hosting chosen (V-11); accountant and tax answers V-1, V-3, V-4, V-12, V-15 received and applied as config (DEC-095); doc 15 settings confirmed; Sinhala/Tamil wording checked (V-13); rider-shortage policy (V-14).
- **Builds:** cloud hosting in the chosen region; installation at the pilot QSR branch; real settings from doc 15 confirmed; staff training; R1.x fixes.
- **Checks:** on-site RD-1 and RD-3 before go-live; daily sales and tender reconciliation against the drawer and card machines.
- **Exit:** two consecutive weeks with no P1 defects (doc 11 old M5).

## 3. Mapping to doc 11 milestones
| Doc 11 | Here |
|---|---|
| M0 Scope approved | done |
| M1 Design approved | M0 · done when this package is approved |
| M2 Walking skeleton | M3 |
| M3 Counter-service complete | M7 |
| M4 Full front of house | M10 |
| M5 R1 pilot live | M14 |
| M6, M7 (R2, R3) | later plans |

## 4. Before M1 starts
1. Product owner approves this package (DEC-092): **done 2026-12-20**.
2. Real values for the doc 15 settings are not needed to start; they are needed before M14.
3. No hardware or hosting is bought before there is a client (DEC-095). The printer model, UPS and backup medium are chosen with the client, before M13; the cloud region (V-11) before M14.
4. M4 is built with DEC-061 as proposed. V-12 and the other accountant and tax items (V-1, V-3, V-4, V-15) are needed before M14, not before M4 approval.
