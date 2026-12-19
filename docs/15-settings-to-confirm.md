# 15 · Settings to confirm

Every value in the designs so far is an **example**. Real values are confirmed by the product owner before the build (DEC-064, DEC-084). Each becomes a **versioned setting** (DEC-055): a change gets a new version with who, when and an effective time, and every order, shift or settlement stores the version it used.

Level: **Branch** = set per branch; **Tenant** = one value for the restaurant business; **Fixed** = product rule, not a setting (listed so nothing is missed).
Screen: the board that shows the value (G1 = Group 1 cashier POS, G2 = kitchen, G3 = restaurant operations, G4 = back office). All settings are edited on **G4 · Branch settings** unless noted.

## 1. Cash, approvals and discounts

| # | Setting | Example default | Level | Where it shows | Decision |
|---|---|---|---|---|---|
| S-01 | Discount approval limit per role (max % per order) | Cashier: no-approval presets only · Shift manager 20% · Branch manager 50% · Owner 100% | Branch | G1 Discount | DEC-058, DEC-064 |
| S-02 | Discount preset availability windows | e.g. lunch promo 11:00–15:00, days, date range | Branch | G1 Discount; G4 Menu | DEC-063 |
| S-03 | Drawer cash limit (prompts a safe drop) | Rs 50,000 | Branch | G1 Cash movement | DEC-058 |
| S-04 | Paid-out amount needing a manager PIN | over Rs 2,000 (safe drops always need one) | Branch | G1 Cash movement | DEC-058 |
| S-05 | Shift variance needing a note | over Rs 500 short or over *(new example, not yet on a board)* | Branch | G1 Shift close | DEC-062 |
| S-06 | Recount after expected cash is shown | always needs a manager PIN | Fixed | G1 Shift close | DEC-058 |
| S-07 | Reprints | 1st reprint free; later reprints need a manager PIN | Branch | G1 Complete / receipts | DEC-058 |
| S-08 | "Handed over" undo window | 2 minutes | Branch | G1 Orders | DEC-058 |
| S-09 | Opening float | Rs 10,000 | Branch | G1 Shift open | — |
| S-10 | Wrong PIN attempts before lock | 5 | Tenant | G1 PIN login / locked | — |
| S-11 | Service charge rate | 10% (dine-in, table service) | Tenant / branch | G1 Payment; G3 Table check, Split bill | DEC-029 |
| S-12 | Card approval code required | yes | Fixed | G1 Payment | DEC-060 |
| S-13 | Card machines | Card machine 1 → Till 1, Card machine 2 → Till 2 (name, acquirer, till) | Branch | G4 Day close | DEC-088 |
| S-14 | Floats kept in the safe for the next day | Rs 10,000 per till (same as S-09) | Branch | G4 Day close | DEC-088 |

## 2. Kitchen

| # | Setting | Example default | Level | Where it shows | Decision |
|---|---|---|---|---|---|
| S-20 | Kitchen screen offline → backup printer after | 30 s without heartbeat | Branch | G2 KDS offline, Printed tickets | DEC-065 |
| S-21 | Station printer failure → backup printer | after the print fails (retries every 5 s) | Branch | G2 Printer failure | DEC-065 |
| S-22 | Station backup printer | Grill, Fry, Beverage → Packing printer; Packing → Till 1 printer | Branch | G2 Routing | DEC-069, DEC-070 |
| S-23 | Station kind | Grill, Fry: screen · Beverage: printer only · Packing: screen + printer | Branch | G2 Routing | DEC-070 |
| S-24 | Prep targets | Grill 4:00 · Fry 3:00 · Beverage 2:00 · Packing 6:00 per order | Branch (per station or item) | G2 Station screens, Routing | DEC-067 |
| S-25 | Timer colours | amber at 75% of target, red at target | Tenant | G2 Station screens | DEC-067 |
| S-26 | Recall window | 30 min | Branch | G2 Recall | DEC-067 |
| S-27 | Customer screen: ready highlight / safety timeout | 2 s highlight (chime optional) / removed after 15 min | Branch | G2 Ready board | DEC-068 |
| S-28 | Void tone repeats until answered | yes | Branch | G2 Foundations | DEC-066 |

## 3. Tables, pickups and delivery

| # | Setting | Example default | Level | Where it shows | Decision |
|---|---|---|---|---|---|
| S-40 | Table service on/off; tents optional | table service on (secondary); tent number optional | Branch | G3 Dine-in | DEC-054, DEC-057 |
| S-41 | Long-seated table highlight | over 45 min | Branch | G3 Dine-in | DEC-074 |
| S-42 | Split bill limits | up to 10 checks / 2–10 equal parts | Fixed | G3 Split bill | DEC-075 |
| S-43 | Pickup "not collected" after | 20 min from ready | Branch | G3 Pickups | DEC-076 |
| S-44 | "Keep" extends a pickup by | 10 min | Branch | G3 Pickups | DEC-076 |
| S-45 | Phone pickup collect-time slots | as soon as ready (~15 min), then every 15 min | Branch | G3 Phone order | DEC-077 |
| S-46 | Delivery zones: areas, charge, minimum, promise time | Colombo 03 (near): Rs 150, min Rs 1,000, 25–35 min · Nugegoda (Nugegoda, Kirulapone): Rs 250, min Rs 1,500, 35–45 min · Rajagiriya: Rs 300, min Rs 2,000, 40–50 min · Kottawa: not served | Branch | G1 Delivery; G3 Phone order | DEC-077 |
| S-47 | Rider change float | Rs 2,000 | Branch | G3 Dispatch, Settlement | DEC-079 |
| S-48 | Rider settlement difference allowed without a manager | Rs 200 | Branch | G3 Rider settlement | DEC-079 |
| S-49 | Orders per rider trip | 1 (batching is R1.x) | Fixed in R1 | G3 Dispatch | DEC-078 |
| S-50 | Rider with carried-over cash can take new orders | no, until settled | Branch | G3 Dispatch; G4 Day close | DEC-081 |

## 4. Platforms (PickMe Food, Uber Eats)

| # | Setting | Example default | Level | Where it shows | Decision |
|---|---|---|---|---|---|
| S-60 | Commission rate | PickMe Food 22% · Uber Eats 25% | Tenant (per platform, dated) | G3 Platform order; G4 Price lists, Payout report | DEC-036, DEC-082 |
| S-61 | Commission base | net sales after restaurant-funded discounts (alternatives: price-list value; amount the customer paid) | Tenant (per platform) | G3 Platform order; G4 Payout report | DEC-082, V-15 |
| S-62 | Duplicate platform order ID window | 7 days | Tenant | G3 Platform order | DEC-080 |
| S-63 | Platform price list rule | PickMe Food: base price + 15% · Uber Eats: base price + 18%; rounded up to Rs 10 (each price can be set by hand; an item can be left off a platform) | Tenant (per platform) | G4 Price lists | DEC-086 |

## 5. Business day and back office

| # | Setting | Example default | Level | Where it shows | Decision |
|---|---|---|---|---|---|
| S-80 | Business day cut-off | 04:00 (sales after midnight belong to the previous business day) | Branch | G4 Day close, Reports | DEC-051 |
| S-81 | Day close reminder | 23:30 on the POS manager screen | Branch | G4 Day close | DEC-088 |
| S-82 | Day close blockers that a manager may carry over | rider cash (DEC-081); unpaid pay-later orders; uncollected paid pickups | Fixed | G4 Day close | DEC-088 |
| S-83 | Price change effective time | now, or a chosen date and time | Per change | G4 Menu, Price lists | DEC-055 |

## How to confirm
For each row: keep the example, or give the real value and who owns it (owner, branch manager, accountant). Rows marked **Fixed** are product rules; change them only by a new decision.
