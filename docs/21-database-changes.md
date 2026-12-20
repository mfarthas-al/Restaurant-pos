# 21 · Database changes since doc 05 (DEC-055 to DEC-091)

Status: design-to-development package (DEC-092) · Base: doc 05 conventions (UUIDv7, `tenant_id` + RLS, money in `_minor` BIGINT, `TIMESTAMPTZ`, never delete documents) · Doc 05 table names keep their module prefix as a naming guide (DEC-015).

**Store:** **Hub** = branch SQLite (operational, single writer, DEC-006) and synced to the cloud as a read copy · **Cloud** = Postgres only · **Snapshot** = cloud master data delivered to the hub as a versioned read-only document (DEC-008). Every hub table also exists in the cloud (same columns) as the synced copy.

These changes are applied in the **first migrations** (there is no database yet); "change" means "different from doc 05".

## 0. Database roles and row-level security (confirmed in M1, 2026-12-21)
| Connection | Role | Rights | Checked by |
|---|---|---|---|
| Cloud API (`apps/api`, `DATABASE_URL`) | `pos_app` | Login only: **not a superuser, no BYPASSRLS, cannot create roles, member of no other role, owns no table**. Granted only the table rights it needs (append-only tables: select and insert) | The API runs `assertSafeAppRole` at start-up and **refuses to start** otherwise (`packages/db/src/role-check.ts`) |
| Isolation and seed tests (`db.app`) | `pos_app` | Same role as the API | `isolation.test.ts` (19 tests) |
| Migrations, seed, test set-up (`DATABASE_ADMIN_URL`) | `pos_admin` (local container superuser) | Owns every table; never used by a running app | — |
| Branch hub (`apps/hub`) | — | Does not connect to Postgres: it keeps branch state in its own SQLite file (DEC-006) and reaches the cloud through the sync API from M3 | — |

- **Every tenant table has RLS enabled and FORCED** from migration 0001. The isolation suite finds every table with a `tenant_id` column and fails if one lacks RLS, FORCE or an isolation fixture.
- **Tests that fail if the app role could bypass RLS:** the role-safety check passes for `pos_app` and fails for the admin role; `pos_app` owns no table; with `row_security = off` a filtered query errors instead of returning other tenants' rows; `pos_app` cannot disable or un-force RLS, drop a policy, `SET ROLE` to the admin or create a role with BYPASSRLS.
- **Lookups before the tenant is known (M2, migration 0002).** A sign-in arrives with only an email, and a cookie or reset link with only a token, so RLS hides every row. Three `SECURITY DEFINER` functions (`auth_login_lookup`, `auth_session_lookup`, `auth_password_reset_lookup`) return **only the tenant ID and the row ID**; everything else is then read under that tenant's RLS scope. The last-owner check (`ensure_tenant_keeps_owner`, a trigger, not callable by the app) is the only other one. A test fails if any other `SECURITY DEFINER` function appears.
- **M2 tables (0002):** `auth_session`, `one_time_code`, `password_reset` (tokens and codes stored only as SHA-256), `approval` (append-only, CHECK `requested_by <> approved_by`), `override_token` (single use, 60 s), `account_recovery` (read-only for the app; 48-hour notice enforced by CHECK). The last active owner cannot be deactivated, demoted or removed (checked at commit, so a swap in one transaction works).
- When the cloud is hosted (M14), the same split applies: the migration role is separate from the application role, and the application role is created with the same restrictions.

## 1. Versioned configuration (DEC-055, DEC-085, DEC-086, DEC-090)
| Change | Decision | Store |
|---|---|---|
| New `cfg.config_version(id, tenant_id, branch_id NULL, kind, parent_id, version_no, effective_from, definition JSONB, created_by, created_at)` with `kind` ∈ tax_rule, charge, discount_preset, payment_method, rounding_policy, receipt_header, routing, delivery_zone, settings. Unique `(tenant_id, kind, parent_id, version_no)`. Rows are never updated or deleted (trigger) | DEC-055 | Cloud → Snapshot |
| Price lists get real version rows: `cat.price_list(id, tenant_id, name, channel[base\|pickme\|uber_eats], archived_at)`; new `cat.price_list_version(id, price_list_id, version_no, rule JSONB {markupPct, roundToMinor, direction}, effective_from, created_by, created_at)`; `cat.price_list_item` becomes `(price_list_version_id, variant_id, price_minor, source[base\|rule\|manual], listed BOOL)` | DEC-086 | Cloud → Snapshot |
| New `cat.commission_rate(id, tenant_id, platform, rate NUMERIC(9,6), base_kind[net_after_restaurant_discounts\|price_list_value\|customer_paid], effective_from, created_by)` | DEC-082, DEC-086 | Cloud → Snapshot |
| Catalog edits are versioned: add `version_no` and `effective_from` to `cat.product`, `cat.modifier_group`, `cat.combo_group`; new `cat.catalog_change(id, tenant_id, entity_type, entity_id, version_no, before JSONB, after JSONB, effective_from, created_by, created_at)` | DEC-085 | Cloud |
| New `cfg.scheduled_change(id, tenant_id, kind, target_id, version_id, effective_from, status[scheduled\|applied\|cancelled], created_by)`; scheduled versions are included in hub snapshots ahead of time | DEC-055, DEC-086 | Cloud → Snapshot |
| `core.setting` replaced by `config_version` kind `settings` (whole settings document per branch/tenant per version, applies from the next shift); new `cfg.setting_confirmation(tenant_id, branch_id NULL, key, value JSONB, confirmed_by, confirmed_at)` | DEC-084, DEC-090 | Cloud → Snapshot |
| Documents store the versions they used: `ord.order.price_list_version_id`, `ord.order.settings_version_id`, `ord.order.commission_rate_id`; `ord.order_adjustment.preset_version_id`; `pay.payment.method_version_id`; `sft.shift.settings_version_id`; `kit.kot.routing_version_id` | DEC-052, DEC-055 | Hub |

## 2. Orders, lines and kitchen (DEC-056 to DEC-075)
| Change | Decision | Store |
|---|---|---|
| `core.order_type.code` limited to `dine_in`, `takeaway`, `delivery`; `ord.order.channel` ∈ counter, table, phone, pickme, uber_eats; new `ord.order.dine_in_mode[pay_first\|table_service]`, `call_number` (short, daily reset; separate from the gapless receipt number), `tent_number NULL` | DEC-057 | Hub |
| New `ord.order_line_event(id, tenant_id, line_id, kind[added\|changed\|removed\|voided\|refunded\|transferred], before JSONB, after JSONB, actor_id, approver_id NULL, reason, at)`: edit history without voids for not-sent lines | DEC-056 | Hub |
| `ord.order.payment_locked_at NULL` (lines locked while payment is in progress) | DEC-056 | Hub |
| `pay.payment.approval_code` required for card (CHECK `method_type <> 'card' OR approval_code IS NOT NULL`); new `pay.payment.card_terminal_id` (which card machine, from the till) | DEC-060, DEC-088 | Hub |
| Meal components: `ord.order_line.is_meal_component BOOL`, `combo_group_id NULL`, `standalone_price_minor` (basis used for allocation); `revenue_allocation_minor` (doc 05) holds the share; CHECK children sum = parent bundle price | DEC-061 | Hub |
| `cat.combo_group` adds `is_required`, `included_variant_id`, `sort`; `combo_group_item.upcharge_minor` (exists) | DEC-061, DEC-086 | Cloud → Snapshot |
| `cat.modifier_group.selection` gains `remove` (choose one / several / remove); `cat.modifier_option.kitchen_name` | DEC-086 | Cloud → Snapshot |
| `ord.order_line.allergy_flags TEXT[]`, `allergy_note` | DEC-072 | Hub |
| `kit.kot.kind` values become `new\|addon\|void\|cancel\|recalled\|reprint` (no `modify`); add `kitchen_answer[not_started\|waste] NULL`, `answered_by_device`, `answered_at`, `routed_to[screen\|backup_printer\|make_here]`, `print_mark`, `bumped_at`, `recall_reason`, `recalled_at` | DEC-065, 066, 067, 071 | Hub |
| New `kit.kds_action(id UUID PK, tenant_id, device_id, kot_id, action, payload JSONB, at)`: client-generated action ids make offline replays idempotent | DEC-065 | Hub |
| New `kit.order_part(order_id, station_id, kind[screen\|printer], done_at, confirmed_by_device NULL)` for Packing progress and printer-based confirmation | DEC-070 | Hub |
| `kit.kitchen_station` adds `kind[screen\|printer\|screen_printer]`, `backup_printer_device_id`; routing rules gain category-first + item exceptions (as data in `config_version` kind routing) | DEC-069, DEC-070 | Cloud → Snapshot |
| New `core.device_heartbeat(device_id, last_seen_at)` (hub memory + table) for 30 s failover | DEC-065 | Hub |
| New `core.device_pairing_code(id, tenant_id, branch_id, code_hash, device_kind, station_id NULL, expires_at, created_by, used_at, used_by_device)` | DEC-069 | Cloud → Hub (command) |
| `ord.order` adds `ready_at`, `handed_over_at`, `handover_undone_at`, `served_at` (tents and tables) | DEC-067, 068, 074 | Hub |
| `ord.check` adds `label` (A–J), `service_charge_minor`, `rounding_minor`, `takes_rounding BOOL`; `ord.order.split_mode[none\|items\|equal]`, `split_parts` | DEC-075 | Hub |
| `ord.receipt.copy_no` (reprint n), `approved_by` for later reprints | DEC-058 | Hub |
| `sft.shift` adds `first_count_minor`, `first_count_at`, `recount_minor`, `recount_at`, `recount_approved_by`, `variance_note` | DEC-058, DEC-062 | Hub |
| Discount preset windows (days, times, dates, branches, approval needed) live in the preset version `definition` | DEC-063 | Cloud → Snapshot |

## 3. Pickups, phone orders, delivery, riders, platforms (DEC-076 to DEC-083)
| Change | Decision | Store |
|---|---|---|
| `ord.order` adds `collect_at NULL`, `keep_until NULL`, `not_collected_at NULL`, `pay_later_method[cash_on_delivery\|card_on_delivery\|pay_at_collection\|bank_transfer] NULL` | DEC-076, DEC-077 | Hub |
| `crm.customer.sms_opt_in BOOL` (default false; replaces generic `marketing_consent` for SMS) | DEC-077 | Hub → Cloud |
| `dlv.delivery` adds `float_minor`, `attempt_no`, `failure_reason[not_answering\|wrong_address\|refused\|rider_problem]`, `previous_rider_id` | DEC-078 | Hub |
| New `dlv.rider_cash_movement(id, tenant_id, branch_id, rider_id, kind[float_out\|cod_collected\|settlement\|left_with_rider\|carry_over_out\|carry_over_in\|adjustment], amount_minor, business_date, shift_id NULL, drawer_id NULL, delivery_id NULL, settlement_id NULL, carry_over_id NULL, actor_id, approver_id NULL, at)`; a rider's balance is the sum. `dlv.rider.cash_on_hand_minor` becomes a cached value, rebuilt from movements | DEC-079, DEC-081 | Hub |
| `dlv.rider_settlement` adds `float_minor`, `cod_minor`, `counted_denoms JSONB`, `approved_by NULL`, `reason NULL` | DEC-079 | Hub |
| `sft.drawer_transaction.type` adds `float_out` (with `rider_id`) | DEC-081 | Hub |
| `ord.order.external_ref` (platform order ID) + index `(tenant_id, channel, external_ref, created_at)`; the 7-day duplicate check runs on the hub inside the create transaction | DEC-080 | Hub |
| `ord.order` adds `platform_tablet_total_minor`; `ord.order_adjustment.kind` adds `platform_promotion` (with `funder[platform\|restaurant]`) and `price_adjustment` (with `reason`, `authorised_by`) | DEC-080, DEC-082 | Hub |
| `ord.order.void_reason_code` adds `platform_cancelled`, `delivery_failed`, `not_collected` | DEC-076, 078, 083 | Hub |
| New `pay.platform_payout_check(id, tenant_id, branch_id, platform, week_start, week_end, expected_minor, received_minor, statement_ref, difference_minor, note, reconciled_by, reconciled_at)` + `payout_check_line(check_id, order_id, kind, value_minor, expected_payout_minor)` | DEC-083, DEC-089 | Cloud |

## 4. Business day, approvals, users (DEC-087 to DEC-091)
| Change | Decision | Store |
|---|---|---|
| New `sft.carry_over(id, tenant_id, branch_id, from_business_date, to_business_date, kind[rider_cash\|unpaid_order\|uncollected_pickup], ref_type, ref_id, amount_minor, reason, requested_by, approved_by, single_manager BOOL, owner_notified_at NULL, reviewed_by NULL, reviewed_at NULL, created_at, cleared_at NULL, repeat_count)`; CHECK `single_manager OR requested_by <> approved_by` (when `single_manager`, `approved_by = requested_by`) | DEC-081, DEC-088, DEC-091, DEC-093 | Hub (review fields set in the cloud and synced down as a command) |
| New `pay.card_terminal(id, tenant_id, branch_id, name, acquirer, drawer_id, active)` (S-13) | DEC-088 | Cloud → Snapshot |
| New `sft.card_terminal_total(id, tenant_id, business_day_id, terminal_id, pos_total_minor, entered_total_minor, difference_minor, entered_by, entered_at)` | DEC-088 | Hub |
| `sft.business_day` adds `checklist JSONB`, `cash_to_bank_minor`, `floats_kept_minor`, `card_difference_minor` | DEC-088 | Hub |
| New `aud.approval(id, tenant_id, branch_id, action, target_type, target_id, amount_minor NULL, reason, requested_by, approved_by, device_id, at)`; CHECK `requested_by <> approved_by`; documents reference `approval_id`; refused attempts go to `aud.audit_log` with `action = 'approval.refused'` | DEC-091 | Hub (and cloud for back-office approvals) |
| `core.role.level SMALLINT` (1 cashier · 2 shift manager · 3 branch manager · 4 owner); R1 roles are the four system templates | DEC-087 | Cloud → Snapshot |
| `core.app_user` adds `pin_must_change BOOL`, `pin_failed_attempts`, `pin_locked_at`, `pin_set_at`, `deactivated_at`; trigger: the last active owner cannot be deactivated or demoted | DEC-087 | Cloud → Snapshot (PIN hashes) and Hub (attempt counter, lock) |
| New `plat.account_recovery(id, tenant_id, user_id, identity_checked_by, identity_evidence_ref, notice_sent_at, eligible_at, completed_at, status[open\|waiting\|completed\|rejected])` (platform realm) | DEC-087 | Cloud |
| `cat.availability_86.unavailable_until` defaults to the end of the business day ("sold out today") | DEC-086 | Hub (set on POS/KDS) and Cloud (command) |

## 5. Unchanged on purpose
Ledger, inventory, procurement, expenses, tax invoice and integration tables stay as doc 05 designs them and are created in R2/R3 (doc 14). R1 tables keep the foreign keys they will need (doc 14 §4).

## 6. Migration order (first build)
1. Tenancy, identity, roles with levels, devices and pairing codes, audit log, approvals, config versions (M1–M3).
2. Catalog with versions, price lists with versions and rules, commission rates, combos, modifiers, routing, stations, card terminals, zones, settings versions (M4).
3. Hub schema: orders, lines and line events, adjustments, checks, payments, receipts, kitchen tickets, KDS actions, order parts, shifts, drawer transactions (M5–M7).
4. Tables and sessions (M8); customers cache (M9); deliveries, riders, rider cash movements, settlements (M10).
5. Business days, carry-overs, card terminal totals (M11); payout checks (M12).

Each migration ships with RLS policies, a seed for the Nugegoda sample data used in the designs, and a test that the same migration produces the same columns in SQLite (hub) and Postgres (cloud) for hub tables.
