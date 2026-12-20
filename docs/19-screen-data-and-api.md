# 19 · Data and API by screen

Status: design-to-development package (DEC-092) · Conventions from doc 09 (idempotency keys, `If-Match`, problem+json, commands as `POST …:action`) · Screen IDs from doc 16.

## 1. Who serves what (DEC-006, DEC-007, DEC-008)
- **Hub** (`https://<hub>:8443/v1`, LAN): the only writer of branch operational records: orders, lines, payments, refunds, kitchen tickets, tables, deliveries, riders' cash, shifts, drawer movements, availability, business days. POS and kitchen screens talk **only** to the hub, so they work the same with the internet down.
- **Cloud** (`https://api.<domain>/v1`): master data (menu, prices, users, roles, settings, routing, zones, devices), back office, reports, payout checks, sync. Operational data in the cloud is **read-only** (synced from the hub).
- **Cloud → hub**: master data arrives as **versioned snapshots** through `GET /sync/pull`; back-office actions that change branch state (sold out today, PIN reset, device revoke) are **commands** the hub applies and echoes back.
- **Hub → cloud**: every committed change goes out through the sequenced outbound log (`POST /sync/push`), acknowledged by sequence.
- **Live updates**: hub WebSocket `wss://<hub>:8443/v1/realtime` for POS and kitchen; back office polls or uses the cloud socket for "synced n min ago".

Legend for the tables: **R** reads, **W** writes (commands), **Live** realtime events subscribed, **Offline** what happens with the internet down (hub up). If the **hub** is down, every POS and kitchen screen shows P-91 / K-90 (DEC-021).

## 2. POS screens (all hub)
| ID | R | W | Live | Offline |
|---|---|---|---|---|
| P-01/02 | `GET /me/device` (branch, users for the PIN pad: names only) | `POST /auth/pin-login` → session; lockout counter | — | Works (PIN hashes in hub snapshot) |
| P-03 | `GET /shifts/current`, settings snapshot (float) | `POST /shifts:open` {denoms} | — | Works |
| P-04 | `GET /pos-catalog?orderType&at` (resolved from hub snapshot: categories, items, sizes, prices for the order's price list, availability), `GET /orders/{id}` | `POST /orders` (create with client id), `PATCH /orders/{id}` (lines while not sent), `POST /orders/{id}:hold\|resume\|send`, `POST /pricing:quote` (local engine first) | `availability.changed`, `order.updated` | Works |
| P-05 | order line | `PATCH` line (not sent) · `POST /orders/{id}/lines/{lineId}:void` + override token (sent, not paid) | — | Works |
| P-06/07 | product, modifier groups, meal slots from catalog | add line with modifiers / meal components (hub allocates, DEC-061) | — | Works |
| P-08 | discount presets valid now (window checked on hub clock, DEC-063), user's limit | `POST /orders/{id}/discounts` (+ override token if needed) | — | Works |
| P-09/09a | order totals, payment methods | `POST /orders/{id}/payments` (card: approval code required), `POST /payments/{id}:void` (+ override if approval code recorded); auto-complete at zero due sends tickets | `order.updated` | Works |
| P-10 | `GET /orders/{id}/receipt` | `POST /print-jobs` (receipt) | `print.failed` → P-90 | Works |
| P-11 | `GET /orders?status=ready\|recent` | `POST /orders/{id}:handover`, `:undo-handover` (≤ 2 min) | `order.ready`, `order.updated` | Works |
| P-12 | `GET /orders?query` (business day and previous days on the hub) | `POST /orders/{id}/receipt:reprint` (+ override after the first) | — | Works (hub keeps recent days) |
| P-13 | order, payments | `POST /orders/{id}/refunds` + override token | — | Works |
| P-14 | — | `POST /auth/override` {approverPin, action, targetHash, requesterUserId} → single-use token, 60 s; refused with `APPROVER_IS_REQUESTER`, `APPROVER_NO_PERMISSION`, `APPROVER_OVER_LIMIT` | — | Works |
| P-15/22 | `GET /customers?phone=` (hub customer cache), `POST /delivery-zones:resolve` {area} | `POST /customers` (hub creates; synced), `POST /orders` (delivery or pickup) | — | Works; customers created offline sync later (DEC-009) |
| P-16 | drawer balance, limits | `POST /shifts/{id}/drawer-transactions` {paid_out\|safe_drop\|pay_in} (+ override over limit / always for safe drop) | — | Works |
| P-17 | `GET /shifts/{id}/rider-balances`, `GET /shifts/{id}/x-report` | `POST /riders/{id}/settlements` or `POST /riders/{id}:leave-with-rider`; `POST /shifts/{id}:count` (blind), `:recount` (+ override), `:close` {note} | — | Works |
| P-18 | `GET /tables?include=order`, `GET /orders?type=dine_in&mode=tent` | `POST /tables/{id}:move`, `:status` (cleaning, available), `POST /orders/{id}:served` | `table.updated`, `order.ready` | Works |
| P-19 | `GET /orders/{id}` (batches) | send add-ons, `POST /orders/{id}:print-bill`, `POST /orders/{id}/lines:transfer` {lineIds, targetOrderId} | `order.updated` | Works |
| P-20 | order, checks | `PUT /orders/{id}/checks` {mode, checks[{label, lineIds}] or parts}, payments per check | — | Works |
| P-21 | `GET /orders?board=pickups` | `:handover`, `POST /orders/{id}:called`, `:keep` {minutes}, `:close-not-collected` (+ override), cancel (+ override) | `order.ready`, `order.not_collected` | Works |
| P-23 | price list for the platform, `GET /orders:platform-ref-check?platform&ref` (last 7 days on the hub) | `POST /orders` {channel, externalRef, tabletTotal, promotion {amount, funder}, override {reason} + token}; `POST /orders/{id}:platform-cancel` + token | — | Works |
| P-24 | `GET /deliveries?board=dispatch`, `GET /riders?status` | `POST /deliveries/{id}:assign` {riderId, floatMinor}, `:handover-platform` | `delivery.updated`, `rider.updated` | Works |
| P-25 | delivery | `POST /deliveries/{id}:deliver\|fail\|retry\|return\|cancel` (+ token for cancel and failed-COD void) | — | Works |
| P-26/26a | `GET /riders/{id}/balance` (float + COD delivered − settled) | `POST /riders/{id}/settlements` {denoms, counted} (+ token over S-48) | — | Works |
| P-27 | `GET /business-days/{date}/checklist` (open shifts, unpaid orders, rider balances, uncollected pickups, platform not handed over, sync status), `GET /business-days/{date}/money` (shift counts, safe drops, settled at close, floats kept, POS card sales per card machine) | resolve actions (as on the screens above), `POST /business-days/{date}/carry-overs` {kind, refId, reason} + token (approver ≠ requester), or {singleManager: true, noOtherManagerConfirmed: true} with the closer's own PIN (DEC-093), `PUT /business-days/{date}/card-totals` {terminalId, totalMinor}, `POST /business-days/{date}:close` → summary, Z print, backup | `business_day.updated` | **Works** (DEC-051) |
| P-28 | permissions | — | — | Works |
| P-90/91 | print queue / hub heartbeat | `POST /print-jobs/{id}:retry` | `print.failed`, socket state | — |

## 3. Kitchen and customer screens (all hub; device token)
| ID | R | W | Live | Offline (hub up, internet down) |
|---|---|---|---|---|
| K-07 | — | `POST /devices/pair` {code} → device token, station list; `PUT /devices/me/station` | — | Works (code was synced to the hub when created) |
| K-01 | `GET /kots?stationId&status=open` | `POST /kots/{id}/lines/{lineId}:done\|undo`, `POST /kots/{id}:bump\|unbump`, `POST /kots/{id}:answer` {not_started\|waste} (each with a client action id; queued locally if the hub drops, DEC-065) | `kot.created`, `kot.voided`, `kot.updated`, heartbeat | Works |
| K-02 | `GET /orders?board=packing` (parts per station) | `POST /orders/{id}/parts/{stationId}:confirm` (printer-based part), `POST /orders/{id}:mark-ready\|not-ready` | as above + `station.offline`, `print.failed` | Works |
| K-03 | `GET /kots?stationId&status=completed&since=30m` | `POST /kots/{id}:recall` {reason} | — | Works |
| K-05 | `GET /display/ready` (numbers only) | — | `display.updated` | Works |
| K-06 | — (hub print spooler renders) | — | — | Works |

## 4. Back office screens (all cloud)
| ID | R | W | Notes |
|---|---|---|---|
| B-01 | `GET /dashboards/owner?branchId&period` (sales, orders, average, voids, hourly/daily vs comparison, channels, payments, top items, needs-attention incl. unreviewed single-manager carry-overs, last sync time) | `POST /carry-overs/{id}:review` (owner; DEC-093) | Open day labelled "day still open"; figures as of the last sync |
| B-02 | `GET /reports/{code}?filters` | `POST /reports/{code}/exports` (CSV) | 14 report codes (DEC-089) |
| B-03 | `GET /payouts/{platform}/{weekStart}` (expected lines, orders to check) | `PUT /payouts/{platform}/{weekStart}` {receivedMinor, statementRef, note}, `POST …:reconcile` | Note required when the difference ≠ 0 |
| B-04 | `GET /products?category`, `GET /products/{id}` (sizes, prices per list, modifiers, routing, availability per branch) | `PUT /products/{id}` {…, effectiveFrom} → new version; `POST /availability:86` {variantId, until: end of business day} → command to the hub | Sold out also settable on the POS and kitchen (hub-originated) |
| B-05 | `GET /modifier-groups/{id}` (+ used by) | `PUT /modifier-groups/{id}` → new version | |
| B-06 | `GET /combos/{id}` (+ allocation preview from `POST /pricing:allocate`) | `PUT /combos/{id}` → new version | Same engine as the hub (DEC-025) |
| B-07 | `GET /price-lists`, `GET /price-lists/{id}/versions/current`, commission rates | `POST /price-lists/{id}/versions` {rule, items[{variantId, priceMinor?, source, listed}], effectiveFrom}, `POST /commission-rates` {platform, rate, base, effectiveFrom}, `DELETE /scheduled-changes/{id}` | Scheduled versions reach the hub ahead of time in the snapshot |
| B-08 | `GET /users?branchId`, `GET /roles` | `POST /users` (role below own level), `PUT /users/{id}/role`, `POST /users/{id}/reset-pin\|unlock\|deactivate\|reactivate` (built as sub-paths in M2) (all refused for own account or own level and above, `ROLE_LIMIT`), self PIN reset after re-authentication for a sole owner | PIN reset is a command to the hub: the old hash stops working at once |
| B-09 | `GET /settings/register?branchId` (value, level, status, version) | `POST /settings/versions` {changes, confirmations} → applies from the next shift | Business rows need owner |
| B-10 | `GET /stations`, `GET /routing-rules` | `PUT /routing` → new version | |
| B-11 | `GET /devices?branchId` | `POST /devices/pairing-codes` {kind} (10 min), `POST /devices/{id}:revoke` | Revoke is a command to the hub |
| B-12 | — | `POST /auth/login`, `/auth/mfa/verify`, `/auth/password-reset`, `/auth/recovery` | Recovery handled by platform support (DEC-087) |
| B-13 | `GET /riders`, `GET /delivery-zones` | `PUT /riders/{id}`, `PUT /delivery-zones/{id}` → new version | |
| B-14 | `GET /discount-presets` | `PUT /discount-presets/{id}` → new version (window, approval needed, value) | |
| B-15 | `GET /money-config` | `POST /money-config/{kind}/versions` | Tax values stay "to confirm" (V-1, V-3) |

## 5. New endpoints since doc 09 (to add to the contracts package)
Hub: `POST /orders/{id}:served`, `:handover`, `:undo-handover`, `:called`, `:keep`, `:close-not-collected`, `:print-bill`, `:platform-cancel`, `POST /orders/{id}/lines:transfer`, `PUT /orders/{id}/checks`, `GET /orders:platform-ref-check`, `GET /shifts/{id}/rider-balances`, `POST /shifts/{id}:count|recount`, `POST /riders/{id}:leave-with-rider`, `GET /riders/{id}/balance`, `POST /deliveries/{id}:handover-platform|retry`, `POST /kots/{id}:answer|unbump`, `POST /orders/{id}/parts/{stationId}:confirm`, `POST /orders/{id}:mark-ready|not-ready`, `GET /display/ready`, `POST /devices/pair`, `GET /business-days/{date}/checklist|money`, `POST /business-days/{date}/carry-overs`, `PUT /business-days/{date}/card-totals`. Changed: `POST /auth/override` takes the requester and refuses the requester's own PIN (DEC-091).

Cloud: `GET /dashboards/owner`, `GET|PUT /payouts/{platform}/{weekStart}` (+`:reconcile`), `POST /price-lists/{id}/versions`, `POST /commission-rates`, `/scheduled-changes`, `PUT /users/{id}/role`, `POST /users/{id}:reset-pin|unlock|reactivate`, `GET /settings/register`, `POST /settings/versions`, `POST /devices/pairing-codes`, `/discount-presets`, `/money-config`, `POST /pricing:allocate`, `/auth/recovery`.

## 6. Events on the hub socket (new or changed)
`order.updated`, `order.ready`, `order.not_collected`, `table.updated`, `delivery.updated`, `rider.updated`, `kot.created`, `kot.updated`, `kot.voided`, `station.offline`, `station.online`, `print.failed`, `availability.changed`, `display.updated`, `business_day.updated`. Each carries `eventId, type, occurredAt, entity, version, payload` (doc 09).
