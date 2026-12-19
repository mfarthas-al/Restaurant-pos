# 20 · Permission matrix (R1)

Status: design-to-development package (DEC-092) · Rules: DEC-058, DEC-064, DEC-087, DEC-091 · Limits are doc 15 example values until confirmed.

## 1. Roles and levels
| Level | Role | Scope | Doc 03 template it comes from |
|---|---|---|---|
| 4 | Owner | All branches | Owner |
| 3 | Branch manager | Own branch | Branch Mgr |
| 2 | Shift manager | Own branch | Rest. Mgr |
| 1 | Cashier | Own branch | Cashier |
| — | Kitchen screen, customer display | Paired device, one branch, one station | Kitchen (device, no user) |
| — | Platform support | Platform realm, no tenant data except audited recovery (DEC-087, DEC-049) | Super Administrator |

Waiter, Delivery manager, Rider, Inventory manager and Accountant templates from doc 03 are **not used in R1** (riders are records picked from a list, DEC-078; DEC-042 moves rider and waiter apps to R2).

**Enforcement.** The server decides, never the screen: the hub checks POS and kitchen actions, the cloud checks back-office actions. Screens hide what a user cannot do and, where an approval is possible, open the approval sheet (P-14) instead of refusing. Permission codes live in `packages/contracts/permissions.ts`.

## 2. Legend
**Do** = allowed · **Do ≤ limit** = allowed up to the limit shown · **Ask** = allowed only with an approval by another user (P-14) · **Approve** = can approve **someone else's** request within their limit, never their own (DEC-091) · **—** = not allowed.

## 3. Till and kitchen actions (checked on the hub)
| Action | Code | Cashier | Shift manager | Branch manager | Owner |
|---|---|---|---|---|---|
| Sign in with PIN on a paired till | `auth.pin` | Do | Do | Do | Do |
| Open / close own shift | `shift.open`, `shift.close.own` | Do | Do | Do | Do |
| Recount after expected cash is shown | `shift.recount` | Ask | Ask · Approve | Ask · Approve | Ask · Approve |
| Create and edit orders (not-sent lines) | `order.create` | Do | Do | Do | Do |
| View orders, look up, hand over, undo hand-over (2 min) | `order.view`, `order.handover` | Do | Do | Do | Do |
| Send to kitchen (pay-later orders) | `order.send` | Do | Do | Do | Do |
| Take payment, split bill | `payment.take` | Do | Do | Do | Do |
| Remove a recorded card tender | `payment.void` | Ask | Ask · Approve | Ask · Approve | Ask · Approve |
| Apply a "no approval" discount preset | `discount.preset` | Do | Do | Do | Do |
| Manual discount or manager preset | `discount.manual` | Ask | Ask · Approve ≤ 20% | Ask · Approve ≤ 50% | Ask · Approve ≤ 100% |
| Void a sent, unpaid line or order | `order.void` | Ask | Ask · Approve | Ask · Approve | Ask · Approve |
| Refund after payment | `refund.request` | Ask | Ask · Approve | Ask · Approve | Ask · Approve |
| First reprint / later reprints | `receipt.reprint` | Do / Ask | Do / Ask · Approve | Do / Ask · Approve | Do / Ask · Approve |
| Paid-out up to / over Rs 2,000 | `drawer.paid_out` | Do / Ask | Do / Ask · Approve | Do / Ask · Approve | Do / Ask · Approve |
| Safe drop (witness) | `drawer.safe_drop` | Ask | Ask · Approve | Ask · Approve | Ask · Approve |
| Pay-in | `drawer.pay_in` | Do | Do | Do | Do |
| Move table, transfer items, print bill, mark served | `table.manage` | Do | Do | Do | Do |
| Close a paid pickup as not collected / cancel an unpaid one | `pickup.close` | Ask | Ask · Approve | Ask · Approve | Ask · Approve |
| Dispatch: assign rider, hand float, platform hand-over | `delivery.dispatch` | Do | Do | Do | Do |
| Record delivered / failed / try again / bring back | `delivery.update` | Do | Do | Do | Do |
| Cancel a delivery; void a failed COD order | `delivery.cancel` | Ask | Ask · Approve | Ask · Approve | Ask · Approve |
| Settle rider cash (difference ≤ Rs 200) | `rider.settle` | Do | Do | Do | Do |
| Settlement difference over Rs 200 | `rider.settle.short` | Ask | Ask · Approve | Ask · Approve | Ask · Approve |
| Leave cash with a rider at shift close | `rider.leave_cash` | Do | Do | Do | Do |
| Enter a platform order | `order.create` | Do | Do | Do | Do |
| Platform price override (total still differs) | `platform.override` | Ask | Ask · Approve | Ask · Approve | Ask · Approve |
| Platform cancelled after sending | `platform.cancel` | Ask | Ask · Approve | Ask · Approve | Ask · Approve |
| Mark item sold out today on the POS | `availability.set` | Do | Do | Do | Do |
| Open the manager menu | `manager.menu` | — | Do | Do | Do |
| Close the business day | `business_day.close` | — | — | Do | Do |
| Carry over an item at day close | `business_day.carry_over` | — | Approve | Ask · Approve | Ask · Approve |
| Single-manager carry-over (no other manager on duty) | `business_day.carry_over.single` | — | — | Do (flagged, owner notified) | Do (flagged) |
| Mark a single-manager carry-over reviewed | `carry_over.review` | — | — | — | Do |
| Enter card machine totals | `business_day.card_totals` | — | Do | Do | Do |
| **Kitchen screen:** tap done, bump, answer void/cancel, recall with reason, Packing confirm and Mark ready | `kds.use` | device | device | device | device |
| **Customer display:** show numbers | `display.view` | device | device | device | device |

Notes. "Ask · Approve" on a manager row means: when that manager is the **requester** they need another manager; when someone else asks, they can approve. A carry-over is always asked by the person closing the day (branch manager or owner) and approved by a different user at shift manager level or above. **Exception (DEC-093):** if no second manager is on duty, the closing manager confirms that and approves the carry-over with their own PIN. It is recorded as a **single-manager carry-over**, the owner is notified, and it stays on Needs attention until an owner reviews it. No other action has this exception.

## 4. Back-office actions (checked in the cloud)
| Action | Code | Cashier | Shift manager | Branch manager | Owner |
|---|---|---|---|---|---|
| Sign in to the back office | `backoffice.signin` | — | Do | Do | Do |
| Dashboard and reports | `reports.view` | — | Own branch, read | Own branch | All branches |
| Export CSV | `reports.export` | — | — | Own branch | All |
| Platform payouts: view / reconcile | `payouts.view`, `payouts.reconcile` | — | — | Own branch | All |
| Menu items, modifiers, meals: view | `menu.view` | — | — | Do | Do |
| Menu items, modifiers, meals: edit | `menu.edit` | — | — | — | Do |
| Sold out today for own branch | `availability.set` | — | — | Do | Do |
| Price lists, commission rates, scheduled changes | `prices.edit` | — | — | — | Do |
| Discount presets | `discounts.edit` | — | — | — | Do |
| Tax, payment methods, receipt header | `money_config.edit` | — | — | — | Do |
| Users: create, reset PIN, unlock, deactivate, change role | `users.manage` | — | — | Shift managers and cashiers in own branch | Everyone, including other owners |
| Change own role | — | — | — | — | — (nobody) |
| Change own PIN | `auth.pin.change_own` | On the POS with current PIN | same | same | same; a sole owner may also reset from the back office after re-authentication |
| Branch settings: branch rows / business rows | `settings.branch.edit`, `settings.business.edit` | — | — | Branch rows | Both |
| Station routing | `routing.edit` | — | — | Own branch | All |
| Devices and pairing codes | `devices.manage` | — | — | Own branch | All |
| Riders and delivery zones | `delivery.setup` | — | — | Own branch | All |
| Audit log | `audit.view` | — | — | Own branch | All |

## 5. Approval rules (DEC-091)
| Rule | Detail |
|---|---|
| Different person | The approving PIN must belong to a user other than the requester (sole exception: single-manager carry-over, DEC-093). The hub compares user IDs, not roles. Refusal code `APPROVER_IS_REQUESTER`; the sheet says "A different manager must approve" and clears the PIN. |
| Right and limit | The approver must hold the action's approve right and, for discounts, a limit at least the discount requested (`APPROVER_NO_PERMISSION`, `APPROVER_OVER_LIMIT`). Above every approver's limit the action is blocked. |
| Single use | The approval token is for one action on one target (hash of action + target + amount), valid 60 s. |
| Record | Requester, approver, reason, amount, time and device are stored on the document and in the audit log; refused attempts are logged too. |
| Same rule everywhere | Void, refund, manual discount, card tender removal, paid-out over limit, safe drop, recount, later reprints, not-collected close/cancel, delivery cancel, rider shortage, platform override, platform cancel, day-close carry-over. Only exception: single-manager carry-over (DEC-093). |

## 6. User management limits (DEC-087)
- A user can create, reset, unlock, deactivate or change the role of only users **below their own level** (owners: everyone, including other owners).
- Nobody can change their **own** role or deactivate themselves.
- Roles can be given only **below** the giver's level (a branch manager gives Cashier or Shift manager).
- **Owner locked out:** another owner resets; a sole owner resets their own POS PIN from the back office after email + password + one-time code; a lost password is reset by email; if the email is lost too, platform support recovers after an identity check and a 48-hour notice to the registered email and phone. Support never sees or sets a PIN or password. Every step is audited.
- The last active owner of a tenant cannot be deactivated or demoted.

## 7. Tests that prove this matrix
Generated from this table: for every action × role, a hub or cloud API test asserts allowed / refused / needs approval; for every "Ask" action, a test that the requester's own PIN is refused and another approver's PIN works; user-management tests for own account, same level and above, and last owner. These run in CI from milestone M2 onwards (doc 22).
