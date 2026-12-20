import type { GrantKind, PermissionCode, RoleCode, RoleMatrix } from '@pos/contracts';

/**
 * The B-08 "Roles and limits" summary: board rows worked out from the doc 20 grants and the
 * branch settings (doc 15). No answer is typed in here; change a grant or a setting and the
 * words follow.
 */
export type SummaryRow = { action: string; cells: Record<RoleCode, string> };

const approves = (k?: GrantKind) => !!k && k.includes('approve');
const does = (k?: GrantKind) => k === 'do' || !!k?.startsWith('do');
/** Yes when the role can do it or approve it, Needs approval when it must ask, else No. */
const word = (k?: GrantKind) => (approves(k) || k === 'do' ? 'Yes' : k ? 'Needs approval' : 'No');

export function rupees(minor: number): string {
  return `Rs ${(minor / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

export function summarise(m: RoleMatrix): SummaryRow[] {
  const grant = (p: PermissionCode, r: RoleCode) =>
    m.permissions.find((x) => x.code === p)?.grants[r];
  const row = (action: string, f: (r: RoleCode, level: number) => string): SummaryRow => ({
    action,
    cells: Object.fromEntries(m.roles.map((r) => [r.code, f(r.code, r.level)])) as Record<
      RoleCode,
      string
    >,
  });
  const anyApproval = (r: RoleCode) => m.permissions.some((p) => approves(p.grants[r]));
  const pct = m.limits.discountPct;
  const below = (level: number) =>
    m.roles
      .filter((x) => x.level < level)
      .reverse()
      .map((x, i) => (i === 0 ? x.label : x.label.toLowerCase()) + 's');
  const paidOut = m.limits.paidOutOverMinor;

  return [
    row('Take orders and payments', (r) =>
      does(grant('order.create', r)) && does(grant('payment.take', r)) ? 'Yes' : 'No',
    ),
    row('Discounts', (r) => {
      const k = grant('discount.manual', r);
      if (!approves(k)) return grant('discount.preset', r) ? 'Presets only' : 'No';
      const limit = pct[r];
      if (limit === undefined) return 'Yes';
      return limit >= 100 ? 'Any' : `Up to ${limit}%`;
    }),
    row('Void a sent item · refund', (r) => word(grant('order.void', r))),
    row(`Paid-out${paidOut !== null ? ` over ${rupees(paidOut)}` : ''} · safe drop`, (r) =>
      word(grant('drawer.paid_out', r)),
    ),
    row('Recount a drawer · second reprint', (r) => word(grant('shift.recount', r))),
    row('Platform price override', (r) => word(grant('platform.override', r))),
    row('Close the business day · ask for a carry-over', (r) =>
      does(grant('business_day.close', r)) ? 'Yes' : 'No',
    ),
    row('Approve someone else’s request (never their own)', (r) =>
      !anyApproval(r) ? 'No' : (pct[r] ?? 100) >= 100 ? 'Yes' : 'Yes, within limits',
    ),
    row('Back office: reports and payouts', (r) => {
      if (!grant('reports.view', r)) return 'No';
      if (grant('settings.business.edit', r)) return 'All branches';
      return grant('payouts.reconcile', r) ? 'Own branch' : 'Own branch, read only';
    }),
    row('Back office: menu, prices, settings', (r) => {
      if (grant('menu.edit', r) && grant('settings.business.edit', r)) return 'Yes';
      return grant('settings.branch.edit', r) ? 'Own branch availability' : 'No';
    }),
    row('Back office: users and PINs', (r, level) => {
      if (!grant('users.manage', r)) return 'No';
      if (grant('settings.business.edit', r)) return 'Everyone (not own role)';
      return `${below(level).join(' and ')}, own branch`;
    }),
  ];
}
