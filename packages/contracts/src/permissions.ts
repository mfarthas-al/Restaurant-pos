/**
 * Roles, permission codes and the R1 grant matrix (doc 20, DEC-087, DEC-091, DEC-093).
 * The server enforces these; screens only hide what a user cannot do.
 * Limits (discount %, paid-out threshold, rider difference) are branch settings (doc 15),
 * never constants here.
 */

export const ROLES = {
  cashier: { level: 1, label: 'Cashier' },
  shift_manager: { level: 2, label: 'Shift manager' },
  branch_manager: { level: 3, label: 'Branch manager' },
  owner: { level: 4, label: 'Owner' },
} as const;

export type RoleCode = keyof typeof ROLES;
export const ROLE_CODES = Object.keys(ROLES) as RoleCode[];
export const roleLevel = (role: RoleCode): number => ROLES[role].level;

/** Paired devices act without a user: kitchen screens and the customer display. */
export const DEVICE_KINDS = ['till', 'kitchen_screen', 'customer_display'] as const;
export type DeviceKind = (typeof DEVICE_KINDS)[number];

/** Where a permission is checked (doc 19): the branch hub or the cloud. */
export type Enforcer = 'hub' | 'cloud';

export const PERMISSIONS = {
  // Till and kitchen (hub)
  'auth.pin': { enforcer: 'hub', label: 'Sign in with PIN on a paired till' },
  'auth.pin.change_own': { enforcer: 'hub', label: 'Change own PIN' },
  'shift.open': { enforcer: 'hub', label: 'Open own shift' },
  'shift.close.own': { enforcer: 'hub', label: 'Close own shift' },
  'shift.recount': {
    enforcer: 'hub',
    label: 'Recount after expected cash is shown',
    approval: true,
  },
  'order.create': {
    enforcer: 'hub',
    label: 'Create and edit orders (not-sent lines), platform orders',
  },
  'order.view': { enforcer: 'hub', label: 'View and look up orders' },
  'order.handover': { enforcer: 'hub', label: 'Hand over, undo hand-over' },
  'order.send': { enforcer: 'hub', label: 'Send to kitchen (pay-later orders)' },
  'payment.take': { enforcer: 'hub', label: 'Take payment, split bill' },
  'payment.void': { enforcer: 'hub', label: 'Remove a recorded card tender', approval: true },
  'discount.preset': { enforcer: 'hub', label: 'Apply a no-approval discount preset' },
  'discount.manual': {
    enforcer: 'hub',
    label: 'Manual discount or manager preset',
    approval: true,
  },
  'order.void': { enforcer: 'hub', label: 'Void a sent, unpaid line or order', approval: true },
  'refund.request': { enforcer: 'hub', label: 'Refund after payment', approval: true },
  'receipt.reprint': {
    enforcer: 'hub',
    label: 'Reprint (later reprints need approval)',
    approval: true,
  },
  'drawer.paid_out': {
    enforcer: 'hub',
    label: 'Paid-out (over the limit needs approval)',
    approval: true,
  },
  'drawer.safe_drop': { enforcer: 'hub', label: 'Safe drop (witness)', approval: true },
  'drawer.pay_in': { enforcer: 'hub', label: 'Pay-in' },
  'table.manage': { enforcer: 'hub', label: 'Move table, transfer items, print bill, mark served' },
  'pickup.close': {
    enforcer: 'hub',
    label: 'Close a pickup as not collected / cancel unpaid',
    approval: true,
  },
  'delivery.dispatch': { enforcer: 'hub', label: 'Assign rider, hand float, platform hand-over' },
  'delivery.update': {
    enforcer: 'hub',
    label: 'Record delivered / failed / try again / bring back',
  },
  'delivery.cancel': {
    enforcer: 'hub',
    label: 'Cancel a delivery; void a failed COD order',
    approval: true,
  },
  'rider.settle': { enforcer: 'hub', label: 'Settle rider cash within the allowed difference' },
  'rider.settle.short': {
    enforcer: 'hub',
    label: 'Settlement difference over the limit',
    approval: true,
  },
  'rider.leave_cash': { enforcer: 'hub', label: 'Leave cash with a rider at shift close' },
  'platform.override': { enforcer: 'hub', label: 'Platform price override', approval: true },
  'platform.cancel': { enforcer: 'hub', label: 'Platform cancelled after sending', approval: true },
  'availability.set': { enforcer: 'hub', label: 'Mark an item sold out today' },
  'manager.menu': { enforcer: 'hub', label: 'Open the manager menu' },
  'business_day.close': { enforcer: 'hub', label: 'Close the business day' },
  'business_day.carry_over': {
    enforcer: 'hub',
    label: 'Carry over an item at day close',
    approval: true,
  },
  'business_day.carry_over.single': {
    enforcer: 'hub',
    label: 'Single-manager carry-over when no other manager is on duty (DEC-093)',
  },
  'business_day.card_totals': { enforcer: 'hub', label: 'Enter card machine totals' },
  'kds.use': { enforcer: 'hub', label: 'Kitchen screen: tap done, bump, answer, recall, Packing' },
  'display.view': { enforcer: 'hub', label: 'Customer display: show numbers' },
  // Back office (cloud)
  'backoffice.signin': { enforcer: 'cloud', label: 'Sign in to the back office' },
  'reports.view': { enforcer: 'cloud', label: 'Dashboard and reports' },
  'reports.export': { enforcer: 'cloud', label: 'Export CSV' },
  'payouts.view': { enforcer: 'cloud', label: 'Platform payouts: view' },
  'payouts.reconcile': { enforcer: 'cloud', label: 'Platform payouts: reconcile' },
  'menu.view': { enforcer: 'cloud', label: 'Menu items, modifiers, meals: view' },
  'menu.edit': { enforcer: 'cloud', label: 'Menu items, modifiers, meals: edit' },
  'prices.edit': { enforcer: 'cloud', label: 'Price lists, commission rates, scheduled changes' },
  'discounts.edit': { enforcer: 'cloud', label: 'Discount presets' },
  'money_config.edit': { enforcer: 'cloud', label: 'Tax, payment methods, receipt header' },
  'users.manage': {
    enforcer: 'cloud',
    label: 'Users: create, reset PIN, unlock, deactivate, change role',
  },
  'settings.branch.edit': { enforcer: 'cloud', label: 'Branch settings: branch rows' },
  'settings.business.edit': { enforcer: 'cloud', label: 'Branch settings: business rows' },
  'routing.edit': { enforcer: 'cloud', label: 'Station routing' },
  'devices.manage': { enforcer: 'cloud', label: 'Devices and pairing codes' },
  'delivery.setup': { enforcer: 'cloud', label: 'Riders and delivery zones' },
  'audit.view': { enforcer: 'cloud', label: 'Audit log' },
  'carry_over.review': { enforcer: 'cloud', label: 'Mark a single-manager carry-over reviewed' },
} as const satisfies Record<string, { enforcer: Enforcer; label: string; approval?: boolean }>;

export type PermissionCode = keyof typeof PERMISSIONS;
export const PERMISSION_CODES = Object.keys(PERMISSIONS) as PermissionCode[];

/**
 * How a role holds a permission (doc 20 legend):
 * - do: allowed
 * - ask: allowed only with another user's approval (DEC-091)
 * - approve: can approve someone else's request, never their own
 * - ask_approve: needs another approver when asking; can approve others
 * - do_then_ask: allowed up to a setting threshold (first reprint, paid-out limit), then ask
 * Scope: own_branch (default for branch roles) or all_branches (owner).
 */
export type GrantKind =
  'do' | 'ask' | 'approve' | 'ask_approve' | 'do_then_ask' | 'do_then_ask_approve';
export type Grant = {
  kind: GrantKind;
  scope?: 'own_branch' | 'all_branches';
  readOnly?: boolean;
  flagged?: boolean;
};

const g = (kind: GrantKind, extra: Omit<Grant, 'kind'> = {}): Grant => ({ kind, ...extra });
const DO = g('do');
const ASK = g('ask');
const ASK_APPROVE = g('ask_approve');
const DO_ASK = g('do_then_ask');
const DO_ASK_APPROVE = g('do_then_ask_approve');
const OWN = g('do', { scope: 'own_branch' });
const ALL = g('do', { scope: 'all_branches' });

const everyone = (grant: Grant) => ({
  cashier: grant,
  shift_manager: grant,
  branch_manager: grant,
  owner: grant,
});
const askThenApprove = {
  cashier: ASK,
  shift_manager: ASK_APPROVE,
  branch_manager: ASK_APPROVE,
  owner: ASK_APPROVE,
};
const doThenAsk = {
  cashier: DO_ASK,
  shift_manager: DO_ASK_APPROVE,
  branch_manager: DO_ASK_APPROVE,
  owner: DO_ASK_APPROVE,
};
const managersUp = { shift_manager: DO, branch_manager: DO, owner: DO };
const branchMgrUp = { branch_manager: OWN, owner: ALL };
const ownerOnly = { owner: ALL };

/** Doc 20 §3 and §4. A missing role means "not allowed". Devices are handled by device tokens, not roles. */
export const GRANTS: Record<PermissionCode, Partial<Record<RoleCode, Grant>>> = {
  'auth.pin': everyone(DO),
  'auth.pin.change_own': everyone(DO),
  'shift.open': everyone(DO),
  'shift.close.own': everyone(DO),
  'shift.recount': askThenApprove,
  'order.create': everyone(DO),
  'order.view': everyone(DO),
  'order.handover': everyone(DO),
  'order.send': everyone(DO),
  'payment.take': everyone(DO),
  'payment.void': askThenApprove,
  'discount.preset': everyone(DO),
  'discount.manual': askThenApprove,
  'order.void': askThenApprove,
  'refund.request': askThenApprove,
  'receipt.reprint': doThenAsk,
  'drawer.paid_out': doThenAsk,
  'drawer.safe_drop': askThenApprove,
  'drawer.pay_in': everyone(DO),
  'table.manage': everyone(DO),
  'pickup.close': askThenApprove,
  'delivery.dispatch': everyone(DO),
  'delivery.update': everyone(DO),
  'delivery.cancel': askThenApprove,
  'rider.settle': everyone(DO),
  'rider.settle.short': askThenApprove,
  'rider.leave_cash': everyone(DO),
  'platform.override': askThenApprove,
  'platform.cancel': askThenApprove,
  'availability.set': everyone(DO),
  'manager.menu': managersUp,
  'business_day.close': { branch_manager: DO, owner: DO },
  'business_day.carry_over': {
    shift_manager: g('approve'),
    branch_manager: ASK_APPROVE,
    owner: ASK_APPROVE,
  },
  'business_day.carry_over.single': {
    branch_manager: g('do', { flagged: true }),
    owner: g('do', { flagged: true }),
  },
  'business_day.card_totals': managersUp,
  'kds.use': {},
  'display.view': {},
  'backoffice.signin': managersUp,
  'reports.view': {
    shift_manager: g('do', { scope: 'own_branch', readOnly: true }),
    branch_manager: OWN,
    owner: ALL,
  },
  'reports.export': branchMgrUp,
  'payouts.view': branchMgrUp,
  'payouts.reconcile': branchMgrUp,
  'menu.view': { branch_manager: DO, owner: DO },
  'menu.edit': ownerOnly,
  'prices.edit': ownerOnly,
  'discounts.edit': ownerOnly,
  'money_config.edit': ownerOnly,
  // Who may be managed is limited further by level (DEC-087): below your own level; owners manage everyone.
  'users.manage': branchMgrUp,
  'settings.branch.edit': branchMgrUp,
  'settings.business.edit': ownerOnly,
  'routing.edit': branchMgrUp,
  'devices.manage': branchMgrUp,
  'delivery.setup': branchMgrUp,
  'audit.view': branchMgrUp,
  'carry_over.review': ownerOnly,
};

/** Permissions a paired device holds without a user (doc 20 §3, last rows). */
export const DEVICE_GRANTS: Record<DeviceKind, PermissionCode[]> = {
  till: [],
  kitchen_screen: ['kds.use'],
  customer_display: ['display.view'],
};

export function grantFor(role: RoleCode, permission: PermissionCode): Grant | undefined {
  return GRANTS[permission][role];
}

/** Can this role approve someone else's request for this permission? */
export function canApprove(role: RoleCode, permission: PermissionCode): boolean {
  const kind = grantFor(role, permission)?.kind;
  return kind === 'approve' || kind === 'ask_approve' || kind === 'do_then_ask_approve';
}
