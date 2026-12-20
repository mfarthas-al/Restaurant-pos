import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SEED } from '@pos/db/seed';
import { codeFrom, signIn, startHarness, type Client, type Harness } from '../testing/harness';

describe('B-08 users and roles API (DEC-087)', () => {
  let h: Harness;
  let kumari: Client;
  let dilan: Client;
  beforeAll(async () => {
    h = await startHarness();
    kumari = await signIn(h, 'kumari');
    dilan = await signIn(h, 'dilan');
  }, 60_000);
  afterAll(async () => {
    await h?.close();
  });

  const audit = async (action: string, entityId: string) =>
    (
      await h.db.admin.query<{ actor_user_id: string; reason: string | null }>(
        'select actor_user_id, reason from audit_log where action = $1 and entity_id = $2 order by occurred_at',
        [action, entityId],
      )
    ).rows;

  it('lists the branch’s people with their status and what Kumari may do (board B-08)', async () => {
    const r = await kumari.get('/users');
    expect(r.status).toBe(200);
    const byName = Object.fromEntries(
      r.body.map((u: { displayName: string }) => [u.displayName, u]),
    );
    expect(Object.keys(byName)).toEqual([
      'Dilan F.',
      'Kumari P.',
      'Ruwan S.',
      'Ishara M.',
      'Nimal P.',
      'Sanduni W.',
      'Tharindu K.',
    ]);
    expect(byName['Sanduni W.']).toMatchObject({
      status: 'locked',
      role: 'cashier',
      actions: { allowed: true },
    });
    expect(byName['Ishara M.']).toMatchObject({ status: 'new_pin' });
    expect(byName['Tharindu K.']).toMatchObject({ status: 'inactive' });
    expect(byName['Kumari P.'].actions).toEqual({ allowed: false, reason: 'This is you.' });
    expect(byName['Dilan F.'].actions).toEqual({
      allowed: false,
      reason: 'Above what you can manage.',
    });
    expect(
      r.body.find((u: { displayName: string }) => u.displayName === 'Other Owner'),
    ).toBeUndefined();
  });

  it('manual check: Kumari resets Sanduni’s PIN; the old PIN stops working and she chooses a new one', async () => {
    const r = await kumari.post(`/users/${SEED.users.sanduni}/reset-pin`, { reason: 'Locked out' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      status: 'new_pin',
      lastChange: { action: 'user.reset_pin', by: 'Kumari P.' },
    });
    const { rows } = await h.db.admin.query(
      'select pin_hash, pin_locked_at, pin_failed_attempts from app_user where id = $1',
      [SEED.users.sanduni],
    );
    expect(rows[0]).toEqual({ pin_hash: null, pin_locked_at: null, pin_failed_attempts: 0 });
    expect(await audit('user.reset_pin', SEED.users.sanduni)).toEqual([
      { actor_user_id: SEED.users.kumari, reason: 'Locked out' },
    ]);
  });

  it('manual check: Kumari cannot change Dilan (owner) or herself, and each refusal is audited', async () => {
    const owner = await kumari.post(`/users/${SEED.users.dilan}/reset-pin`);
    expect(owner.status).toBe(403);
    expect(owner.body).toMatchObject({ code: 'ROLE_LIMIT', detail: 'Above what you can manage.' });
    const self = await kumari.put(`/users/${SEED.users.kumari}/role`, { role: 'owner' });
    expect(self.body).toMatchObject({ code: 'SELF_MANAGEMENT', detail: 'This is you.' });
    const selfPin = await kumari.post(`/users/${SEED.users.kumari}/reset-pin`);
    expect(selfPin.body).toMatchObject({ code: 'SELF_MANAGEMENT' });
    expect(await audit('user.reset_pin_refused', SEED.users.dilan)).toEqual([
      { actor_user_id: SEED.users.kumari, reason: 'ROLE_LIMIT' },
    ]);
    expect(await audit('user.change_role_refused', SEED.users.kumari)).toHaveLength(1);
  });

  it('manual check: Kumari promotes Nimal to shift manager, but not to branch manager', async () => {
    const no = await kumari.put(`/users/${SEED.users.nimal}/role`, { role: 'branch_manager' });
    expect(no.body).toMatchObject({ code: 'ROLE_LIMIT' });
    const yes = await kumari.put(`/users/${SEED.users.nimal}/role`, { role: 'shift_manager' });
    expect(yes.status).toBe(200);
    expect(yes.body).toMatchObject({
      role: 'shift_manager',
      roleLabel: 'Shift manager',
      branchName: 'Nugegoda',
    });
  });

  it('manual check: Dilan (owner) resets Kumari', async () => {
    const r = await dilan.post(`/users/${SEED.users.kumari}/reset-pin`);
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('new_pin');
  });

  it('unlock keeps the PIN; deactivate ends sessions; reactivate brings the user back', async () => {
    await h.db.admin.query(
      `update app_user set pin_locked_at = now(), pin_failed_attempts = 5 where id = $1`,
      [SEED.users.ruwan],
    );
    const u = await kumari.post(`/users/${SEED.users.ruwan}/unlock`);
    expect(u.body.status).toBe('active');

    // Kumari's own sessions end when the owner deactivates her
    const k2 = await signIn(h, 'kumari');
    expect((await dilan.post(`/users/${SEED.users.kumari}/deactivate`)).body.status).toBe(
      'inactive',
    );
    expect((await k2.get('/me')).status).toBe(401);
    expect(
      (
        await h
          .client()
          .post('/auth/login', { email: 'kumari@demo.pos.local', password: 'demo-only-password' })
      ).status,
    ).toBe(401);
    const back = await dilan.post(`/users/${SEED.users.kumari}/reactivate`);
    expect(back.body.status).toBe('new_pin'); // chooses a new PIN on the till (board B-08)
    expect(back.body.recent.map((r: { action: string }) => r.action).slice(0, 2)).toEqual([
      'user.reactivate',
      'user.deactivate',
    ]);
    kumari = await signIn(h, 'kumari');
  });

  it('a new user gets a role below the manager’s own, and chooses their PIN on the till', async () => {
    const cashier = await kumari.post('/users', {
      displayName: 'Amaya R.',
      role: 'cashier',
      branchId: null,
    });
    expect(cashier.status).toBe(201);
    expect(cashier.body).toMatchObject({
      role: 'cashier',
      branchName: 'Nugegoda',
      status: 'new_pin',
    });
    expect(
      (
        await kumari.post('/users', {
          displayName: 'Too high',
          role: 'branch_manager',
          branchId: SEED.nugegoda,
        })
      ).body,
    ).toMatchObject({
      code: 'ROLE_LIMIT',
    });
    expect(
      (await kumari.post('/users', { displayName: '', role: 'cashier', branchId: SEED.nugegoda }))
        .status,
    ).toBe(400);
  });

  it('a new back-office user chooses their own password from an emailed link', async () => {
    const r = await dilan.post('/users', {
      displayName: 'Mala B.',
      role: 'branch_manager',
      branchId: SEED.nugegoda,
      email: 'mala@demo.pos.local',
    });
    expect(r.status).toBe(201);
    const token = h.mail.last('mala@demo.pos.local')?.text.match(/token=([\w-]+)/)?.[1];
    expect(
      (
        await h
          .client()
          .post('/auth/password-reset/confirm', { token, password: 'mala chose this' })
      ).status,
    ).toBe(204);
    expect(
      (
        await h
          .client()
          .post('/auth/login', { email: 'mala@demo.pos.local', password: 'mala chose this' })
      ).status,
    ).toBe(200);
    expect(
      (
        await dilan.post('/users', {
          displayName: 'Dup',
          role: 'cashier',
          branchId: SEED.nugegoda,
          email: 'MALA@demo.pos.local',
        })
      ).body,
    ).toMatchObject({
      code: 'CONFLICT',
    });
  });

  it('the last owner cannot be demoted or deactivated, even by another path', async () => {
    // only Dilan is an owner: a second owner tries to remove him
    await dilan.put(`/users/${SEED.users.kumari}/role`, { role: 'owner' });
    const k = await signIn(h, 'kumari'); // now an owner: needs a code
    expect((await k.post(`/users/${SEED.users.dilan}/deactivate`)).status).toBe(200);
    const last = await k.put(`/users/${SEED.users.kumari}/role`, { role: 'cashier' });
    expect(last.body).toMatchObject({ code: 'SELF_MANAGEMENT' });
    // put things back: reactivate Dilan, Kumari back to branch manager
    expect((await k.post(`/users/${SEED.users.dilan}/reactivate`)).status).toBe(200);
    dilan = await signIn(h, 'dilan');
    expect(
      (
        await dilan.put(`/users/${SEED.users.kumari}/role`, {
          role: 'branch_manager',
          branchId: SEED.nugegoda,
        })
      ).status,
    ).toBe(200);
    const blocked = await h.db.app.connect().then(async (c) => {
      try {
        await c.query('begin');
        await c.query(`select set_config('app.tenant_id', $1, true)`, [SEED.demoTenant]);
        await c.query('update app_user set deactivated_at = now() where id = $1', [
          SEED.users.dilan,
        ]);
        await c.query('commit');
        return 'committed';
      } catch (e) {
        await c.query('rollback');
        return (e as Error).message;
      } finally {
        c.release();
      }
    });
    expect(blocked).toMatch(/last owner/);
    kumari = await signIn(h, 'kumari');
  });

  it('a sole owner can reset their own PIN only after re-authenticating', async () => {
    const first = await dilan.post(`/users/${SEED.users.dilan}/reset-pin`);
    // signIn just entered a code, so the re-authentication is recent: allowed
    expect(first.status).toBe(200);
    h.clock.advance(11 * 60_000);
    await dilan.get('/me');
    const late = await dilan.post(`/users/${SEED.users.dilan}/reset-pin`);
    expect(late.body).toMatchObject({ code: 'REAUTH_REQUIRED' });
    await dilan.post('/auth/reauth', { password: 'demo-only-password' });
    await dilan.post('/auth/reauth/verify', { code: codeFrom(h.mail, 'dilan@demo.pos.local') });
    expect((await dilan.post(`/users/${SEED.users.dilan}/reset-pin`)).status).toBe(200);
    expect(await audit('user.own_pin_reset', SEED.users.dilan)).toHaveLength(2);
  });

  it('the role matrix lists every permission with each role’s grant (doc 20)', async () => {
    const r = await kumari.get('/roles');
    expect(r.body.roles.map((x: { code: string }) => x.code)).toEqual([
      'cashier',
      'shift_manager',
      'branch_manager',
      'owner',
    ]);
    // limits come from the settings version (doc 15 example values), never from code
    expect(r.body.limits).toEqual({
      discountPct: { shift_manager: 20, branch_manager: 50, owner: 100 },
      paidOutOverMinor: 200_000,
      pinAttemptsBeforeLock: 5,
    });
    const voidRow = r.body.permissions.find((p: { code: string }) => p.code === 'order.void');
    expect(voidRow.grants).toEqual({
      cashier: 'ask',
      shift_manager: 'ask_approve',
      branch_manager: 'ask_approve',
      owner: 'ask_approve',
    });
  });

  it('another tenant’s people cannot be reached', async () => {
    expect((await kumari.post(`/users/${SEED.users.otherOwner}/reset-pin`)).status).toBe(404);
    expect((await dilan.get(`/users/${SEED.users.otherOwner}`)).status).toBe(404);
  });

  it('a shift manager signed in to the back office cannot manage users', async () => {
    await h.db.admin.query(
      `update app_user set email = 'ruwan@demo.pos.local', password_hash = (select password_hash from app_user where id = $2) where id = $1`,
      [SEED.users.ruwan, SEED.users.dilan],
    );
    const ruwan = await signIn(h, 'ruwan');
    expect((await ruwan.get('/users')).status).toBe(403);
    expect((await ruwan.post(`/users/${SEED.users.nimal}/reset-pin`)).status).toBe(403);
  });
});
