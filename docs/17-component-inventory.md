# 17 · Reusable component inventory

Status: design-to-development package (DEC-092) · Screen IDs from doc 16 · Code locations follow doc 04 §13.

**Where components live.** `packages/ui` holds tokens and components used by more than one app. App-only components live in that app (`apps/pos`, `apps/kds`, `apps/backoffice`). A component moves to `packages/ui` the second time another app needs it. Every component ships with a story or demo page showing each state listed here, and with keyboard and screen-reader behaviour noted.

## 1. Tokens (`packages/ui/tokens`)
| Token set | POS (light) | Kitchen (dark) | Back office (light) |
|---|---|---|---|
| Ground / surface | #F1F5F9 / #FFFFFF, border #E2E8F0, radius 16 | #0F172A / #1E293B, border #334155, radius 14 | #F8FAFC / #FFFFFF, border #E2E8F0, radius 14 |
| Top bar | #0F172A, 60 px | #0F172A, 64 px (76 px at 1920) | Sidebar 248 px white |
| Primary | Teal #0F766E | Teal #0F766E | Teal #0F766E; selected tint #CCFBF1 |
| Danger / void | #B91C1C; void purple #6D28D9 | Late #B91C1C; void #6D28D9 | #B91C1C |
| Status words | Ready #166534 on #DCFCE7 · Waiting #78350F on #FEF3C7 · Problem #991B1B on #FEE2E2 · Info #1E3A8A on #DBEAFE · Neutral #334155 on #E2E8F0 | same hues, dark-adjusted | same as POS |
| Type | Inter; body 15–16 px; amounts tabular, never wrap | Inter; ticket number 30 px; items 20 px | Inter; body 14 px; labels 13 px |
| Targets | 56 px (52 px secondary) | 64 px bump, 56 px rows | 40 px controls, 44–48 px main actions |
| Chart | — | — | Current period #0D9488, comparison marker #64748B |

Rule kept from every review: **a colour never stands alone**: every status has a word. Amounts use `.num` (tabular figures, `white-space:nowrap`). Mixed text and values inside a flex container are wrapped in one inline element so spaces survive ("6 open", not "6open").

## 2. Shared components (`packages/ui`)
| Component | Used in | Variants and states | Notes |
|---|---|---|---|
| `Money` | everywhere | plain, signed (+/−), large | Integer minor units in, "Rs 1,650.00" out; never wraps |
| `StatusTag` | P-11, P-18, P-21, P-24, K-02, B-04, B-08, B-09 | ready, waiting, problem, info, neutral | Word required |
| `AmountTag` | P-18, P-21, P-24 | COD (amber), pay at collection (amber), platform-paid (indigo) | Shows until paid |
| `PinPad` | P-01, P-14, P-27 | 4–6 digits, masked dots, clear, delete | Never echoes digits; 64 px keys |
| `ReasonChips` | P-05, P-13, P-14, P-25, P-23, P-27, K-03 | single choice, "Other (note)" opens a text field | **Never pre-selected** (DEC-058) |
| `ApprovalSheet` | P-05, P-08, P-12, P-13, P-16, P-17, P-23, P-25, P-26a, P-27 | idle, PIN accepted (name shown), refused: same user, refused: no permission, refused: over limit | Calls `/auth/override`; requester and approver must differ (DEC-091); shows "A different manager must approve" |
| `Toast` | P-04, P-11, K-01, K-02 | info, success, with Undo (timer) | Undo for Handed over (2 min) and Bump |
| `Banner` | P-90, P-91, K-90, K-05a, B-01 | offline, warning, info | States elapsed time; says what still works |
| `SegmentedControl` | P-04, P-18, P-20, B-01, B-03, B-08 | 2–4 options | `aria-pressed` |
| `Stepper` | P-05, P-07, P-20, B-05, B-07 | min/max bounds | − / value / + with labels |
| `ChoiceChip` | P-06, P-07, P-23, B-06 | selected, disabled with reason | Included choice marked |
| `ConfirmDialog` | P-04 (clear), P-25, B-08 | neutral, destructive | One primary action |
| `DenominationCounter` | P-03, P-17, P-26 | LKR notes and coins, total | Used for float, blind count, settlement |
| `EmptyState` | lists | — | One line of what to do next |

## 3. POS components (`apps/pos`)
| Component | Used in | Variants and states |
|---|---|---|
| `TopBar` | all P screens | order-type tabs, network/hub status dot, user initials, clock |
| `CategoryRail` | P-04 | selected; 200 px / 150 px at 1024 |
| `ProductTile` | P-04 | plain, with tag (Meal / Options) above the name, sold out (dashed), price on its own line |
| `CartLine` | P-04, P-19 | not sent, sent, paid, voided (struck through), with modifiers, allergy flag |
| `CartTotals` | P-04, P-09, P-19 | subtotal, charges, VAT line ("example config"), total |
| `PayFooter` | P-04 | pay-first (Pay + total), pay-later (Pay now + Send to kitchen n new items) |
| `TenderList` | P-09 | cash, card (approval code), QR/bank (reference), remove tender |
| `ReceiptPreview` | P-10, P-12 | sale, refund, COPY · reprint n |
| `OrderCard` | P-11, P-21, P-24 | preparing, ready, not collected, with AmountTag and actions |
| `LaneColumn` | P-21, P-24 | header with count, scroll |
| `TentCard`, `TableTile` | P-18 | statuses per doc 06 §6 incl. Food ready · serve; move mode (dim busy, dashed free) |
| `CheckChip`, `CheckCard` | P-20 | A–J, active, paid (locked), "takes rounding" |
| `RiderCard` | P-17, P-24, P-26, P-27 | free, on trip, off shift, holds cash, carried over |
| `ZoneResult` | P-15, P-22 | in zone (charge, minimum, promise), not served (switch to pickup) |
| `PlatformTotals` | P-23 | promotion with funder, "what this order records", differs by Rs X + override |
| `ChecklistItem` | P-27 | to answer, done, carried over, info; row actions and reason chips inline |
| `CashSummary`, `CardTotalEntry` | P-27 | counted, not counted yet; machine total vs POS with difference |

## 4. Kitchen components (`apps/kds`)
| Component | Used in | Variants and states |
|---|---|---|
| `TicketCard` | K-01, K-02, K-03, K-92 | kinds New, Add-on, Void, Cancel, Recalled, Reprint (K-04); timer normal / amber / red; printed-while-offline mark; **height fits its content** |
| `TicketItemRow` | K-01 | open, done (tap to undo), voided line struck through, modifiers (NO … red), allergy |
| `AllergyBanner` | K-01, K-02, K-06 | red, reversed in print |
| `BumpButton` | K-01 | 64 px, full width, Undo toast |
| `KitchenAnswer` | K-01, K-02 | Not started / Made → waste on Void and Cancel; repeating tone until answered |
| `AllDayPanel` | K-01 | collapsible on 1280×800 |
| `StationProgress` | K-02 | per station: waiting, bumped, printer part (tap to confirm), make here |
| `ReadyColumn`, `NumberTile` | K-05 | preparing, ready (2 s highlight), frozen/dim offline |
| `Pager` | K-01, K-02 | "n more ›", oldest first |
| `HeaderChip` | K-01, K-02 | "6 open", "2 late", "n coming together" |
| `PrintTemplate` | K-06, P-10 | ESC/POS text: kitchen ticket, receipt, refund, X/Z report, settlement slip (`packages/printing`) |

## 5. Back office components (`apps/backoffice`)
| Component | Used in | Variants and states |
|---|---|---|
| `Sidebar` | all B screens | current page, greyed later pages, hub sync status, user and branch switcher |
| `PageHeader` | all B screens | title, one-line purpose, primary action |
| `DataTable` | B-02…B-11, B-13, B-14 | plain `<table>`, sticky header, sideways scroll in its card, selectable rows, empty state |
| `FilterBar` | B-02, B-03 | business day/range, order type, payment, employee, category |
| `EditorPanel` | B-04…B-08, B-11, B-13, B-14 | read, editing, changed (unsaved), saved as version n |
| `SaveBar` | B-04…B-09 | **sticky** at the bottom; unsaved count; effective time (now / date-time); disabled label says what is missing |
| `EffectiveTimeSelect` | B-04, B-07, B-09 | now, scheduled |
| `VersionNote` | B-04…B-09 | "version n · changed date by name" |
| `KpiTile` | B-01 | value, delta (good/bad word + colour) |
| `BarChart` | B-01 | current bars + comparison marker, legend, hover figures, "Show as table" |
| `NeedsAttentionList` | B-01 | carry-overs, single-manager carry-overs to review (DEC-093), overrides, scheduled changes, settings to confirm |
| `ReconcilePanel` | B-03 | expected, received input, difference, note required |
| `PriceGridRow` | B-07 | by rule, set by hand (with Use rule), not listed |
| `RoleMatrix` | B-08 | yes / needs approval / no / limit text |
| `UserActions` | B-08 | allowed, blocked: own account, blocked: above your level |
| `SettingRow` | B-09, B-15 | editable (branch), owner-only (business), product rule (fixed); tags Example · to confirm / Confirmed / Changed |

## 6. Behaviour shared across apps (`packages/domain`, `packages/contracts`)
Not visual, but every screen depends on them, so they are built once: money formatting and rounding; pricing engine (DEC-025) incl. meal allocation (DEC-061) and split rounding (DEC-075); line-state rules (DEC-056); approval rules incl. limits and requester ≠ approver (DEC-091, doc 20); phone normalisation to +94; business-date calculation with the 04:00 cut-off (S-80).
