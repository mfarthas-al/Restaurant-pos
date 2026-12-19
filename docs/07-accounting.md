# 07 — Accounting Module: Requirements, Chart of Accounts, Posting Map, Tax Strategy, Reports, Tests

Status: Revised after decision & scope review (2026-12-19) · **Must be reviewed by a qualified Sri Lankan accountant / tax professional before implementation is finalised and before commercial release.**

> **Release & verification status (doc 13):**
> - The ledger, posting engine, CoA, statements, AR/AP and bank reconciliation are **R2** (DEC-030). R1 produces accounting-ready source documents (doc 14 §4), and the R2 posting engine **backfills journals from the R1 go-live date**.
> - Every tax figure and treatment in this document is a **reference value pending verification** (DEC-026; register V-1–V-6 in doc 13). None is a confirmed requirement. Items explicitly awaiting verification: VAT rate/rounding (V-1), tax invoice format (V-2, DEC-027), SSCL (V-3, DEC-028), service charge (V-4, DEC-029), revenue recognition and costing (V-5, DEC-031/032).
> - QuickBooks is R3 and not a prerequisite (DEC-034).

Covers addendum deliverables 1 (requirements), 2 (CoA), 4 (debit/credit mapping), 5 (POS-to-accounting workflow), 8 (tax strategy), 9 (financial reporting), 10 (test scenarios). Deliverable 3 (ERD) is in doc 05 §2.5; 6–7 (QBO) in doc 08.

---

## 1. Requirements

### 1.1 Principles
1. **Double entry**: every posted journal has Σdebits = Σcredits (DB-enforced).
2. **Immutability**: posted journals never change; corrections by reversal + new entry; period locks.
3. **Single posting**: each business event posts exactly once (unique source key); reconciliation job proves completeness.
4. **Traceability**: every journal line links to its source document (order, payment, GRN, bill, expense, shift, stock document) and back.
5. **Separation of records**: operational POS records ≠ internal ledger ≠ external provider records (doc 08 §2).
6. **Accrual basis** ledger; cash-basis views derivable.
7. **Branch dimension** on every line; consolidated and per-branch statements. One legal entity per tenant in v1 (multi-entity groups = S, see §9).
8. **Currency**: LKR functional currency; schema carries currency for future FX.

### 1.2 Functional requirements
| ID | Requirement | P |
|---|---|---|
| ACC-001 | Chart of Accounts: types Asset, Liability, Equity, Revenue, Contra-revenue, COGS, Expense, Other income/expense; hierarchical groups; codes; system tags; seeded restaurant template (§2); tenant-editable (cannot delete accounts with postings — archive only). | M |
| ACC-002 | Opening balances wizard (as-of date, by account & branch, AR/AP open items, inventory opening via stock count) → opening journal balancing to Opening Balance Equity. | M |
| ACC-003 | Account mapping: payment methods → clearing accounts; categories → revenue accounts; inventory categories → inventory/COGS/waste accounts; taxes → liability/receivable accounts; expense categories → expense accounts; charges → revenue/liability. Defaults via system tags. | M |
| ACC-004 | Automatic journal generation from business events by versioned **posting rules** (§3). | M |
| ACC-005 | Manual journal entries (multi-line, branch per line, memo, attachments), maker-checker approval above threshold. | M |
| ACC-006 | Journal reversal (full) with reversal date; reversal of auto-journals only via source-document correction (refund, void, cancellation) — not manual. | M |
| ACC-007 | Ledger views: General Ledger by account, Journal report, entry drill-down to source. | M |
| ACC-008 | Fiscal years & monthly periods (default Sri Lankan year of assessment 1 Apr–31 Mar; configurable), soft close, hard close, reopen with owner permission + audit, close checklist. | M |
| ACC-009 | Year-end close: P&L accounts to Retained Earnings (closing entry). | M |
| ACC-010 | AR: customer credit accounts, credit limits, on-account sales create AR invoices, receipts (full/partial, allocation), statements, ageing (current, 1–30, 31–60, 61–90, 90+), write-off with approval. | M |
| ACC-011 | AP: supplier bills (from procurement or direct for services), credit terms, due dates, payments (full/partial, multi-bill allocation), debit notes, ageing. | M |
| ACC-012 | Cash & bank: multiple cash accounts (each drawer float, safe, petty cash), multiple bank accounts, deposits (safe → bank), transfers, settlements of card/QR/aggregator with fee recognition, cash reconciliation (shift), bank reconciliation (statement import CSV, auto-match by amount/date/reference, manual match, create adjustments for fees/interest, unmatched report). | M |
| ACC-013 | Financial statements & reports (§8) with date range, branch, comparison periods; exports CSV/XLSX/PDF. | M |
| ACC-014 | Tax engine & tax reporting (§6); VAT return working papers (output VAT, input VAT, net payable), SSCL working papers. | M |
| ACC-015 | Restaurant analytics (§7): food cost %, ingredient cost analysis, recipe profitability, contribution margins, waste & spoilage cost, branch profitability, delivery commissions, packaging costs, staff costs, daily sales reconciliation, shift reconciliation. | M |
| ACC-016 | Daily POS-to-ledger reconciliation: operational sales/tenders/tax per business day vs ledger; variance must be zero; exceptions queue. | M |
| ACC-017 | Audit trail for all accounting actions; posted entry history; period lock log. | M |
| ACC-018 | Multi-tenant isolation (RLS) and branch-level permissioning for financial data. | M |
| ACC-019 | Budget vs actual. | S |
| ACC-020 | Fixed assets register & depreciation journals. | S |
| ACC-021 | Multi-entity consolidation (franchise groups) with inter-company eliminations. | F |

---

## 2. Restaurant Chart of Accounts (proposed seed template)
Codes are 4-digit; tenants can extend. `[tag]` = system tag used by posting rules.

**1000 ASSETS**
| Code | Account | Tag / note |
|---|---|---|
| 1010 | Cash in Drawers (per branch sub-accounts 1010-xx) | `CASH_DRAWER` |
| 1020 | Cash in Safe | `CASH_SAFE` |
| 1030 | Petty Cash | `PETTY_CASH` |
| 1040 | Cash in Transit — Rider COD | `RIDER_CASH_CLEARING` |
| 1050 | Cash in Transit — Deposits | `DEPOSIT_IN_TRANSIT` |
| 1100 | Bank — Current Account(s) | `BANK` (one per bank account) |
| 1150 | Card Settlement Clearing (per acquirer) | `CLEARING_CARD` |
| 1160 | LANKAQR / Digital Wallet Clearing | `CLEARING_QR` |
| 1170 | Bank Transfer Clearing | `CLEARING_BANK_TRANSFER` |
| 1180 | Aggregator Receivable (PickMe, Uber Eats) | `AGGREGATOR_RECEIVABLE` |
| 1190 | Offline Payments Pending Confirmation | `CLEARING_OFFLINE` |
| 1200 | Accounts Receivable — Customers | `AR` |
| 1210 | Allowance for Doubtful Debts (contra) | |
| 1300 | Inventory — Food (Meat & Poultry, Vegetables, Dairy… sub-accounts by inventory category) | `INVENTORY_FOOD` |
| 1310 | Inventory — Beverages | `INVENTORY_BEV` |
| 1320 | Inventory — Packaging | `INVENTORY_PACK` |
| 1330 | Inventory — Supplies | `INVENTORY_SUPPLIES` |
| 1340 | Inventory in Transit (inter-branch) | `INVENTORY_TRANSIT` |
| 1350 | Goods Received Not Invoiced (GRNI) — see liability 2110 | |
| 1400 | Input VAT Recoverable | `VAT_INPUT` |
| 1410 | Input VAT — Pending (bill not yet received) | `VAT_INPUT_PENDING` |
| 1450 | Prepayments & Deposits (rent advance, utility deposits) | |
| 1500 | Property, Plant & Equipment (kitchen equipment, furniture, POS hardware, vehicles) | |
| 1590 | Accumulated Depreciation (contra) | |
| 1900 | Inter-branch Due From (if branch ledgers) | `INTERBRANCH` |

**2000 LIABILITIES**
| Code | Account | Tag |
|---|---|---|
| 2100 | Accounts Payable — Suppliers | `AP` |
| 2110 | Goods Received Not Invoiced (accrued purchases) | `GRNI` |
| 2200 | VAT Output Payable | `VAT_OUTPUT` |
| 2210 | VAT Control / Net VAT Payable (return settlement) | `VAT_CONTROL` |
| 2220 | SSCL Payable | `SSCL_PAYABLE` |
| 2230 | Withholding Tax Payable (if applicable) | `WHT_PAYABLE` |
| 2300 | Service Charge Payable to Staff | `SERVICE_CHARGE_PAYABLE` |
| 2310 | Tips Payable | `TIPS_PAYABLE` |
| 2400 | Customer Deposits / Advance Orders | `CUSTOMER_DEPOSITS` |
| 2410 | Gift Card Liability | `GIFT_CARD_LIABILITY` |
| 2420 | Loyalty Points Liability (deferred revenue) | `LOYALTY_LIABILITY` |
| 2430 | Customer Credit Balances / Overpayments | `CUSTOMER_CREDIT` |
| 2500 | Accrued Expenses (utilities, rent) | |
| 2510 | Salaries & EPF/ETF Payable | |
| 2600 | Loans & Borrowings | |
| 2900 | Inter-branch Due To | `INTERBRANCH` |

**3000 EQUITY**: 3100 Owner's Capital · 3200 Drawings · 3300 Retained Earnings `RETAINED_EARNINGS` · 3900 Opening Balance Equity `OPENING_BALANCE`

**4000 REVENUE**
| Code | Account | Tag |
|---|---|---|
| 4100 | Food Sales (sub by category/order type optional) | `SALES_FOOD` |
| 4200 | Beverage Sales | `SALES_BEV` |
| 4300 | Delivery Charge Income | `DELIVERY_INCOME` |
| 4310 | Packaging Charge Income | `PACKAGING_INCOME` |
| 4400 | Other Operating Income (catering, events) | |
| 4500 | Service Charge Income (only if policy = restaurant revenue rather than staff liability) | `SERVICE_CHARGE_INCOME` |
| 4800 | Sales Discounts (contra-revenue) | `SALES_DISCOUNTS` |
| 4810 | Promotional / Loyalty Redemptions (contra) | `PROMO_DISCOUNTS` |
| 4850 | Sales Returns & Refunds (contra — optional; default refunds reverse revenue accounts directly) | `SALES_RETURNS` |
| 4900 | Cash Over/Short | `CASH_OVER_SHORT` (P&L, may be expense) |
| 4910 | Rounding Differences | `ROUNDING` |
| 4950 | Gift card breakage income | |

**5000 COST OF GOODS SOLD**
| Code | Account | Tag |
|---|---|---|
| 5100 | COGS — Food | `COGS_FOOD` |
| 5200 | COGS — Beverages | `COGS_BEV` |
| 5300 | COGS — Packaging | `COGS_PACK` |
| 5400 | Waste & Spoilage | `WASTE` |
| 5410 | Staff Meals | `STAFF_MEALS` |
| 5420 | Complimentary / Promotional Food Cost | `COMPS` |
| 5500 | Inventory Count Variance (shrinkage) | `INV_VARIANCE` |
| 5600 | Purchase Price Variance | `PPV` |

**6000 OPERATING EXPENSES**: 6100 Salaries & Wages · 6110 EPF (employer 12%) · 6120 ETF (3%) · 6130 Staff Welfare/Meals/Transport · 6200 Rent · 6210 Electricity · 6220 Water · 6230 Gas (LP) · 6240 Internet & Telephone · 6300 Repairs & Maintenance · 6310 Cleaning & Sanitation · 6400 Marketing & Advertising · 6500 Aggregator Commissions (PickMe/Uber Eats) `AGGREGATOR_COMMISSION` · 6510 Card / Payment Processing Fees `PAYMENT_FEES` · 6520 Bank Charges `BANK_CHARGES` · 6600 Delivery Costs (rider payments, fuel) `DELIVERY_COSTS` · 6700 Licences, Permits & Subscriptions (incl. POS) · 6800 Professional Fees · 6850 Insurance · 6900 Depreciation · 6950 SSCL Expense (if absorbed, not recovered from customers) `SSCL_EXPENSE` · 6990 Other Expenses
**7000 OTHER**: 7100 Interest Income · 7200 Interest Expense · 7300 Gain/Loss on Disposal · 7900 Income Tax Expense

> Accountant to confirm: EPF/ETF rates, SSCL treatment (expense vs. charged), service charge treatment (liability to staff vs. revenue), whether staff meals/comps carry output VAT (deemed supply).

---

## 3. Posting engine

### 3.1 Design
- Business modules emit **domain events** via the outbox (`order.completed`, `payment.succeeded`, `refund.completed`, `stock.document_posted`, `grn.posted`, `bill.approved`, `supplier_payment.made`, `expense.approved`, `shift.closed`, `rider.settled`, `settlement.recorded`, `business_day.closed` …).
- The **Posting Engine** (acc module worker) resolves the event's **posting rule** (versioned, declarative JSON), looks up accounts through **account mappings/system tags**, builds lines, validates balance, assigns period, and inserts the journal in one transaction with UNIQUE `(source_type, source_id, event_type)`.
- Failures (missing mapping, closed period) → event parked in **posting exceptions queue** with a clear reason; resolved by accountant; never silently dropped. Daily reconciliation report shows unposted sources.
- Posting date = `business_date` of the source (not sync time) — offline orders land in the correct day. If that period is closed, posting goes to the first open period with a flagged memo (configurable) — accountant decides.

### 3.2 Revenue recognition point
- Sale revenue is recognised when the order is **completed** (goods delivered). Payments received before completion (prepaid delivery, pay-first counter) are posted at payment to the clearing account with credit to **Customer Deposits (2400)**, and moved to revenue at completion. For QSR counter orders where payment and completion happen within minutes, the engine posts **one combined entry at completion** if both occurred in the same business day (avoids noise) — the deposit leg is used only when completion is on a later business day or the order is voided after payment.

### 3.3 Debit/Credit mapping for every financial event
Example amounts: food 1,000.00, beverage 200.00, discount 100.00, service charge 10% on net, VAT 18%. Accounts shown by tag.

| # | Event | Debit | Credit | Notes |
|---|---|---|---|---|
| E1 | **Cash sale completed** (exclusive VAT) | CASH_DRAWER (total) ; SALES_DISCOUNTS (discount) | SALES_FOOD/SALES_BEV (gross line amounts); SERVICE_CHARGE_PAYABLE (or _INCOME); VAT_OUTPUT; DELIVERY_INCOME/PACKAGING_INCOME; ROUNDING (±) | Discounts can alternatively be netted from revenue (config `discount_presentation: contra|net`). |
| E2 | Card sale (non-integrated terminal) | CLEARING_CARD (per acquirer) | as E1 | Clearing cleared on settlement (E14). |
| E3 | LANKAQR / wallet / bank transfer sale | CLEARING_QR / CLEARING_BANK_TRANSFER | as E1 | |
| E4 | Mixed tender | each tender's account for its amount | as E1 | One entry, multiple debit lines. |
| E5 | Payment received before completion (prepaid) | tender account | CUSTOMER_DEPOSITS | Then E6. |
| E6 | Completion of prepaid order | CUSTOMER_DEPOSITS | revenue/charges/VAT as E1 | |
| E7 | **Partial payment** / pay-later (on account) at completion | tender account (paid part); AR (unpaid part, linked AR invoice) | revenue/charges/VAT | Outstanding balance = AR invoice open amount. |
| E8 | AR receipt later | CASH/BANK/CLEARING | AR | Allocated to invoices. |
| E9 | Offline payment unconfirmed | CLEARING_OFFLINE | (as tender) | On confirmation: Dr real clearing, Cr CLEARING_OFFLINE; on failure: Dr AR (customer) or Dr write-off/expense with approval, Cr CLEARING_OFFLINE. |
| E10 | **Refund (cash) of completed sale** | revenue accounts (proportional), VAT_OUTPUT (proportional), SERVICE_CHARGE_PAYABLE (proportional) | CASH_DRAWER | References original entry; if a tax invoice was issued, a credit note is issued. |
| E11 | Refund to card | as E10 | CLEARING_CARD | |
| E12 | Void of paid order before completion | CUSTOMER_DEPOSITS | tender account | If same-day combined posting not yet made: no revenue entry at all, only payment reversal. |
| E13 | Delivery COD collected by rider | RIDER_CASH_CLEARING | revenue etc. (at delivered) | |
| E13b | Rider settlement (hands cash to drawer) | CASH_DRAWER (received); CASH_OVER_SHORT (shortfall) | RIDER_CASH_CLEARING (expected) | Shortfall may instead be Dr Staff Receivable per policy. |
| E13c | Change float handed to rider (DEC-081) | RIDER_CASH_CLEARING | CASH_DRAWER | Returned at settlement inside E13b. A balance still with a rider at day close stays in RIDER_CASH_CLEARING (carried over with manager approval). |
| E14 | Card/QR settlement into bank | BANK (net); PAYMENT_FEES (fee); VAT_INPUT (VAT on fee, if invoiced & recoverable) | CLEARING_CARD (gross) | Settlement batch matched to bank statement line. Difference → reconciliation exception. |
| E14b | Card machine total entered at day close (DEC-088) | — (no posting) | — | Reconciliation record only: machine settlement total vs POS card sales per machine; the difference is printed on the Z report and used to match E14 when the bank credit arrives. |
| E15 | Aggregator order (PickMe) completed | AGGREGATOR_RECEIVABLE (gross order value) | revenue, VAT_OUTPUT | Gross revenue recognition (restaurant is principal) — confirm with accountant. |
| E15b | Aggregator order with a promotion (DEC-082) | AGGREGATOR_RECEIVABLE (price-list value − restaurant-funded promotion − manager adjustment); SALES_DISCOUNTS (restaurant-funded promotion and adjustment) | revenue at price-list value, VAT_OUTPUT | Platform-funded promotion: no discount entry; the platform owes the price-list value. Tax base for platform-funded promotions pending V-15. |
| E15c | Aggregator order cancelled by the platform after sending (DEC-083) | — (no revenue, no receivable) | — | Made food: WASTE via E19. Any compensation on the payout statement: Dr AGGREGATOR_RECEIVABLE, Cr other income (accountant to confirm). |
| E16 | Aggregator payout | BANK (net); AGGREGATOR_COMMISSION (commission); VAT_INPUT (VAT on commission if invoiced) | AGGREGATOR_RECEIVABLE | |
| E17 | **Inventory consumption** (recipe deduction) | COGS_FOOD/COGS_BEV/COGS_PACK by inventory category | INVENTORY_* | At weighted average cost. Posted as **daily summary per branch × inventory category** (stock ledger keeps line detail). |
| E18 | Consumption reversal (void before prep) | INVENTORY_* | COGS_* | |
| E19 | Wastage / spoilage / damage / expiry | WASTE | INVENTORY_* | Reason recorded in dims. |
| E20 | Staff meal / comp | STAFF_MEALS / COMPS | INVENTORY_* | (VAT deemed supply TBD by accountant.) |
| E21 | Stock count variance (shortage) | INV_VARIANCE | INVENTORY_* | Surplus reverses. |
| E22 | Inter-branch transfer out | INVENTORY_TRANSIT | INVENTORY_* (sender branch) | Receive: Dr INVENTORY_* (receiver), Cr INVENTORY_TRANSIT; discrepancy → INV_VARIANCE. If branches are separate ledgers: INTERBRANCH due to/from. |
| E23 | **GRN (goods received, bill not yet)** | INVENTORY_* (at PO price/landed cost) | GRNI | Perpetual inventory updated at receipt. |
| E24 | **Supplier bill approved** (matched to GRN) | GRNI (GRN value); VAT_INPUT (if registered & recoverable) or into inventory cost if non-recoverable; PPV (price difference) or inventory adjustment | AP | |
| E25 | Direct supplier bill (services, no GRN) | expense account(s); VAT_INPUT | AP | |
| E26 | **Supplier payment** | AP | BANK / CASH | Partial payments allocate to bills. |
| E27 | Purchase return / debit note | AP (or GRNI if unbilled) | INVENTORY_*; VAT_INPUT (reversal) | |
| E28 | **Expense approved & paid from drawer (paid-out)** | expense account; VAT_INPUT (if eligible) | CASH_DRAWER | |
| E29 | Expense paid by bank / petty cash | expense; VAT_INPUT | BANK / PETTY_CASH | |
| E30 | Expense on credit | expense; VAT_INPUT | AP (or accrued) | |
| E31 | Cash drop to safe | CASH_SAFE | CASH_DRAWER | |
| E32 | Bank deposit of safe cash | DEPOSIT_IN_TRANSIT → BANK | CASH_SAFE | Two-step to reconcile. |
| E33 | Cash in (float top-up from safe) | CASH_DRAWER | CASH_SAFE | |
| E34 | **Shift close over/short** | CASH_OVER_SHORT (short) / CASH_DRAWER (over) | CASH_DRAWER (short) / CASH_OVER_SHORT (over) | After manager approval. |
| E35 | Gift card sold | tender account | GIFT_CARD_LIABILITY | Not revenue; no VAT at sale (confirm). |
| E36 | Gift card redeemed | GIFT_CARD_LIABILITY (as tender) | revenue/VAT per E1 | |
| E37 | Loyalty points earned | PROMO_DISCOUNTS or SALES (deferred portion) | LOYALTY_LIABILITY | Simplified (cost-based) approach configurable. |
| E38 | Loyalty redemption | LOYALTY_LIABILITY | revenue | |
| E39 | Service charge distribution to staff | SERVICE_CHARGE_PAYABLE | BANK/CASH (or Salaries payable) | |
| E40 | VAT return settlement | VAT_OUTPUT | VAT_INPUT; VAT_CONTROL→BANK | Period-end. |
| E41 | SSCL accrual (if absorbed) | SSCL_EXPENSE | SSCL_PAYABLE | Calculated on liable turnover per period (or charged per sale if configured as charge: Cr SSCL_PAYABLE in E1). |
| E42 | Rounding (cash / whole-rupee invoice) | ROUNDING (±) | ROUNDING (±) | Within E1. |
| E43 | Manual journal | any (allow_manual_posting accounts) | any | Approval workflow. |
| E44 | Opening balances | asset accounts | liabilities, OPENING_BALANCE | |
| E45 | Year-end close | revenue accounts | expense/COGS accounts; RETAINED_EARNINGS (difference) | |
| E46 | Customer overpayment / tip on card | tender | CUSTOMER_CREDIT / TIPS_PAYABLE | |
| E47 | Bad debt write-off | Bad debt expense / allowance | AR | Approval. |

Tax-inclusive pricing: same accounts; amounts derived by extraction.

### 3.4 Posting granularity
| Source | Ledger granularity | Detail retained |
|---|---|---|
| Sales (E1–E7, E13, E15) | **Per order** (default) or **daily summary per branch × order type × revenue account × tender** (configurable for very high-volume tenants) | Order-level source links (summary entries keep a source manifest table `acc.journal_source_link(entry_id, source_type, source_id)`). |
| Consumption (E17–E18) | Daily summary per branch × inventory category | Stock ledger per line |
| Everything else | Per document | — |
Recommendation: per-order sales posting internally (Postgres handles volume with partitioning), and **daily summary to QuickBooks** (doc 08).

### 3.5 POS-to-accounting workflow
```mermaid
flowchart LR
  A[POS / Hub event\norder, payment, refund,\nshift, rider settlement] -->|sync| B[Cloud operational tables]
  B -->|same txn| O[(Outbox)]
  P[Procurement / Inventory /\nExpenses / AR / AP] -->|same txn| O
  O --> W[Posting Engine worker]
  W -->|resolve rule + mappings| R{Valid?}
  R -- yes --> J[(Journal entry + lines\nUNIQUE source key)]
  R -- no --> X[Posting exceptions queue\naccountant resolves]
  X --> W
  J --> L[Ledger balances /\nstatements]
  J --> S[(Integration outbox)]
  S --> Q[QBO adapter\n(individual or daily summary)]
  Q --> QB[(QuickBooks Online)]
  J --> REC[Daily POS↔Ledger reconciliation]
```

---

## 4. Inventory accounting policy (proposed — confirm)
- **Perpetual** inventory at **weighted average cost** (moving average, recomputed on each receipt; LKAS 2 permits weighted average and FIFO).
- Landed cost = purchase price + non-recoverable taxes + freight/handling allocated (by value or quantity).
- COGS = consumption at avg cost (theoretical) + waste + count variance → **actual food cost** = theoretical + variances. Food cost % reported both ways.
- Negative stock: consumption allowed at last known avg cost; corrected on next receipt via revaluation entry (`INV_VARIANCE` / PPV) — flagged in reports.
- Period-end: stock count recommended monthly; variance posted.

## 5. AR, AP, cash & bank details
- **AR:** created from on-account orders (corporate customers, staff credit). Credit limit checked at POS (block or manager override). Receipts at POS or back office. Ageing by due date.
- **AP:** bills from procurement (3-way matched) or direct. Due date = bill date + terms. Payment run screen: select bills due, record payment (bank/cash/cheque ref) — we do not initiate bank transfers.
- **Cash:** each drawer has its own ledger account (sub-account per branch/drawer); shift close reconciles drawer account to counted cash.
- **Bank reconciliation:** import CSV (bank-specific column mapping profiles for BOC, People's, ComBank, HNB, Sampath, NSB, NDB, DFCC, Seylan…), auto-match rules (amount + date window ± 3 days + reference contains), settlement batches matched as one line, create fee/interest adjustments, mark reconciled; **unmatched report** both sides.

---

## 6. Tax configuration strategy

### 6.1 Principles
- **No hardcoded rates or rules.** Tax types, rates, thresholds, bases, classifications, registration periods and invoice templates are effective-dated data. A platform-maintained **Sri Lanka Tax Pack** (versioned) seeds tenants; tenants (accountants) can override.
- **Registration-aware:** VAT applies only if the branch/entity holds an active VAT registration on the transaction date. Non-registered restaurants never show VAT or print "Tax Invoice".
- **Independently testable:** tax engine is a pure function `computeTaxes(lines, charges, context, taxConfigSnapshot) → TaxResult` with golden-file tests per tax pack version.
- **Auditable:** every order stores the tax config snapshot ID/version and per-line tax breakdown.

### 6.2 Sri Lanka reference values (UNVERIFIED — for the tenant/accountant to confirm; never applied automatically)
These values come from the Phase 1 research (doc 01 §2.4) and are shown in setup only as labelled references with their source and date. The tenant (or its accountant) must enter or explicitly confirm every rate and rule before it takes effect (DEC-026).
| Tax | Config |
|---|---|
| VAT | Reference: standard 18% (reported effective 2024-01-01); zero-rated 0%; exempt; out-of-scope. Reported registration threshold LKR 60M/yr, 15M/qtr (informational only; the tenant decides its registration). **Status: Verify (V-1).** R1 supports configurable VAT on receipts once the tenant confirms it. |
| SSCL | Reference: 2.5% on liable turnover; reported threshold LKR 36M/yr from 2026-07-01. Possible modes once verified: (a) absorbed levy accrued as expense, (b) charged line on bills. **Status: Verify (V-3). Not computed or shown in R1 (DEC-028).** |
| Service charge | Not a tax: a configurable charge. **No defaults are assumed** for rate, VAT-taxability or applicable order types; the tenant sets them at setup (DEC-029). 10% is common practice, not a rule. Accounting treatment (staff liability vs revenue) **Verify (V-4)**, R2. |
| Historical | Reference: VAT 15% (2022-09-01 → 2023-12-31), only needed when importing historical data. **Verify.** |

### 6.3 Engine features
- Tax-inclusive or exclusive per branch/price list; inclusive extraction formula.
- Multiple taxes per line, compound ordering, base options (net, net+charges, fractional turnover).
- Tax categories on products (e.g. "Standard food", "Exempt item") and on purchases (input VAT recoverable vs non-recoverable).
- Rounding policy (per line half-up default; configurable).
- Input VAT on purchases/expenses only when supplier is VAT-registered and a valid tax invoice is recorded (tax invoice number & supplier TIN captured).

### 6.4 Tax invoices & credit notes
> **Deferred and gated (DEC-027, V-2).** The design below describes the capability. The gazette details quoted (title, TIN placement, MM/DD/YYYY, whole rupees) come from Gazette 2463/05 as read in Phase 1. Later gazettes (2481/22, 2500/106) are unverified. Nothing here is built until a tax adviser confirms the current specification.

- **Template-driven** per gazette version (`tax.invoice_template`): Gazette 2463/05 rules implemented as template v1 (title "Tax Invoice", supplier info + TIN top-left, purchaser particulars top-right, date in **MM/DD/YYYY**, value of supply in whole LKR, only VAT-liable items). Template v2 for Gazette 2481/22 (serial pattern and fields) **after verifying the gazette text** and its effective date (reported 1 Oct 2026).
- **Gapless serial** per series per branch (or per entity), allocated transactionally; cancelled invoices retained and marked, never deleted.
- Issued on demand (B2B purchaser with TIN) or for every sale (configurable). Simplified receipts for walk-in customers per IRD rules (confirm whether a simplified tax invoice is required for B2C).
- Credit notes / debit notes reference original invoice serial; own series.
- Whole-rupee presentation: line values rounded per template rule; difference to cent-precision ledger posted to ROUNDING and shown as rounding line if required.

### 6.5 Tax reporting
- VAT report by period: output VAT (by rate/classification), input VAT (recoverable, by supplier with TIN & invoice no.), adjustments, net payable; tax invoice register; credit note register.
- SSCL computation report.
- Exports in formats usable for IRD e-filing (RAMIS) — exact schedule formats to be obtained from IRD/accountant.

---

## 7. Restaurant-specific accounting analytics
| Metric | Definition |
|---|---|
| Gross sales | Σ line amounts before discounts, excl. taxes and charges |
| Net sales | Gross − discounts − refunds (excl. tax, excl. service charge if liability) |
| Tax collected | Σ output VAT (and SSCL if charged) — a liability, not revenue |
| Payment collections | Σ succeeded payments − refunds, by tender — cash flow, not revenue |
| Theoretical food cost | Σ consumption at avg cost |
| Actual food cost | Theoretical + waste + count variance + PPV |
| Food cost % | Food cost / food net sales |
| Recipe profitability | Selling price (net of tax) − recipe cost; margin % |
| Contribution margin | Net sales − variable costs (COGS, packaging, commissions, payment fees) per product/channel |
| Waste & spoilage | Σ WASTE by reason/item |
| Branch profitability | Branch P&L incl. allocated overheads (allocation rules configurable) |
| Delivery economics | Delivery income − rider costs − commissions per channel |
| Gross profit | Net sales − COGS |
| Net profit | Gross profit − operating expenses ± other income/expense |
| Daily sales reconciliation | POS day summary vs ledger vs tenders deposited |
| Shift reconciliation | Expected vs counted, by cashier |

---

## 8. Financial reporting specifications
| Report | Content | Filters |
|---|---|---|
| Profit & Loss | Revenue (by account), contra-revenue, net revenue, COGS, gross profit, opex by group, operating profit, other, net profit; % of sales column; comparison periods | Date range, branch(es), consolidated, compare prev period/year |
| Balance Sheet | Assets, liabilities, equity as at date; current-year earnings computed | As-at date, branch (where balance-sheet accounts are branch-tagged), consolidated |
| Cash Flow Statement | Indirect method (net profit adjusted for non-cash & working-capital changes from BS movements via account cash-flow classification) + direct cash summary by tender | Date range, branch |
| Trial Balance | All accounts opening, period debits/credits, closing; must balance (shown) | Date range, branch |
| General Ledger | Per account, running balance, source links | Account(s), date, branch |
| Journal Report | Entries with lines, status, source | Date, journal, source type, user |
| AR Ageing | By customer, buckets | As-at date |
| AP Ageing | By supplier, buckets | As-at date |
| Inventory Valuation | Qty, avg cost, value per item/location; ties to inventory GL balance (reconciliation line) | As-at date, branch, category |
| COGS Report | Theoretical vs actual, by category/product | Date, branch |
| VAT / SSCL reports | §6.5 | Period |
| POS↔Ledger reconciliation | Variance by business day | Date, branch |

All statements computed from `acc.journal_line` (single source), monthly balance cache for speed.

---

## 9. Data integrity & architecture summary
- Immutable posted journals (DB triggers), reversals only; period locking; opening balances; historical reporting from immutable lines.
- Branch-level accounting via line `branch_id`; one entity per tenant; multi-entity later.
- Multi-tenant isolation via RLS.
- **Authority matrix:**

| Information | Authoritative system |
|---|---|
| Orders, payments, operational events | POS operational DB |
| Journals, GL balances, tax computations, AR/AP subledgers | **Internal ledger** |
| Chart of accounts structure | Internal (mapped to external) |
| External accounting books | QBO/Xero — mirror of what we sent; changes made in QBO do not flow back (reconciliation reports differences) |
| Bank statements | Bank (imported) |

---

## 10. Accounting acceptance test scenarios
Each is an automated integration test (Testcontainers Postgres) with exact expected journal lines.

| # | Scenario | Expected |
|---|---|---|
| T1 | Cash sale: 2 burgers @1,200 + extra cheese 150, fries 450, 2 drinks @300, exclusive VAT 18%, no SC (counter) | Net food 2,400 + 150 + 450 = 3,000.00; bev 600.00; VAT 18% of 3,600 = 648.00 → Dr Cash 4,248.00 ; Cr Food Sales 3,000.00, Cr Bev Sales 600.00, Cr VAT Output 648.00; Σdr=Σcr (fixture values illustrative — final rates per tax pack) |
| T2 | Card sale | Dr CLEARING_CARD (acquirer mapped) not Bank |
| T3 | Partial payment: total 5,000, cash 2,000, rest on account | Dr Cash 2,000, Dr AR 3,000; AR invoice open 3,000; customer balance 3,000 |
| T4 | Supplier purchase: GRN 10 kg chicken @1,400; bill 14,000 + VAT 2,520 | GRN: Dr Inventory 14,000 Cr GRNI 14,000; Bill: Dr GRNI 14,000, Dr VAT Input 2,520, Cr AP 16,520 |
| T5 | Supplier payment 10,000 (partial) | Dr AP 10,000 Cr Bank 10,000; bill status partially_paid, open 6,520 |
| T6 | Inventory consumption for 20 burgers | Dr COGS Food Σ(recipe qty × avg cost), Cr Inventory Food same; stock ledger 20 × recipe lines |
| T7 | Refund of T1 one drink | Dr Bev 300, Dr VAT Output 54, Cr Cash 354; references original entry |
| T8 | VAT recorded correctly: inclusive & exclusive pricing, zero-rated item, exempt item, non-registered branch (no VAT lines) | Per golden fixtures |
| T9 | Bank reconciliation: statement with 5 lines incl. settlement net of fee and one unknown deposit | 4 matched (incl. fee adjustment), 1 unmatched reported; 1 ledger item unmatched reported |
| T10 | Trial balance after full scenario suite | Σdebits = Σcredits; BS equation holds |
| T11 | P&L for period | Net sales, COGS, GP, opex, NP equal hand-calculated fixture |
| T12 | QBO sync creates expected records | Sandbox contract test: JournalEntry/SalesReceipt with mapped accounts, DocNumber, amounts |
| T13 | Retry failed sync (simulate timeout after QBO commit) | Same requestid → no duplicate; external_ref single |
| T14 | Disconnect QBO | Posting continues; sync items accumulate as `pending`; reports unaffected; reconnect resumes |
| T15 | Offline orders synced 2 days late | Posted to original business_date period |
| T16 | Closed period posting attempt | Rejected / redirected per config, exception logged |
| T17 | Double event delivery | One journal only (unique key) |
| T18 | Shift over/short | Correct entry after approval only |
| T19 | Rider COD settlement with shortage | Cash, rider clearing, over/short lines |
| T20 | Card settlement with fee | Bank net, fee expense, clearing cleared |
