import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SEED } from '@pos/db/seed';
import { codeFrom, signIn, startHarness, type Harness } from '../testing/harness';

const PW = 'demo-only-password';
const KUMARI = 'kumari@demo.pos.local';
const DILAN = 'dilan@demo.pos.local';

describe('B-12 back-office sign-in (DEC-087)', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startHarness();
  }, 60_000);
  afterAll(async () => {
    await h?.close();
  });

  const auditCount = async (action: string, userId: string) =>
    (
      await h.db.admin.query<{ n: number }>(
        `select count(*)::int as n from audit_log where action = $1 and entity_id = $2`,
        [action, userId],
      )
    ).rows[0]?.n ?? 0;

  it('a branch manager signs in with email and password, and the cookie is safe', async () => {
    const c = h.client();
    const r = await c.post('/auth/login', { email: '  Kumari@Demo.POS.local ', password: PW });
    expect(r.status).toBe(200);
    expect(r.body.stage).toBe('active');
    expect(r.body.me).toMatchObject({
      displayName: 'Kumari P.',
      role: 'branch_manager',
      level: 3,
      allBranches: false,
    });
    expect(r.body.me.branches.map((b: { name: string }) => b.name)).toEqual(['Nugegoda']);
    expect(r.body.me.permissions['users.manage']).toBe('do');
    expect(r.cookie).toMatch(/HttpOnly/);
    expect(r.cookie).toMatch(/SameSite=Strict/);
    expect(r.cookie).toMatch(/Path=\/v1/);
    const me = await c.get('/me');
    expect(me.status).toBe(200);
    expect(me.body.userId).toBe(SEED.users.kumari);
    expect(await auditCount('auth.login', SEED.users.kumari)).toBeGreaterThan(0);
  });

  it('a wrong password and an unknown email get the same answer', async () => {
    const wrong = await h
      .client()
      .post('/auth/login', { email: KUMARI, password: 'not-the-password' });
    const unknown = await h
      .client()
      .post('/auth/login', { email: 'nobody@demo.pos.local', password: PW });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(wrong.headers.get('content-type')).toMatch(/application\/problem\+json/);
    expect(await auditCount('auth.login_failed', SEED.users.kumari)).toBe(1);
  });

  it('an owner must also enter the one-time code from the email', async () => {
    const c = h.client();
    const r = await c.post('/auth/login', { email: DILAN, password: PW });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ stage: 'mfa', emailHint: 'd****@demo.pos.local' });
    expect((await c.get('/me')).status).toBe(401); // not signed in yet
    const halfway = c.cookie;

    const wrong = await c.post('/auth/mfa/verify', {
      code: '000000' === codeFrom(h.mail, DILAN) ? '111111' : '000000',
    });
    expect(wrong.body).toMatchObject({ code: 'CODE_INVALID' });

    const ok = await c.post('/auth/mfa/verify', { code: codeFrom(h.mail, DILAN) });
    expect(ok.status).toBe(200);
    expect(ok.body.me).toMatchObject({ role: 'owner', allBranches: true });
    expect(ok.body.me.reauthAt).not.toBeNull();
    expect((await c.get('/me')).status).toBe(200);

    // The cookie from before the code no longer works (new token after the code).
    const old = h.client();
    old.cookie = halfway;
    expect((await old.get('/me')).status).toBe(401);
  });

  it('a code works once, for ten minutes, and five wrong tries burn it', async () => {
    const used = h.client();
    await used.post('/auth/login', { email: DILAN, password: PW });
    const code = codeFrom(h.mail, DILAN);
    expect((await used.post('/auth/mfa/verify', { code })).status).toBe(200);

    const late = h.client();
    await late.post('/auth/login', { email: DILAN, password: PW });
    const lateCode = codeFrom(h.mail, DILAN);
    h.clock.advance(10 * 60_000 + 1000);
    expect((await late.post('/auth/mfa/verify', { code: lateCode })).body).toMatchObject({
      code: 'CODE_INVALID',
    });

    const guesser = h.client();
    await guesser.post('/auth/login', { email: DILAN, password: PW });
    const real = codeFrom(h.mail, DILAN);
    const bad = real === '123456' ? '654321' : '123456';
    for (let i = 0; i < 5; i++) await guesser.post('/auth/mfa/verify', { code: bad });
    expect((await guesser.post('/auth/mfa/verify', { code: real })).body).toMatchObject({
      code: 'TOO_MANY_ATTEMPTS',
    });
  });

  it('resending a code waits 30 seconds between emails', async () => {
    const c = h.client();
    await c.post('/auth/login', { email: DILAN, password: PW });
    expect((await c.post('/auth/mfa/resend')).body).toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
    h.clock.advance(31_000);
    expect((await c.post('/auth/mfa/resend')).status).toBe(200);
    expect((await c.post('/auth/mfa/verify', { code: codeFrom(h.mail, DILAN) })).status).toBe(200);
  });

  it('signing out ends the session', async () => {
    const c = await signIn(h, 'kumari');
    const cookie = c.cookie;
    expect((await c.post('/auth/logout')).status).toBe(204);
    const again = h.client();
    again.cookie = cookie;
    expect((await again.get('/me')).status).toBe(401);
  });

  it('a session ends after 30 idle minutes and 12 hours at most', async () => {
    const idle = await signIn(h, 'kumari');
    h.clock.advance(29 * 60_000);
    expect((await idle.get('/me')).status).toBe(200);
    h.clock.advance(31 * 60_000);
    expect((await idle.get('/me')).status).toBe(401);

    const busy = await signIn(h, 'kumari');
    for (let i = 0; i < 25; i++) {
      h.clock.advance(29 * 60_000);
      await busy.get('/me');
    }
    expect((await busy.get('/me')).status).toBe(401); // more than 12 hours after sign-in
  });

  it('POS-only staff and deactivated users cannot sign in to the back office', async () => {
    await h.db.admin.query(
      `update app_user set email = 'nimal@demo.pos.local', password_hash = (select password_hash from app_user where id = $2) where id = $1`,
      [SEED.users.nimal, SEED.users.kumari],
    );
    const cashier = await h
      .client()
      .post('/auth/login', { email: 'nimal@demo.pos.local', password: PW });
    expect(cashier.status).toBe(403);
    expect(cashier.body.detail).toMatch(/PIN on the till/);

    await h.db.admin.query(
      `update app_user set email = 'tharindu@demo.pos.local', password_hash = (select password_hash from app_user where id = $2) where id = $1`,
      [SEED.users.tharindu, SEED.users.kumari],
    );
    const inactive = await h
      .client()
      .post('/auth/login', { email: 'tharindu@demo.pos.local', password: PW });
    expect(inactive.body).toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('only JSON requests can change anything (no cross-site form posts)', async () => {
    const res = await fetch(`${h.url}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `email=${KUMARI}&password=${PW}`,
    });
    expect(res.status).toBe(400);
  });

  it('after ten failed tries an email is paused for 15 minutes', async () => {
    const email = 'ruwan@demo.pos.local';
    for (let i = 0; i < 10; i++)
      await h.client().post('/auth/login', { email, password: 'wrong-wrong' });
    expect(
      (await h.client().post('/auth/login', { email, password: 'wrong-wrong' })).body,
    ).toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
    h.clock.advance(15 * 60_000 + 1);
    expect(
      (await h.client().post('/auth/login', { email, password: 'wrong-wrong' })).body,
    ).toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  describe('password reset by email link', () => {
    it('sends a link, sets the new password, ends old sessions and works once', async () => {
      const old = await signIn(h, 'kumari');
      const r = await h.client().post('/auth/password-reset', { email: KUMARI });
      expect(r.status).toBe(202);
      const link = h.mail.last(KUMARI)?.text.match(/\/signin\/reset#token=([\w-]+)/)?.[1];
      expect(link).toBeTruthy();

      expect(
        (await h.client().post('/auth/password-reset/confirm', { token: link, password: 'short' }))
          .status,
      ).toBe(400);
      expect(
        (
          await h
            .client()
            .post('/auth/password-reset/confirm', { token: link, password: 'a brand new password' })
        ).status,
      ).toBe(204);
      expect((await old.get('/me')).status).toBe(401);
      expect((await h.client().post('/auth/login', { email: KUMARI, password: PW })).status).toBe(
        401,
      );
      expect(
        (await h.client().post('/auth/login', { email: KUMARI, password: 'a brand new password' }))
          .status,
      ).toBe(200);
      expect(
        (
          await h
            .client()
            .post('/auth/password-reset/confirm', { token: link, password: 'another new password' })
        ).body,
      ).toMatchObject({
        code: 'CODE_INVALID',
      });
      // put the demo password back for the other tests
      await h.db.admin.query(
        `update app_user set password_hash = (select password_hash from app_user where id = $2) where id = $1`,
        [SEED.users.kumari, SEED.users.dilan],
      );
    });

    it('answers the same for an unknown email and sends nothing', async () => {
      const before = h.mail.sent.length;
      const r = await h.client().post('/auth/password-reset', { email: 'nobody@demo.pos.local' });
      expect(r.status).toBe(202);
      expect(h.mail.sent.length).toBe(before);
    });

    it('a link expires after an hour', async () => {
      await h.client().post('/auth/password-reset', { email: DILAN });
      const token = h.mail.last(DILAN)?.text.match(/\/signin\/reset#token=([\w-]+)/)?.[1];
      h.clock.advance(61 * 60_000);
      expect(
        (
          await h
            .client()
            .post('/auth/password-reset/confirm', { token, password: 'a brand new password' })
        ).body,
      ).toMatchObject({
        code: 'CODE_INVALID',
      });
    });
  });

  it('re-authentication: password again, then a new code', async () => {
    const c = await signIn(h, 'kumari');
    h.clock.advance(20 * 60_000);
    expect((await c.post('/auth/reauth', { password: 'wrong-wrong' })).body).toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect((await c.post('/auth/reauth', { password: PW })).status).toBe(200);
    const v = await c.post('/auth/reauth/verify', { code: codeFrom(h.mail, KUMARI) });
    expect(v.status).toBe(200);
    expect(new Date(v.body.me.reauthAt).getTime()).toBe(h.clock.now.getTime());
  });
});
