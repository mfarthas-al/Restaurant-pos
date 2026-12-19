# 08 — QuickBooks Online Integration (and Xero-ready provider architecture)

Status: Revised after decision & scope review (2026-12-19) · **Release R3. QuickBooks is not a prerequisite for any POS release (DEC-034, approved).** The internal ledger (R2) works fully without it. Verify every API detail against the current Intuit docs and sandbox before build (V-8; doc 01 §3.1).

## 1. Goals
- Restaurant owner/accountant connects **their own** QBO company via OAuth 2.0.
- Our internal ledger remains the system of record; QBO receives a faithful, de-duplicated, reconcilable copy.
- Modes: individual transactions, daily summary, scheduled, manual.
- Idempotent, retryable, observable; never assumes success without provider confirmation.
- Disconnecting QBO never affects internal accounting.
- Same architecture supports Xero later without touching core accounting.

## 2. System-of-record boundaries
| Data | Authority | QBO direction |
|---|---|---|
| Chart of accounts | Internal; mapped to QBO accounts (choose existing or create) | Pull QBO accounts for mapping; optional push of new accounts |
| Customers (AR customers, B2B) | Internal | Push (only customers that appear on synced AR/invoices; walk-in sales use a generic "POS Customer") |
| Suppliers → Vendors | Internal | Push |
| Items/products | Internal | Push only for SalesReceipt mode (service-type items per category); JournalEntry mode needs no items |
| Tax | Internal tax engine | Posted as amounts to mapped VAT liability accounts (JournalEntry), avoiding dependence on QBO's non-US tax engine; optional TaxCode mapping if the QBO region supports it |
| Transactions | Internal ledger | Push only; edits in QBO are not pulled back — reconciliation report highlights differences |

## 3. Architecture
```mermaid
flowchart TB
  subgraph Core["Core accounting (provider-agnostic)"]
    JE[(Posted journals & subledgers)]
    EV[integration events\n(journal.posted, bill.approved,\npayment.made, day.closed)]
    JE --> EV
  end
  subgraph Hub["Integration Hub module"]
    PLAN[Sync Planner\nmode: individual | daily summary]
    MAP[Mapping Service\naccounts, taxes, payment methods,\nitems, customers, vendors, branches]
    Q[(sync_item queue\nstatus, attempts, requestid)]
    RUN[Sync Runner\nrate limiter per realm\nbackoff, circuit breaker]
    REC[Reconciler\nQuery API comparison]
    LOG[(sync_attempt logs)]
  end
  subgraph Adapters["Provider adapters (AccountingProvider interface)"]
    QBO[QboAdapter\nOAuth2, minorversion,\nrequestid, batch]
    XERO[XeroAdapter (later)\nIdempotency-Key, tenants]
  end
  EV --> PLAN --> MAP --> Q --> RUN
  RUN --> QBO --> API[(QuickBooks Online API)]
  RUN -.-> XERO
  RUN --> LOG
  REC --> QBO
  UI[Integration settings UI] --> MAP
  UI --> Q
  VAULT[(Token vault\nenvelope-encrypted)] --> QBO
```

### 3.1 `AccountingProvider` interface (packages/integrations)
```ts
interface AccountingProvider {
  code: 'qbo' | 'xero';
  capabilities: { journalEntry: true; salesReceipt: boolean; invoices: boolean; bills: boolean;
                  payments: boolean; creditMemos: boolean; batch: number; idempotency: 'requestid' | 'header' | 'none' };
  authorizeUrl(state): string; exchangeCode(code): Tokens; refresh(tokens): Tokens; revoke(tokens): void;
  listAccounts(conn), listTaxCodes(conn), listItems(conn), findByDocNumber(conn, type, docNumber);
  upsertCustomer(conn, dto, idem), upsertVendor(conn, dto, idem), upsertItem(conn, dto, idem);
  createJournalEntry(conn, dto, idem), createSalesReceipt(conn, dto, idem), createInvoice(conn, dto, idem),
  createPayment(conn, dto, idem), createBill(conn, dto, idem), createBillPayment(conn, dto, idem),
  createPurchase(conn, dto, idem) /* expenses */, createCreditMemo / createRefundReceipt(conn, dto, idem),
  voidOrReverse(conn, ref, idem);
  normaliseError(e): { retryable: boolean; code; message; field? };
}
```
Core code only produces provider-neutral DTOs (`ExternalJournalDTO`, `ExternalBillDTO`…). Adapters translate.

## 4. OAuth 2.0 & token management
- Authorization Code flow with `state` (CSRF, bound to tenant+user), scope `com.intuit.quickbooks.accounting`. Redirect URI per environment.
- Store `realmId`, access token (~1 h), refresh token (rolling ~100 days, max lifetime 5 years per June 2026 release notes), expiry timestamps — encrypted with per-tenant data key (KMS).
- Refresh proactively (access token at 50 min; refresh token rotation: **always persist the newest refresh token returned**, atomically, with a lock per connection to avoid concurrent refresh races).
- Alerts: refresh failure → connection `needs_reauth`, sync paused (items stay pending), owner notified; warning 30 days before refresh-token hard expiry.
- Disconnect: revoke tokens at Intuit, wipe local tokens, keep mappings & history (for reconnect), status `disconnected`. Handle Intuit "disconnect" callback URL.
- App credentials (client id/secret) are platform secrets in vault — never in code or tenant config.
- Development & certification against **QBO sandbox companies** first; production keys only after Intuit app assessment.

## 5. Sync modes
| Mode | What is sent | When | Suits |
|---|---|---|---|
| **Daily summary (default)** | Per branch per business day: one **JournalEntry** "POS Daily Sales — Branch X — 2026-12-18" with lines per revenue account, discounts, service charge, VAT output, rounding, delivery income; tender lines to clearing accounts; AR portion; one JournalEntry for COGS/inventory summary. DocNumber `POS-{branch}-{yyyymmdd}-S` / `-C`. | On business day close (or scheduled time) | QSR / high volume; keeps QBO clean, minimal API usage |
| Individual transactions | Each completed order → **SalesReceipt** (paid) or **Invoice** (on account) with service items per category, or JournalEntry per order; refunds → **RefundReceipt/CreditMemo** | Near-real-time (queue) | Low-volume / B2B-heavy tenants |
| Scheduled | Either of the above on a cron (e.g. hourly, nightly) | Configured | — |
| Manual | Accountant selects date range/documents → "Sync now" or "Re-sync" | On demand | Backfill, corrections |

Always-individual (regardless of mode): supplier **Bills** (with vendor, due date, attachments link), **BillPayments**, **Expenses** (`Purchase` entity) , AR **Invoices/Payments** for credit customers, manual journals, card/aggregator settlements (as JournalEntry or Deposit/Transfer), shift over/short (included in daily summary).

Evaluation (daily summary vs individual): at 1,500 orders/day/branch, individual mode = 1,500+ calls/day/branch, rate-limit pressure, cluttered QBO, harder reconciliation; daily summary = ~3–10 calls/day/branch with full drill-down retained in our system (summary entry links to the source manifest). **Recommendation: daily summary for sales & COGS; individual for AP/AR/expenses.**

## 6. Field mapping (QBO entities; verify field names against the current minorversion)

### 6.1 JournalEntry (daily summary, manual journals, settlements, adjustments)
| Our field | QBO field |
|---|---|
| journal entry/day summary id | `DocNumber` (≤ 21 chars — use compact code, e.g. `P{branchCode}{yymmdd}S`), plus `PrivateNote` with full internal reference & URL |
| entry_date / business_date | `TxnDate` (YYYY-MM-DD) |
| line debit/credit | `Line[].JournalEntryLineDetail.PostingType` = Debit/Credit, `Line[].Amount` (decimal from minor units) |
| account (mapped) | `JournalEntryLineDetail.AccountRef.value` |
| branch | `JournalEntryLineDetail.DepartmentRef` (QBO **Locations**) or `ClassRef` (configurable) |
| customer/vendor on AR/AP line | `JournalEntryLineDetail.Entity` (Type Customer/Vendor) — required by QBO for AR/AP account lines |
| line description | `Line[].Description` |
| currency | `CurrencyRef` = LKR (if multicurrency on), else home currency must be LKR |
| tax amounts | posted as ordinary lines to mapped VAT accounts (no `TxnTaxDetail`) by default |

### 6.2 SalesReceipt (individual mode, paid orders)
| Ours | QBO |
|---|---|
| receipt/order number | `DocNumber` |
| business_date | `TxnDate` |
| customer | `CustomerRef` (generic "POS Walk-in" or mapped customer) |
| lines by revenue category | `Line[].SalesItemLineDetail.ItemRef` (service item per category, income account mapped), `Qty`, `UnitPrice`, `Amount` |
| discounts | `DiscountLineDetail` (to discount account) |
| service charge / delivery charge | separate service items |
| VAT | separate line item mapped to VAT liability item/account, or `TxnTaxDetail` if regional tax codes supported |
| tender | `PaymentMethodRef` (mapped), `DepositToAccountRef` (clearing account) — split tender → multiple receipts not allowed; use JournalEntry for split-tender orders or post to "Undeposited/Clearing" then transfer lines |
| branch | `DepartmentRef` / `ClassRef` |
| note | `PrivateNote` internal id |

### 6.3 Invoice / Payment (AR credit customers)
Invoice: `CustomerRef`, `DocNumber`, `TxnDate`, `DueDate`, `SalesTermRef`, lines as above. Payment: `CustomerRef`, `TotalAmt`, `Line[].LinkedTxn` (TxnType Invoice, TxnId), `DepositToAccountRef`, `PaymentMethodRef`.

### 6.4 Bill / BillPayment (AP)
Bill: `VendorRef`, `DocNumber` (supplier's bill no.), `TxnDate`, `DueDate`, `APAccountRef`, lines `AccountBasedExpenseLineDetail.AccountRef` (inventory asset/GRNI clearing per mapping) or `ItemBasedExpenseLineDetail`, VAT input line to mapped account. BillPayment: `VendorRef`, `PayType` (Check/CreditCard), `CheckPayment.BankAccountRef`, `TotalAmt`, `Line[].LinkedTxn` (Bill).
Note: our perpetual inventory is posted via our COGS journal; in QBO, inventory is treated as **asset accounts updated by journals**, not QBO inventory items (QBO's own FIFO inventory would conflict with our weighted average). GRN accrual (GRNI) may optionally be sent as journals.

### 6.5 Purchase (operating expenses), CreditMemo / RefundReceipt, VendorCredit (purchase returns), Deposit/Transfer (cash deposits, settlements)
Mapped analogously; full field tables to be produced in Phase 6 detailed design from current API reference.

### 6.6 Customer / Vendor
Customer: `DisplayName` (unique in QBO — suffix with phone last 4 on collision), `PrimaryPhone`, `PrimaryEmailAddr`, `BillAddr`, notes with internal id. Vendor: `DisplayName`, `CompanyName`, `PrimaryPhone`, `BillAddr`, `TaxIdentifier` (if supported), `TermRef`.

### 6.7 Mapping tables to configure (UI)
Accounts (every internal account used by synced entries → QBO account; wizard suggests by type/name; can create in QBO), taxes (VAT output/input accounts or TaxCodes), payment methods (QBO PaymentMethod + deposit account), products/categories → service items (SalesReceipt mode), branches → Locations/Classes, generic walk-in customer, terms.

## 7. Reliability: idempotency, duplicates, retries, queues
1. **Outbox → sync_item**: one row per (connection, local document, operation); unique constraint prevents double-planning.
2. **Stable `requestid`** = `sync_item.id` (UUID, 36 chars) sent on every create/update attempt for that item → QBO returns the original response on retries.
3. **Pre-flight duplicate check** (defence in depth) after uncertain failures (timeout/5xx): query by `DocNumber` (+ TxnDate) before re-creating if the requestid window may have lapsed.
4. **External refs**: on success store `external_id`, `SyncToken`, DocNumber in `intg.external_ref`; local doc marked synced. Never mark success without a 2xx response containing the entity Id.
5. **Retry policy**: retryable (429, 5xx, network, token expired after refresh) → exponential backoff with jitter (1 min, 5, 15, 60, 240…; max 10 attempts / 48 h) → then `failed_retryable` surfaced; non-retryable (validation: missing mapping, closed books date in QBO, duplicate DocNumber with different content) → `failed_permanent` in **failed queue** with human-readable fix guidance.
6. **Rate limiting**: token bucket per realm (configurable; start conservatively below reported 500/min & 10/s); use QBO **batch** operations for summary posting where suitable; circuit breaker on repeated 5xx.
7. **Ordering**: dependencies resolved (customer/vendor/item before transaction; invoice before payment) via dependency edges in sync plan.
8. **Updates/corrections**: we never edit synced transactions in place for posted ledger data; internal reversals are synced as reversing JournalEntries/credit memos. For daily summaries re-opened by owner: send an **adjustment JournalEntry** (`…-A1`) for the delta, not an edit.
9. **QBO books closing date**: if QBO rejects a date before its closing date, item fails permanently with guidance (accountant must adjust QBO or post in current period).

## 8. Reconciliation tools
- **Sync dashboard**: counts by status, last success, backlog, error groups.
- **Document-level**: every local document shows sync status, QBO link (`https://app.qbo.intuit.com/app/journal?txnId=…`), attempts history.
- **Period reconciliation report**: for a date range, compare internal trial balance (mapped to QBO accounts) vs QBO trial balance/GL via Reports API or Query API sums → differences per account; drill into unsynced or modified items.
- **Detection of QBO-side edits**: periodic Change Data Capture (CDC) query for entities we created; compare SyncToken/amounts → flag "modified in QBO".

## 9. Integration settings screen (UX)
Sections: **Connection** (Connect/Disconnect button, company name, realm, status, token health) → **Preferences** (sync mode, schedule, start date, branch mapping as Location/Class, summary granularity, include COGS, generic customer) → **Mappings** (accounts, taxes, payment methods, products/categories, branches — with validation "3 unmapped accounts block sync") → **Sync history** (jobs, items, filters) → **Errors** (grouped, fix guidance, retry selected/all, skip with reason) → **Reconciliation** (period compare, differences).
Permissions: `integration.qbo_connect` (Owner/Accountant), `integration.mapping_edit`, `integration.sync_run`, `integration.sync_retry`.

## 10. Xero readiness
- XeroAdapter implements the same interface: ManualJournals (summary), Invoices (ACCREC/ACCPAY = bills), Payments, CreditNotes, Contacts, Items; tracking categories ← branches; `Idempotency-Key` header if available (verify) else pre-flight lookup by reference; per-connection daily call budget (Xero FAQ: 5,000/24h per connection) → summary mode mandatory for volume; batch ≤ provider caps.
- Nothing in core accounting references QBO concepts.

## 11. Test plan (QBO)
1. Unit: DTO → QBO JSON mappers (golden files per entity & minorversion).
2. Contract: recorded sandbox interactions; nightly live sandbox suite (create, retry with same requestid, query by DocNumber, refund, bill + payment).
3. Fault injection: timeout after server commit, 429 storms, token expiry mid-batch, refresh token rotation race, revoked connection, QBO closing date.
4. Acceptance T12–T14 (doc 07 §10).
5. Volume: 30 days × 20 branches daily summary backfill within rate limits.

## 12. Open questions for Intuit/accountant
- QBO edition availability & recommended region/edition for Sri Lankan companies; LKR home currency setup.
- Whether QBO Global supports VAT TaxCodes suitable for SL VAT; otherwise JournalEntry-based tax lines (our default).
- Intuit app review requirements & timeline for production keys.
