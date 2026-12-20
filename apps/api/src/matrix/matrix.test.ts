import { hashPassword, hashPin } from '@pos/auth';
import {
  GRANTS,
  PERMISSION_CODES,
  ROLE_CODES,
  canApprove,
  uuidv7,
  type PermissionCode,
  type RoleCode,
} from '@pos/contracts';
import { SEED } from '@pos/db/seed';
import { approvalRequirement } from '@pos/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signInAs, startHarness, type Client, type Harness } from '../testing/harness';

/**
 * Doc 20 permission matrix as API tests (doc 22 M2). A separate "Matrix" branch holds two people
 * of every role (A asks, B approves), each with their own PIN, so every answer is checked through
 * the real endpoints. Hub-only actions are approved through the same rules on the hub from M3.
 */
type Person = { id: string; role: RoleCode; email: string; pin: string };
const PASSWORD = 'matrix test password';

describe('doc 20 permission matrix through the API', () => {
  let h: Harness;
  let branch: string;
  const people: Record<'A' | 'B', Record<RoleCode, Person>> = { A: {} as never, B: {} as never };
  const clients: Partial<Record<RoleCode, Client>> = {};

  beforeAll(async () => {
    h = await startHarness();
    branch = uuidv7();
    await h.db.admin.query(
      `insert into branch (id, tenant_id, code, name) values ($1, $2, 'MATRIX', 'Matrix')`,
      [branch, SEED.demoTenant],
    );
    const pw = await hashPassword(PASSWORD);
    let n = 0;
    for (const side of ['A', 'B'] as const) {
      for (const role of ROLE_CODES) {
        const p: Person = {
          id: uuidv7(),
          role,
          email: `${role}.${side.toLowerCase()}@matrix.pos.local`,
          pin: String(7100 + ++n),
        };
        people[side][role] = p;
        await h.db.admin.query(
          `insert into app_user (id, tenant_id, display_name, email, password_hash, pin_hash) values ($1, $2, $3, $4, $5, $6)`,
          [p.id, SEED.demoTenant, `${role} ${side}`, p.email, pw, await hashPin(p.pin)],
        );
        await h.db.admin.query(
          `insert into user_role_assignment (id, tenant_id, user_id, role_id, branch_id)
           values ($1, $2, $3, (select id from role where tenant_id = $2 and code = $4), $5)`,
          [uuidv7(), SEED.demoTenant, p.id, role, role === 'owner' ? null : branch],
        );
      }
    }
    for (const role of ['shift_manager', 'branch_manager', 'owner'] as const) {
      clients[role] = await signInAs(h, people.A[role].email, PASSWORD);
    }
  }, 120_000);
  afterAll(async () => {
    await h?.close();
  });

  it('cashiers cannot sign in to the back office; every other role can (backoffice.signin)', async () => {
    const r = await h
      .client()
      .post('/auth/login', { email: people.A.cashier.email, password: PASSWORD });
    expect(r.status).toBe(403);
    expect(Object.keys(clients).sort()).toEqual(['branch_manager', 'owner', 'shift_manager']);
  });

  it('every role holds exactly the doc 20 grant for every permission (/v1/me)', async () => {
    for (const role of ['shift_manager', 'branch_manager', 'owner'] as const) {
      const me = (await clients[role]!.get('/me')).body;
      for (const p of PERMISSION_CODES) {
        expect({ role, p, kind: me.permissions[p] }).toEqual({
          role,
          p,
          kind: GRANTS[p][role]?.kind,
        });
      }
    }
  });

  it('users.manage: branch manager and owner reach B-08; shift manager is refused', async () => {
    expect((await clients.shift_manager!.get('/users')).status).toBe(403);
    expect((await clients.branch_manager!.get('/users')).status).toBe(200);
    expect((await clients.owner!.get('/users')).status).toBe(200);
  });

  it('users.manage limits by level for every manager role × target role (DEC-087)', async () => {
    for (const actor of ['branch_manager', 'owner'] as const) {
      for (const target of ROLE_CODES) {
        const r = await clients[actor]!.post(`/users/${people.B[target].id}/unlock`);
        const allowed = actor === 'owner' || target === 'cashier' || target === 'shift_manager';
        expect({ actor, target, status: r.status, code: r.body.code }).toEqual({
          actor,
          target,
          status: allowed ? 200 : 403,
          code: allowed ? undefined : 'ROLE_LIMIT',
        });
      }
    }
  });

  // Actions that need someone else's approval for at least one role.
  const APPROVAL_ACTIONS = PERMISSION_CODES.filter((p) =>
    ROLE_CODES.some((r) => approvalRequirement(r, p, { overThreshold: true }) === 'needs_approval'),
  );

  it('covers every approval action in the matrix', () => {
    // 14 in R1: void, refund, manual discount, payment void, reprint, paid-out, safe drop, recount,
    // pickup close, delivery cancel, rider shortage, platform override and cancel, carry-over.
    expect(APPROVAL_ACTIONS).toHaveLength(14);
  });

  it('every approval action × requester role × approver role gives the doc 20 answer', async () => {
    const seen: string[] = [];
    for (const action of APPROVAL_ACTIONS) {
      for (const requester of ['shift_manager', 'branch_manager', 'owner'] as const) {
        const need = approvalRequirement(requester, action, { overThreshold: true });
        for (const approver of ROLE_CODES) {
          const r = await clients[requester]!.post('/auth/override', {
            approverPin: people.B[approver].pin,
            action,
            targetType: 'matrix',
            targetId: `${action}/${requester}/${approver}`,
            branchId: branch,
          });
          const expected =
            need === 'refused'
              ? 'FORBIDDEN'
              : canApprove(approver, action as PermissionCode)
                ? 'OK'
                : 'APPROVER_NO_PERMISSION';
          const got = r.status === 200 ? 'OK' : r.body.code;
          expect({ action, requester, approver, got }).toEqual({
            action,
            requester,
            approver,
            got: expected,
          });
          seen.push(got);
        }
      }
    }
    expect(seen).toContain('OK');
    expect(seen).toContain('APPROVER_NO_PERMISSION');
  }, 300_000);

  it('the requester’s own PIN is refused for every approval action, whatever their role (DEC-091)', async () => {
    for (const action of APPROVAL_ACTIONS) {
      for (const requester of ['shift_manager', 'branch_manager', 'owner'] as const) {
        if (approvalRequirement(requester, action, { overThreshold: true }) === 'refused') continue;
        const r = await clients[requester]!.post('/auth/override', {
          approverPin: people.A[requester].pin,
          action,
          targetType: 'matrix',
          targetId: 'own-pin',
          branchId: branch,
        });
        expect({ action, requester, code: r.body.code }).toEqual({
          action,
          requester,
          code: 'APPROVER_IS_REQUESTER',
        });
      }
    }
  }, 300_000);

  it('a manager of another branch is not an approver here', async () => {
    // Kumari (Nugegoda) is not a candidate in the Matrix branch: her PIN is not recognised.
    const r = await clients.branch_manager!.post('/auth/override', {
      approverPin: '9014',
      action: 'order.void',
      targetType: 'matrix',
      branchId: branch,
    });
    expect(r.body.code).toBe('PIN_NOT_RECOGNISED');
  });
});
