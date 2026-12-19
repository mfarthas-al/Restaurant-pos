# 12 — Risks, Architectural Problems, Recommendations & Open Questions

Status: Revised after decision & scope review (2026-12-19) · Decisions resolving these items: doc 13

## 1. Problems found in the specification (and recommended fixes)
| # | Issue in spec | Risk | Recommendation |
|---|---|---|---|
| P1 | Single linear order status list mixing payment/kitchen/order states | Impossible states, wrong reports | Four status dimensions (doc 06 §1) |
| P2 | "Configurable order statuses" | Config could break lifecycle semantics and accounting triggers | Configurable **labels** only; semantics fixed |
| P3 | Expected cash formula omits COD handovers and cash drops nuance | Wrong drawer reconciliation for delivery | Extended formula (doc 06 Scenario E) |
| P4 | "Receipt" assumed to satisfy tax invoice rules | Non-compliance for VAT-registered tenants | Separate Tax Invoice document with gazette template and gapless serials |
| P5 | Scenario A pays before KDS ready and "Completed" after handover, but inventory "updated" at end | Consumption timing ambiguity | Configurable trigger, default on-send (doc 06 §5) |
| P6 | Offline + "never claim payment succeeded" + multi-terminal | Without a local hub, KDS dies offline; without number leases, duplicates | Branch Hub + number leases + offline payment state |
| P7 | Multi-branch "branch-specific suppliers/inventory" + central accounting | Inter-branch accounting unclear | One legal entity per tenant, branch dimension on lines; inter-branch transit accounts; multi-entity later |
| P8 | Spec lists PickMe/Uber integrations | No public PickMe API | Manual channel entry; adapters only with official access |
| P9 | Spec asks for Excel exports & PDF everywhere | Effort | Generic async export service for all report endpoints |
| P10 | Service charge treatment unspecified | Accounting & VAT errors | Configurable liability vs revenue, VAT-taxable flag; accountant decision |
| P11 | "Delete products" | Breaks history | Archive only when referenced |
| P12 | Spec places table management after KDS in build order | Dine-in pilots need tables earlier | Keep order, but tables model ships with POS (Phase 4.2) as data; floor-plan UI in 4.7 |

## 2. Technical risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Offline sync bugs creating duplicates/lost orders | Med | Critical | UUIDv7 + idempotent command log; single-writer per branch; chaos test suite; EOD sync gate; reconciliation reports |
| Thermal printer diversity, Sinhala/Tamil glyphs | High | High | Raster rendering; device lab; certified hardware list sold with the product |
| Low-spec POS PCs (4 GB RAM) running Electron + hub | Med | Med | Performance budget; hub can run on separate mini-PC; Tauri reassessment |
| Tax rule changes (frequent gazettes in SL) | High | High | Effective-dated tax packs; platform-maintained updates; template versioning; tax adviser retainer |
| Tax invoice gazette 2481/22 details unverified | High | High | Obtain official gazette text before Phase 5.8; template v2 behind flag |
| QBO not well suited to SL (tax engine, edition) | Med | Med | JournalEntry-based posting; internal ledger authoritative; Xero as alternative |
| Intuit app review delays | Med | Med | Start app registration & assessment early (Phase 5) |
| Accounting complexity scope creep | High | High | Ledger in R2 with strict scope (ACC-001…018); S/F items deferred (DEC-030) |
| Real-time at scale (WebSockets) | Low | Med | Branch real-time is hub-local; cloud WebSockets single-instance in R1; Redis adapter when scaling out (DEC-016) |
| Reporting performance on large tenants | Med | Med | Read models, partitioning, monthly balance cache |
| Data residency demands (enterprise/government) | Low | Med | Region-agnostic IaC; tenant routing to silo DB |
| Power outages corrupting local data | Med | High | SQLite WAL + synchronous=FULL for financial tables; UPS recommendation |
| Card terminal integration expectations | Med | Med | Clear non-integrated v1; adapter interface; partner with one acquirer for semi-integration later |
| Solo developer capacity vs. scope | High | High | R1/R2/R3 release split (doc 14); module-at-a-time with AI agents; domain logic test-first; re-estimate after Phase 3; strict deferral list |
| Single hub = single point of failure in R1 (DEC-021) | Med | High | UPS mandatory in pilot bundle; 15-min encrypted local backups to a second medium; four recovery procedures with drills before pilot (DEC-053); standalone mode in R3 |
| PWAs can't install or work offline over plain-HTTP LAN | Certain | Med | R1 KDS as a hub-served web page with device token, no sensitive data; LAN certificate PoC before R2 handhelds (DEC-020, V-10) |
| R1 data insufficient for R2 ledger backfill | Med | High | Accounting readiness checklist as an R1 gate (doc 14 §4); backfill reconciliation test in R2 |
| AI-generated code duplicating business logic or drifting from decisions | Med | High | Shared `packages/domain`, lint boundaries, decision IDs in every task, developer review (DEC-050) |
| Unverified tax rules treated as fact | Med | High | DEC-026: tenant confirms all tax config; tax invoice/SSCL gated (DEC-027/028) |
| Security breach / tenant leakage | Low | Critical | RLS + app checks + isolation tests + pen test |
| PDPA from 1 Jan 2027 | Certain | Med | Consent, DSAR tooling, retention, DPA templates in v1 |

## 3. Key recommendations (summary)
1. Approve the **modular monolith + Branch Hub** architecture; avoid microservices until scale proves need.
2. Treat the **pricing/tax engine, state machines and posting rules as a shared, pure domain package** — the single biggest lever against duplicated business logic.
3. Make the **internal ledger authoritative** and QBO a downstream consumer with daily summaries.
4. **Engage a Sri Lankan chartered accountant / tax adviser now** (Phase 1) to sign off doc 07 decisions (list §4).
5. Ship a **certified hardware bundle** (printer models, drawer, terminal PC) to control support cost.
6. Run the **pilot with 3 restaurant types** before GA.
7. Register an **Intuit developer app** and request a sandbox early.
8. Approach **PickMe** for merchant API access; plan Uber Eats partner application if SL availability is confirmed.

## 4. Open questions for decision / expert input
| # | Question | Owner |
|---|---|---|
| Q1 | Product name and brand | Business |
| Q2 | Cloud region (Singapore/Mumbai) vs Sri Lankan hosting | Business/Tech |
| Q3 | Service charge: staff liability or revenue? VAT-taxable? Applicable to takeaway/delivery? | Accountant |
| Q4 | SSCL: absorbed vs shown on bills; liable turnover fraction for restaurants | Tax adviser |
| Q5 | Tax invoice: required for every B2C sale or only on request? Simplified invoice rules? Gazette 2481/22 text and effective date | Tax adviser / IRD |
| Q6 | Revenue recognition at completion vs payment for QSR | Accountant |
| Q7 | Weighted average vs FIFO costing | Accountant |
| Q8 | Staff meals / comps — deemed supply for VAT? | Tax adviser |
| Q9 | Aggregator orders — gross vs net revenue presentation | Accountant |
| Q10 | Fiscal year default (Apr–Mar) acceptable? | Accountant |
| Q11 | Record retention period (statutory) | Accountant/legal |
| Q12 | Offline provisional receipts acceptability for VAT tax invoice serials | Tax adviser |
| Q13 | ~~Pilot segment~~ **Resolved:** QSR / fast food (DEC-054); combos in R1 | Business |
| Q14 | ~~Team size~~ **Resolved:** solo developer with AI agents; timeline in doc 11 | Business |
| Q15 | Pricing/plans for subscriptions | Business |
| Q16 | SMS gateway provider | Business |
| Q17 | ~~Electron vs Tauri~~ **Resolved:** Electron approved (DEC-005) | Tech |
| Q18 | CXPOS / CyberPOS competitive demos | Business |
