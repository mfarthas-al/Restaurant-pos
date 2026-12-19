# Restaurant POS & Management Platform — Planning Package (Phase 1)

Status: **Decisions and R1 scope approved. Phase 2 (UI/UX design) complete: all four groups approved (DEC-056–091). Design-to-development package (docs 16–22) approved (DEC-092–095). Phase 3 build started at M1; progress in [PROJECT_STATUS.md](../PROJECT_STATUS.md).** · Date: 2026-12-20

This package is the Phase 1 deliverable for the unified specification (Master Development Prompt + Accounting Addendum). It covers the research, the PRD, the architecture, the database design, the workflows, accounting, the QuickBooks integration, the API, UX, the roadmap and the risks.

## Documents
| # | Document | Contents |
|---|---|---|
| 01 | [Research findings](01-research-findings.md) | Toast, Square, Lightspeed, Odoo; Sri Lankan market, payments, VAT/SSCL/tax invoice, PDPA, aggregators, hardware; QBO & Xero API facts with sources and confidence levels |
| 02 | [PRD](02-prd.md) | Vision, personas, scope, key decisions, functional requirements (IDs) for all 16 modules + SaaS, NFRs, **20 missing requirements identified**, success metrics |
| 03 | [Roles & permissions](03-roles-permissions.md) | RBAC model, permission catalogue, role × capability matrix, segregation of duties, auth per interface |
| 04 | [Architecture & stack](04-architecture.md) | Stack recommendation with rationale, system & module diagrams, multi-tenancy, **offline-first Branch Hub**, real-time, hardware layer, integrations, security, deployment, ADRs, repo layout |
| 05 | [Database design](05-database-design.md) | Conventions, ERDs per domain (incl. accounting, tax, integrations), table catalogue, integrity constraints, reporting model, sizing |
| 06 | [Workflows](06-workflows.md) | Order state machines (4 dimensions), pricing/tax order, Scenarios A–E, kitchen, inventory consumption policy, tables, delivery exceptions, EOD, refunds/voids |
| 07 | [Accounting](07-accounting.md) | Requirements, restaurant Chart of Accounts, posting engine, **debit/credit map for 47 events**, POS→ledger flow, inventory accounting, AR/AP/bank, **tax strategy**, analytics, statement specs, **test scenarios T1–T20** |
| 08 | [QuickBooks integration](08-quickbooks-integration.md) | Authority boundaries, provider abstraction, OAuth/token handling, sync modes, **field mapping**, idempotency/retries, reconciliation, settings UX, Xero readiness |
| 09 | [API specification](09-api-specification.md) | Conventions (idempotency, overrides, errors), resource catalogue, example |
| 10 | [UX design system](10-ux-design-system.md) | Principles, tokens, components, apps & navigation, screen inventory, key interactions, accessibility |
|  | **Phase 2 designs** | Group 1, cashier POS, revision 2 (22 boards, clickable): https://claude.ai/artifact/Avk2WXETwNr1zSqMQo3YEJ. **Approved**; review outcomes in DEC-056–059 and doc 10 (tap counts) |
|  |  | Group 2, kitchen, revision 2 (15 boards, clickable): https://claude.ai/artifact/GUkgCGd5azLw6frNRu5oni. **Approved** (revision 2, DEC-065–073) |
|  |  | Group 3, restaurant operations, revision 2 (12 boards, clickable): https://claude.ai/artifact/TFnXbxP9rPc9Tg3jtna2LV. **Approved** (revision 2, DEC-074–084). V-14 and V-15 to verify |
|  |  | Group 4, back office (11 boards + shared sidebar, clickable): https://claude.ai/artifact/BU7aeVDGHZBhdDgWavqUgk. **Approved** with fixes (DEC-085–091: approver must be a different person, role limits and owner recovery, day-close cash and card machine totals) |
| 11 | [Roadmap](11-roadmap.md) | Phases 1–7 with estimates and exit criteria, milestones, test strategy, Definition of Done, testable E2E acceptance |
| 12 | [Risks & open questions](12-risks-and-open-questions.md) | Spec problems + fixes, technical risks, recommendations, 18 open questions |
| **13** | [**Decision log**](13-decision-log.md) | **Authoritative.** Rework-risk review, every major decision with rationale, status (Approved / Proposed / Verify / Deferred) and release; external verification register |
| **14** | [**Release scope & foundations**](14-release-scope.md) | R1/R2/R3 feature allocation for a solo developer, accounting-readiness checklist, confirmed tenant/branch/financial/offline foundations, release gates |
| **15** | [**Settings to confirm**](15-settings-to-confirm.md) | Every example value in the designs (limits, timings, rates, zone charges) with its screen, default, level and decision; confirmed by the product owner before the build (DEC-084, DEC-090) |
|  | **Design-to-development package (DEC-092, approved)** | |
| 16 | [Screen inventory](16-screen-inventory.md) | Every screen, sheet, state and print across the four groups with IDs, sizes, users, rules, release; six screens still to wireframe and the milestone that needs each |
| 17 | [Component inventory](17-component-inventory.md) | Tokens and reusable components (shared, POS, kitchen, back office) with variants and states |
| 18 | [Routes](18-routes.md) | Route structure for the POS, kitchen and customer screens and the back office, with the permission each needs |
| 19 | [Data and API by screen](19-screen-data-and-api.md) | What each screen reads and writes, served by the branch hub or the cloud (DEC-006), offline behaviour, new endpoints and events |
| 20 | [Permission matrix](20-permission-matrix.md) | Every action × role, approval rules (DEC-091), user-management limits and owner recovery (DEC-087) |
| 21 | [Database changes](21-database-changes.md) | Changes to doc 05 from DEC-055 to DEC-091, with hub/cloud store and migration order |
| 22 | [Implementation milestones](22-implementation-milestones.md) | M1–M14 in order, each with what it builds, automated tests, the manual check and the exit criterion |

## Second review (approved): clarifications added
- **DEC-051:** the business day closes **locally on the hub without internet**; cloud sync is marked pending and completes later.
- **DEC-052 / DEC-055:** historical journals are reconstructable only from **transaction-time values**; money-affecting configuration is versioned and immutable. The checklist was expanded (doc 14 §4) with reconstruction tests.
- **DEC-053:** backups every 15 min to a second medium, UPS mandatory, four recovery procedures, drills RD-1…RD-7 required **before the pilot** (doc 14 §6.1).
- **DEC-054:** **QSR-first** pilot: combos/meal deals, upgrade prompts, variants, modifiers, add-ons and extras, order collection display in R1; table service secondary.

## Decision & scope review summary (first review)
1. **Approved by you:** modular monolith (NestJS), React + TypeScript, PostgreSQL, SQLite, Electron, offline support, future multi-branch SaaS (DEC-001–005); QuickBooks is not a prerequisite (DEC-034); no unverified tax rule is treated as confirmed (DEC-026).
2. **Key new decision (DEC-006): the Branch Hub is the only writer of branch operations** (orders, payments, kitchen, tables, deliveries, shifts). The cloud owns master data and the back office. This removes duplicate order logic and conflict handling. Sync becomes a simple sequenced, idempotent upload (DEC-007).
3. **Simplifications for a solo developer:** no Redis, no Kubernetes, one Postgres schema, no partitioning or read models, no hash-chained audit and no HLC/CRDT sync in R1 (DEC-015/016/017/039/040). Standalone terminals are deferred; if the hub is down the branch waits for a restart, with a reprovisioning path (DEC-021/022).
4. **Browser limitation found:** KDS tablets can't install as PWAs over a plain-HTTP LAN. R1 KDS runs as a hub-served page with a device token. Waiter and rider apps move to R2, after a certificate PoC (DEC-020/042).
5. **Ledger in R2, not R1.** R1 records must pass an "accounting-readiness" gate so R2 can backfill journals from go-live (DEC-030).
6. **R1 = first usable deployment:** all order types, modifiers, holds, voids and refunds, split bills, KOT/KDS, tables, delivery-lite with COD settlement, shifts and day close, core reports, offline LAN operation. **About 7–9 months from Phase 2 start** (solo + AI agents, re-estimated after Phase 3). R2 adds inventory, purchasing, expenses and accounting; R3 adds QuickBooks, SaaS, multi-branch features and localisation (doc 14).
7. **Gated tax items:** formal Tax Invoice, SSCL and service-charge accounting wait for adviser verification (DEC-027/028/029).

## Still open
- **DEC-092** (design complete; package docs 16–22) awaits approval. Remaining **Proposed** decisions in doc 13 are confirmed as the build reaches them.
- **Single-manager carry-over** (DEC-093): when no second manager is on duty, the closing manager may carry an item over alone; it is flagged, the owner is notified and it stays on Needs attention until reviewed.
- Start engaging a Sri Lankan accountant/tax adviser for items V-1–V-7 (needed before R2, not R1) and **V-12 (meal price allocation, DEC-061), which affects R1 data**.
- **Sinhala and Tamil wording** on the customer order-ready screen needs native-speaker review (V-13).
- **Rider cash shortages:** whether and how a shortage may be recovered from a rider's pay needs an employment-law or HR check (V-14); the system only records it.
- **Platform promotions and commission:** VAT/SSCL on platform-funded promotions and each platform's real commission base need the tax adviser and the platform contracts (V-15).
- **Settings register:** every example value is listed in doc 15 for confirmation.
- **Real per-branch control limits** (DEC-064: discount role limits, drawer limit, paid-out threshold, variance-note limit, reprint rule) are due from the product owner before the build.

## Phase 1 executive summary (original, as amended by docs 13–14)
1. **Architecture:** TypeScript monorepo; NestJS modular monolith on PostgreSQL with RLS; Postgres-backed outbox/jobs; React apps per role; Electron POS embedding the Branch Hub (SQLite, LAN WebSocket, print spooler), so POS → KDS → printers work with no internet.
2. **Order model:** four statuses per order: order, payment, fulfilment (kitchen), delivery.
3. **Money and integrity:** integer cents; device-generated UUIDv7 IDs; immutable completed records with corrections only by linked documents.
4. **Accounting:** the internal double-entry ledger is the system of record (R2); QuickBooks receives daily summaries (R3) through a provider interface.
5. **Sri Lankan tax:** tenant-confirmed, effective-dated configuration; reference values only, clearly labelled as unverified; the formal Tax Invoice is a separate, gated document.

## Requirement traceability (both specifications → this package)
| Spec section | Covered in |
|---|---|
| Master §2 Research | 01 |
| §3 Product vision / connected workflow | 02 §1, 04 §4, 06 §3 |
| Module 01 POS & orders | 02 POS-001…023, 06 §1–2, 09, 10 |
| Module 02 Tables | 02 TBL-001…009, 06 §3B & §6 |
| Module 03 KOT | 02 KOT-001…008, 05 §2.3, 06 §4 |
| Module 04 KDS | 02 KDS-001…009, 04 §6–7, 10 |
| Module 05 Billing & payments | 02 PAY-001…015, 06 §2 & §9, 07 §3.3 |
| Module 06 Delivery | 02 DLV-001…010, 06 §1.4, §3C, §7 |
| Module 07 Menu | 02 MNU-001…007, 05 §2.2 |
| Module 08 Inventory & recipes | 02 INV-001…010, 05 §2.4, 06 §5, 07 §4 |
| Module 09 Suppliers & procurement | 02 PRC-001…005, 06 §3D, 07 E23–E27 |
| Module 10 CRM | 02 CRM-001…007 |
| Module 11 Employees & roles | 02 EMP-001…005, 03 |
| Module 12 Cash drawer & shifts | 02 SFT-001…006, 06 §3E, 07 E31–E34 |
| Module 13 Expenses | 02 EXP-001…004, 07 E28–E30 |
| Module 14 Reports | 02 Module 14, 05 §4, 07 §7–8 |
| Module 15 Multi-branch | 02 BR-001…006, 04 §5 |
| Module 16 Settings | 02 Module 16 |
| §5 Future modules | 02 §3, 04 §9 |
| §6 UI/UX | 10 |
| §7 Technical architecture, DB, real-time, offline, hardware | 04, 05 |
| §8 Security | 04 §10, 02 §6 |
| §9 SaaS | 02 SAAS-001…006, 04 §5 |
| §10 Methodology | 11, 14 |
| §11 Acceptance scenarios A–E | 06 §3, 11 §5 |
| §12 Development rules | 11 §4 (DoD), 04 §4 rules |
| Addendum §1 Accounting research | 01 §3 |
| Addendum §2 Internal accounting (CoA, GL, AR, AP, cash/bank, statements) | 07 §1–2, §5, §8 |
| Addendum §3 Automatic POS integration | 07 §3 |
| Addendum §4 Restaurant-specific accounting | 07 §7 |
| Addendum §5 QuickBooks | 08 |
| Addendum §6 Xero architecture | 08 §3.1, §10 |
| Addendum §7 Sri Lankan tax | 01 §2.4, 07 §6 |
| Addendum §8 Data integrity | 05 §3, 07 §9 |
| Addendum §9 Acceptance tests | 07 §10 |
| Addendum §10 Deliverables 1–10 | 07 (1,2,4,5,8,9,10), 05 §2.5 (3), 08 (6,7) |
| Release allocation of every requirement | 14 §3 |
| Decisions, rationale, status | 13 |

## Important caveats
- Tax and legal facts were researched from the IRD gazette (2463/05 was confirmed directly) and from secondary sources. Doc 01 marks each with a confidence level. **The details of Gazette 2481/22, the SSCL base for restaurants and the treatment of service charge are unverified.** A qualified Sri Lankan accountant or tax professional must review them before the accounting module is built.
- No public information could be found on **CXPOS or CyberPOS**, or on any **PickMe Food merchant API**.
- QuickBooks rate limits and the current `minorversion` come from third-party sources. Verify them in the Intuit sandbox.
