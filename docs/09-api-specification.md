# 09 — API Specification (v1 outline)

Status: Revised after decision & scope review (2026-12-19) · Full OpenAPI 3.1 is generated from Zod contracts (`packages/contracts`) at Phase 3; this document fixes conventions and the resource catalogue.

> **Two APIs, one contract package (DEC-006):**
> - **Hub API** (`https://<hub>:8443/v1`, LAN): the **only** API that creates or changes branch operational records: orders, lines, payments, refunds, KOT/KDS actions, tables, deliveries, shifts, drawer transactions, availability. Used by POS terminals and KDS screens.
> - **Cloud API** (`https://api.<domain>/v1`): master data, back office, reports, sync (`/sync/*`), auth/devices, and later accounting and integrations. For operational records it is **read-only** (queries and reports). Back-office actions that affect branch state (e.g. 86 an item) are sent as commands to the hub through sync.
> - Below, the Orders, Pricing, Payments, Kitchen, Tables, Delivery and Shifts rows are **Hub API** endpoints; the cloud exposes `GET` equivalents. Accounting, Tax-invoice, Integrations and Platform rows are R2/R3 (doc 14).

## 1. Conventions
- Base: `https://api.<domain>/v1` (cloud) and `https://<hub>:8443/v1` (Branch Hub, operational writes; see note above).
- JSON, UTF-8, `camelCase`. Money as **integer minor units** + `currency` (`{"amountMinor": 124800, "currency": "LKR"}`); quantities as decimal strings.
- Auth: `Authorization: Bearer <JWT>`; device requests add mTLS/device signature. Tenant derived from token — **never from URL/body**. Branch via path or `X-Branch-Id` validated against scopes.
- **Idempotency:** all POST commands accept `Idempotency-Key` (UUID); client-generated resource IDs accepted (`id` in body, UUIDv7) — repeat with same id+payload returns the original; same id + different payload → 409.
- **Concurrency:** `If-Match: <version>` on updates; 412 on stale.
- Commands for state transitions (`POST /orders/{id}:send`, `:pay`, `:void`) instead of PATCHing status.
- Pagination: cursor (`?cursor=&limit=`); filtering `?filter[status]=open`; sorting `?sort=-openedAt`.
- Errors: RFC 9457 problem+json `{type, title, status, code, detail, errors:[{field, code}] , traceId}`; stable `code`s (e.g. `ORDER_INVALID_TRANSITION`, `PERMISSION_REQUIRED` with `requiredPermission` for manager-override flow, `PERIOD_CLOSED`, `MAPPING_MISSING`).
- Manager override: retry the command with header `X-Override-Token` obtained from `POST /auth/override` (approver PIN + permission + target action hash, single-use, 60 s).
- Rate limits: `RateLimit-*` headers; 429 with `Retry-After`.
- Versioning: URI major version; additive changes only within v1; hub protocol version header `X-Protocol-Version`.
- Real-time: WebSocket `wss://…/v1/realtime` (Socket.IO namespace), subscribe to rooms permitted by scope; events carry `eventId, type, occurredAt, entity, version, payload`.

## 2. Resource catalogue
| Area | Endpoints (abridged) |
|---|---|
| Auth | `POST /auth/login`, `/auth/pin-login` (device), `/auth/refresh`, `/auth/logout`, `/auth/mfa/verify`, `/auth/override`, `POST /devices/activate`, `GET /me` (permissions, scopes, entitlements) |
| Tenancy (platform) | `POST /platform/tenants`, `GET /platform/tenants`, `PATCH /platform/tenants/{id}`, `POST /platform/tenants/{id}:suspend|reactivate`, `/platform/plans`, `/platform/impersonation-grants` |
| Branches & settings | `/branches`, `/branches/{id}/settings`, `/settings/{key}`, `/order-types`, `/numbering-series`, `/devices`, `/printers`, `/printers/{id}:test` |
| Users & roles | `/users`, `/users/{id}:deactivate`, `/roles`, `/permissions`, `/employees`, `/time-entries`, `/audit-log` |
| Catalog | `/categories`, `/products`, `/products/{id}/variants`, `/modifier-groups`, `/combos`, `/menus`, `/menus/{id}/schedules`, `/price-lists`, `/price-change-requests` (+`:approve`), `/availability` (`POST :86`, `DELETE`), `GET /pos-catalog?branchId&orderType&at=` (resolved, cacheable snapshot with ETag) |
| Orders | `POST /orders` (create draft/open with lines), `GET /orders?…`, `GET /orders/{id}`, `PATCH /orders/{id}` (lines, notes, customer), `POST /orders/{id}:hold|resume|send|transfer|void|reopen|complete`, `POST /orders/{id}/lines`, `POST /orders/{id}/lines/{lineId}:void`, `POST /orders/{id}/discounts`, `POST /orders/{id}/checks` (split), `POST /orders:merge`, `GET /orders/{id}/receipt`, `POST /orders/{id}/tax-invoice` |
| Pricing | `POST /pricing:quote` (stateless price/tax calculation for carts — same engine as POS) |
| Payments | `POST /orders/{id}/payments`, `POST /payments/{id}:confirm|void`, `POST /orders/{id}/refunds`, `/payment-methods`, `POST /webhooks/payments/{provider}` |
| Kitchen | `/stations`, `/routing-rules`, `GET /kots?stationId&status`, `POST /kots/{id}:accept|start|ready|complete|recall`, `POST /kots/{id}/lines/{lineId}:bump`, `POST /kots/{id}:reprint` |
| Tables | `/dining-areas`, `/tables` (layout bulk `PUT /dining-areas/{id}/layout`), `POST /tables/{id}:open|move|merge|split|status`, `/reservations` |
| Delivery | `/delivery-zones`, `POST /delivery-zones:resolve` (address/pin→zone, charge, ETA), `/riders`, `GET /deliveries?status`, `POST /deliveries/{id}:assign|unassign|pickup|depart|deliver|fail|return|cancel`, `POST /riders/{id}/settlements` |
| Customers | `GET /customers?phone=`, `/customers`, `/customers/{id}/addresses`, `/customers/{id}/orders`, `POST /customers/{id}:anonymise`, `GET /customers/{id}/export`, `/loyalty/*`, `/promotions`, `/coupons:validate` |
| Shifts | `POST /shifts:open`, `GET /shifts/current`, `POST /shifts/{id}/drawer-transactions`, `GET /shifts/{id}/x-report`, `POST /shifts/{id}:close`, `POST /shifts/{id}:approve`, `POST /business-days/{date}:close` |
| Inventory | `/inventory-items`, `/uoms`, `/stock-locations`, `GET /stock-balances`, `/stock-documents` (+`:post|cancel`), `/stock-counts` (+`:submit|approve`), `/transfers` (+`:send|receive`), `/recipes`, `/recipes/{id}/versions` (+`:activate`), `GET /recipes/{id}/cost`, `GET /alerts/stock` |
| Procurement | `/suppliers`, `/supplier-items`, `/purchase-requisitions` (+`:approve`), `/purchase-orders` (+`:approve|send|close|cancel`), `/grns` (+`:post`), `/supplier-bills` (+`:approve|void`), `/supplier-payments`, `/purchase-returns` |
| Expenses | `/expense-categories`, `/expenses` (+`:submit|approve|reject|pay`), `POST /expenses/{id}/attachments` (signed upload URL) |
| Accounting | `/accounts`, `/fiscal-years`, `/periods` (+`:soft-close|close|reopen`), `/journal-entries` (+`:submit|approve|post|reverse`), `/account-mappings`, `/opening-balances`, `/posting-exceptions` (+`:retry`), `/ar/invoices`, `/ar/receipts`, `/ap/bills` (alias), `/bank-accounts`, `/bank-statements:import`, `/reconciliations` (+ matches), `/settlement-batches` |
| Tax | `/tax-types`, `/tax-rates`, `/tax-categories`, `/tax-rules`, `/tax-registrations`, `/tax-invoices`, `/credit-notes`, `GET /tax-reports/vat?period=`, `/tax-reports/sscl` |
| Reports | `GET /reports/{reportCode}?from&to&branchIds&groupBy…` (JSON), `POST /reports/{code}/exports` (CSV/XLSX/PDF async → download URL), `/dashboards/{code}` |
| Integrations | `GET /integrations`, `GET /integrations/qbo/connect-url`, `GET /integrations/qbo/callback`, `POST /integrations/qbo:disconnect`, `/integrations/qbo/settings`, `/integrations/qbo/mappings` (+`GET /integrations/qbo/external/accounts`), `/integrations/qbo/sync-jobs` (+`POST :run`), `/integrations/qbo/sync-items?status=` (+`:retry|skip`), `/integrations/qbo/reconciliation?from&to` |
| Sync (cloud, hub-authenticated) | `POST /sync/push` (batch of sequenced document snapshots + events; ack by sequence), `GET /sync/pull?since=<version>` (master-data snapshots + pending commands), `POST /sync/commands/{id}:ack`, `POST /sync/restore` (hub reprovisioning), `GET /sync/status`. Number leases deferred (R3). |
| Files | `POST /uploads` (signed URL), images resized server-side |
| Public/channel (future) | `/public/menus/{branch}`, `/channel/orders` (scoped API keys) |

## 3. Example: create & pay a counter order (single round-trip from POS)
```http
POST https://<hub>:8443/v1/orders
Idempotency-Key: 0193f0b2-7c1e-7b3a-9d44-1a2b3c4d5e6f
{
  "id": "0193f0b2-7c1e-7b3a-9d44-1a2b3c4d5e6f",
  "branchId": "…", "orderTypeCode": "counter", "channel": "walk_in",
  "lines": [
    {"id":"…","variantId":"…","qty":"1","modifiers":[{"optionId":"…extra-cheese","qty":"1"}]},
    {"id":"…","variantId":"…","qty":"1"},
    {"id":"…","variantId":"…fries","qty":"1"},
    {"id":"…","variantId":"…drink","qty":"2"}
  ],
  "clientPricing": {"totalMinor": 424800, "pricingHash": "…", "engineVersion": "1.4.0"},
  "payments": [{"id":"…","methodCode":"cash","amountMinor":424800,"tenderedMinor":500000}],
  "actions": ["confirm","pay","send"]
}
→ 201 { "id": "…", "orderNumber": "C-0142", "orderStatus": "open", "paymentStatus": "paid",
        "fulfilmentStatus": "sent", "totals": {...}, "receipt": {...}, "kots": [...] , "version": 3 }
```
The hub recalculates pricing with the shared engine; a mismatch returns 409 `PRICING_MISMATCH` with the hub quote (happens only if the terminal's catalog snapshot is stale). The cloud recomputes again on ingestion and **flags** (does not reject) any mismatch (DEC-025).
