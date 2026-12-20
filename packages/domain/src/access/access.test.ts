import { describe, expect, it } from 'vitest';
import { PERMISSION_CODES, ROLE_CODES, canApprove, grantFor, type RoleCode } from '@pos/contracts';
import {
  approvalRequirement,
  carryOverDecision,
  decideApproval,
  recoveryTransition,
  userActionDecision,
  type Manager,
  type ManagedUser,
  type UserAction,
} from './index';

const NUGEGODA = 'b-nugegoda';
const KANDY = 'b-kandy';

const mgr = (id: string, role: RoleCode, branches: string[] | 'all' = [NUGEGODA]): Manager => ({
  userId: id,
  role,
  branchIds: role === 'owner' ? 'all' : branches,
});
const user = (id: string, role: RoleCode, branchId: string | null = NUGEGODA): ManagedUser => ({
  userId: id,
  role,
  branchId: role === 'owner' ? null : branchId,
});

// Board B-08 people (G4 Users).
const dilan = mgr('dilan', 'owner');
const kumari = mgr('kumari', 'branch_manager');
const ruwan = mgr('ruwan', 'shift_manager');
const nimal = mgr('nimal', 'cashier');

const ACTIONS: UserAction[] = ['reset_pin', 'unlock', 'deactivate', 'reactivate', 'change_role'];

describe('who may manage whom (DEC-087)', () => {
  it('a branch manager manages shift managers and cashiers in their branch', () => {
    for (const action of ACTIONS) {
      expect(
        userActionDecision(kumari, user('sanduni', 'cashier'), action, {
          newRole: 'shift_manager',
          activeOwners: 1,
        }),
      ).toEqual({ ok: true });
      expect(
        userActionDecision(kumari, user('ruwan', 'shift_manager'), action, {
          newRole: 'cashier',
          activeOwners: 1,
        }),
      ).toEqual({ ok: true });
    }
  });

  it('nobody manages their own account: "This is you."', () => {
    for (const actor of [dilan, kumari]) {
      for (const action of ACTIONS) {
        const r = userActionDecision(actor, user(actor.userId, actor.role), action, {
          newRole: 'cashier',
          activeOwners: 2,
        });
        expect(r).toEqual({ ok: false, code: 'SELF_MANAGEMENT', message: 'This is you.' });
      }
    }
  });

  it('nobody manages someone at their own level or above: "Above what you can manage."', () => {
    const refused = { ok: false, code: 'ROLE_LIMIT', message: 'Above what you can manage.' };
    for (const action of ACTIONS) {
      expect(
        userActionDecision(kumari, user('dilan', 'owner'), action, {
          newRole: 'cashier',
          activeOwners: 1,
        }),
      ).toEqual(refused);
      expect(
        userActionDecision(kumari, user('other-bm', 'branch_manager'), action, {
          newRole: 'cashier',
          activeOwners: 1,
        }),
      ).toEqual(refused);
    }
  });

  it('owners manage everyone, including other owners', () => {
    for (const action of ACTIONS) {
      expect(
        userActionDecision(dilan, user('kumari', 'branch_manager'), action, {
          newRole: 'shift_manager',
          activeOwners: 2,
        }),
      ).toEqual({ ok: true });
      expect(
        userActionDecision(dilan, user('second-owner', 'owner'), action, {
          newRole: 'branch_manager',
          activeOwners: 2,
        }),
      ).toEqual({ ok: true });
    }
  });

  it('shift managers and cashiers cannot manage users at all', () => {
    for (const actor of [ruwan, nimal]) {
      const r = userActionDecision(actor, user('x', 'cashier'), 'reset_pin', { activeOwners: 1 });
      expect(r).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    }
  });

  it('a branch manager cannot manage people of another branch', () => {
    const r = userActionDecision(kumari, user('kandy-cashier', 'cashier', KANDY), 'reset_pin', {
      activeOwners: 1,
    });
    expect(r).toMatchObject({ ok: false, code: 'FORBIDDEN' });
  });

  it('roles can only be given below your own level (owners give any role)', () => {
    expect(
      userActionDecision(kumari, user('nimal', 'cashier'), 'change_role', {
        newRole: 'branch_manager',
        activeOwners: 1,
      }),
    ).toEqual({
      ok: false,
      code: 'ROLE_LIMIT',
      message: 'Above what you can manage.',
    });
    expect(
      userActionDecision(kumari, user('nimal', 'cashier'), 'change_role', {
        newRole: 'shift_manager',
        activeOwners: 1,
      }),
    ).toEqual({ ok: true });
    expect(
      userActionDecision(dilan, user('kumari', 'branch_manager'), 'change_role', {
        newRole: 'owner',
        activeOwners: 1,
      }),
    ).toEqual({ ok: true });
  });

  it('creating a user follows the same level rule', () => {
    expect(
      userActionDecision(kumari, null, 'create', {
        newRole: 'cashier',
        branchId: NUGEGODA,
        activeOwners: 1,
      }),
    ).toEqual({ ok: true });
    expect(
      userActionDecision(kumari, null, 'create', {
        newRole: 'shift_manager',
        branchId: NUGEGODA,
        activeOwners: 1,
      }),
    ).toEqual({ ok: true });
    expect(
      userActionDecision(kumari, null, 'create', {
        newRole: 'branch_manager',
        branchId: NUGEGODA,
        activeOwners: 1,
      }),
    ).toMatchObject({ ok: false, code: 'ROLE_LIMIT' });
    expect(
      userActionDecision(kumari, null, 'create', {
        newRole: 'cashier',
        branchId: KANDY,
        activeOwners: 1,
      }),
    ).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    expect(
      userActionDecision(dilan, null, 'create', { newRole: 'owner', activeOwners: 1 }),
    ).toEqual({ ok: true });
  });

  it('the last active owner cannot be deactivated or demoted', () => {
    const second = user('second-owner', 'owner');
    const blocked = { ok: false, code: 'LAST_OWNER', message: 'The last owner can’t be removed.' };
    const other = mgr('other-owner', 'owner');
    expect(userActionDecision(other, second, 'deactivate', { activeOwners: 1 })).toEqual(blocked);
    expect(
      userActionDecision(other, second, 'change_role', {
        newRole: 'branch_manager',
        activeOwners: 1,
      }),
    ).toEqual(blocked);
    expect(userActionDecision(other, second, 'deactivate', { activeOwners: 2 })).toEqual({
      ok: true,
    });
  });

  it('a role change needs a different role', () => {
    expect(
      userActionDecision(kumari, user('nimal', 'cashier'), 'change_role', {
        newRole: 'cashier',
        activeOwners: 1,
      }),
    ).toMatchObject({
      ok: false,
      code: 'VALIDATION_FAILED',
    });
  });
});

describe('sole-owner PIN reset (DEC-087 recovery path 2)', () => {
  it('a sole owner may reset their own PIN, only after re-authentication', () => {
    const me = user('dilan', 'owner');
    expect(
      userActionDecision(dilan, me, 'reset_own_pin', { activeOwners: 1, reauthenticated: true }),
    ).toEqual({ ok: true });
    expect(
      userActionDecision(dilan, me, 'reset_own_pin', { activeOwners: 1, reauthenticated: false }),
    ).toMatchObject({
      ok: false,
      code: 'REAUTH_REQUIRED',
    });
  });

  it('with another owner, that owner resets it instead', () => {
    expect(
      userActionDecision(dilan, user('dilan', 'owner'), 'reset_own_pin', {
        activeOwners: 2,
        reauthenticated: true,
      }),
    ).toMatchObject({
      ok: false,
      code: 'SELF_MANAGEMENT',
    });
  });

  it('nobody else resets their own PIN from the back office', () => {
    expect(
      userActionDecision(kumari, user('kumari', 'branch_manager'), 'reset_own_pin', {
        activeOwners: 1,
        reauthenticated: true,
      }),
    ).toMatchObject({
      ok: false,
      code: 'SELF_MANAGEMENT',
    });
  });
});

describe('approval requirement (doc 20)', () => {
  it('"do" is allowed, "ask" needs another person, a missing grant is refused', () => {
    expect(approvalRequirement('cashier', 'order.create')).toBe('allowed');
    expect(approvalRequirement('cashier', 'order.void')).toBe('needs_approval');
    expect(approvalRequirement('branch_manager', 'order.void')).toBe('needs_approval'); // ask_approve: never own approval
    expect(approvalRequirement('cashier', 'menu.edit')).toBe('refused');
  });

  it('"do, then ask" is allowed under the setting threshold and needs approval above it', () => {
    expect(approvalRequirement('cashier', 'receipt.reprint', { overThreshold: false })).toBe(
      'allowed',
    );
    expect(approvalRequirement('cashier', 'receipt.reprint', { overThreshold: true })).toBe(
      'needs_approval',
    );
    expect(approvalRequirement('shift_manager', 'drawer.paid_out', { overThreshold: true })).toBe(
      'needs_approval',
    );
  });

  it('agrees with the grant matrix for every role and permission', () => {
    for (const role of ROLE_CODES)
      for (const p of PERMISSION_CODES) {
        const kind = grantFor(role, p)?.kind;
        const r = approvalRequirement(role, p, { overThreshold: true });
        if (!kind || kind === 'approve') expect(r, `${role} ${p}`).toBe('refused');
        else if (kind === 'do') expect(r, `${role} ${p}`).toBe('allowed');
        else expect(r, `${role} ${p}`).toBe('needs_approval');
      }
  });
});

describe('deciding an approval (DEC-091)', () => {
  const limits = { discountPercent: { shift_manager: 20, branch_manager: 50, owner: 100 } };
  const approverOf = (id: string, role: RoleCode) => ({
    userId: id,
    role,
    active: true,
    locked: false,
  });

  it('the requester can never approve their own request', () => {
    expect(
      decideApproval({
        action: 'order.void',
        requesterId: 'ruwan',
        approver: approverOf('ruwan', 'shift_manager'),
        limits,
      }),
    ).toEqual({
      ok: false,
      code: 'APPROVER_IS_REQUESTER',
      message: 'A different manager must approve.',
    });
  });

  it('the approver needs the right to approve', () => {
    expect(
      decideApproval({
        action: 'order.void',
        requesterId: 'nimal',
        approver: approverOf('sanduni', 'cashier'),
        limits,
      }),
    ).toMatchObject({ ok: false, code: 'APPROVER_NO_PERMISSION' });
    expect(
      decideApproval({
        action: 'order.void',
        requesterId: 'nimal',
        approver: approverOf('kumari', 'branch_manager'),
        limits,
      }),
    ).toEqual({ ok: true });
  });

  it('a locked or deactivated approver cannot approve', () => {
    expect(
      decideApproval({
        action: 'order.void',
        requesterId: 'nimal',
        approver: { ...approverOf('kumari', 'branch_manager'), locked: true },
        limits,
      }),
    ).toMatchObject({ ok: false, code: 'PIN_LOCKED' });
    expect(
      decideApproval({
        action: 'order.void',
        requesterId: 'nimal',
        approver: { ...approverOf('kumari', 'branch_manager'), active: false },
        limits,
      }),
    ).toMatchObject({ ok: false, code: 'APPROVER_NO_PERMISSION' });
  });

  it('a manual discount above the approver’s limit (S-01, a setting) is refused', () => {
    const base = { action: 'discount.manual' as const, requesterId: 'nimal', limits };
    expect(
      decideApproval({
        ...base,
        approver: approverOf('ruwan', 'shift_manager'),
        discountPercent: 20,
      }),
    ).toEqual({ ok: true });
    expect(
      decideApproval({
        ...base,
        approver: approverOf('ruwan', 'shift_manager'),
        discountPercent: 25,
      }),
    ).toMatchObject({
      ok: false,
      code: 'APPROVER_OVER_LIMIT',
    });
    expect(
      decideApproval({
        ...base,
        approver: approverOf('kumari', 'branch_manager'),
        discountPercent: 25,
      }),
    ).toEqual({ ok: true });
    // limits come from settings, so other values change the answer
    expect(
      decideApproval({
        ...base,
        approver: approverOf('ruwan', 'shift_manager'),
        discountPercent: 25,
        limits: { discountPercent: { shift_manager: 30 } },
      }),
    ).toEqual({ ok: true });
  });

  it('for every approval action, the requester’s own PIN is refused whatever their role', () => {
    for (const p of PERMISSION_CODES)
      for (const role of ROLE_CODES) {
        if (!canApprove(role, p)) continue;
        expect(
          decideApproval({
            action: p,
            requesterId: 'same',
            approver: approverOf('same', role),
            limits,
          }),
          `${role} ${p}`,
        ).toMatchObject({ code: 'APPROVER_IS_REQUESTER' });
      }
  });
});

describe('carry-over approval (DEC-088, DEC-091, DEC-093)', () => {
  it('with another manager on duty, a different manager must approve', () => {
    expect(
      carryOverDecision({ requester: kumari, otherManagerOnDuty: true, approverId: 'kumari' }),
    ).toMatchObject({
      ok: false,
      code: 'APPROVER_IS_REQUESTER',
    });
    expect(
      carryOverDecision({ requester: kumari, otherManagerOnDuty: true, approverId: 'ruwan' }),
    ).toEqual({
      ok: true,
      singleManager: false,
    });
  });

  it('alone, a branch manager or owner may carry over alone: flagged and the owner is told', () => {
    expect(carryOverDecision({ requester: kumari, otherManagerOnDuty: false })).toEqual({
      ok: true,
      singleManager: true,
      notifyOwner: true,
    });
    expect(carryOverDecision({ requester: dilan, otherManagerOnDuty: false })).toMatchObject({
      ok: true,
      singleManager: true,
    });
  });

  it('a shift manager or cashier alone cannot', () => {
    expect(carryOverDecision({ requester: ruwan, otherManagerOnDuty: false })).toMatchObject({
      ok: false,
      code: 'FORBIDDEN',
    });
    expect(carryOverDecision({ requester: nimal, otherManagerOnDuty: false })).toMatchObject({
      ok: false,
      code: 'FORBIDDEN',
    });
  });
});

describe('owner recovery by vendor support (DEC-087 path 4)', () => {
  const t0 = new Date('2026-12-21T09:00:00Z');
  const h = (n: number) => new Date(t0.getTime() + n * 3_600_000);

  it('open → waiting only after the identity check, with a 48-hour notice', () => {
    expect(
      recoveryTransition(
        { status: 'open' },
        { type: 'identity_checked', by: 'support:anu', at: t0 },
      ),
    ).toEqual({
      ok: true,
      next: {
        status: 'waiting',
        identityCheckedBy: 'support:anu',
        noticeSentAt: t0,
        eligibleAt: h(48),
      },
    });
  });

  it('cannot complete before the notice period ends', () => {
    const waiting = {
      status: 'waiting' as const,
      identityCheckedBy: 'support:anu',
      noticeSentAt: t0,
      eligibleAt: h(48),
    };
    expect(recoveryTransition(waiting, { type: 'complete', at: h(47) })).toMatchObject({
      ok: false,
      code: 'TOO_EARLY',
    });
    expect(recoveryTransition(waiting, { type: 'complete', at: h(48) })).toMatchObject({
      ok: true,
      next: { status: 'completed', completedAt: h(48) },
    });
  });

  it('the owner can stop it during the notice (rejected); finished cases cannot change', () => {
    const waiting = {
      status: 'waiting' as const,
      identityCheckedBy: 'support:anu',
      noticeSentAt: t0,
      eligibleAt: h(48),
    };
    expect(recoveryTransition(waiting, { type: 'reject', at: h(5) })).toMatchObject({
      ok: true,
      next: { status: 'rejected' },
    });
    expect(recoveryTransition({ status: 'open' }, { type: 'complete', at: h(100) })).toMatchObject({
      ok: false,
      code: 'INVALID_STATE',
    });
    expect(
      recoveryTransition({ status: 'completed' }, { type: 'reject', at: h(100) }),
    ).toMatchObject({ ok: false, code: 'INVALID_STATE' });
    expect(
      recoveryTransition({ status: 'rejected' }, { type: 'identity_checked', by: 'x', at: h(1) }),
    ).toMatchObject({
      ok: false,
      code: 'INVALID_STATE',
    });
  });
});
