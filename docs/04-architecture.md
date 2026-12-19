# 04 — System Architecture & Technology Stack

Status: Revised after decision & scope review (2026-12-19) · **Doc 13 (decision log) is authoritative**; release allocation in doc 14.

## 1. Architectural drivers
1. Branch operations must continue for days without internet (LAN-first).
2. Financial correctness (double-entry, idempotency, no duplicates across offline sync).
3. Multi-tenant SaaS with strict isolation; many small tenants, some multi-branch.
4. Real-time coordination POS ↔ KDS ↔ waiter ↔ dispatch.
5. Heterogeneous, cheap hardware (low-spec Windows POS PCs, Android tablets, ESC/POS printers).
6. Small initial team → minimise operational complexity; one language end-to-end.
7. Extensible for future channels (web ordering, QR, kiosk, aggregators) and accounting providers (QBO, Xero).

## 2. Recommended technology stack

| Layer | Choice | Why | Alternatives considered |
|---|---|---|---|
| Language | **TypeScript** everywhere (strict) | Shared types/validation between cloud, hub, and UIs; one hiring pool; strong ecosystem. | Java/Kotlin (Spring) — strong for finance but splits frontend/backend skills; Go — great runtime, weaker for shared domain models with UI; C#/.NET — viable, good Windows story. |
| Backend framework | **NestJS** (Node.js 22 LTS) as a **modular monolith** | Module system maps to bounded contexts; DI, guards (RBAC), interceptors (audit, idempotency), OpenAPI generation, WebSocket gateways, job-queue integration. | Fastify bare (less structure); microservices (premature, operational cost). |
| Database | **PostgreSQL 17** | ACID, row-level security for tenancy, NUMERIC, JSONB for config, partitioning for ledgers, mature PITR, great for reporting. | MySQL (weaker RLS), MongoDB (unsuitable for ledger integrity). |
| Data access | **Drizzle ORM** + hand-written SQL for ledger/report queries; **SQL migrations** checked in | Type-safe, transparent SQL, works with RLS session variables, no hidden queries in financial code. Same schema definitions reused for the hub's SQLite subset. | Prisma (heavier, RLS + raw-SQL ergonomics weaker), TypeORM. |
| Validation | **Zod** schemas in `packages/contracts` | One schema → API validation, client forms, OpenAPI, offline sync payloads. | class-validator. |
| Queue / jobs | **PostgreSQL outbox + Postgres-backed job queue (e.g. pg-boss)** in R1; Redis + BullMQ only when the API scales horizontally (DEC-016) | Outbox relay, sync ingestion, scheduled jobs, later posting/integration sync, with no extra infrastructure. | Redis/BullMQ now (extra service), RabbitMQ/Kafka (overkill). |
| Real-time | **WebSockets (Socket.IO)** on the Branch Hub for all branch devices; single-instance WebSockets in cloud for dashboards/sync status (Redis adapter later) | Rooms per branch/station; auto-reconnect. Branch real-time never depends on the internet. | SSE (one-way), MQTT (extra broker). |
| Frontend | **React 19 + Vite**, **TanStack Router/Query**, **Tailwind CSS** + **Radix UI** primitives (shadcn-style owned components), **Zustand** for local POS state | Fast, mature, touch-friendly component control; same component library across all apps. | Angular, Vue — fine, smaller hiring pool locally for React-heavy design systems. |
| POS/terminal shell | **Electron** desktop app (Windows first) embedding the **Branch Hub** service — **Approved** (DEC-005) | Direct USB/LAN printer and cash-drawer access, auto-update, kiosk mode, runs on low-cost Windows POS hardware. | Tauri (no longer considered); pure PWA (no reliable USB printing/drawer). |
| Tablets (KDS R1; waiter, rider R2) | KDS: web app served by the hub over LAN (R1). Waiter/rider: PWA or Android wrapper, decided by PoC (DEC-020) | Zero-install updates; cheap Android tablets. PWAs need HTTPS (secure context) to install, which drives the R2 decision. | Native apps (cost). |
| Local storage | **SQLite (WAL mode)** in the Hub (`better-sqlite3`); **IndexedDB** in PWAs for short outages | Crash-safe on power loss; embedded; no admin. | Local PostgreSQL (heavier install/support burden on shop PCs). |
| Files | S3-compatible object storage (images, attachments, PDFs) | Standard. | — |
| PDF | Server-side HTML→PDF (Playwright/Chromium) for invoices/reports; client raster for thermal | Pixel-accurate templates in Sinhala/Tamil. | pdfkit (manual layout). |
| Auth | In-house auth module: Argon2id, JWT access (15 min) + rotating refresh tokens, device keys (Ed25519) for terminals, TOTP MFA in R2 (DEC-019) | Needs PIN + device + offline validation that SaaS IdPs don't handle well. | Keycloak (ops cost), Auth0/Clerk (offline PIN gap, data residency). |
| Observability | OpenTelemetry → Grafana stack (Loki/Tempo/Prometheus) or a managed equivalent; Sentry for client errors | End-to-end traces incl. hubs (hubs ship logs when online). | — |
| Infra | R1: **one VM running Docker Compose (API + worker) + managed PostgreSQL with PITR + object storage** (DEC-017); Kubernetes/ECS only when needed; IaC kept simple | Region: Singapore or Mumbai (lowest latency to Colombo, ~30–60 ms), or a Sri Lankan DC if a customer/regulator requires residency. | — |
| Testing | Vitest (unit), Testcontainers (Postgres integration), Pact-style contract tests for QBO adapter, Playwright (E2E across POS+KDS+back office), k6 (load) | | |
| Monorepo | **pnpm workspaces + Turborepo** | Shared packages, incremental builds. | Nx. |

## 3. High-level architecture

```mermaid
flowchart LR
  subgraph Branch["Restaurant branch (LAN)"]
    POS1["POS Terminal\n(Electron + embedded Hub)"]
    POS2["POS Terminal 2\n(Electron, hub client)"]
    WTR["Waiter tablets\n(PWA)"]
    KDS["KDS screens\n(PWA)"]
    RID["Rider phones\n(PWA, cloud/4G)"]
    PRN["Receipt/KOT printers\nCash drawer"]
    HUB[("Branch Hub\nSQLite · WS · Print spooler\nSync engine")]
    POS1 --- HUB
    POS2 -- LAN WS --> HUB
    WTR -- LAN WS --> HUB
    KDS -- LAN WS --> HUB
    HUB -- ESC/POS --> PRN
  end

  subgraph Cloud["Cloud platform (per region)"]
    GW["API Gateway / LB\nTLS, rate limit, WAF"]
    API["Core API (NestJS modular monolith)\nREST + WebSocket"]
    WRK["Worker (Postgres job queue)\noutbox relay · sync ingestion · posting (R2) · QBO (R3)"]
    PG[("PostgreSQL\nRLS · PITR")]
    RD[("Redis (R3+, only when scaling out)")]
    OBJ[("Object storage")]
    ADM["Platform Admin app"]
    BO["Back-office web app\n(manager · inventory · accounting · admin)"]
    GW --> API --> PG
    API --> RD
    WRK --> PG
    WRK --> RD
    API --> OBJ
  end

  HUB <-- "HTTPS sync + WSS events\n(when internet available)" --> GW
  RID --> GW
  BO --> GW
  ADM --> GW
  WRK -- OAuth2 / REST --> QBO["QuickBooks Online"]
  WRK -.future.-> XERO["Xero"]
  WRK -.future.-> AGG["PickMe / Uber Eats"]
  WRK --> SMS["SMS / Email providers"]
  API -.future.-> PAYGW["Payment providers\n(PayHere, acquirers)"]
```

## 4. Backend module map (bounded contexts)

```mermaid
flowchart TB
  subgraph Platform
    TEN[tenancy & subscriptions]
    IAM[identity & access]
    AUD[audit]
    CFG[settings & config]
    DEV[devices & hardware registry]
  end
  subgraph Operations
    CAT[catalog / menu & pricing]
    ORD[orders]
    PRI[pricing & tax engine]
    PAY[payments]
    KIT[kitchen: KOT/KDS/routing]
    TAB[tables & reservations]
    DLV[delivery & riders]
    SFT[shifts & cash]
    CRM[customers & loyalty]
  end
  subgraph BackOffice
    INV[inventory & recipes]
    PRC[procurement & suppliers]
    EXP[expenses]
    EMP[employees]
    RPT[reporting & analytics]
  end
  subgraph Finance
    ACC[accounting ledger & posting engine]
    TAX[tax configuration & invoicing]
    INT[integration hub: QBO/Xero adapters]
  end
  ORD --> PRI
  ORD --> CAT
  ORD --> KIT
  ORD --> PAY
  ORD --> TAB
  ORD --> DLV
  ORD --> CRM
  PAY --> SFT
  KIT -. events .-> INV
  ORD -. events .-> INV
  ORD -. events .-> ACC
  PAY -. events .-> ACC
  INV -. events .-> ACC
  PRC --> INV
  PRC -. events .-> ACC
  EXP -. events .-> ACC
  SFT -. events .-> ACC
  ACC -. outbox .-> INT
  PRI --> TAX
  RPT -. reads .-> ORD & INV & ACC
```

Rules:
- Each module owns its tables; other modules call its **service interface** (in-process) or react to its **domain events**. No cross-module table writes. Enforced by `eslint-plugin-boundaries`; tables live in **one Postgres schema** and are accessed only through the owning module's repositories (DEC-015).
- **Synchronous** within a transaction where atomicity is required (order + payment + drawer transaction), **asynchronous via transactional outbox** where eventual consistency is fine (inventory deduction, ledger posting, integration sync, reporting aggregates). Outbox rows are written in the same DB transaction as the business change → no lost or phantom events.
- Ledger posting is asynchronous but **guaranteed and idempotent** (unique key on `(source_type, source_id, event_type)`); a reconciliation job proves every financial source document has exactly one posting.
- The pricing & tax engine is a **pure library** (`packages/pricing`) used identically in POS (offline), Hub, and Cloud; the cloud recalculates and must match, otherwise the order is flagged.

## 5. Multi-tenancy
- **Shared database, shared schema, `tenant_id` NOT NULL on every tenant table**, composite indexes leading with `tenant_id`.
- **PostgreSQL RLS** on every tenant table: `USING (tenant_id = current_setting('app.tenant_id')::uuid)`; the API sets `SET LOCAL app.tenant_id` per transaction from the authenticated principal. App DB role has no `BYPASSRLS`. Platform jobs needing cross-tenant access use a separate role and explicit tenant iteration.
- **Branch scoping** enforced in the application authorisation layer (user's branch scopes) and in queries (repository helpers require branch filter for branch-scoped entities).
- Tenant data export & deletion tooling (offboarding, PDPA).
- Large tenants can later be moved to a **dedicated database** (same schema) — tenant registry stores connection routing ("pool vs silo" hybrid).
- Tests: automated **tenant-isolation test suite** that runs every API endpoint as tenant B against tenant A's IDs and expects 404.

## 6. Offline-first design (most critical non-functional area)

### 6.1 Topology (revised by DEC-006, 021, 022 — doc 13)
- **Branch Hub** = a Node.js service embedded in the primary POS Electron app (or the same build installed headless on a mini-PC). Exactly one hub per branch.
- **The hub is the single writer of branch operational state** (orders, lines, payments, refunds, KOTs, kitchen status, tables, deliveries, shifts, drawer transactions, availability/86, receipt numbers). All branch devices write through the hub **online and offline alike**: the same path in both cases. The cloud stores, projects and reports these records but never edits them.
- The cloud owns master data (menu, prices, tax config, users, roles, settings) and all back-office domains (inventory, procurement, accounting, reports).
- **Hub down (R1):** the branch's POS is unavailable until the hub restarts or a replacement is paired (DEC-021, accepted risk; mitigations: UPS, optional dedicated hub device, monitoring). Standalone terminals with number leases are **deferred to R3**.
- **Reprovisioning (DEC-022):** a new hub can be paired and restored from the cloud (master data, open orders, current shift state) up to the last synced sequence.

### 6.2 Data ownership & sync (DEC-007, 008, 009)
| Data | Writer | Direction | Conflict strategy |
|---|---|---|---|
| Menu, prices, tax config, users/PIN hashes, roles, settings | Cloud | Cloud → Hub as **versioned read-only snapshots** | None: hub applies newer versions |
| Back-office commands affecting branch state (86 an item, scheduled price change) | Cloud issues **command** | Cloud → Hub; hub applies and echoes event | None: hub is the writer |
| Orders, lines, KOTs, payments, refunds, tables, deliveries, shifts, drawer txns, availability | **Hub only** | Hub → Cloud | None: single writer. Within the branch the hub serialises edits with per-document `version` (stale edit → rejected, device refreshes) |
| Customers | Hub (create/contact edits) + cloud (back office) | Both | Cloud dedupes on E.164 phone and merges; merge result sent to hub |
| Inventory, procurement, expenses, accounting | Cloud only | — | — |

- **Protocol:** each committed hub transaction appends to an outbound log with a **per-branch monotonic sequence number**, carrying the full current snapshot of each changed document (`id`, `version`) plus the event. The cloud ingests idempotently (equal or older `version` ignored) and acknowledges by sequence; gaps are detectable. **No HLC, no CRDTs, no multi-master merge.**
- **IDs:** all primary keys are device-generated UUIDv7; replay is idempotent.
- **Numbering:** the hub issues order numbers and gapless receipt numbers inside the document transaction (DEC-038). The formal tax invoice series is deferred (DEC-027).
- **Payments:** R1 uses non-integrated tenders only (DEC-024): cash, bank-terminal card with approval code, QR/bank transfer with reference, on-account with permission. The `offline_unconfirmed` state is kept in the schema for future integrated providers.
- **Time:** hub clock is the authority for branch records (NTP when online); `business_date` with configurable cut-off assigned by hub (DEC-037).
- **Retention on hub:** 30 days of operational data + current master data; outbound backlog sized for ≥ 72 h at peak.
- **Visibility:** POS shows Online / LAN only and the unsynced count.
- **Day close offline (DEC-051):** the business day can be closed on the hub with no internet. The day is locked locally (`closed_local`), the Z report printed, a local backup taken, and cloud sync marked pending; the cloud confirms (`closed_synced`) after resync. Unacknowledged outbound entries are never purged.
- **Backups (DEC-053):** encrypted local SQLite backups every 15 min and at shift/day close to a second physical medium; UPS on hub PC, network and receipt printer; recovery procedures and drills in doc 14 §6.1.
- **LAN transport (DEC-020):** Electron terminals ↔ hub over TLS with a private branch CA trusted by our app. KDS screens load the KDS web app from the hub over LAN HTTP with a device-pairing token and hold no PINs, payments or customer data. Waiter/rider PWAs (R2) require a secure context; the approach (publicly trusted per-hub hostname via DNS-01, or an Android wrapper) is decided by PoC (V-10).

### 6.3 Failure scenarios covered (R1)
1. Internet down → no change at the counter, in the kitchen or on printers; sync resumes automatically; QBO and other integrations wait (R3).
2. Hub PC power loss → SQLite WAL with `synchronous=FULL` for financial tables keeps committed records; branch POS waits for hub restart.
3. Hub hardware destroyed → restore from the newest of (local backup, cloud); re-send outbound entries beyond the cloud's last acknowledged sequence; receipt-number continuity procedure (DEC-053). Loss window: seconds when online, ≤ backup interval when offline.
4. Terminal crash mid-order → order lives on hub; reopen on any terminal.
5. Duplicate submissions (double-tap, retry, replay) → idempotency keys and UUIDv7 at every layer.
6. Clock skew on devices → irrelevant; hub timestamps records.
7. Long internet outage (> 72 h) → continues locally; cloud reports show "data incomplete since …".

## 7. Real-time events
- Event bus contract (`packages/contracts/events`): `order.created|updated|sent|paid|completed|voided`, `kot.created|status_changed`, `kds.item_bumped`, `table.status_changed`, `delivery.status_changed|assigned`, `menu.availability_changed`, `stock.low`, `shift.opened|closed`, `sync.status`.
- Rooms: `tenant:{id}:branch:{id}`, `…:station:{id}`, `…:rider:{id}`, `tenant:{id}:dashboard`.
- In branch: hub broadcasts on LAN; cloud receives via sync and rebroadcasts to back-office/owner dashboards and remote riders.
- Delivery guarantees: at-least-once with event IDs; clients dedupe; on reconnect clients request state since last cursor (no reliance on event replay alone).

## 8. Hardware abstraction layer (in Hub)
```
PrinterDriver (interface): print(job: PrintDocument) / status() / openDrawer()
  ├─ EscPosNetworkDriver (TCP 9100)
  ├─ EscPosUsbDriver (libusb / Windows spooler raw)
  ├─ EscPosSerialDriver
  ├─ EscPosBluetoothDriver (Android wrapper, later)
  └─ PdfDriver / BrowserPrintDriver (fallback)
PrintDocument = semantic layout (blocks: text, columns, barcode, QR, image, cut)
  → Renderer: text-mode ESC/POS (Latin) | raster (Sinhala/Tamil/logo)
Profiles per printer model: width (58/80mm, 32/42/48 cols), code page, cut command, drawer pin, DPI.
PrintQueue: persistent, retries, failover printer, "printer offline" alerts to POS/KDS.
ScannerInput: HID wedge detection; CustomerDisplay: second screen web view / serial pole.
CardTerminalAdapter (future): semi-integrated per acquirer.
```
All receipts/KOTs are rendered from the same template engine (Handlebars-like DSL → PrintDocument) to thermal and PDF.

## 9. Integration & channel architecture (future-proofing)
- **Public API v1** (REST, OAuth2 client credentials / API keys per tenant, scopes) is the same API our own apps use — future web ordering, QR ordering, kiosks are just new clients with a `channel` value and restricted scopes (`order.create_channel`, `menu.read_public`).
- **Channel adapters** (aggregators): inbound webhooks → normalise to `CreateOrderCommand` with `channel=pickme|ubereats`, external order ID (unique) → same order pipeline; menu publication outbound. Built only with official API access.
- **Accounting provider adapters** (doc 08): `AccountingProvider` interface; QBO first; Xero later.
- **Payment provider adapters**: `PaymentProvider` interface (`createIntent, capture, refund, void, getStatus, parseWebhook`).
- **Messaging adapters**: SMS (local gateways e.g. Dialog/Mobitel/Notify.lk — choose later), email (SES/SMTP), WhatsApp (Meta Cloud API — later).
- Outbound **webhooks** for tenants (S).

## 10. Security architecture
- TLS everywhere in cloud; HSTS. On the LAN, Electron terminals use TLS with a private branch CA trusted by our app; browsers cannot trust or pin such a CA, so R1 KDS screens use LAN HTTP with a device token and receive no sensitive data (DEC-020).
- Device activation: one-time code from back office → device generates keypair → cloud signs device certificate scoped to tenant/branch/device type; revocable.
- Passwords Argon2id; PINs hashed (Argon2id, per-user salt) and synced to hub for offline validation; PIN brute-force lockout.
- MFA (TOTP) for privileged back-office roles; WebAuthn (S).
- Authorisation: guard checks permission + scope + entitlement on every endpoint; field-level masking (cost, NIC, bank details).
- Input validation (Zod) at boundaries; parameterised queries only (Drizzle/SQL templates); output encoding in UI; CSP.
- Rate limiting (per IP, per user, per tenant), brute-force protection, WAF at edge.
- Secrets: cloud KMS/Vault; **OAuth tokens (QBO) encrypted with envelope encryption (per-tenant data key)**.
- No PAN/CVV ever stored or transmitted through our systems; card terminals are standalone → minimal PCI scope (SAQ guidance to tenants).
- Audit log: append-only, trigger-protected table (R1); hash chain for tamper evidence and cold-storage shipping deferred to R3 (DEC-039).
- Backups: managed PostgreSQL PITR (7–35 days) + daily logical dumps to separate account/region, encrypted; quarterly restore drills; hub local DB backed up daily to cloud.
- Dependency scanning, SAST, container scanning in CI; pen test before GA.

## 11. Deployment & environments
- Environments: local (docker-compose), dev, staging (with QBO sandbox), production. Feature flags per tenant.
- CI/CD: GitHub Actions → build, test, migrate (expand/contract migrations only), deploy blue/green.
- Electron POS: signed installers, staged auto-update channels (canary branches first), offline-safe updates (never mid-shift; applied at EOD or manual).
- Hub ↔ cloud API versioning: hub declares protocol version; cloud supports N-2.

## 12. Architecture decisions
The ADR list that was here has been **superseded by the decision log (doc 13)**, which records every decision with its rationale, status (Approved / Proposed / Verify / Deferred) and release. Key architecture entries: DEC-001–005 (stack, approved), DEC-006–010 (hub single writer, sync, IDs), DEC-013–015 (tenancy, branch isolation, single schema), DEC-016–017 (no Redis/Kubernetes in R1), DEC-020–022 (LAN transport, hub failure, reprovisioning).

## 13. Monorepo layout (proposed)
```
apps/
  api/            NestJS core API + workers (same codebase, different entrypoints)
  pos/            React POS UI (runs in Electron and as PWA)
  pos-desktop/    Electron shell + embedded hub
  hub/            Branch Hub service (Node; embedded in pos-desktop or headless build)
  kds/            React KDS PWA
  waiter/         React waiter app (R2)
  rider/          React rider app (R2)
  backoffice/     React back office (manager, inventory, delivery, accounting, settings)
  platform-admin/ React platform admin (R3; R1 uses an admin script)
packages/
  contracts/      Zod schemas, API types, event types, permission codes
  domain/         pure domain logic: order state machines, pricing, tax, rounding, posting rules
  db/             Drizzle schema, migrations, RLS policies, seeds
  ui/             design system components & tokens
  printing/       template engine, PrintDocument, renderers
  i18n/           EN/SI/TA strings, locale formatting
  integrations/   accounting/payment/channel provider SDK interfaces + adapters
  testing/        fixtures, factories, tenant-isolation harness
docs/
```
