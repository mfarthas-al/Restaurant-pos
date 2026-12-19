# 02 — Product Requirements Document (PRD)

Working name: **Hela Restaurant OS** (placeholder — rename freely) · Status: Revised after decision & scope review · Date: 2026-12-19 · **Release allocation: doc 14 · decisions: doc 13 (authoritative)**

Covers both specifications (Master Development Prompt + Accounting Addendum) as one product. Requirement IDs (`POS-012`, `ACC-031`…) are stable and are referenced by the roadmap (doc 11) and tests. Priority: **M** = must for the commercial product (delivered across R1–R3), **S** = should, **F** = future (architecture must allow, do not build). **Which release delivers each requirement is set in doc 14 §3**; R1 is the first usable single-restaurant deployment.

---

## 1. Vision and principles

**One restaurant. One connected system. One source of truth.** Every order exists once, in one database record, and every module (POS, kitchen, delivery, inventory, accounting, reporting) reads and writes that same record through shared domain services.

Product principles:
1. **Speed at the counter beats feature count** — the checkout path is ≤ 3 taps for a simple item, ≤ 6 taps from order type to receipt.
2. **The restaurant keeps working when the internet doesn't** — LAN-first operations.
3. **Money is never approximate** — integer minor units, double-entry, immutable history, reversal-based corrections.
4. **Configuration, not code** — taxes, charges, menus, routing, numbering, receipts, roles are data.
5. **Each role gets its own interface** — cashier, waiter, kitchen, rider, manager, inventory, accountant, admin, platform operator.
6. **Sri Lanka first, not Sri Lanka only** — localisation is a layer (tax packs, locale packs).

## 2. Target customers and personas

| Segment | Example | Key needs |
|---|---|---|
| QSR / fast food | Burger/fried chicken chains, Dinemore-style | Speed, combos, KDS, expo, peak-hour throughput, multi-branch |
| Casual dining | Family restaurants, rice & curry, Chinese | Tables, waiters, KOT, split bills, service charge |
| Café / bakery | Coffee shops, bakeries | Quick counter, retail items with barcodes, takeaway |
| Delivery-heavy / cloud kitchen | Phone + aggregator | Delivery zones, riders, COD reconciliation, channels |
| Multi-branch groups | 3–50 outlets | Central menu + overrides, consolidated reporting, inter-branch transfers, accounting |

Personas: **Cashier** (Nimal, peak-hour speed), **Waiter** (tablet, table service), **Kitchen staff** (station screen, gloves, noise), **Expo/packer**, **Rider** (mobile, COD), **Delivery manager**, **Branch manager** (approvals, shift close), **Inventory manager**, **Accountant** (ledger, VAT, QBO), **Owner** (multi-branch performance on phone), **Platform operator** (our staff: tenants, plans, support).

## 3. Scope

**In scope (R1–R3, see doc 14):** Modules 01–16 of the master spec + the accounting module + SaaS tenancy/subscriptions + offline operation + hardware layer (R1 → R2 → R3). **QuickBooks Online integration is R3 and is not a prerequisite for any POS release** (DEC-034). The internal ledger is R2, with R1 data built to be posted retroactively (DEC-030).
**Out of scope v1 (F):** customer ordering website/app, online menu, customer accounts, online payments, pickup scheduling, home-delivery ordering, order tracking for customers, QR table ordering, kiosks, self-service terminals, customer self-payment, Xero integration (architecture only), aggregator API integrations (until API access is granted).
**Architectural guarantee for F items:** they will be new **channels** calling the same Order, Menu, Pricing, Payment, Kitchen and Inventory services through the public API (doc 04 §9). No parallel ordering system.

## 4. Key domain decisions (summary — detail in linked docs)

| # | Decision | Doc |
|---|---|---|
| D1 | Order has **four independent status dimensions**: `order_status`, `payment_status`, `fulfilment_status` (kitchen), `delivery_status`. The spec's single linear list is mapped onto these. | 06 §1 |
| D2 | All money stored as **integer minor units (cents) in BIGINT**; quantities in NUMERIC(18,4); tax computed per line then rounded per documented rule. | 05 §2 |
| D3 | Orders, payments, KOTs get **client-generated UUIDv7** IDs → offline-safe, idempotent creation. Human order numbers come from per-device number blocks. | 04 §6 |
| D4 | **Modular monolith** (one deployable backend, strict domain modules) + **Branch Hub** edge service for LAN/offline + hardware. | 04 |
| D5 | **Internal double-entry ledger is the financial system of record**; QBO/Xero are downstream via a provider abstraction and an outbox. | 07, 08 |
| D6 | Inventory: **perpetual, weighted-average cost**, consumption posted at the configured trigger (default: kitchen "sent"/order fulfilment), reversed on void-before-prep only. | 06 §5, 07 §4 |
| D7 | Multi-tenant: **shared database, `tenant_id` on every row, PostgreSQL Row-Level Security** as defence in depth. | 04 §5 |
| D8 | Simplified receipt ≠ formal Tax Invoice; tax invoice has its own gapless series and gazette-driven template. **Deferred until the IRD specification is verified (DEC-027)**; R1 receipts are never titled "Tax Invoice". | 07 §6 |
| D9 | **Branch Hub is the single writer of branch operational records**; cloud owns master data and back office (DEC-006). | 04 §6 |
| D10 | **No Sri Lankan tax figure is treated as confirmed**; the tenant confirms all tax configuration (DEC-026). | 07 §6 |

---

## 5. Functional requirements

### MODULE 01 — POS Terminal & Order Management
| ID | Requirement | P |
|---|---|---|
| POS-001 | Touch-first POS screen showing categories, product tiles with image, name, price, availability state (available / sold out / not on current menu). | M |
| POS-002 | Product search (name, code/SKU, barcode scan), popular products (rolling 7-day by branch), recently ordered (this terminal, this shift). | M |
| POS-003 | Variants (e.g. Regular/Large) with own price, SKU, recipe and station. | M |
| POS-004 | Modifier groups: required/optional, single/multi select, min/max, free quantity then charged, quantity-based add-ons, default selections, nested modifiers (one level v1), **conditional pricing** (modifier price depends on variant), "remove" (no onions) modifiers with zero price, modifier affects recipe (add/remove ingredients). | M |
| POS-005 | Item-level notes (free text + quick-note presets), order-level notes. | M |
| POS-006 | Cart: add/remove, quantity +/-, edit modifiers, line discount, show subtotal, discounts, taxes (inclusive/exclusive per config), service charge, delivery charge, rounding, total payable. | M |
| POS-007 | Order types: Dine-in, Takeaway/Pickup, Delivery, Telephone (phone takeaway or phone delivery), Counter (QSR pay-first). Order type drives required fields, charges, numbering, routing. Order types are configurable records with behaviour flags. | M |
| POS-008 | Unique order identity: UUID + human order number (configurable format per branch/order type, daily reset option, e.g. `T-0142`). | M |
| POS-009 | Save/hold order (parked with label), retrieve held orders, suspend/resume, multiple concurrent active orders with tabbed switching and clear labels (table, name, number, type, age). | M |
| POS-010 | Cancel order: before kitchen send — cashier may cancel own draft; after send — requires `order.void` permission (manager PIN), reason code, generates cancellation KOT, inventory/accounting handling per policy. | M |
| POS-011 | Transfer order to another terminal/cashier/table where permitted (`order.transfer`). | M |
| POS-012 | Combos/meal deals: fixed bundle with choice groups (e.g. burger + side choice + drink choice) priced as bundle; components route to their stations and deduct their recipes; revenue allocation across components for product analytics. | M (research-added) |
| POS-013 | Upsell prompts configured per product (e.g. "make it a meal"). | S |
| POS-014 | Quick tender buttons (exact, next round, Rs 500/1,000/5,000), change calculation. | M |
| POS-015 | Price override / open-price items with permission and audit. | M |
| POS-016 | Customer attach (lookup by phone) optional on any order; mandatory for delivery. | M |
| POS-017 | Order lifecycle per doc 06 §1 with valid transitions enforced server-side; partial payments and authorised unpaid (pay-later) orders supported. | M |
| POS-018 | Real-time kitchen status shown on order tabs (Preparing / Ready badge, sound on Ready). Ready-order queue panel for handover. | M |
| POS-019 | Keyboard shortcuts and barcode scanner input for desktop terminals. | S |
| POS-020 | Sinhala/Tamil/English UI language per user; receipt language per template. | S (EN M) |
| POS-021 | Order source/channel captured (walk-in, phone, PickMe, Uber Eats, future web/QR/kiosk). | M |
| POS-022 | Customer-facing display of cart and total. | S |
| POS-023 | Training mode (orders flagged, excluded from reports/ledger/inventory). | S (research-added) |

### MODULE 02 — Table & Dine-in
| ID | Requirement | P |
|---|---|---|
| TBL-001 | Dining areas (Indoor, Terrace, AC room…), tables with number/name, capacity, shape, position on a visual floor plan editor (drag, resize). | M |
| TBL-002 | Table statuses: Available, Occupied, Reserved, Ordering, Waiting for food, Food served (derived), Ready to close (bill printed), Cleaning. Colour + icon + text (not colour alone). Mostly **derived** from order/kitchen state; Reserved/Cleaning are manual. | M |
| TBL-003 | Live elapsed dining time, guest count, assigned waiter, order total on each table. | M |
| TBL-004 | Move order to another table, merge tables (combine orders into one check), split table (unmerge), transfer items between tables/checks, assign/reassign waiter. All audited. | M |
| TBL-005 | Dine-in flow: select table → guests → add items → send (fire) → add more (new KOT) → bill → pay → close → Cleaning (configurable auto/ manual) → Available. | M |
| TBL-006 | Split bill: by item, by seat, by equal parts, by custom amount; each check paid with any mix of tenders. | M |
| TBL-007 | Courses & hold/fire (starters now, mains held until fired). | S (research-added) |
| TBL-008 | Reservations (simple: name, phone, time, party size, table) blocking table status. | S |
| TBL-009 | Waiter handheld UI (phone/tablet) using same order services. | M |

### MODULE 03 — Kitchen Order Tickets (KOT)
| ID | Requirement | P |
|---|---|---|
| KOT-001 | On "send to kitchen", system creates one **KOT per station** containing only that station's items; content: KOT no., order no., order type, table/delivery ref/customer name, items, qty, modifiers, notes, order created time, item sent time, priority, course, server name. | M |
| KOT-002 | Routing: product/variant/modifier → station via routing rules (product default station; per-branch overrides; category fallback; modifiers can route elsewhere e.g. "extra drink"). Stations: configurable (Hot, Cold, Grill, Bakery, Beverage, Dessert, Packing, Expo…). | M |
| KOT-003 | Auto-print to station printer and/or KDS per station config; printer fallback when KDS offline. | M |
| KOT-004 | Additional-item KOT (marked "ADD-ON #2"), modification KOT ("CHANGE: no onion"), cancellation/void KOT ("VOID 1x Burger") — printed in distinct style. | M |
| KOT-005 | Reprint requires `kot.reprint` permission; reprint stamped "REPRINT" with count; audit entry. | M |
| KOT-006 | Duplicate prevention: KOT generation is idempotent per (order, send batch); a line is sent exactly once; offline re-sync never re-fires. | M |
| KOT-007 | Priority (Normal/Rush/VIP), prep time targets per product; delayed flag when elapsed > target. | M |
| KOT-008 | Packing/expo ticket aggregating all stations for takeaway/delivery bagging. | M |

### MODULE 04 — Kitchen Display System (KDS)
| ID | Requirement | P |
|---|---|---|
| KDS-001 | Dedicated KDS app for tablets/PC/TV; station view or all-stations/expo view; works on LAN via Branch Hub when internet is down. | M |
| KDS-002 | Ticket cards: order no., type, table/customer, items, modifiers (highlighted), notes (highlighted), elapsed timer, priority, status, course. | M |
| KDS-003 | Workflow per ticket and per item: New → Accepted → Preparing → Ready → Completed (bumped). Item-level bump; ticket completes when all items ready. Recall/undo bump. | M |
| KDS-004 | Status changes propagate in real time to POS, waiter, delivery screens (Ready badge + sound). | M |
| KDS-005 | Sound on new ticket, configurable; colour/timer thresholds (e.g. green <5m, amber, red >target); delayed alerts. | M |
| KDS-006 | Completed history (last N hours) with recall. | M |
| KDS-007 | Configurable layout: columns, ticket size, font scale, sort (FIFO/priority), filter by order type, dark theme, bump-bar keyboard mapping. | M |
| KDS-008 | All-day/consolidated item counts ("12x Fries pending"). | S |
| KDS-009 | Prep time capture per item/ticket for reports. | M |

### MODULE 05 — Billing & Payments
| ID | Requirement | P |
|---|---|---|
| PAY-001 | Automatic bill (pre-bill/check) generation from order; re-print with audit. | M |
| PAY-002 | Configurable taxes (doc 07 §6), service charges, other charges (packaging, delivery). | M |
| PAY-003 | Discounts: item-level, order-level, % or fixed, promotional rules (time-based happy hour, BOGO, category %, combo price), coupon codes (single/multi use, validity, limits), manager-authorised manual discounts with reason; discount stacking rules. | M |
| PAY-004 | Manual price adjustment with permission. | M |
| PAY-005 | Voids (pre-payment line/order removal) vs Refunds (post-payment money back) as distinct operations; full and partial refunds by line or amount; refund to original tender or cash per policy; reason codes; manager approval. | M |
| PAY-006 | Split bills; partial payments; multiple tenders per check; payment scenarios 1–7 of spec (cash, card, cash+card, multiple cards, partial, authorised pay-later, refunds/partial refunds). | M |
| PAY-007 | Configurable payment methods (Cash, Credit card, Debit card, Bank transfer, LANKAQR/digital wallets, Gift card, Customer credit/AR, Aggregator-paid, Voucher) each with: type, requires reference, opens drawer, allowed offline, accounting clearing account, provider adapter. | M |
| PAY-008 | Payment provider adapter interface (authorise, capture, refund, void, status query, webhook) — non-integrated "manual card" adapter in v1. | M |
| PAY-009 | Payment states: Pending, Authorised, Captured/Succeeded, Failed, Voided, Refunded (partial/full), **Offline-unconfirmed**. Order `payment_status`: Unpaid, Partially paid, Paid, Overpaid (change), Refunded, Partially refunded, On account. | M |
| PAY-010 | Receipt: logo, restaurant & branch name, address, contact, TIN/VAT no. (if registered), receipt no., order no., date/time, cashier, items, qty, unit price, line discounts, subtotal, discounts, taxes, service charge, total, payment breakdown, change, footer, optional QR (receipt lookup). Template editor. | M |
| PAY-011 | Thermal printing (58/80 mm) and PDF receipt (email/WhatsApp share link — sharing via link only, no auto-sending without user action). | M |
| PAY-012 | Formal **VAT Tax Invoice** generation per gazette specification (doc 07 §6.4) when VAT-registered, including for B2B customer with TIN; credit/debit notes for adjustments. **Gated on external verification V-2; earliest R2** (DEC-027). | M |
| PAY-013 | Gift cards (issue, reload, redeem, balance; liability accounting). | S |
| PAY-014 | Tips (if enabled) tracked separately from service charge. | S |
| PAY-015 | Cash rounding to nearest rupee (configurable), posted to rounding account. | M |

### MODULE 06 — Delivery Management
| ID | Requirement | P |
|---|---|---|
| DLV-001 | Delivery order capture: phone lookup first → customer name, phone(s), saved addresses, new address (address line, city/area, landmark/location reference, instructions, optional map pin), items, delivery charge, payment method (prepaid/COD/card on delivery), expected time. | M |
| DLV-002 | Customer & address reuse; multiple addresses per customer. | M |
| DLV-003 | Delivery zones: named areas (list of cities/areas and/or map polygon), zone charge (flat or tiered by order value), minimum order, free-delivery threshold, ETA, availability schedule, enable/disable. Auto-select zone from area/pin. | M |
| DLV-004 | Riders: profile, phone, vehicle, ID (stored masked), availability (Off/Available/On delivery/Break), active deliveries, history, performance (count, avg time, failed %), cash held. | M |
| DLV-005 | Delivery workflow: Received → Confirmed → Preparing → Ready for dispatch → Rider assigned → Picked up → Out for delivery → Delivered; exceptions: Failed, Customer unavailable, Cancelled, Returned, Reassigned. **Delivery status is separate from kitchen status.** | M |
| DLV-006 | Dispatch board (Kanban + map optional): unassigned ready orders, riders, drag-to-assign, batch multiple orders to one rider. | M |
| DLV-007 | Rider mobile web app: assigned orders, customer call button, navigation link, status updates, COD collected confirmation. | M |
| DLV-008 | Rider cash reconciliation: COD collected per rider, handover to cashier/drawer, discrepancies. | M (research-added) |
| DLV-009 | Delivery commission/third-party fee tracking per channel. | M |
| DLV-010 | Third-party platform adapters (PickMe Food, Uber Eats) — only with official API access; manual channel entry in v1. | F |

### MODULE 07 — Menu & Product Management
| ID | Requirement | P |
|---|---|---|
| MNU-001 | Product CRUD + archive (never hard delete if referenced), images, description, code/SKU, barcode(s), category/subcategory, variants, modifier groups, add-ons, availability, price(s), tax category, station, prep time, recipe link, display colour, kitchen name (short), multilingual names. | M |
| MNU-002 | Menus: named menus (Breakfast/Lunch/Dinner/Regular/Seasonal/Branch-specific) with schedules (day-of-week, time windows, date ranges), assigned to branches and order types/channels. | M |
| MNU-003 | Price lists: base price + overrides by branch, order type, channel (e.g. delivery/aggregator price), menu; effective-dated. | M |
| MNU-004 | Temporary unavailability ("86"): instant from POS/KDS/back office with permission; propagates in real time to all terminals; optional auto-86 when stock-tracked component runs out. | M |
| MNU-005 | Price changes: permission-controlled, effective-dated, optionally require approval, audited with before/after. | M |
| MNU-006 | Central (tenant-level) catalogue with controlled branch overrides (price, availability, station, local items if permitted). | M |
| MNU-007 | Bulk import/export (CSV/XLSX). | S |

### MODULE 08 — Inventory & Ingredients
| ID | Requirement | P |
|---|---|---|
| INV-001 | Inventory item master: name, SKU, category (raw, meat & poultry, vegetables, fruits, dairy, beverages, packaging, sauces & spices, finished goods, sub-recipes/prepared items, other supplies — configurable), base (stock) unit, purchase unit(s) with conversion factors, count unit, min level, reorder level & reorder qty, average cost, shelf life/expiry tracking flag, storage location, preferred supplier(s), tax category for purchases. | M |
| INV-002 | Units: kg, g, L, ml, pcs, pack, box, dozen, custom; unit conversion engine (global + item-specific, e.g. 1 box = 24 pcs). | M |
| INV-003 | Recipes/BOM per product variant (and per modifier), ingredient qty in any unit, yield %, waste factor, portion size; **sub-recipes** (e.g. sauce batch, marinated chicken) as prepared items; recipe versions with effective dates; substitutions; recipe cost (at current avg cost) and margin view. | M |
| INV-004 | Automatic deduction per configured consumption policy (doc 06 §5) using recipe version in effect at sale time; idempotent per order line; cancellation/refund handling (returned-to-stock vs wasted). | M |
| INV-005 | Stock operations, each a ledger document: receiving (GRN), adjustment (+/-, reason), transfer (branch↔branch, store↔kitchen), stock count (full/cycle, blind count, variance posting), wastage, damaged, expired, returns to supplier, production (sub-recipe batch). | M |
| INV-006 | Immutable **inventory transaction ledger**; on-hand = sum of ledger; no direct overwrite; costs recorded per movement. | M |
| INV-007 | Low-stock and expiry alerts (in-app, dashboard, optional email). | M |
| INV-008 | Inventory valuation (weighted average) by location/date. | M |
| INV-009 | Batch/lot & expiry tracking for flagged items (FEFO suggestion). | S |
| INV-010 | Negative stock policy configurable (allow with alert — default for restaurants — or block). | M |

### MODULE 09 — Suppliers & Procurement
| ID | Requirement | P |
|---|---|---|
| PRC-001 | Supplier profiles: name, contacts, addresses, categories, TIN/VAT no., payment terms, bank details (masked), price lists per item, branches served, active flag. | M |
| PRC-002 | Purchase requisition (from low-stock alert or manual) → approval → purchase order (PDF, share) → GRN (partial deliveries, over/under, rejected qty, price variance) → supplier bill (3-way match PO/GRN/bill) → payment(s) → purchase return / debit note. | M |
| PRC-003 | Purchase history, outstanding balances, supplier ageing (AP). | M |
| PRC-004 | Costing method: weighted average updated on GRN at landed cost (incl. non-recoverable taxes, freight allocation); bill-price variance handling. | M |
| PRC-005 | Suggested order quantities from par levels/consumption. | S |

### MODULE 10 — Customers (CRM)
| ID | Requirement | P |
|---|---|---|
| CRM-001 | Customer: name, phone(s) (unique per tenant, normalised E.164 +94), email, addresses, notes, preferences/allergies, tags, marketing consent, TIN (for tax invoices), credit account settings. | M |
| CRM-002 | Lookup by phone at POS; order history, total spend, visit count, last visit, average order value. | M |
| CRM-003 | Segmentation (rules: spend, recency, frequency, tags). | S |
| CRM-004 | Loyalty (optional module): points earn rules, redemption, tiers, rewards catalogue, expiry; liability accounting. | S |
| CRM-005 | Discount eligibility by segment/customer. | S |
| CRM-006 | No customer required for counter sales. | M |
| CRM-007 | PDPA: consent, export, anonymise on request (financial records retained with pseudonymised customer). | M |

### MODULE 11 — Employees, Roles, Permissions
| ID | Requirement | P |
|---|---|---|
| EMP-001 | Employee profile (name, contact, NIC masked, job role, branches, hire date, status), user account (email/username + password; **POS PIN** for fast switching), activation/deactivation. | M |
| EMP-002 | Roles: Super Administrator (platform), Restaurant Owner, Branch Manager, Restaurant Manager, Cashier, Waiter, Kitchen Staff, Delivery Manager, Delivery Rider, Inventory Manager, Accountant — seeded templates, fully configurable; custom roles. | M |
| EMP-003 | Fine-grained permissions (doc 03), scoped by branch; manager override (PIN) flow for a single action. | M |
| EMP-004 | Login history (device, IP, time, success/fail), activity history (audit log view per user). | M |
| EMP-005 | Clock-in/out (time & attendance) for hours reporting. | S (research-added) |

### MODULE 12 — Cash Drawer & Shift
| ID | Requirement | P |
|---|---|---|
| SFT-001 | Shift open: cashier, terminal, drawer, opening float (with denomination count option). One open shift per drawer. | M |
| SFT-002 | During shift: cash/card/other sales, cash refunds, paid-outs (expenses), cash in (additions), cash drops/withdrawals (to safe/bank), no-sale opens — each a drawer transaction with reason & approver. | M |
| SFT-003 | Close: expected cash = opening + cash sales + cash in − cash out (paid-outs, drops) − cash refunds (+ COD handed over by riders); blind count option (cashier counts before seeing expected); difference; totals by tender; refunds, discounts, voids; X-report (mid-shift) and Z-report (close). | M |
| SFT-004 | Manager review & approval of discrepancies with notes; over/short posted to ledger. | M |
| SFT-005 | Closed shifts immutable; corrections via adjustment entries. | M |
| SFT-006 | Business day (end-of-day) close per branch: all shifts closed, unpaid orders handled, day summary, triggers daily accounting summary & QBO sync. | M (research-added) |

### MODULE 13 — Expenses
| ID | Requirement | P |
|---|---|---|
| EXP-001 | Expense categories (mapped to GL accounts), description, amount, tax (input VAT if claimable), payment method/source (drawer, petty cash, bank), date, branch, attachments (images/PDF), recorded by, approval status (Draft/Submitted/Approved/Rejected/Paid). | M |
| EXP-002 | Petty-cash paid-outs from drawer create linked expense. | M |
| EXP-003 | Expense reports/summaries by category, branch, period. | M |
| EXP-004 | Expenses never double-counted with inventory purchases (purchases go through procurement → inventory/COGS; expense categories cannot map to inventory accounts). | M |

### MODULE 14 — Reports & Analytics
All reports: filters (date range, branch, employee, order type, channel, payment method, category), export CSV/XLSX/PDF, scheduled email (S).
- **Sales:** daily/weekly/monthly/annual; by hour; by product; by category; by order type; by channel; by cashier; by branch.
- **Product analytics:** best/least sellers, most profitable (theoretical cost), product & category performance, menu engineering matrix (stars/plowhorses/puzzles/dogs) (S).
- **Financial (operational):** gross sales, discounts, refunds, net sales, tax collected, service charges, payment breakdown, operating expenses, gross profit, estimated food cost, contribution margin — with explicit definitions (doc 07 §8) distinguishing revenue, cash collected, tax liability and profit.
- **Inventory:** current stock, low stock, valuation, movements, wastage, expiry, consumption (theoretical vs actual variance), purchase history, food cost %.
- **Operational:** avg prep time, avg completion time, delayed orders, cancellations/voids, delivery performance, rider performance, cashier performance, shift discrepancies.
- **Accounting statements:** doc 07 §8.
- **Dashboards:** owner (multi-branch live sales), branch manager (today), kitchen (throughput), delivery.

### MODULE 15 — Multi-branch
| ID | Requirement | P |
|---|---|---|
| BR-001 | Branches with own address, TIN/VAT registration (if separately registered), business hours, timezone, numbering, printers, stations, tables, delivery zones, employees, inventory locations, supplier assignments. | M |
| BR-002 | Central catalogue/recipes with branch overrides (price, availability, local items, recipe variants) under permission. | M |
| BR-003 | Branch-level reports + consolidated dashboard. | M |
| BR-004 | Inter-branch stock transfers (send → in-transit → receive, discrepancy), with inter-branch accounting (due to/due from) if branches are separate ledgers. | M |
| BR-005 | Strict branch data scoping: users only see branches assigned; cross-branch requires explicit permission. | M |
| BR-006 | Central kitchen / commissary supplying branches. | S |

### MODULE 16 — Settings & Configuration
Restaurant & branch info; currency & locale; date/time formats (per context: UI, receipt, tax invoice); tax rates & tax-inclusive/exclusive pricing; service charges; other charges; receipt/invoice/KOT templates; order numbering; printers & devices; kitchen stations & routing; payment methods; delivery zones; categories; order types; **order status labels** (display labels only — lifecycle semantics are fixed); roles/permissions; notifications; business hours; discounts/promotions; loyalty rules; accounting mappings; integration settings; data retention. All changes audited.

### SaaS & Platform
| ID | Requirement | P |
|---|---|---|
| SAAS-001 | Restaurant sign-up (sales-assisted and self-serve), tenant provisioning with seed (CoA template, roles, tax pack, sample config — no sample products in production tenants unless chosen). | M |
| SAAS-002 | Plans, feature entitlements (module flags + limits: branches, terminals, users, KDS screens, integrations), trial period, expiry, grace period, suspension (read-only mode — never lock a restaurant out of its financial data), reactivation. | M |
| SAAS-003 | Usage metering (terminals, branches, orders/month). | M |
| SAAS-004 | Licence/device activation (terminal registration with device keys, revocation). | M |
| SAAS-005 | Platform admin console (separate app & separate auth realm): tenants, plans, billing status, support impersonation (time-boxed, consent-logged, read-only by default), system health, announcements. | M |
| SAAS-006 | Subscription billing to restaurants (invoices in LKR; payment via bank transfer/PayHere link). | S |

### Accounting (Addendum) — summarised; full spec in doc 07
ACC-001…ACC-060 covering Chart of Accounts, GL & journals, AR, AP, cash & bank, reconciliation, financial statements, automatic posting, restaurant-specific analytics, tax configuration, period close, multi-branch/multi-tenant isolation. QBO integration INT-001…INT-030 in doc 08.

---

## 6. Non-functional requirements
| Area | Requirement |
|---|---|
| Performance | POS add-to-cart < 100 ms (local); order submit → KDS display < 1 s on LAN; payment → receipt print < 2 s; back-office pages p95 < 1.5 s; reports over 1 year single branch < 5 s (via pre-aggregates). |
| Throughput | Per branch: 600 orders/hour peak, 10 terminals, 8 KDS screens. Platform: 2,000 branches at launch target architecture, horizontally scalable API. |
| Availability | Cloud 99.9% monthly; **branch operations unaffected by cloud outage** (LAN mode) for at least 72 h with no data loss. |
| Durability | Every committed POS mutation persisted locally (fsync/WAL) before acknowledging; cloud RPO ≤ 5 min (PITR), RTO ≤ 4 h. |
| Security | OWASP ASVS L2 target; TLS 1.2+; Argon2id passwords; MFA for owner/accountant/admin; RLS; secrets in vault; no card PAN/CVV stored (out of PCI scope by design). |
| Audit | All financial, permission, configuration and master-data changes audited (who, when, device, before/after). Retained ≥ 7 years (verify statutory requirement with accountant). |
| Usability | Touch targets ≥ 48 px (POS ≥ 56 px); WCAG 2.2 AA contrast; usable with one hand on waiter phones; KDS readable at 2 m. |
| Localisation | EN/SI/TA UI strings externalised; LKR formatting; Asia/Colombo default. |
| Maintainability | Module boundaries enforced by lint rules; ≥ 80% coverage on domain logic (pricing, tax, posting, inventory, state machines). |
| Compliance | PDPA (from 1 Jan 2027), IRD tax invoice spec, record retention. |

## 7. Missing / under-specified requirements identified (and how we resolve them)
1. **Order status conflation** → four status dimensions (D1).
2. **Combos/meal deals** absent from spec but essential for QSR → POS-012.
3. **Business day vs calendar day** (restaurants open past midnight) → `business_date` on orders/shifts, configurable day cut-off (e.g. 04:00).
4. **Rider COD reconciliation** → DLV-008.
5. **Tax invoice vs receipt** distinction and gapless invoice series → PAY-012, doc 07.
6. **Rounding** (cash rounding, tax rounding, whole-rupee invoices) → documented rules, rounding GL account.
7. **Training mode** → POS-023.
8. **Device registration/licensing** for terminals → SAAS-004.
9. **Aggregator commissions and payouts** in accounting → DLV-009, ACC event mapping.
10. **Gift cards/loyalty as liabilities** not just discounts → doc 07 mapping.
11. **Sub-recipes/prepared items and production** → INV-003/INV-005.
12. **Negative stock policy** → INV-010.
13. **Clock-in/out** → EMP-005.
14. **Data retention, PDPA, right-to-erasure vs financial retention** → CRM-007.
15. **Allergen information** on products and KOT → MNU-001 extension (S).
16. **Price-inclusive VAT with service charge interaction** — ordering of charges and tax base must be configurable and confirmed by accountant.
17. **Subscription suspension must not destroy access to financial data** → read-only mode.
18. **Support impersonation governance** → SAAS-005.
19. **Sinhala/Tamil printing** requires raster rendering → hardware layer.
20. **Spec says "order statuses configurable"** — unsafe if semantics change; we allow labels only.

## 8. Success metrics
- Median counter checkout (order type → receipt) < 25 s for 4-item order.
- Zero duplicate orders/KOTs/journals after offline resync in soak tests.
- Trial balance always balances; daily POS-to-ledger reconciliation variance = 0.
- Onboarding a new single-branch restaurant (menu 100 items) < 1 day.
- Shift discrepancy investigation time < 5 min via drill-down.
