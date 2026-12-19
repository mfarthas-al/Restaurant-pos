# 14 — Release Scope (Solo Developer + AI Agents) & Foundations Review

Status: Proposed for approval · 2026-12-19 · Decisions referenced as DEC-xxx (doc 13). Requirement IDs from doc 02.

## 1. Scope principle
**R1 = the smallest system one real restaurant can run its whole front-of-house day on**: take orders of every type, cook from them, take money, close the shift, see the sales. It must be built on foundations that never need replacing: tenancy, branch isolation, financial integrity, offline, and accounting-ready data.
Everything else is sequenced after R1. Nothing in either specification is dropped; each item is assigned to a release (§3).

Target pilot profile for R1 (**QSR / fast food, Dinemore/KFC style**, DEC-054): **one branch, 1–3 POS terminals, 1–4 KDS screens, network receipt and kitchen printers, dine-in and/or counter, phone delivery with in-house riders.**

## 2. Releases
| Release | Theme | Indicative effort (solo + AI agents)* |
|---|---|---|
| **R1 — Operational POS** | Front-of-house, kitchen, delivery-lite, shifts, core reports, offline LAN operation, cloud back office for menu/users/settings/reports | ~6–8 months |
| R1.x | Pilot fixes, table merge/split, extra reports, items found during the pilot | ~1–2 months during the pilot |
| **R2 — Back office & accounting** | Inventory, recipes, consumption, suppliers and purchasing, expenses, **internal ledger + backfill**, financial statements, AR/AP, bank reconciliation, waiter & rider apps, MFA, tax invoice (if verified), SSCL (if verified) | ~5–7 months |
| **R3 — Commercial** | Multi-branch features, SaaS plans and billing, platform admin, **QuickBooks**, promotions/coupons/loyalty/gift cards, Sinhala/Tamil, PDF/XLSX, standalone-terminal offline mode, raster printing, reservations, courses | ~5–7 months |
| F | Customer ordering, QR/kiosk, Xero, aggregator APIs, integrated card/QR payments, fixed assets, multi-entity | — |
*These estimates are deliberately ranges. AI agents speed up code production; the bottlenecks remain design decisions, hardware testing, on-site pilot work and review. Each release ends with a gate (§6).

## 3. Feature allocation by module
✅ R1 · ◑ R1 partial (rest later) · R2 / R3 / F = later release

| Module | R1 (first usable deployment) | Postponed |
|---|---|---|
| **01 POS** | **QSR-first counter flow** (DEC-054). Order types (DEC-057): **Dine-in** (pay first by default, optional table-tent number; table service as a secondary branch setting), **Takeaway**, **Delivery**; phone and aggregator as sources · **kitchen-send and line-state rule (DEC-056)**: pay-first orders go to the kitchen when payment completes, pay-later orders on "Send to kitchen"; Remove before send, Void after send (manager PIN + reason), Refund after payment · categories, product grid, search, recently ordered · **variants (sizes)** · **modifier groups** (required/optional, single/multi, min/max, add/remove, add-ons and extras with quantities, **conditional price per variant**) · **combo meals and meal deals** (bundle price, choice groups, upcharges, component modifiers) · **"make it a meal" upgrade prompt** · item & order notes · cart editing · hold/resume, multiple active orders · cancel draft; void after send with manager PIN + reason chosen by the cashier; refund after payment; discounts with role limits; reprint marked COPY; paid-out and safe drop (DEC-058) · transfer order between terminals/users · quick tender, change · open-price item & price override with permission · customer attach · **order collection: order number, ready queue, call/hand-over** · channel tag (walk-in, phone, PickMe/Uber Eats manual) | Nested modifiers beyond one level (R3) · popular products, general upsell rules (R3) · customer display of cart (R3) · training mode (R2) · keyboard/barcode (R1.x) · SI/TA UI (R3) |
| **02 Tables** | Secondary to the counter flow (DEC-054): dining areas, tables, simple floor-plan editor, derived statuses + manual Reserved/Cleaning, elapsed time, guest count, waiter assignment, move order between tables, transfer items, split bill by item & equal parts, close → Cleaning → Available. Must add no steps to the counter flow | Merge/unmerge tables (R1.x) · split by seat/custom amount (R1.x) · courses/hold-fire (R3) · reservations (R3) · waiter handheld (R2) |
| **03 KOT** | KOT per station per send batch · routing (product default station + branch override + category fallback) · auto-print and/or KDS · add-on, modify, void tickets · reprint with permission + audit · dedupe · priority, prep targets, delayed flag · packing ticket for takeaway/delivery | Modifier-level routing (R1.x) |
| **04 KDS** | Station and expo/packing views · item/ticket bump, recall · New→Accepted→Preparing→Ready→Completed · real-time to POS · sound, colour timers, delayed alert · **all-day counts** · completed history · layout settings (columns, font size, sort) · **customer-facing "Preparing / Ready" order-number display** (TV, served by hub) · works on LAN | Bump-bar mapping (R1.x) |
| **05 Billing & payments** | Bill/pre-bill · configurable tax rules (tenant-confirmed, DEC-026) · service charge (tenant-set, DEC-029) · delivery & packaging charges · item & order discounts (preset + manual with permission) · price adjustment with permission · voids vs refunds (full/partial, reason, approval) · split bills, partial payments, multiple tenders, authorised pay-later (on account, tracked as an open balance) · tenders: cash, card (bank terminal + approval code), LANKAQR/wallet ref, bank transfer ref · cash rounding · thermal receipt with logo/header/footer, reprint audited | Coupons, promotions engine (R3) · gift cards (R3) · tips (R3) · **formal Tax Invoice & credit notes (R2, gated on V-2)** · PDF receipt (R3) · integrated payments (F) |
| **06 Delivery** | Phone lookup → customer & saved addresses (landmark, instructions) · zones (area list; flat charge; minimum order; ETA; on/off) · auto zone from area · rider records & availability · dispatch panel on POS/back office: assign/reassign, staff-updated statuses incl. failed/unavailable/cancelled/returned · kitchen-ready ≠ delivered · COD collection & rider cash settlement at the drawer | Rider mobile app (R2) · map polygons & pins (R3) · tiered charges, free-delivery threshold (R1.x) · batching multiple orders per rider (R1.x) · rider performance report (R2) · aggregator APIs (F) |
| **07 Menu** | Cloud back office: products, variants, modifiers, categories/subcategories, images, SKU, availability, price per branch + per order type override, tax category, station, prep time · instant 86 from POS/KDS/back office · audited price changes (effective immediately or at a date) · archive instead of delete | Multiple menus with schedules (R1.x) · price-change approval workflow (R2) · bulk import/export (R1.x for onboarding; CSV first) · multilingual names (R3) · allergens (R1.x) |
| **08 Inventory** | — (R1 records sales with variant/modifier detail so R2 can analyse them) | All of INV-001…010 in **R2** · lots/expiry FEFO (R3) |
| **09 Procurement** | — | **R2** (suppliers, PR/PO/GRN/bills/payments/returns); suggested orders (R3) |
| **10 CRM** | Customer records (phone, name, addresses, notes), order history, totals, last visit · marketing consent · export/anonymise (PDPA) | Segmentation, loyalty, rewards (R3) · customer credit accounts with limits (R2 with AR) |
| **11 Employees & roles** | Users, employee profiles, PIN, role templates (all 11 seeded), branch-scoped assignments, permission editing, activation/deactivation, login history, activity (audit) view | Time & attendance (R2) · MFA (R2) |
| **12 Shifts** | Open with float (denominations optional) · cash in, paid-out, cash drop, no-sale (audited, permission) · rider COD handover · X-report · close with blind count, expected/actual/difference, tender breakdown, refunds/discounts/voids · manager approval · immutable closed shifts · business-day close with sync gate | Paid-out → expense linkage (R2) · over/short journal (R2 ledger backfill) |
| **13 Expenses** | Paid-outs captured as drawer transactions with category & note (become expenses in R2) | Full expense module (R2) |
| **14 Reports** | Daily/period sales summary; sales by hour, product, category, order type, channel, cashier, payment method; discounts, voids, refunds; shift/Z reports; delivery summary; basic kitchen prep-time report · filters: date range, order type, payment method, employee, category · CSV export · owner dashboard (today vs last week) | Profitability, food cost, inventory reports (R2) · financial statements (R2) · menu engineering (R3) · multi-branch consolidated (R3) · PDF/XLSX & scheduled email (R3) |
| **15 Multi-branch** | Data model, branch scoping and hub-per-branch from day one; a tenant can have 2+ branches operating independently | Central catalogue with branch overrides UI beyond price/availability, inter-branch transfers, consolidated dashboards (R3) |
| **16 Settings** | Restaurant & branch info, currency/locale display, tax rules, charges, receipt header/footer/logo, numbering, printers, stations & routing, payment methods, order types (labels/flags), delivery zones, roles, business hours & day cut-off | Notification settings (R2) · loyalty & discount rules (R3) · receipt template designer (R3) |
| **Accounting** | **Accounting-ready source data (§4)**; DEC-030 | Ledger, CoA, posting engine, backfill, GL/TB/P&L/BS/cash flow, AR/AP, bank rec, VAT reports (**R2**) |
| **QuickBooks** | — | **R3** (DEC-034) |
| **SaaS** | Tenant creation by admin tool; entitlement flag table | Plans, trials, billing, suspension, platform admin (R3) |
| **Offline** | Hub single writer, LAN mode for POS/KDS/printers, continuous sync, business-day close sync gate, hub reprovisioning | Standalone terminal mode & number leases (R3) · PWA offline for handhelds (R2) |
| **Hardware** | Network ESC/POS printers, USB printer on hub machine, drawer via printer, 1–2 certified models | USB on secondary terminals (R2) · raster SI/TA (R3) · customer display, scanners (R1.x/R3) · semi-integrated card terminals (F) |

## 4. Accounting readiness checklist (R1 exit criterion, DEC-030, DEC-052, DEC-055)
**Rule:** every historical journal must be reconstructable **from values stored at transaction time**. Current menu prices, current tax settings and current configuration are never consulted. Each item is either stored on the document or referenced by the ID of an **immutable configuration version** (DEC-055).

### 4.1 Sales (order and lines)
1. Order: `tenant_id`, `branch_id`, `business_date`, hub timestamps (opened, confirmed, completed, voided), order type, channel (incl. aggregator name and commission rate at the time), terminal, cashier, shift, customer snapshot (name, phone, TIN if captured), currency, **pricing-engine version** and pricing hash, tax-inclusive/exclusive flag as applied.
2. Each line: variant ID + **snapshot** of product name, kitchen name, SKU, category, and revenue category key (for later account mapping); quantity; **unit price as charged** and its source (**price list version ID**, open price, or override); modifiers with name, kind and **price as charged**; line net; line discount; tax category; parent/child links.
3. Combos and meal deals: bundle price as charged, combo definition **version**, each component with its snapshot, upcharge, and **revenue allocation amount** (and the allocation method used), so revenue can be split by category later.
4. Price overrides and open prices: original price, new price, reason, authoriser.

### 4.2 Discounts and charges
5. Every discount (line or order): type (preset/manual/promotion), **definition snapshot or version ID** (percent/fixed, value, rule), amount, pro-rata allocation per line, reason, applied-by, authorised-by.
6. Every charge (service charge, delivery, packaging, other): **rule version ID**, rate/amount, base used, taxable flag as applied, amount, waiver with authoriser.
7. Cash rounding: rounding method version, amount.

### 4.3 Tax
8. Per line and per order tax line: tax type, **tax rule/rate version ID**, rate as applied, classification (standard/zero/exempt/out-of-scope), taxable base, tax amount, inclusive/exclusive, rounding method; **branch tax registration status and number in effect** at the time. Where no tax applied, the reason (not registered / exempt) is recorded.

### 4.4 Payments
9. Each payment: **payment method version ID** plus snapshot (code, name, type), amount, tendered, change, reference/approval code, card last 4/brand if entered, status history, received-by (cashier or rider), shift, drawer, timestamps, idempotency key.
10. On-account (pay later): customer, authoriser, outstanding amount, due date if set.

### 4.5 Refunds, voids and corrections
11. Refund: link to the original order, payment and refunded lines (quantities, amounts), the **tax and charge portions reversed** (computed from the original stored values), refund method, reason, approver, timestamps. Never recomputed from current prices.
12. Void: lines and quantities, value at original price, kitchen state at void time (not sent / sent / preparing / ready), reason, approver.
13. Corrections: there is no in-place edit of a completed document. Any correction (reopen, re-tender, price correction) creates a linked document holding before and after values, a reason and an approver. Order reopen history is stored.

### 4.6 Cash, shifts and days
14. Shifts and drawer transactions: type, amount, reason, approver; expected, counted and difference; denomination counts; approval.
15. Rider settlements: expected vs received, deliveries covered.
16. Business-day close (DEC-051): locked day summary with totals by tender, tax, discount, charge, refund and void; close timestamp; closed-by; sync state.

### 4.7 Documents and audit
17. Receipt: number, series, and the **rendered content as printed** (snapshot), including the header with registration numbers at that time; reprints logged.
18. Audit entries for every sensitive action above.

### 4.8 Verification tests (must pass for the R1 gate)
- **Reconstruction test:** create orders, discounts, charges, taxes, combos, refunds, voids and corrections; then **change menu prices, tax rules, service charge, discount presets and payment methods**; then recompute every historical document's totals, tax and allocations from stored values only. The results must equal the stored and printed amounts to the cent.
- **Immutability test:** attempts to update completed orders, payments, refunds, closed shifts, closed days or configuration versions are rejected by the domain layer and by database triggers (SQLite and PostgreSQL).
- **Field-completeness test:** a schema/data-contract test asserts every field in §4.1–4.7 is present and non-null where required, for every document type, after sync to the cloud.

## 5. Foundations confirmation
### 5.1 Tenant isolation: confirmed design (DEC-013)
- `tenant_id` on every tenant row in cloud **and hub**.
- PostgreSQL RLS enabled and **forced** from migration 0001; the app DB role has no bypass; a transaction wrapper sets `app.tenant_id` from the authenticated principal only.
- Device certificates and user tokens are bound to tenant (+ branch); sync endpoints ignore any tenant/branch value in payloads.
- An **isolation test suite** runs from R1 with at least two tenants: every endpoint is called with foreign IDs and must return 404, and direct SQL without the tenant setting must return zero rows.
- Platform/admin tooling uses a separate DB role and audited access.

### 5.2 Branch isolation: confirmed design (DEC-014)
- `branch_id` on branch-scoped rows; role assignments scoped by branch.
- Cloud authorisation checks permission **and** branch scope; repository helpers require a branch filter.
- Each hub physically holds only its own branch's data; the cloud rejects hub writes for any other branch.
- Tests: users scoped to branch A get 404 on branch B resources; a hub certificate for A cannot push B data.

### 5.3 Financial integrity: confirmed design (DEC-010, 011, 025, 038, 040, 030)
- Integer minor units; one pure pricing/tax engine with golden-file tests.
- Device-generated UUIDv7 + idempotency keys at every write; replay-safe sync.
- Gapless receipt numbers issued by the hub within the document transaction.
- Completed orders, payments, refunds, closed shifts and receipts are immutable (domain layer + SQLite and PostgreSQL triggers); corrections are always new linked documents.
- Cloud recomputes totals and flags mismatches; daily reconciliation report (sales vs tenders vs shift totals).
- The ledger in R2 adds double-entry and uniqueness constraints on postings; R1 data is posting-ready (§4).
- No card data stored; no integrated payments in R1.

### 5.4 Offline architecture: confirmed design (DEC-006, 007, 008, 020–022, 037)
- **Online and offline use the same path:** devices → hub (LAN) → cloud (async). Losing internet changes nothing at the counter or in the kitchen.
- Hub = single writer; SQLite WAL with `synchronous=FULL` for financial tables; per-branch sequence log; idempotent cloud ingestion with acknowledgements; versioned master-data snapshots downstream.
- Connectivity and unsynced-count indicator on POS. **Business-day close works locally without internet** (DEC-051): the hub locks the day, prints the Z report, backs up, and marks cloud sync pending.
- Backups and recovery (DEC-053): local encrypted backups every 15 min and at shift/day close to a second medium; UPS on the hub, network and receipt printer; four documented recovery procedures, drilled before the pilot.
- Accepted R1 risk: hub machine down ⇒ branch POS down until restart, restore or replacement (DEC-021); recovery restores up to the newer of the cloud's last acknowledged sequence and the latest local backup (DEC-022, DEC-053).
- KDS on LAN HTTP with device token (no sensitive data); Electron terminals over TLS with a private CA.

## 6. Release gates
| Gate | Criteria |
|---|---|
| **R1** | Scenarios **A, B, C (delivery-lite), E** pass end-to-end with real hub, real DB and virtual printers, **both online and with internet cut**; **business day closed locally during an internet outage**, then synced and confirmed by the cloud; multi-day outage test (2 days closed locally, then resync); zero duplicates in the replay/kill-hub chaos suite; tenant & branch isolation suites green; **accounting readiness checklist and reconstruction/immutability/field-completeness tests green** (§4.8); **recovery drills pass before the pilot** (§6.1); on-site hardware test incl. UPS at the pilot site; 2-week pilot with no P1 defects |
| **R2** | Scenario **D**; accounting tests T1–T11, T15–T20; ledger backfill from R1 go-live reconciles to R1 sales/tender reports with zero variance; accountant sign-off; tax invoice only if V-2 is cleared |
| **R3** | QBO tests T12–T14 in sandbox; multi-branch & SaaS isolation pen test; standalone offline soak 72 h |

### 6.1 R1 recovery drills (DEC-053, all required before the pilot)
| # | Drill | Pass criteria |
|---|---|---|
| RD-1 | Mains power cut with UPS fitted | POS, hub, switch and receipt printer keep running ≥ 15 min; orders continue; no data loss |
| RD-2 | Hard power loss of the hub (no UPS / kill -9) mid-transaction | After restart, every acknowledged order/payment is present; partial transactions fully rolled back; terminals reconnect automatically |
| RD-3 | Hub disk failure simulated, **internet down**: restore latest local backup onto a replacement PC | Branch trading again in ≤ 30 min (target) following the runbook; data loss ≤ backup interval; receipt-number continuity procedure applied and audited |
| RD-4 | Hub destroyed, internet up: replacement hub restored from the cloud | Master data, open orders and current shift restored; no duplicate orders after resync |
| RD-5 | Combined restore: cloud is behind (outage) and a newer local backup exists | Outbound entries beyond the cloud's last acknowledged sequence re-sent; cloud ends identical to the backup; no duplicates |
| RD-6 | Backup integrity | Corrupted or old backup detected and rejected; rotation retains the configured history; backups are encrypted |
| RD-7 | Runbook walkthrough by a non-developer (e.g. the restaurant manager, with phone support) | RD-3 completed using only the written runbook |

## 7. What stays out of scope even as architecture prep in R1
To avoid needless complexity, R1 does **not** include: Redis, Kubernetes, table partitioning, read-model projections, hash-chained audit, schema per module, HLC/CRDT sync, provider adapters beyond interface stubs, or PDF rendering. Doc 13 records why each one is deferred and, where one exists, the condition that would justify adding it (e.g. Redis once the API scales horizontally).
