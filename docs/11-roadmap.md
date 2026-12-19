# 11 — Development Roadmap, Testing Strategy & Acceptance Criteria

Status: Revised after decision & scope review (2026-12-19) for a **solo developer working with AI coding agents** · Release contents: doc 14 · Decisions: doc 13.

## 1. Working model (solo + AI agents)
- The **planning docs are the source of truth**. Each agent task references requirement IDs (doc 02) and decision IDs (doc 13) and ends with passing tests (DEC-050).
- **One module at a time**, in dependency order. Don't build several modules in parallel.
- `packages/domain` (pricing, tax, rounding, state machines, numbering rules) is written **test-first** and reviewed line by line by the developer: it holds the money logic.
- The developer reviews every change for business correctness; agents never change decisions. If an agent's work requires a decision change, the decision log is updated first.
- No AI-generated tax rules: tax behaviour comes only from tenant-confirmed configuration (DEC-026).
- External verification (doc 13 §C) runs in parallel with development and is tracked weekly.

## 2. Phase plan
| Phase | Scope | Indicative effort* | Exit criteria |
|---|---|---|---|
| **1. Research & planning** | Planning package + decision & scope review | Done (pending approval) | Docs 13 and 14 approved |
| **2. UI/UX design** | Design tokens, core components, wireframes and clickable prototypes **for R1 surfaces only**: POS (counter, dine-in, delivery-lite, payment, split, void/refund, shift close), KDS, floor plan, dispatch panel, cloud back office (menu, users/roles, settings, reports). R2/R3 screens get information-architecture placeholders only | 3–5 wks | Walkthrough with 2–3 cashiers/kitchen staff; counter checkout median < 25 s in prototype; approval |
| **3. Foundations** | Monorepo, CI, local environment; Postgres schema + **RLS from migration 0001**; tenant/branch model; auth (password, PIN, device pairing); RBAC with role templates; audit log; outbox + Postgres job queue; hub skeleton in Electron with SQLite, **sequenced sync log, idempotent cloud ingestion, master-data snapshots**; LAN TLS for terminals; print spooler PoC on the certified printers; isolation test harness | 6–8 wks | Tenant & branch isolation suites green; device pairing works; hub ↔ cloud sync round-trip with replay/duplicate tests; receipt + drawer kick on certified printer; internet-cut test shows no behaviour change on the LAN |
| **4. R1 operations** | In order: 4.1 menu & catalog (cloud) → snapshot to hub · 4.2 pricing/tax engine (test-first) · 4.3 POS ordering & order state machines · 4.4 billing, payments, refunds/voids, receipts · 4.5 KOT routing & printing · 4.6 KDS · 4.7 tables & split bills · 4.8 delivery-lite (customers, zones, dispatch, COD settlement) · 4.9 shifts, drawer, business-day close · 4.10 R1 reports & owner dashboard · 4.11 offline day close (DEC-051), local backups, restore and replacement-hub procedures + runbook (DEC-053), auto-update, monitoring | 16–22 wks | R1 gate (doc 14 §6): Scenarios A, B, C (delivery-lite), E pass online **and** offline; local day close during outage; chaos suite zero duplicates; accounting readiness + reconstruction tests green; **recovery drills RD-1…RD-7 pass on the pilot hardware incl. UPS** |
| **5. R1 pilot** | Install at one **QSR** restaurant with the hardware bundle incl. UPS and backup medium; on-site hardware and recovery test (RD-1, RD-3) before go-live; 2–4 weeks live; R1.x fixes | 4–8 wks | No P1 defects for 2 consecutive weeks; daily sales/tender reconciliation matches the drawer |
| **6. R2 back office & accounting** | Inventory & recipes & consumption → suppliers & purchasing → expenses → **ledger, posting engine, backfill from R1 go-live** → statements, AR/AP, bank reconciliation → waiter & rider apps (after LAN certificate PoC, V-10) → MFA → tax invoice / SSCL **only if verified** | 20–28 wks | R2 gate: Scenario D; accounting tests T1–T11, T15–T20; backfill reconciles to R1 reports with zero variance; accountant sign-off |
| **7. R3 commercial** | Multi-branch features, SaaS plans/billing/platform admin, **QuickBooks**, promotions/loyalty/gift cards, Sinhala/Tamil, PDF/XLSX, standalone terminal mode, raster printing, reservations/courses, security pen test | 20–28 wks | R3 gate: QBO T12–T14 in sandbox; pen test; 72 h standalone offline soak |
*Effort is full-time solo with AI agents. Treat these as planning ranges, not commitments; re-estimate at the end of Phase 3, once real velocity is known. **First usable restaurant deployment (R1 pilot start): roughly 7–9 months from Phase 2 start.**

## 3. Milestones
| M | Name | Contents |
|---|---|---|
| M0 | Scope approved | Docs 13 and 14 approved |
| M1 | Design approved | Phase 2 prototypes |
| M2 | Walking skeleton | PIN login on paired terminal → order → KDS ticket → receipt + drawer, via hub, synced to cloud, with internet cut mid-flow |
| M3 | Counter-service complete | Scenario A + E |
| M4 | Full front-of-house | Scenario B + C (delivery-lite) |
| M5 | R1 pilot live | First restaurant |
| M6 | Accounting live | R2 gate |
| M7 | Commercial GA | R3 gate |

## 4. Testing strategy (unchanged levels; scoped to the release in progress)
| Level | Tooling | Focus |
|---|---|---|
| Unit | Vitest | Pricing/tax engine golden files, rounding, state machines (valid and invalid transitions), numbering, permission evaluation |
| Integration | Testcontainers (Postgres), SQLite in-process | RLS, triggers (immutability), outbox, sync ingestion idempotency & gap detection |
| API | Supertest + contract schemas | Hub and cloud endpoints: auth, permission matrix, validation, idempotency |
| Tenant & branch isolation | Custom harness | Foreign IDs → 404; hub certificate cannot push another branch's data |
| E2E | Playwright (multi-context POS + KDS + back office) | Release scenarios |
| Offline/chaos | Network cut, kill -9 hub, duplicate replay, long backlog | Zero duplicates/lost committed records; correct business dates |
| Concurrency | Parallel tests | Two terminals editing the same order; simultaneous payments on one check; numbering contention |
| Accounting readiness (R1) | Data-contract tests | Doc 14 §4 checklist |
| Accounting (R2) | Scenario suite | T1–T11, T15–T20 + backfill reconciliation |
| QBO (R3) | Sandbox + fault injection | T12–T14 |
| Hardware | Certified printers, drawer | Print fidelity, reconnection, drawer kick |
| Usability | Sessions with real staff | Phase 2 and pilot |

## 5. Definition of Done (every feature)
Requirement and decision IDs referenced; acceptance tests automated; permission checks and audit entries present; loading/empty/error/offline states; i18n keys; no business logic outside `packages/domain` or the owning module; forward-only (expand/contract) migrations; logs and metrics added; developer review completed.

## 6. End-to-end acceptance criteria
| Scenario | Release | Pass conditions |
|---|---|---|
| A Walk-in | R1 | Total equals engine golden value; payment `succeeded`; receipt printed (virtual printer captures ESC/POS); KOTs only on the right stations with modifier shown; KDS ready reaches POS < 1 s; order completed; sales report updated; accounting-readiness fields present. *(Inventory deduction and journal: R2.)* |
| B Dine-in | R1 | Table statuses as specified; add-on KOT contains only new items; split cash + card equals total; table → Cleaning → Available |
| C Telephone delivery | R1 (staff-updated statuses) / R2 (rider app) | Customer found by phone; zone & charge correct; KOT + packing ticket; delivery statuses in order; kitchen-ready ≠ delivered; COD settlement reconciles at drawer |
| D Inventory & purchasing | R2 | Exact recipe deductions; single low-stock alert; PO → partial GRN → bill → payment; average cost recalculated; valuation equals inventory GL balance |
| E Cashier closing | R1 | Expected-cash formula exact; blind count difference; manager approval required; closed shift immutable. *(Over/short journal: R2 backfill.)* |
| Accounting T1–T20 | R2 / R3 (T12–T14) | Doc 07 §10 |
