# 18 · Route structure

Status: design-to-development package (DEC-092) · Screen IDs from doc 16 · Hub and cloud split per DEC-006.

## 1. Rules for every app
- A route is a **screen** (doc 16 kind "Screen"). Sheets and states are not routes: they are opened from their screen and closed back to it (browser Back closes a sheet).
- IDs in paths are UUIDv7 (DEC-010). Human numbers (#143, T4) are never used as route keys.
- Each route declares the **permission** it needs (doc 20). A route a user may not open is not shown in menus; opening it directly shows "You don't have access to this" with a way back.
- Each route declares its **data source**: hub or cloud (doc 19). POS and kitchen routes talk only to the hub.
- Unsaved changes: leaving a back-office editor with unsaved changes asks to keep or discard. POS screens never hold unsaved work that a route change can lose (orders save to the hub as they change).

## 2. POS (Electron renderer, served from the app bundle; memory router; hub at `https://<hub>:8443`)
| Route | Screen | Permission | Notes |
|---|---|---|---|
| `/signin` | P-01 (P-02 as state) | device paired | Start route; auto-return here after inactivity (setting) |
| `/shift/open` | P-03 | `shift.open` | Redirected here if the user has no open shift |
| `/order/new?type=dine_in\|takeaway\|delivery` | P-04 | `order.create` | Default type from branch setting; creates the order on first item |
| `/order/:orderId` | P-04 | `order.create` | Sheets: `?sheet=line:<lineId>` P-05, `?sheet=options:<variantId>` P-06, `?sheet=meal:<productId>` P-07, `?sheet=discount` P-08, `?sheet=hold`, `?sheet=clear` |
| `/order/:orderId/pay` | P-09 (P-09a state) | `payment.take` | Lines locked while here (DEC-056) |
| `/order/:orderId/done` | P-10 | `order.create` | Next order button → `/order/new` |
| `/orders` | P-11 | `order.view` | Ready queue and recently handed over |
| `/lookup` | P-12 | `order.view` | Search by number, time, amount; reprint sheet |
| `/order/:orderId/refund` | P-13 | `refund.request` | Approval sheet P-14 |
| `/delivery/new` | P-15 | `order.create` | Returning caller; new caller goes to `/phone/new` |
| `/phone/new` | P-22 | `order.create` | Continues to `/order/:orderId` |
| `/platform/new` | P-23 | `order.create` | |
| `/cash?kind=paid_out\|safe_drop\|pay_in` | P-16 | `drawer.paid_out`, `drawer.safe_drop` or `drawer.pay_in` (by kind) | Approval over limits and always for a safe drop |
| `/shift/close` | P-17 step 1 (riders) | `shift.close.own` | `/shift/close/count` step 2, `/shift/close/report` step 3 |
| `/dine-in?view=tents\|tables` | P-18 | `order.view` | |
| `/table/:tableId` | P-19 | `order.create` | Opens the table's current order |
| `/table/:tableId/split` | P-20 | `payment.take` | |
| `/pickups` | P-21 | `order.view` | |
| `/delivery` | P-24 | `delivery.dispatch` | `?sheet=update:<deliveryId>` P-25 |
| `/rider/:riderId/settle` | P-26 (P-26a state) | `rider.settle` | |
| `/manager` | P-28 | `manager.menu` | Shift manager and above |
| `/manager/day-close` | P-27 | `business_day.close` | Branch manager and owner |
| (overlay) | P-90, P-91 | — | Rendered by the app shell over any route |
| (overlay) | P-14 | — | Opened by any action that needs approval |

Top-bar tabs: Order · Dine-in · Pickups · Delivery · Orders. The manager button appears only with `manager.menu`.

## 3. Kitchen and customer screens (web pages served by the hub; device token; no user sign-in)
| Route | Screen | Device kind | Notes |
|---|---|---|---|
| `/kds/pair` | K-07 | unpaired | Shown until a valid device token exists |
| `/kds/station/:stationId` | K-01 (K-90 state) | kitchen screen | Layout from screen size: large ≥ 1600 px wide, small otherwise (DEC-073) |
| `/kds/packing` | K-02 (K-91, K-92 states) | kitchen screen | |
| `/kds/station/:stationId/completed` | K-03 | kitchen screen | Also `/kds/packing/completed` |
| `/display/ready` | K-05 (K-05a state) | customer display | Numbers only, no touch |

The device token fixes the branch and the station; changing station is done from back office B-11 (or re-pairing), not from the kitchen screen.

## 4. Back office (cloud SPA at `https://app.<domain>`; email sign-in)
| Route | Screen | Permission | Notes |
|---|---|---|---|
| `/signin`, `/signin/reset`, `/signin/recover` | B-12 | public | Owner recovery path (DEC-087) |
| `/` → `/dashboard` | B-01 | `reports.view` | `?period=today\|week` |
| `/reports` | B-02 | `reports.view` | `/reports/:code?from&to&orderType&payment&employee&category` |
| `/payouts` | B-03 | `payouts.view` | `/payouts/:platform/:weekStart`; reconcile needs `payouts.reconcile` |
| `/menu/items` | B-04 | `menu.view` | `/menu/items/:productId`; `?category=` |
| `/menu/modifier-groups` | B-05 | `menu.edit` | `/menu/modifier-groups/:groupId` |
| `/menu/meals` | B-06 | `menu.edit` | `/menu/meals/:productId?size=` |
| `/menu/price-lists` | B-07 | `prices.edit` | `/menu/price-lists/:priceListId` |
| `/menu/discounts` | B-14 | `discounts.edit` | |
| `/users` | B-08 | `users.manage` | `/users/:userId`; `/users/roles` (role matrix tab) |
| `/settings/branch/:section` | B-09 | `settings.branch.edit` | Sections: cash, kitchen, tables, delivery, platforms, day |
| `/settings/routing` | B-10 | `routing.edit` | |
| `/settings/devices` | B-11 | `devices.manage` | Create pairing code, revoke |
| `/settings/riders-zones` | B-13 | `delivery.setup` | |
| `/settings/money` | B-15 | `money_config.edit` | Tax, payment methods, receipt header |
| `/orders`, `/customers` | B-16, B-17 | later | Greyed in the sidebar until built |

**Branch scope.** The current branch is a path-independent setting held by the branch switcher (sent as `X-Branch-Id`, DEC-014). Owners can switch branches; others are fixed to their branch. Business-wide pages (menu, price lists, discounts, money settings) ignore the branch except for availability.
