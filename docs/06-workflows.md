# 06 — Business Workflows & State Machines

Status: Revised after decision & scope review (2026-12-19) · Release notes (doc 14): in R1, rider steps in Scenario C are performed by staff on the POS/dispatch panel (rider app R2); inventory steps (Scenario D, §5) and ledger postings referenced here are R2; all writes in these flows happen on the Branch Hub (DEC-006).

## 1. Order lifecycle — four dimensions

The spec's list (Draft, Confirmed, Payment Pending, Paid, Sent to Kitchen, Preparing, Ready, Completed, Cancelled, Refunded) mixes order, payment and kitchen state. A pay-first counter order is *Paid* before it is *Sent*; a dine-in order is *Sent* long before it is *Paid*; a partial refund doesn't "un-complete" an order. So each order carries four independent statuses:

### 1.1 `order_status` (business lifecycle)
```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> open: confirm / send / pay
  draft --> cancelled: discard (no kitchen send, no payment)
  open --> completed: all lines fulfilled AND balance settled (or on-account authorised)
  open --> voided: void with permission (reverses kitchen, no captured payment remaining)
  completed --> completed: refund (payment_status changes only)
  completed --> open: reopen (permission; for corrections before EOD)
  voided --> [*]
  cancelled --> [*]
  completed --> [*]
```
`held` is a flag (`is_held`) on draft/open orders, not a status.

### 1.2 `payment_status`
`unpaid → partially_paid → paid` · `paid → partially_refunded → refunded` · `unpaid → on_account` (authorised pay-later/AR) · any `→ pending_confirmation` when an `offline_unconfirmed` payment exists. Derived from payments; never set manually.

### 1.3 `fulfilment_status` (kitchen, derived from KOTs/lines)
`not_sent → sent → preparing → ready → served/handed_over` (+ `partially_ready`). Orders with no kitchen items (e.g. bottled drinks only) skip to `ready` or `handed_over` per config.

### 1.4 `delivery_status` (delivery orders only)
```mermaid
stateDiagram-v2
  [*] --> received
  received --> confirmed
  confirmed --> awaiting_dispatch: kitchen ready (fulfilment=ready)
  confirmed --> rider_assigned: pre-assign allowed
  awaiting_dispatch --> rider_assigned
  rider_assigned --> picked_up
  rider_assigned --> awaiting_dispatch: unassign/reassign
  picked_up --> out_for_delivery
  out_for_delivery --> delivered
  out_for_delivery --> failed: customer unavailable / wrong address
  failed --> out_for_delivery: reattempt
  failed --> returned: back to restaurant
  received --> cancelled
  confirmed --> cancelled: permission
  returned --> [*]
  delivered --> [*]
  cancelled --> [*]
```
Kitchen "ready" ≠ delivered. Order completes only when `delivery_status = delivered` (or returned/cancelled with resolution) and payment settled (COD collected and handed over is tracked on the rider settlement).

### 1.5 Mapping spec labels → model
| Spec label | Model |
|---|---|
| Draft | order_status=draft |
| Confirmed | order_status=open |
| Payment Pending | payment_status ∈ {unpaid, partially_paid, pending_confirmation} |
| Paid | payment_status=paid |
| Sent to Kitchen | fulfilment_status=sent |
| Preparing | fulfilment_status=preparing |
| Ready | fulfilment_status=ready |
| Completed | order_status=completed |
| Cancelled | order_status=cancelled or voided |
| Refunded | payment_status ∈ {refunded, partially_refunded} |

### 1.6 Order-type rules (DEC-056, DEC-057)
Order types are **Dine-in, Takeaway and Delivery**. Phone and aggregator are sources/channels. **When the kitchen gets the order depends on when it is paid** (DEC-056):

| Order type | Required | Pay timing | Kitchen send | Completes when |
|---|---|---|---|---|
| Dine-in, pay first (QSR default) | Optional table-tent no. | Pay first | **Automatically when payment completes** | Handed over |
| Takeaway (counter) | Name optional | Pay first | **Automatically when payment completes** | Handed over |
| Takeaway, phone pickup | Phone | Pay at collection (or prepaid) | **Send to kitchen** on confirm | Handed over + paid |
| Dine-in, table service (secondary) | Table, guests | At the end | **Send to kitchen** (per batch) | Paid + table closed |
| Delivery | Customer, address, zone | Prepaid / COD / card on delivery / platform-paid | Prepaid: on payment · otherwise **Send to kitchen** on confirm | Delivered + settled |

**Line-state rule (same on every screen):**

| Line state | Action shown | Approval | Kitchen effect | Record |
|---|---|---|---|---|
| Not sent | **Remove** / edit | None | None | Draft edit in order history (not a void) |
| Sent, not paid (pay-later orders only) | **Void** | Reason chosen by cashier + manager PIN | Void ticket; the kitchen answers Not started / Made → waste (DEC-071) | `order_line_void` with reason, requester, approver |
| Paid | **Refund** | Reason + manager PIN | Cancel ticket if not ready | Refund document linked to original payment and lines |

While payment is in progress the lines are locked; recorded tenders must be removed first (a card approval needs a manager PIN and the terminal's reversal reference). Items added after payment create a new linked order.

## 2. Pricing & tax calculation order (pure function in `packages/domain/pricing`)
1. Line base = variant price (resolved price list: branch+order type+channel > branch > tenant, effective-dated) × qty.
2. + modifier prices (conditional price per variant if defined) × qty; combos: bundle price + upcharges; revenue allocated to components by relative standalone price unless an allocation weight is set (DEC-061, accountant review pending).
3. − line discounts (promotions per priority/stacking rules, then manual).
4. = line net. Sum → **subtotal**.
5. − order-level discounts (allocated pro-rata to lines for tax and revenue reporting).
6. + service charge (rate × eligible net — base configurable: after discounts, excluding delivery charge) and other charges (delivery, packaging).
7. Taxes: per line by tax category → tax rules effective on `business_date` and only if branch is registered; base per rule (e.g. VAT on net + service charge if configured taxable). **Inclusive pricing:** tax extracted `tax = gross × r/(1+r)`; **exclusive:** `tax = net × r`. Computed per line at full precision, **rounded half-up per line to cents**, summed (documented; alternative per-invoice rounding configurable if accountant prefers).
8. Cash rounding (if cash tender and enabled) to nearest Rs 1 → rounding adjustment.
9. Total. `pricing_hash` of inputs + engine version stored for verification.
Every result is reproducible from the stored snapshot; unit-tested with golden files.

## 3. Scenario workflows

### Scenario A — Walk-in counter customer
```mermaid
sequenceDiagram
  actor C as Cashier
  participant POS
  participant HUB as Branch Hub
  participant PR as Printers
  participant KDS as KDS (Grill, Fry, Bev)
  participant API as Cloud
  C->>POS: Counter → 2 Chicken Burger (1 + extra cheese), 1 Fries, 2 Drinks
  POS->>POS: price & tax (local engine)
  C->>POS: Cash Rs 5,000 → change
  POS->>HUB: CreateOrder + Payment (idempotent cmd, UUIDv7)
  HUB->>HUB: persist (WAL), assign order# & receipt#, open drawer
  HUB->>PR: receipt + drawer kick
  HUB->>HUB: route lines → KOT per station (unique per batch)
  HUB-->>KDS: kot.created (Grill: burgers, Fry: fries, Bev: drinks)
  KDS->>HUB: items bumped → ready
  HUB-->>POS: order fulfilment=ready (badge + sound, number on order-ready screen)
  C->>POS: Handed over → order completed
  HUB->>API: sync events (when online)
  API->>API: outbox → inventory consumption (recipe v.n) → ledger posting → report aggregates
```

### Scenario B — Dine-in with additional items and split payment
1. Waiter opens table T12 (status Available → Ordering), guests 4.
2. Adds items; taps **Send** → KOT batch #1 per station; table → Waiting for food.
3. KDS ready → waiter notified; serve → table Served (derived).
4. Customer adds dessert → batch #2 → **ADD-ON KOT** to Dessert station only (unique batch id, previously sent lines untouched).
5. Bill requested → pre-bill printed (table → Ready to close); service charge 10% applied per config.
6. Split: Check A (cash), Check B (card — cashier enters amount in bank terminal, records approval code & last 4).
7. Both checks paid → payment_status paid → order completed → table → Cleaning (or Available if auto) → staff marks clean → Available.

### Scenario C — Telephone delivery
1. Cashier selects **Delivery** → enters phone `077…` → normalised +94… → customer found → addresses listed.
2. Select/enter address → zone auto-resolved (area list / pin) → delivery charge, minimum order check, ETA shown.
3. Items → total incl. delivery charge → payment method: COD.
4. Confirm → order open, delivery_status=confirmed, KOT to stations + packing ticket.
5. Kitchen ready → delivery_status=awaiting_dispatch → dispatch board.
6. Staff assign a free rider R3 (R1: one order per trip; batching is R1.x) → delivery slip and change float handed over (DEC-078).
7. R1: staff record Out for delivery → Delivered + "COD collected Rs X" when the rider phones in or returns (the rider app that lets riders tap these themselves is R2) → payment recorded against rider (`received_by=rider`, cash custody = rider).
8. Rider returns → **rider settlement** at cashier: expected = change float + COD on delivered orders vs counted → drawer transaction `cod_handover` → difference over the branch limit needs a manager and a reason (DEC-079).
9. Accounting: sale recognised at completion; COD cash moves Rider Cash Clearing → Drawer Cash at settlement.

### Scenario D — Inventory and purchasing
1. 20 Chicken Burgers sold. Consumption trigger (default **on_send** for kitchen items, on_completion for non-kitchen) → `consumption` stock document per order line (idempotent) using active recipe version: chicken 120 g × 20 … → movements at current weighted average cost.
2. Chicken balance crosses reorder level → `stock.low` event → alert to inventory manager + dashboard + optional email; draft requisition with suggested qty (reorder_qty or par − on hand).
3. Manager converts to **PO** → approval (limit) → send PDF to supplier.
4. Supplier delivers partial (8 kg of 10 kg) → **GRN** records received/rejected, lot/expiry → stock document `grn` → movements → **new weighted average cost** = (old value + received value)/(old qty + received qty) → PO status partially_received.
5. Supplier bill entered → 3-way match (qty vs GRN, price vs PO) → variances flagged → approved → AP liability.
6. Payment → AP reduced → bank/cash reduced. Purchase history and valuation reports update.

### Scenario E — Cashier shift close
1. Open shift: opening float Rs 10,000 (denominations).
2. Orders processed: cash, card, LANKAQR; paid-out Rs 1,500 (gas cylinder delivery tip / supplies) with manager PIN → linked expense draft.
3. Cash drop Rs 30,000 to safe mid-shift.
4. Riders first (DEC-081): riders holding floats from this drawer or COD are listed; for each the cashier chooses **Settle now** or **Leave with rider** (becomes branch rider cash, settled later at any drawer). Floats and COD are not in the expected drawer cash.
5. Close: cashier performs **blind count** → system computes expected = 10,000 + cash sales + cash in + COD handovers − paid-outs − drops − cash refunds.
6. Difference shown (e.g. −Rs 200 short) → cashier note → shift status `closed`.
7. Manager reviews Z-report (tender breakdown, refunds, discounts, voids, no-sales) → approves → over/short journal posted.
8. Closed shift immutable; corrections via adjustment transaction referencing shift.

## 4. Kitchen workflow
*(Revised for the Group 2 design; rules in DEC-065–073, approved.)*
- **When tickets go out:** pay-first orders when payment completes; pay-later orders on Send to kitchen (DEC-056).
- **Routing:** one ticket per station per send, by menu category with item exceptions; meal components route by their own item; **Packing** always gets the whole order (DEC-069).
- **Ticket kinds:** New, Add-on, Void, Cancel · refunded, Recalled, Reprint. No modify ticket: a change after send = Void + Add-on (DEC-066). Void and Cancel ask the kitchen **Not started / Made → waste**; that answer drives the waste record (DEC-071).
- **Station kinds:** screen-based stations bump their own part; printer-based parts (printer-only station, screen offline, printer failed) are confirmed by Packing with a logged tap (DEC-070).
- **Allergy notes** show as a red banner on screens and print reversed (DEC-072).
- **Item states** recorded without extra taps: shown on screen = accepted → first item tapped = preparing → station bump, or Packing confirming a printer-based part = ready (station) → Packing Mark ready = ready (order, number shown on the customer screen) → Handed over at the till = completed (DEC-067).
- **Delayed:** amber at 75 % of the item or station target, red at the target; late count in the screen header (targets are per-branch settings).
- **Printer-only stations** (e.g. Beverage): printed tickets; Packing tracks the order as a whole.
- **Recall:** from the Completed screen within 30 min (branch setting), with a required reason; the ticket returns marked RECALLED.
- **Failures:** screen offline → keeps tickets, queues taps, hub moves its new tickets to the backup printer after 30 s; printer failure → backup printer plus "make here" on Packing; customer screen offline → numbers frozen with a notice (DEC-065).

## 5. Inventory consumption policy
| Setting | Options | Default | Notes |
|---|---|---|---|
| Trigger | on_send (kitchen), on_payment, on_completion | on_send for kitchen-routed lines; on_completion for retail/no-kitchen | On-send reflects real usage even if unpaid; |
| Void before prep (KOT not accepted) | reverse consumption | reverse | `consumption_reversal` document |
| Void after prep started | waste / restock | waste | Posted as wastage with reason |
| Refund after completion | no stock change (food consumed) unless "returned to stock" flagged (retail items) | no change | |
| Modifiers | add/remove recipe deltas | — | "No onion" removes onion qty; "extra cheese" adds |
| Offline | consumption computed in cloud from synced events | — | Stock on hub is advisory (for auto-86). |
| Granularity | per order line (stock ledger) ; ledger posting summarised daily per branch × inventory category | — | See doc 07 §3.4 |

Duplicate protection: unique stock document per `(order_line, consumption)`; reversals reference the original.

## 6. Table status derivation
| Condition | Status |
|---|---|
| manual_status=reserved & no order | Reserved |
| manual_status=cleaning | Cleaning |
| order open, no lines sent | Ordering |
| any sent line not ready | Waiting for food |
| all sent lines ready, not yet marked served | Food ready · serve (DEC-074) |
| staff tapped Served | Occupied (served) |
| pre-bill printed / check requested | Ready to close |
| no open order | Available |

Kitchen ready never marks a table served: staff tap **Served** (DEC-074). Move table goes only to a free table and the old table goes to Cleaning; transfer items moves lines between open orders; both are logged with who and when. Split bill: DEC-075.

## 7. Delivery exception handling
- Failed attempt: reason (customer unavailable, wrong address, refused), optional reattempt, or return. Returned food → wastage document; payment: prepaid → refund decision; COD → no payment, order voided with reason `delivery_failed` (manager), consumption stays (food made) as waste.
- Reassignment logs both riders; COD custody follows the rider holding the order.
- COD collected amount different from the order total: not taken on Delivered; recorded as Failed · refused for a manager to decide (DEC-078).
- Customer cancels while the rider is out: manager PIN and reason; food returns as waste; a prepaid order goes to refund.
- Pickup orders not collected after the branch limit (20 min): DEC-076. Platform orders entered by hand: DEC-080 (promotion line with funder, manager override when the total still differs from the tablet; DEC-082). A platform cancellation after sending (DEC-083) is a void with reason Platform cancelled and a manager PIN: cancel tickets go to every station, the kitchen answers not started / waste, **no refund at the till**, no platform receivable, and the order is listed on the payout check as cancelled after sending.

## 8. End of day (business day close), works offline (DEC-051)
```mermaid
stateDiagram-v2
  [*] --> open
  open --> closing: manager starts day close
  closing --> open: cancel (blockers remain)
  closing --> closed_local: all checks pass, summary locked on hub
  closed_local --> closed_synced: cloud has received all entries up to the close sequence and confirmed
  closed_local --> reopened: owner reopen (audited)
  closed_synced --> reopened: owner reopen (audited)
  reopened --> closed_local: close again (new summary version)
```
1. **Preconditions (checked on the hub, no internet needed; DEC-088 checklist):** every shift closed and counted (cannot be carried over); unpaid pay-later orders paid or **carried over**; **rider cash** settled or **carried over** (DEC-081; a second-day carry-over notifies the owner); paid pickups not collected marked collected or carried over; platform orders handed over or cancelled (DEC-083). A carry-over needs a reason and a **second manager's** PIN (DEC-091). If no second manager is on duty, the closing manager confirms that and approves with **their own PIN**: the item is marked **single-manager carry-over**, the owner is notified (queued until the hub is online) and it stays on the back-office **Needs attention** list until an owner marks it reviewed (DEC-093). Every carry-over prints on the Z report and heads the next day's list. The screen also shows **cash to the safe and bank** (shift counts + safe drops + rider cash settled at close − floats kept) and asks for **each card machine's settlement total**, showing the difference against POS card sales (DEC-088). Cloud sync status is shown but never blocks. Reminder at 23:30; sales up to the 04:00 cut-off belong to the open day (S-80, S-81).
2. **Local reconciliation:** the hub computes the day summary from its own records: sales by type and channel, tenders, taxes, discounts, charges, refunds, voids, drawer and over/short, delivery and COD, and order counts. A manager reviews it on screen.
3. **Lock:** the summary is stored as an immutable record; the day becomes `closed_local`; the Z/day report prints; an encrypted local backup is taken (DEC-053).
4. **Sync:** the day's records and the close event go out through the normal outbound log. Online, this completes in seconds; offline, the day shows **"Closed locally, sync pending"** on POS and in cloud reports until resync, after which the cloud confirms (`closed_synced`) and verifies its own totals against the locked summary (any mismatch raises an alert; the hub's records are authoritative).
5. Several consecutive days can be closed locally during a long outage. The next day opens immediately after close.
6. **After close:** no document dated in that day can be created or changed. Corrections are new linked documents in an open day. Reopening needs owner permission, is audited, and produces a new summary version.
7. Emits `business_day.closed` → (R2) ledger posting/backfill → (R3) QuickBooks daily summary, both on the cloud after sync.

## 9. Refund & void flows
| Case | Operation | Stock | Ledger |
|---|---|---|---|
| Remove line before send | edit (draft), no approval | none | none |
| Void line after send, before payment (pay-later orders only, DEC-056) | void (manager PIN, reason chosen by cashier) → void KOT | reverse or waste per policy | none for revenue (not yet recognised) ; waste journal if wasted |
| Void whole paid order same shift | refund all payments + void | per policy | reversal of sale entry |
| Partial refund after completion | refund (lines/amount, tender) | none unless restock | credit-note style entry: Dr revenue/tax (proportional), Cr cash/clearing |
| VAT tax invoice issued | credit note with own serial referencing original | — | as above |
