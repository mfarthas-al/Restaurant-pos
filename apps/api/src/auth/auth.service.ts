import { Inject, Injectable } from '@nestjs/common';
import {
  ONE_TIME_CODE_MINUTES,
  checkOneTimeCode,
  checkPassword,
  dummyHash,
  hashPassword,
  newOneTimeCode,
  newToken,
  tokenHash,
  verifySecret,
  type Mailer,
} from '@pos/auth';
import { grantFor, uuidv7, type ErrorCode, type LoginResponse, type Me } from '@pos/contracts';
import { withScope } from '@pos/db';
import type pg from 'pg';
import { writeAudit } from '../infra/audit';
import { ApiError } from '../infra/errors';
import { emailHint } from '../infra/http';
import { API_CONFIG, CLOCK, DB, MAILER, type ApiConfig, type Clock } from '../infra/tokens';
import { buildMe, loadPrincipal } from './principal';
import { Sessions, type AuthContext } from './sessions';
import { LoginThrottle } from './throttle';

type Outcome<T> = { ok: true; value: T } | { ok: false; code: ErrorCode; detail?: string };
const fail = (code: ErrorCode, detail?: string) => ({ ok: false as const, code, detail });
/** Audit rows written before a refusal must be committed, so refusals are returned, then thrown. */
function unwrap<T>(o: Outcome<T>): T {
  if (!o.ok) throw new ApiError(o.code, o.detail);
  return o.value;
}

const RESET_LINK_MINUTES = 60;
const CODE_RESEND_SECONDS = 30;
const MAX_CODES_PER_SESSION = 5;

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly pool: pg.Pool,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(API_CONFIG) private readonly cfg: ApiConfig,
    @Inject(Sessions) private readonly sessions: Sessions,
    @Inject(LoginThrottle) private readonly throttle: LoginThrottle,
  ) {}

  /** Step 1: email and password. Owners then enter a one-time code (DEC-087). */
  async login(
    email: string,
    password: string,
    userAgent?: string,
  ): Promise<{ token: string; body: LoginResponse }> {
    if (this.throttle.blocked(email)) throw new ApiError('TOO_MANY_ATTEMPTS');
    const hit = (
      await this.pool.query<{ tenant_id: string; user_id: string }>(
        'select * from auth_login_lookup($1)',
        [email],
      )
    ).rows[0];
    if (!hit) {
      await verifySecret(await dummyHash(), password); // same time as a real check
      this.throttle.fail(email);
      throw new ApiError('INVALID_CREDENTIALS');
    }
    const now = this.clock();
    const outcome = await withScope(
      this.pool,
      { tenantId: hit.tenant_id },
      async (c): Promise<Outcome<{ token: string; body: LoginResponse }>> => {
        const u = (
          await c.query<{ password_hash: string | null; deactivated_at: Date | null }>(
            'select password_hash, deactivated_at from app_user where id = $1',
            [hit.user_id],
          )
        ).rows[0];
        const passwordOk = await verifySecret(u?.password_hash, password);
        const base = {
          tenantId: hit.tenant_id,
          entityType: 'app_user',
          entityId: hit.user_id,
          actorUserId: hit.user_id,
          at: now,
        };
        if (!passwordOk || u?.deactivated_at) {
          await writeAudit(c, {
            ...base,
            action: 'auth.login_failed',
            reason: !passwordOk ? 'wrong_password' : 'deactivated',
          });
          return fail('INVALID_CREDENTIALS');
        }
        const p = await loadPrincipal(c, hit.user_id);
        if (!p || !grantFor(p.role, 'backoffice.signin')) {
          await writeAudit(c, {
            ...base,
            action: 'auth.login_refused',
            reason: 'no_backoffice_access',
          });
          return fail(
            'FORBIDDEN',
            'This account can’t sign in to the back office. Use your PIN on the till.',
          );
        }
        if (p.role === 'owner') {
          const s = await this.sessions.create(c, {
            tenantId: hit.tenant_id,
            userId: p.userId,
            stage: 'mfa',
            userAgent,
          });
          await this.issueCode(c, {
            tenantId: hit.tenant_id,
            userId: p.userId,
            sessionId: s.sessionId,
            purpose: 'sign_in',
            email: p.email ?? email,
          });
          await writeAudit(c, { ...base, action: 'auth.password_ok_code_sent' });
          return {
            ok: true,
            value: {
              token: s.token,
              body: { stage: 'mfa', emailHint: emailHint(p.email ?? email) },
            },
          };
        }
        const s = await this.sessions.create(c, {
          tenantId: hit.tenant_id,
          userId: p.userId,
          stage: 'active',
          userAgent,
        });
        await writeAudit(c, { ...base, action: 'auth.login' });
        return {
          ok: true,
          value: {
            token: s.token,
            body: { stage: 'active', me: await buildMe(c, hit.tenant_id, p, null) },
          },
        };
      },
    );
    if (!outcome.ok && outcome.code === 'INVALID_CREDENTIALS') this.throttle.fail(email);
    const value = unwrap(outcome);
    this.throttle.clear(email);
    return value;
  }

  /** Step 2 for owners: the one-time code from the email. */
  async verifySignInCode(ctx: AuthContext, code: string): Promise<{ token: string; me: Me }> {
    return this.verifyCode(ctx, code, 'sign_in');
  }

  async resendSignInCode(ctx: AuthContext): Promise<{ emailHint: string }> {
    const email = ctx.email ?? '';
    unwrap(
      await withScope(this.pool, { tenantId: ctx.tenantId }, async (c) => {
        const ok = await this.issueCode(c, {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          sessionId: ctx.sessionId,
          purpose: 'sign_in',
          email,
        });
        return ok ? { ok: true as const, value: null } : fail('TOO_MANY_ATTEMPTS');
      }),
    );
    return { emailHint: emailHint(email) };
  }

  async logout(ctx: AuthContext): Promise<void> {
    await withScope(this.pool, { tenantId: ctx.tenantId }, async (c) => {
      await this.sessions.revoke(c, ctx.sessionId);
      await writeAudit(c, {
        tenantId: ctx.tenantId,
        action: 'auth.logout',
        entityType: 'app_user',
        entityId: ctx.userId,
        actorUserId: ctx.userId,
        at: this.clock(),
      });
    });
  }

  async me(ctx: AuthContext): Promise<Me> {
    return withScope(this.pool, { tenantId: ctx.tenantId }, (c) =>
      buildMe(c, ctx.tenantId, ctx, ctx.reauthAt),
    );
  }

  /** Always answers the same way, whether or not the email exists (no account probing). */
  async requestPasswordReset(email: string): Promise<void> {
    const hit = (
      await this.pool.query<{ tenant_id: string; user_id: string }>(
        'select * from auth_login_lookup($1)',
        [email],
      )
    ).rows[0];
    if (!hit) return;
    const now = this.clock();
    await withScope(this.pool, { tenantId: hit.tenant_id }, async (c) => {
      const u = (
        await c.query<{ email: string | null; deactivated_at: Date | null }>(
          'select email, deactivated_at from app_user where id = $1',
          [hit.user_id],
        )
      ).rows[0];
      if (!u?.email || u.deactivated_at) return;
      const recent = await c.query<{ n: number }>(
        `select count(*)::int as n from password_reset where user_id = $1 and created_at > $2`,
        [hit.user_id, new Date(now.getTime() - 3_600_000)],
      );
      if ((recent.rows[0]?.n ?? 0) >= 3) return; // quietly limit emails
      const token = newToken();
      await c.query(
        `insert into password_reset (id, tenant_id, user_id, token_hash, expires_at, created_at) values ($1, $2, $3, $4, $5, $6)`,
        [
          uuidv7(),
          hit.tenant_id,
          hit.user_id,
          tokenHash(token),
          new Date(now.getTime() + RESET_LINK_MINUTES * 60_000),
          now,
        ],
      );
      await writeAudit(c, {
        tenantId: hit.tenant_id,
        action: 'auth.password_reset_requested',
        entityType: 'app_user',
        entityId: hit.user_id,
        at: now,
      });
      // The token is in the fragment (#), so it never reaches server logs or other sites.
      await this.mailer.send({
        to: u.email,
        subject: 'Reset your back-office password',
        text: `Open this link within ${RESET_LINK_MINUTES} minutes to choose a new password:\n\n${this.cfg.backofficeUrl}/reset-password#token=${token}\n\nIf you did not ask for this, ignore this email. Your password stays the same.`,
      });
    });
  }

  async confirmPasswordReset(token: string, password: string): Promise<void> {
    try {
      checkPassword(password);
    } catch (e) {
      throw new ApiError('VALIDATION_FAILED', (e as Error).message);
    }
    const hit = (
      await this.pool.query<{ tenant_id: string; reset_id: string }>(
        'select * from auth_password_reset_lookup($1)',
        [tokenHash(token)],
      )
    ).rows[0];
    const expired = 'This link has expired or was already used. Ask for a new one.';
    if (!hit) throw new ApiError('CODE_INVALID', expired);
    const now = this.clock();
    const hash = await hashPassword(password);
    unwrap(
      await withScope(this.pool, { tenantId: hit.tenant_id }, async (c) => {
        const r = (
          await c.query<{ user_id: string; expires_at: Date; used_at: Date | null }>(
            'select user_id, expires_at, used_at from password_reset where id = $1 for update',
            [hit.reset_id],
          )
        ).rows[0];
        if (!r || r.used_at || now.getTime() > r.expires_at.getTime())
          return fail('CODE_INVALID', expired);
        await c.query('update password_reset set used_at = $2 where id = $1', [hit.reset_id, now]);
        await c.query(
          'update app_user set password_hash = $2, updated_at = $3, version = version + 1 where id = $1',
          [r.user_id, hash, now],
        );
        await this.sessions.revokeAllFor(c, r.user_id);
        await writeAudit(c, {
          tenantId: hit.tenant_id,
          action: 'auth.password_changed',
          entityType: 'app_user',
          entityId: r.user_id,
          actorUserId: r.user_id,
          reason: 'reset_link',
          at: now,
        });
        return { ok: true as const, value: null };
      }),
    );
  }

  /** Re-authentication for sensitive actions: the password again, then a new code. */
  async startReauth(ctx: AuthContext, password: string): Promise<{ emailHint: string }> {
    const key = ctx.email ?? ctx.userId;
    if (this.throttle.blocked(key)) throw new ApiError('TOO_MANY_ATTEMPTS');
    const now = this.clock();
    const outcome = await withScope(this.pool, { tenantId: ctx.tenantId }, async (c) => {
      const u = (
        await c.query<{ password_hash: string | null }>(
          'select password_hash from app_user where id = $1',
          [ctx.userId],
        )
      ).rows[0];
      if (!(await verifySecret(u?.password_hash, password))) {
        await writeAudit(c, {
          tenantId: ctx.tenantId,
          action: 'auth.reauth_failed',
          entityType: 'app_user',
          entityId: ctx.userId,
          actorUserId: ctx.userId,
          at: now,
        });
        return fail('INVALID_CREDENTIALS');
      }
      const ok = await this.issueCode(c, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        sessionId: ctx.sessionId,
        purpose: 'reauth',
        email: ctx.email ?? '',
      });
      return ok ? { ok: true as const, value: null } : fail('TOO_MANY_ATTEMPTS');
    });
    if (!outcome.ok && outcome.code === 'INVALID_CREDENTIALS') this.throttle.fail(key);
    unwrap(outcome);
    return { emailHint: emailHint(ctx.email ?? '') };
  }

  async finishReauth(ctx: AuthContext, code: string): Promise<{ token: string; me: Me }> {
    return this.verifyCode(ctx, code, 'reauth');
  }

  /** Vendor support recovery (DEC-087 path 4) starts outside the product: support is told. */
  async requestRecovery(email: string): Promise<void> {
    await this.mailer.send({
      to: 'support@vendor.local',
      subject: 'Owner recovery request',
      text: `Someone asked to recover the back-office account for ${email}.\nCheck identity (business registration and national ID) before anything else (DEC-087).`,
    });
  }

  // -------------------------------------------------------------------------------------------

  private async verifyCode(
    ctx: AuthContext,
    code: string,
    purpose: 'sign_in' | 'reauth',
  ): Promise<{ token: string; me: Me }> {
    const now = this.clock();
    return unwrap(
      await withScope(
        this.pool,
        { tenantId: ctx.tenantId },
        async (c): Promise<Outcome<{ token: string; me: Me }>> => {
          const row = (
            await c.query<{
              id: string;
              code_hash: string;
              expires_at: Date;
              used_at: Date | null;
              attempts: number;
            }>(
              `select id, code_hash, expires_at, used_at, attempts from one_time_code
              where session_id = $1 and purpose = $2 order by created_at desc limit 1 for update`,
              [ctx.sessionId, purpose],
            )
          ).rows[0];
          if (!row) return fail('CODE_INVALID');
          const check = checkOneTimeCode(
            {
              codeHash: row.code_hash,
              expiresAt: row.expires_at,
              usedAt: row.used_at,
              attempts: row.attempts,
            },
            code,
            now,
          );
          if (!check.ok) {
            if (check.reason === 'wrong')
              await c.query('update one_time_code set attempts = attempts + 1 where id = $1', [
                row.id,
              ]);
            await writeAudit(c, {
              tenantId: ctx.tenantId,
              action: 'auth.code_failed',
              entityType: 'app_user',
              entityId: ctx.userId,
              actorUserId: ctx.userId,
              reason: `${purpose}:${check.reason}`,
              at: now,
            });
            return fail(
              check.reason === 'too_many_attempts' ? 'TOO_MANY_ATTEMPTS' : 'CODE_INVALID',
            );
          }
          await c.query('update one_time_code set used_at = $2 where id = $1', [row.id, now]);
          const token = await this.sessions.rotate(c, ctx.sessionId, {
            stage: 'active',
            reauth: true,
          });
          await writeAudit(c, {
            tenantId: ctx.tenantId,
            action: purpose === 'sign_in' ? 'auth.login' : 'auth.reauth',
            entityType: 'app_user',
            entityId: ctx.userId,
            actorUserId: ctx.userId,
            at: now,
          });
          const p = await loadPrincipal(c, ctx.userId);
          if (!p) return fail('UNAUTHENTICATED');
          return { ok: true, value: { token, me: await buildMe(c, ctx.tenantId, p, now) } };
        },
      ),
    );
  }

  /** Sends a new six-digit code. Returns false when asked too often. */
  private async issueCode(
    c: pg.ClientBase,
    x: {
      tenantId: string;
      userId: string;
      sessionId: string;
      purpose: 'sign_in' | 'reauth';
      email: string;
    },
  ): Promise<boolean> {
    const now = this.clock();
    const prev = await c.query<{ n: number; last: Date | null }>(
      'select count(*)::int as n, max(created_at) as last from one_time_code where session_id = $1',
      [x.sessionId],
    );
    const { n = 0, last = null } = prev.rows[0] ?? {};
    if (n >= MAX_CODES_PER_SESSION) return false;
    if (last && now.getTime() - last.getTime() < CODE_RESEND_SECONDS * 1000) return false;
    const code = newOneTimeCode();
    await c.query(
      `insert into one_time_code (id, tenant_id, user_id, session_id, purpose, code_hash, expires_at, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        uuidv7(),
        x.tenantId,
        x.userId,
        x.sessionId,
        x.purpose,
        tokenHash(code),
        new Date(now.getTime() + ONE_TIME_CODE_MINUTES * 60_000),
        now,
      ],
    );
    await this.mailer.send({
      to: x.email,
      subject: x.purpose === 'sign_in' ? 'Your sign-in code' : 'Your confirmation code',
      text: `Your code is ${code}. It works for ${ONE_TIME_CODE_MINUTES} minutes.\n\nIf you did not just sign in, change your password.`,
    });
    return true;
  }
}
