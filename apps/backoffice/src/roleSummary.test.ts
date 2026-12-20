import {
  GRANTS,
  PERMISSIONS,
  PERMISSION_CODES,
  ROLE_CODES,
  ROLES,
  type RoleMatrix,
} from '@pos/contracts';
import { describe, expect, it } from 'vitest';
import { rupees, summarise } from './roleSummary';

// The matrix as /v1/roles returns it, from doc 20 and the doc 15 example settings.
const matrix = (limits: RoleMatrix['limits']): RoleMatrix => ({
  roles: ROLE_CODES.map((code) => ({ code, label: ROLES[code].label, level: ROLES[code].level })),
  permissions: PERMISSION_CODES.map((code) => ({
    code,
    label: PERMISSIONS[code].label,
    enforcer: PERMISSIONS[code].enforcer,
    grants: Object.fromEntries(Object.entries(GRANTS[code]).map(([r, g]) => [r, g!.kind])),
  })),
  limits,
});
const EXAMPLE = {
  discountPct: { shift_manager: 20, branch_manager: 50, owner: 100 },
  paidOutOverMinor: 200_000,
  pinAttemptsBeforeLock: 5,
};
const table = (m: RoleMatrix) =>
  summarise(m).map((r) => [
    r.action,
    r.cells.cashier,
    r.cells.shift_manager,
    r.cells.branch_manager,
    r.cells.owner,
  ]);

describe('B-08 roles and limits summary', () => {
  it('matches board B-08 row for row with the doc 15 example settings', () => {
    expect(table(matrix(EXAMPLE))).toEqual([
      ['Take orders and payments', 'Yes', 'Yes', 'Yes', 'Yes'],
      ['Discounts', 'Presets only', 'Up to 20%', 'Up to 50%', 'Any'],
      ['Void a sent item · refund', 'Needs approval', 'Yes', 'Yes', 'Yes'],
      ['Paid-out over Rs 2,000 · safe drop', 'Needs approval', 'Yes', 'Yes', 'Yes'],
      ['Recount a drawer · second reprint', 'Needs approval', 'Yes', 'Yes', 'Yes'],
      ['Platform price override', 'Needs approval', 'Yes', 'Yes', 'Yes'],
      ['Close the business day · ask for a carry-over', 'No', 'No', 'Yes', 'Yes'],
      [
        'Approve someone else’s request (never their own)',
        'No',
        'Yes, within limits',
        'Yes, within limits',
        'Yes',
      ],
      [
        'Back office: reports and payouts',
        'No',
        'Own branch, read only',
        'Own branch',
        'All branches',
      ],
      ['Back office: menu, prices, settings', 'No', 'No', 'Own branch availability', 'Yes'],
      [
        'Back office: users and PINs',
        'No',
        'No',
        'Shift managers and cashiers, own branch',
        'Everyone (not own role)',
      ],
    ]);
  });

  it('follows the settings, not numbers in code', () => {
    const t = table(
      matrix({
        discountPct: { shift_manager: 15, branch_manager: 100, owner: 100 },
        paidOutOverMinor: 350_000,
        pinAttemptsBeforeLock: 3,
      }),
    );
    expect(t[1]).toEqual(['Discounts', 'Presets only', 'Up to 15%', 'Any', 'Any']);
    expect(t[3]![0]).toBe('Paid-out over Rs 3,500 · safe drop');
    expect(t[7]![3]).toBe('Yes');
    expect(
      table(
        matrix({ discountPct: {}, paidOutOverMinor: null, pinAttemptsBeforeLock: null }),
      )[3]![0],
    ).toBe('Paid-out · safe drop');
  });

  it('writes rupee amounts from minor units', () => {
    expect(rupees(200_000)).toBe('Rs 2,000');
    expect(rupees(12_345)).toBe('Rs 123.45');
  });
});
