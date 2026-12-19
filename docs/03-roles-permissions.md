# 03 — User Roles & Permission Matrix

Status: Revised after decision & scope review (2026-12-19) · Release notes (doc 14): all 11 role templates and branch-scoped assignments are R1; TOTP MFA is R2 (DEC-019); waiter handheld and rider app logins are R2 (DEC-042); the platform admin realm is R3 (R1 uses an admin script, DEC-049).

## 1. Model
- **RBAC with scopes.** `user ─< user_role_assignment(role, scope) >─ role ─< role_permission >─ permission`.
- **Scope** = `tenant` (all branches) or a specific `branch_id`. A user can be Cashier at Branch A and Manager at Branch B.
- **Permissions are fixed codes** defined by the application (e.g. `order.void`); roles are tenant-configurable bundles of them. Seeded role templates below.
- **Manager override:** when a user lacks a permission, the POS can request a one-time authorisation by another user's PIN/card who holds it in that branch. The action is audited with both `actor_user_id` and `authorised_by_user_id`.
- **Thresholds:** some permissions take limits (e.g. `discount.manual` max 10% for Cashier role, unlimited for Manager). Stored as `role_permission.constraints` JSON.
- **Platform roles** (Super Administrator, Support, Billing) live in a **separate realm** (platform admin app); they are not tenant users. Support access to a tenant requires time-boxed impersonation grant, logged and visible to the tenant owner.
- Plan **entitlements** sit above permissions: a permission whose module is not in the plan is denied regardless of role.

## 2. Permission catalogue (abridged — full list generated from code in `packages/shared/permissions.ts`)
| Domain | Permissions |
|---|---|
| POS/Orders | `order.create`, `order.edit_own`, `order.edit_any`, `order.hold`, `order.transfer`, `order.void_draft`, `order.void` (post-send), `order.reopen`, `order.price_override`, `order.open_item`, `order.view_all_branch` |
| Discounts | `discount.apply_preset`, `discount.manual` (limit), `discount.coupon`, `discount.remove_service_charge` |
| Payments | `payment.take`, `payment.split`, `payment.pay_later` (on-account), `payment.refund` (limit), `payment.void`, `drawer.no_sale`, `drawer.paid_out`, `drawer.cash_drop` |
| Shift | `shift.open`, `shift.close`, `shift.view_expected` (blind count off), `shift.approve_discrepancy`, `shift.reopen` (never edits; creates adjustment) |
| Tables | `table.manage_layout`, `table.move_merge_split`, `table.assign_waiter`, `reservation.manage` |
| Kitchen | `kds.view`, `kds.bump`, `kds.recall`, `kot.reprint`, `menu.86` (mark unavailable) |
| Delivery | `delivery.create`, `delivery.dispatch`, `delivery.update_status_own` (rider), `delivery.manage_zones`, `rider.manage`, `rider.cash_settle` |
| Menu | `menu.view`, `menu.edit`, `menu.price_change`, `menu.price_approve`, `menu.branch_override` |
| Inventory | `inventory.view`, `inventory.receive`, `inventory.adjust`, `inventory.count`, `inventory.count_approve`, `inventory.transfer`, `inventory.waste`, `recipe.edit`, `inventory.cost_view` |
| Procurement | `supplier.manage`, `purchase.request`, `purchase.approve`, `purchase.order`, `purchase.bill`, `purchase.return` |
| CRM | `customer.view`, `customer.edit`, `customer.export`, `customer.anonymise`, `loyalty.manage` |
| Employees | `employee.view`, `employee.manage`, `role.manage`, `user.reset_credentials` |
| Expenses | `expense.create`, `expense.approve`, `expense.view_all` |
| Reports | `report.sales`, `report.product`, `report.inventory`, `report.operational`, `report.financial`, `report.consolidated`, `report.export` |
| Accounting | `acct.view`, `acct.journal_create`, `acct.journal_post`, `acct.journal_reverse`, `acct.coa_manage`, `acct.period_close`, `acct.period_reopen`, `acct.bank_reconcile`, `acct.ar_manage`, `acct.ap_manage`, `acct.tax_config`, `acct.tax_invoice_issue` |
| Integrations | `integration.qbo_connect`, `integration.mapping_edit`, `integration.sync_run`, `integration.sync_retry` |
| Settings | `settings.branch`, `settings.tenant`, `settings.devices`, `settings.printers`, `settings.tax`, `settings.audit_view` |
| Tenant admin | `branch.manage`, `subscription.view`, `subscription.manage` |

## 3. Seeded role templates × capability matrix
Legend: ● full · ◐ limited/own/with threshold · ○ view only · — none · 🔑 can authorise overrides

| Capability | Owner | Branch Mgr | Rest. Mgr | Cashier | Waiter | Kitchen | Deliv. Mgr | Rider | Inventory Mgr | Accountant |
|---|---|---|---|---|---|---|---|---|---|---|
| Scope default | Tenant | Branch | Branch | Branch | Branch | Branch | Branch | Branch | Branch/Tenant | Tenant |
| Create orders / POS | ● | ● | ● | ● | ● (dine-in) | — | ● (delivery) | — | — | — |
| Take payments | ● | ● | ● | ● | ◐ (if enabled) | — | ◐ | ◐ COD only | — | — |
| Void after send | ●🔑 | ●🔑 | ●🔑 | — | — | — | ◐🔑 delivery | — | — | — |
| Refunds | ●🔑 | ●🔑 | ◐🔑 limit | — | — | — | — | — | — | ○ |
| Manual discount | ●🔑 | ●🔑 | ◐🔑 | ◐ ≤ preset | — | — | — | — | — | — |
| Price override | ● | ● | ◐ | — | — | — | — | — | — | — |
| Drawer no-sale / paid-out | ● | ● | ● | ◐ needs override | — | — | — | — | — | — |
| Shift open/close | ● | ● | ● | ● own | — | — | — | — | — | ○ |
| Approve shift discrepancy | ● | ● | ◐ | — | — | — | — | — | — | ○ |
| Tables layout | ● | ● | ● | ○ | ○ | — | — | — | — | — |
| Move/merge/split tables | ● | ● | ● | ● | ◐ own tables | — | — | — | — | — |
| KDS bump / 86 items | ● | ● | ● | ◐ 86 only | — | ● | — | — | — | — |
| KOT reprint | ● | ● | ● | — | — | ◐ | — | — | — | — |
| Dispatch / assign riders | ● | ● | ● | ◐ | — | — | ● | — | — | — |
| Update delivery status | ● | ● | ● | — | — | — | ● | ◐ own | — | — |
| Rider cash settlement | ● | ● | ● | ◐ receive | — | — | ● | — | — | ○ |
| Menu edit | ● | ◐ branch overrides | ◐ | — | — | — | — | — | — | — |
| Price change | ● | ◐ needs approval | — | — | — | — | — | — | — | — |
| Inventory view / cost | ● | ● | ● | — | — | ◐ qty only | — | — | ● | ○ |
| Stock adjust / waste | ● | ● | ◐ waste | — | — | ◐ waste | — | — | ● | — |
| Stock count approve | ● | ● | — | — | — | — | — | — | ● | — |
| Recipes | ● | ○ | ○ | — | — | ○ | — | — | ● | ○ |
| Suppliers / POs | ● | ◐ request | ◐ request | — | — | — | — | — | ● | ○ |
| Approve POs | ● | ◐ limit | — | — | — | — | — | — | ◐ limit | — |
| Supplier bills / payments | ● | — | — | — | — | — | — | — | ◐ bills | ● |
| Customers | ● | ● | ● | ◐ view/create | ◐ view | — | ● | ◐ own deliveries | — | ○ |
| Customer export/anonymise | ● | — | — | — | — | — | — | — | — | — |
| Employees / roles | ● | ◐ branch staff | — | — | — | — | — | — | — | — |
| Expenses | ● | ●🔑 approve | ◐ create | ◐ paid-out | — | — | — | — | ◐ | ● |
| Sales/ops reports | ● | ● branch | ● branch | ◐ own shift | — | ◐ kitchen | ● delivery | ◐ own | ◐ inventory | ● |
| Financial reports | ● | ◐ branch P&L | — | — | — | — | — | — | — | ● |
| Consolidated reports | ● | — | — | — | — | — | — | — | — | ● |
| Ledger / journals | ○ | — | — | — | — | — | — | — | — | ● |
| Period close / reopen | ● reopen | — | — | — | — | — | — | — | — | ● close |
| Bank reconciliation | ○ | — | — | — | — | — | — | — | — | ● |
| Tax configuration | ● | — | — | — | — | — | — | — | — | ● |
| QuickBooks connect/mapping | ● | — | — | — | — | — | — | — | — | ● |
| Branch / device settings | ● | ◐ devices/printers | ◐ printers | — | — | — | — | — | — | — |
| Subscription / billing | ● | — | — | — | — | — | — | — | — | ○ |
| Audit log view | ● | ◐ branch | — | — | — | — | — | — | — | ● |

**Super Administrator (platform realm):** tenant lifecycle, plans, entitlements, global tax/locale packs, platform health. No access to tenant operational data except through logged, time-boxed support impersonation.

## 4. Segregation-of-duties rules (enforced)
1. A user cannot approve their own shift discrepancy, expense, purchase order, price change or stock count.
2. A user cannot both post and approve a manual journal above the configured threshold (maker-checker).
3. Refund authoriser ≠ cashier requesting, when refund > threshold.
4. Period reopen requires Owner and is audited with reason.

## 5. Authentication patterns per interface
| Interface | Login | Session |
|---|---|---|
| POS terminal | Device registered to branch (device key) + user **PIN** (4–6 digits; NFC/RFID card login is R3, DEC-059); quick user switch | Short idle lock (configurable, e.g. 60 s) |
| Waiter handheld | Device registered + PIN | Idle lock |
| KDS | Device registered to station; no user login required; bump actions attributed to "station" or optional PIN | Persistent |
| Rider app | Phone + password/OTP (OTP via SMS gateway adapter) | 12 h |
| Back office | Email + password, **MFA (TOTP) mandatory** for Owner/Accountant/Admin | 8 h, refresh rotation |
| Platform admin | SSO/MFA, IP allow-list | 1 h |

PINs are only valid on registered devices of the user's branch; rate-limited; lockout after 5 failures.
