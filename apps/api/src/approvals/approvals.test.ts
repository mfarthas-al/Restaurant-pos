import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SEED } from '@pos/db/seed';
import { withScope } from '@pos/db';
import { signIn, startHarness, type Client, type Harness } from '../testing/harness';
import { ApprovalsService } from './approvals.service';

// Local demo PINs (packages/db/src/seed/demo-credentials.ts).
const PIN = {
  dilan: '9001',
  kumari: '9014',
  ruwan: '9022',
  nimal: '9031',
  sanduni: '9034',
  tharindu: '9029',
};

describe('P-14 approvals: POST /v1/auth/override (DEC-091)', () => {
  let h: Harness;
  let ruwan: Client;
  const voidLine = {
    action: 'order.void',
    targetType: 'order_line',
    targetId: 'order-144-line-3',
    branchId: '',
    amountMinor: 59000,
  };

  beforeAll(async () => {
    h = await startHarness();
    voidLine.branchId = SEED.nugegoda;
    await h.db.admin.query(
      `update app_user set email = 'ruwan@demo.pos.local', password_hash = (select password_hash from app_user where id = $2) where id = $1`,
      [SEED.users.ruwan, SEED.users.kumari],
    );
    ruwan = await signIn(h, 'ruwan');
  }, 60_000);
  afterAll(async () => {
    await h?.close();
  });

  const refusals = async () =>
    (
      await h.db.admin.query<{ reason: string; authorised_by_user_id: string | null }>(
        `select reason, authorised_by_user_id from audit_log where action = 'approval.refused' order by occurred_at`,
      )
    ).rows;

  it('board G1-17: Ruwan asked for the void, so his own PIN is refused', async () => {
    const r = await ruwan.post('/auth/override', {
      ...voidLine,
      approverPin: PIN.ruwan,
      reason: 'Wrong item keyed',
    });
    expect(r.status).toBe(403);
    expect(r.body).toMatchObject({
      code: 'APPROVER_IS_REQUESTER',
      title: 'A different manager must approve',
      detail:
        'A different manager must approve. Ruwan S. asked for this, so their own PIN can’t approve it.',
    });
    expect((await refusals()).at(-1)).toEqual({
      reason: 'APPROVER_IS_REQUESTER',
      authorised_by_user_id: SEED.users.ruwan,
    });
  });

  it('then Kumari’s PIN approves it and returns a single-use token valid for 60 seconds', async () => {
    const r = await ruwan.post('/auth/override', {
      ...voidLine,
      approverPin: PIN.kumari,
      reason: 'Wrong item keyed',
    });
    expect(r.status).toBe(200);
    expect(r.body.approvedBy).toEqual({
      userId: SEED.users.kumari,
      displayName: 'Kumari P.',
      role: 'branch_manager',
    });
    expect(new Date(r.body.expiresAt).getTime() - h.clock.now.getTime()).toBe(60_000);
    const { rows } = await h.db.admin.query(
      'select requested_by, approved_by, action, amount_minor from approval where id = $1',
      [r.body.approvalId],
    );
    expect(rows[0]).toEqual({
      requested_by: SEED.users.ruwan,
      approved_by: SEED.users.kumari,
      action: 'order.void',
      amount_minor: '59000',
    });
    const granted = await h.db.admin.query(
      `select count(*)::int as n from audit_log where action = 'approval.granted' and authorised_by_user_id = $1`,
      [SEED.users.kumari],
    );
    expect(granted.rows[0].n).toBe(1);
  });

  it('a cashier’s PIN cannot approve; a locked PIN cannot; a deactivated or wrong PIN is not recognised', async () => {
    expect(
      (await ruwan.post('/auth/override', { ...voidLine, approverPin: PIN.nimal })).body,
    ).toMatchObject({ code: 'APPROVER_NO_PERMISSION' });
    expect(
      (await ruwan.post('/auth/override', { ...voidLine, approverPin: PIN.tharindu })).body,
    ).toMatchObject({ code: 'PIN_NOT_RECOGNISED' });
    expect(
      (await ruwan.post('/auth/override', { ...voidLine, approverPin: '0000' })).body,
    ).toMatchObject({ code: 'PIN_NOT_RECOGNISED' });
    await h.db.admin.query(`update app_user set pin_locked_at = now() where id = $1`, [
      SEED.users.dilan,
    ]);
    expect(
      (await ruwan.post('/auth/override', { ...voidLine, approverPin: PIN.dilan })).body,
    ).toMatchObject({ code: 'PIN_LOCKED' });
    await h.db.admin.query(`update app_user set pin_locked_at = null where id = $1`, [
      SEED.users.dilan,
    ]);
  });

  it('a manual discount above the approver’s S-01 limit is refused; the owner can approve it', async () => {
    const discount = {
      action: 'discount.manual',
      targetType: 'order',
      targetId: 'order-150',
      branchId: SEED.nugegoda,
      discountPercent: 60,
    };
    const kumari = await signIn(h, 'kumari');
    expect(
      (await kumari.post('/auth/override', { ...discount, approverPin: PIN.ruwan })).body,
    ).toMatchObject({ code: 'APPROVER_OVER_LIMIT' });
    expect(
      (await kumari.post('/auth/override', { ...discount, approverPin: PIN.dilan })).status,
    ).toBe(200);
    expect(
      (
        await kumari.post('/auth/override', {
          ...discount,
          discountPercent: 20,
          approverPin: PIN.ruwan,
        })
      ).status,
    ).toBe(200);
  });

  it('the token works once, only for the same action and target, only within 60 seconds', async () => {
    const svc = h.app.get(ApprovalsService);
    const get = async () =>
      (await ruwan.post('/auth/override', { ...voidLine, approverPin: PIN.kumari })).body
        .token as string;
    const spend = (token: string, target: Partial<typeof voidLine> = {}) =>
      withScope(h.db.app, { tenantId: SEED.demoTenant }, (c) =>
        svc.consume(c, { userId: SEED.users.ruwan }, token, {
          ...voidLine,
          ...target,
          action: 'order.void',
        }),
      );

    const t1 = await get();
    await expect(spend(t1, { targetId: 'order-144-line-4' })).rejects.toThrow(/not valid/);
    await expect(spend(t1)).resolves.toMatchObject({ approvedBy: SEED.users.kumari });
    await expect(spend(t1)).rejects.toThrow(/not valid/); // single use

    const t2 = await get();
    h.clock.advance(61_000);
    await expect(spend(t2)).rejects.toThrow(/not valid/); // expired

    const t3 = await get();
    await expect(
      withScope(h.db.app, { tenantId: SEED.demoTenant }, (c) =>
        svc.consume(c, { userId: SEED.users.kumari }, t3, { ...voidLine, action: 'order.void' }),
      ),
    ).rejects.toThrow(/not valid/); // only the requester can use it
  });

  it('actions the requester can do alone, or can never do, are not approved here', async () => {
    expect(
      (
        await ruwan.post('/auth/override', {
          ...voidLine,
          action: 'menu.edit',
          approverPin: PIN.dilan,
        })
      ).body,
    ).toMatchObject({ code: 'FORBIDDEN' });
    expect(
      (
        await ruwan.post('/auth/override', {
          ...voidLine,
          action: 'not.real',
          approverPin: PIN.dilan,
        })
      ).status,
    ).toBe(400);
  });

  it('after ten unrecognised PINs the requester must wait', async () => {
    const kumari = await signIn(h, 'kumari');
    for (let i = 0; i < 10; i++)
      await kumari.post('/auth/override', { ...voidLine, approverPin: '1111' });
    expect(
      (await kumari.post('/auth/override', { ...voidLine, approverPin: PIN.ruwan })).body,
    ).toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
  });
});
