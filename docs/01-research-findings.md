# 01 — Research Findings

Status: Draft for review · Date: 2026-12-19 · Owner: Architecture

This document records what was researched, what was found, and how each finding shapes the product. Where sources conflicted or could not be confirmed, that is stated explicitly. **Every legal/tax figure here must be re-verified against the primary source (IRD / Gazette) and reviewed by a qualified Sri Lankan accountant before commercial release.**

---

## 1. International restaurant POS platforms

### 1.1 Toast POS
| Capability | Finding | Implication for us |
|---|---|---|
| Offline | Two offline modes. The newer **"offline mode with local sync"** elects one device on the restaurant LAN as a **local hub** that relays orders between POS and KDS when the internet is down. The legacy mode routed device-to-device traffic through Toast's cloud, so a cloud outage broke POS→KDS. Toast is deprecating the legacy mode. | Validates our **Branch Hub** design (doc 04 §6): the LAN must keep POS→KDS→printer working with no internet. Cloud-relayed real-time alone is not acceptable. |
| Offline payments | Card payments can be accepted offline only if pre-enabled; authorisation happens later; Toast warns cards may be declined after the guest leaves. | We must model **"offline card payment — unconfirmed"** as a distinct payment state, never "paid". |
| KDS | KDS keeps receiving tickets over local sync during outages; replaces need for backup printers; falls back to printers if no KDS. Routing per prep station, expo screen, fire/hold. | Station routing + expo station + printer fallback. |
| Warning | Toast notes that orders taken offline can flood the kitchen when connectivity returns. | KDS must render queued tickets in original **order time**, not sync time; sync must not re-fire already-printed tickets. |

### 1.2 Square for Restaurants
- Offline payments: stored locally, auto-processed on reconnect **within 24 h, expire after 72 h**; merchant bears risk for declines; per-transaction offline cap; some tenders (contactless, gift cards, manual entry) not supported offline.
- Implications: configurable **offline tender policy** per branch (cash only / cash + offline card with cap), an **offline exposure report**, and expiry alerts.

### 1.3 Lightspeed Restaurant, Odoo POS (from product knowledge — re-confirm before marketing comparisons)
- Lightspeed: strong floor plan, course firing ("hold/fire"), multi-location menu management with location overrides, advanced inventory with recipes, accounting integrations (Xero/QBO) via daily summaries.
- Odoo POS: open-source, fully integrated with Odoo Inventory/Accounting; POS works offline in-browser (IndexedDB) and syncs; posts **session-level summary journal entries** at session close rather than per order. Strong reference for our **posting engine** and **shift-close accounting**.

### 1.4 Patterns common to all mature products (adopted)
1. **Order status is multi-dimensional**: order, payment, kitchen and delivery status are tracked separately (adopted — doc 06 §1).
2. **Modifier groups** with min/max, default selections, nested modifiers and price overrides.
3. **Menu ↔ location overrides** rather than copies.
4. **Course firing / hold** for dine-in.
5. **Manager PIN override** for discounts, voids, refunds, no-sale drawer opens.
6. **Daily summary** posting to external accounting; transaction detail kept in POS.
7. **Hardware via a local agent**, not the browser directly.

---

## 2. Sri Lankan market

### 2.1 Local POS vendors
- **CXPOS and CyberPOS:** No public feature information could be found in research (no result returned either name). **Action:** obtain demos/brochures directly; until then they cannot be compared credibly.
- Others located: **BIG POS** (QR ordering, kiosks, waiter app, multi-outlet, loyalty, inventory), **possystem.lk (Applantics)**, POS Masters, myPOS. Local vendors emphasise **on-site support, lifetime warranty, offline operation (power/connectivity cuts)**, and Sinhala/Tamil receipts.
- Competitive gap we can exploit: local products are mostly desktop/LAN systems with weak accounting; international products lack LKR/VAT/SSCL/local tax-invoice support and local payments. **A cloud platform with true offline LAN operation + real double-entry accounting + local tax compliance** is a defensible position.

### 2.2 Local workflows observed (KFC/Dinemore-style QSR and casual dining)
- QSR: counter order → pay first → order number/token → KDS/expo → call number → hand over. Peak hours: 1–2 taps per item, combo/meal deals, upsell prompts ("make it a meal"), very fast cash handling with quick-tender buttons (Rs 1,000/5,000).
- Casual dining: table → waiter takes order (often handwritten today, increasingly tablets) → KOT per station → bill at end → **10% service charge** is near-universal → VAT where registered → split payments common.
- Delivery: phone orders are still significant; customers identified by **mobile number**; addresses are informal ("near the temple, 2nd lane") → free-text landmark field matters more than structured postcode. Riders typically paid per delivery; **cash on delivery (COD)** is common → rider cash reconciliation is required.
- Aggregators: **PickMe Food** (merchant fee reported at 30% standard) and **Uber Eats**. Restaurants keep a separate tablet per aggregator today ("tablet hell").

### 2.3 Payments
| Method | Finding | Approach |
|---|---|---|
| Cash | Dominant. | Cash drawer, quick tender, change calc, denominations count at close. |
| Cards | Bank-issued terminals (ComBank, HNB, DFCC, Sampath, etc.) and mPOS (**PAYable**, 22,000+ merchants). Integration APIs for semi-integrated terminals are bank-specific and not public. | Phase 1: **non-integrated** (cashier keys amount into terminal, records approval code in POS). Adapter interface for future semi-integrated terminals per provider. |
| LANKAQR | National QR standard (CBSL + LankaClear); specification v1.3 (Jan 2026). Bank terminals display dynamic QR. | Record as "LANKAQR" tender with reference; future: generate dynamic merchant QR via acquirer API. |
| PayHere | Central Bank-approved **online** payment gateway (cards, bank, wallets); web/mobile SDKs; no evidence of card-present/terminal integration. | Relevant to future online ordering, payment links for phone/delivery prepayment. |
| Bank transfer | Common for catering / corporate. | Tender with reference; reconciled in bank rec. |
| Customer credit | Corporate accounts, staff meals. | AR module. |

### 2.4 Tax (to be verified by a qualified tax adviser)
| Item | Finding (Dec 2026) | Confidence |
|---|---|---|
| VAT standard rate | **18%** since 1 Jan 2024 (15% Sep 2022–Dec 2023). | High (multiple consistent sources) |
| VAT registration threshold | **LKR 60M p.a. / 15M per quarter**. A proposed cut to 36M was **abandoned**; VAT (Amendment) Act No. 14 of 2026 (certified 30 Jun 2026) retained 60M; IRD notice 3 Jul 2026 reportedly confirms. | Medium-high — confirm IRD notice |
| SSCL | **2.5%** on liable turnover. Threshold lowered to **LKR 36M p.a. / 9M per quarter from 1 Jul 2026** (SSCL (Amendment) Act No. 10 of 2026). For retail/wholesale, liable turnover has historically been a percentage (50%) of turnover — confirm how restaurants are classified. Whether SSCL is shown to customers or absorbed is business practice, not something to assume. | Medium |
| Zero-rated / exempt | Exports and certain services zero-rated; specific exempt supplies exist. | Must be supported as classifications. |
| Tax invoice format | Gazette Extraordinary **No. 2463/05 (17 Nov 2025)** — confirmed text: titled "Tax Invoice"; supplier details incl. **TIN top-left**; purchaser particulars **top-right**; **date in MM/DD/YYYY**; values in **whole rupees (no cents)**; only VAT-liable items on the invoice; Commissioner General may amend. A later specification, **Gazette 2481/22 (27 Mar 2026)**, is cited by secondary sources (serial number pattern reported as `YYMMM_QQQQ_XXXXX`, ≤40 chars) with an effective date reported variously as 1 Jul or **1 Oct 2026** (Gazette 2500/106). | 2463/05 high; 2481/22 details **unverified** |
| Economic Service Charge | Removed from 1 Jan 2020 (per 2020 bill note). Not applicable. | Medium |

**Design consequences:**
- Taxes are **data, not code**: tax types, rates, thresholds, applicability rules and invoice templates are **effective-dated configuration** (doc 07 §6).
- The **simplified POS receipt** and the **formal Tax Invoice** are different documents. A Tax Invoice is generated on request (B2B customer with TIN) or per policy, with its own **gapless serial number series**, whole-rupee presentation, and the date format the gazette prescribes (which differs from the local DD/MM/YYYY convention — the format must be per-template).
- Non-VAT-registered restaurants must be able to operate with **no VAT** and must never print "Tax Invoice".
- Rounding to whole rupees on the Tax Invoice must be reconciled to the cent-level ledger (rounding account).

### 2.5 Service charge
- 10% service charge is customary. Research did not locate a statute prescribing the rate or a mandatory distribution formula for restaurants (Economic Service Charge results are unrelated). Industry reports describe distribution to staff, sometimes after deductions. **Design:** service charge is a configurable charge (rate, applicable order types, taxable or not, waivable with permission); tracked to a **service charge payable** liability so the restaurant can report and distribute it. **Whether VAT applies on service charge must be confirmed by the tax adviser** (commonly treated as part of the taxable value of supply).

### 2.6 Data protection
- **Personal Data Protection Act No. 9 of 2022** — core provisions take effect **1 Jan 2027** (Gazette 2498/16, 22 Jul 2026). We store customer names, phone numbers and addresses, staff data. **Design:** consent/purpose recording for marketing, data subject access/erasure (anonymisation that preserves financial records), retention policies, breach logging, processor agreements in SaaS terms, data residency statement.

### 2.7 Locale
- Currency LKR, symbol "Rs." or "LKR", thousands separator `,`, 2 decimals in operations (cash rounding to whole rupees configurable). Timezone **Asia/Colombo (UTC+05:30, no DST)**. Common date format DD/MM/YYYY; 12-hour clock common on receipts. Languages: English (business default), **Sinhala and Tamil** for receipts/KOT/UI (Unicode fonts on thermal printers require **raster/bitmap printing** — many printers' built-in code pages lack Sinhala/Tamil glyphs).

---

## 3. Accounting systems

### 3.1 QuickBooks Online (QBO) Accounting API
| Topic | Finding | Design impact |
|---|---|---|
| Auth | OAuth 2.0; access token ~1 h; refresh token **100-day rolling** expiry with a **maximum lifetime of 5 years** (release notes June 2026); refresh tokens can rotate — always persist the newest. | Token vault with encryption, proactive refresh job, re-consent alert before hard expiry. |
| Idempotency | `requestid` query parameter: a retried request with the same ID returns the original response instead of creating a duplicate. App generates it, unique per company; ~50 char limit reported (2015 post, echoed by third parties — verify). | Deterministic `requestid` derived from our sync-item ID (UUID, 36 chars). Plus our own `external_refs` table and pre-create query-by-DocNumber as second guard. |
| Rate limits | Reported 500 req/min per realm and 10 req/s per realm+app (third-party; verify). | Per-realm token-bucket limiter; batch endpoint; summary mode. |
| Versioning | `minorversion` parameter; base version lacks modern fields; recent minor versions ~75 (verify current). | Pin minorversion in config; contract tests against sandbox. |
| Sri Lanka | LKR is a supported currency; no evidence of a localized Sri Lanka edition or built-in SL VAT/SSCL handling. Home currency must be set before multicurrency is enabled and cannot change after. | Default sync style uses **JournalEntry** lines posting VAT/SSCL to mapped liability accounts — avoids dependence on QBO's tax engine for non-US regions. Onboarding checklist verifies the QBO company home currency is LKR. |

### 3.2 Xero
- OAuth 2.0 (access ~30 min, refresh ~60 days per third parties — verify), tenant connections, per-connection limits (Xero FAQ: **5,000 calls/24 h per connection**; third parties cite 60/min and 5 concurrent/s), HTTP 429 on breach, an `Idempotency-Key` mechanism is referenced (verify), batch caps (e.g. ≤20 invoices per update request reported), Journals API reportedly gated to an Advanced tier from Mar 2026 while **ManualJournals** remain available.
- Implications: summary posting is effectively **required** for Xero at QSR volumes; provider adapter must expose per-provider batching/limits.

### 3.3 Odoo Accounting
- Reference for **posting engine** design: journals, move/move-line model, reconciliation model, lock dates (period locking), session-close summarised POS entries with order-level traceability.

### 3.4 Accounting principles adopted
- Double-entry, immutable posted journals, reversal-only corrections, period locks, perpetual inventory at weighted-average cost, accrual basis with cash-basis reports derivable.
- **Our ledger is the internal system of record**; QBO/Xero are downstream consumers (doc 08 §2).

---

## 4. Delivery aggregators
- **PickMe Food:** no public merchant/POS API found. Only a Merchant Plus Portal (listing/analytics) is advertised. **Do not plan integration until PickMe grants API access.** Interim: manual entry of aggregator orders as order source "PickMe" with commission tracking.
- **Uber Eats:** Marketplace APIs (stores, menus, orders; OAuth 2.0) exist, delivered through approved POS partners; Sri Lanka availability unconfirmed. Requires partner application.
- **Design:** `channel` / `order_source` dimension on every order, aggregator commission + payout reconciliation in accounting, and a channel-adapter interface (doc 04 §9).

---

## 5. Hardware
| Device | Findings | Approach |
|---|---|---|
| Thermal receipt/KOT printers | Epson TM-series, Xprinter, Rongta, etc.; **ESC/POS** dialect varies; connections USB, Ethernet (port 9100), Bluetooth, serial. Sinhala/Tamil need raster. | Hardware agent in the Branch Hub; driver profiles per model; render receipts to raster when non-Latin script used; print queue with retry and "printer offline" alerting. |
| Cash drawer | Usually driven by the receipt printer's RJ11 kick port (ESC p command); some USB drawers. | Drawer kick through printer driver; every open audited; "No sale" open needs permission. |
| Barcode scanner | USB HID keyboard-wedge (most), serial occasionally. | Treat as keyboard input with scan-detection (fast keystrokes + Enter) for retail items/packaged goods and stock counts. |
| Customer display | Pole displays (serial) or second HDMI screen. | Second-screen web view (phase 2). |
| KDS | Any Android tablet/TV/PC with a browser; bump bars optional (keyboard emulation). | KDS web app, keyboard shortcuts for bump bars. |
| Card terminals | Bank-provided, standalone. | Non-integrated first; adapter later. |
| Power | Frequent outages historically. | UPS recommendation; app must survive abrupt power loss (WAL-mode local DB, write-ahead journal of every order mutation). |

---

## Sources
- Toast: [Offline mode](https://doc.toasttab.com/doc/platformguide/platformOfflineMode.html), [Offline mode with local sync](https://doc.toasttab.com/doc/platformguide/platformOfflineModeLocalSync.html), [KDS devices offline](https://doc.toasttab.com/doc/platformguide/platformOfflineKDSDevices.html), [KDS overview](https://doc.toasttab.com/doc/platformguide/platformKDSOverview.html), [Offline card payments](https://support.toasttab.com/en/article/Offline-Mode-Processing-Credit-Card-Payments)
- Square: [Offline payments](https://squareup.com/help/us/en/article/7777-process-offline-payments), [Offline payments FAQ](https://square.com/help/gb/en/article/7775-process-offline-payments-faq), [Restaurant features](https://squareup.com/us/en/point-of-sale/restaurants/features)
- Sri Lanka tax: [Gazette 2463/05 (IRD)](https://www.ird.gov.lk/en/publications/Gazette_Documents/2025_2463-05_E.pdf), [VAT/SSCL thresholds 2026 (rolvix)](https://rolvix.lk/blog/vat-sscl-thresholds-sri-lanka-2026), [VAT threshold confirmation (taxcalculator.lk)](https://taxcalculator.lk/sri-lanka-vat-registration-threshold-2026-lkr-36-million-from-july-must-register/), [VAT/SSCL changes Apr 2026 (bpc.lk)](https://bpc.lk/whats-changing-under-vat-sscl-from-1-april-2026/), [Tax invoice format 2481/22 (capricon)](https://capricon.biz/blog/sri-lanka-tax-invoice-format-2481-22-fields-erp-mapping), [Tax invoice checklist](https://invoicedataextraction.com/blog/sri-lanka-tax-invoice-format), [Lanka Tax Club](https://lankataxclub.lk/new-standardized-tax-invoice-format-mandated-for-2026-a-guide-for-sri-lankan-businesses/)
- Service charge: [Sunday Times](https://www.sundaytimes.lk/240602/news/hospitality-trade-where-tipping-scales-tip-in-favour-of-managers-558988.html), [Daily Mirror](https://dailymirror.lk/business-news/Service-charge-A-boon-or-bane-for-local-hospitality-industry/273-107198)
- PDPA: [FT.lk — compliance from 1 Jan 2027](https://www.ft.lk/front-page/Data-protection-compliance-regime-takes-effect-on-1-Jan-2027/44-795776), [Gazette 2498/16](https://documents.gov.lk/view/egz/2026/7/2498-16_E.pdf)
- Payments: [PayHere support](https://support.payhere.lk/general-questions), [ComBank/PAYable LANKAQR POS](https://ft.lk/financial-services/ComBank-launches-first-LANKAQR-code-enabled-Android-POS-device-with-PAYable/42-705427), [DFCC POS](https://www.dfcc.lk/products/dfcc-pos), [CBSL PSD circular 02/2026](https://www.cbsl.gov.lk/sites/default/files/cbslweb_documents/laws/cdg/psd_circular_no_02_of_2026_e.pdf)
- Aggregators: [PickMe merchant](https://pickme.lk/merchant/), [Uber Eats Marketplace APIs](https://developer.uber.com/docs/eats/introduction), [Uber Eats POS integration](https://merchants.ubereats.com/gb/en/resources/learning-center/pos)
- Local vendors: [SoftwareSuggest SL restaurant POS](https://www.softwaresuggest.com/restaurant-pos-software/srilanka), [BIGPOS](https://www.softwaresuggest.com/bigpos), [POS Masters](https://posmasters.lk/)
- QuickBooks: [REST API features](https://developer.intuit.com/app/developer/qbo/docs/learn/rest-api-features), [Release notes](https://developers.intuit.com/app/developer/qbo/docs/release-notes/general-release-notes), [Auth FAQ](https://developer.intuit.com/app/developer/qbo/docs/develop/authentication-and-authorization/faq), [Idempotency via requestid (Intuit blog)](https://blogs.a.intuit.com/2015/04/06/15346/), [Supported currencies](https://quickbooks.intuit.com/learn-support/en-global/help-article/multicurrency/list-supported-currencies/L0xujR3lJ_ROW_en), [Most commonly used entities](https://developer.intuit.com/app/developer/qbo/docs/api/accounting/most-commonly-used)
- Xero: [Limits FAQ](https://developer.xero.com/faq/limits), [Changelog](https://developer.xero.com/changelog)
