import { Inject, Injectable } from '@nestjs/common';
import { newToken, tokenHash } from '@pos/auth';
import { uuidv7 } from '@pos/contracts';
import { withScope } from '@pos/db';
import type { Request } from 'express';
import type pg from 'pg';
import { ApiError } from '../infra/errors';
import { SESSION_COOKIE, readCookie } from '../infra/http';
import { API_CONFIG, CLOCK, DB, type ApiConfig, type Clock } from '../infra/tokens';
import { loadPrincipal, type Principal } from './principal';

export type SessionStage = 'mfa' | 'active';

/** Who is calling, resolved from the session cookie. */
export type AuthContext = Principal & {
  tenantId: string;
  sessionId: string;
  stage: SessionStage;
  reauthAt: Date | null;
};

type SessionRow = {
  id: string;
  user_id: string;
  stage: SessionStage;
  last_seen_at: Date;
  expires_at: Date;
  reauth_at: Date | null;
  revoked_at: Date | null;
};

@Injectable()
export class Sessions {
  constructor(
    @Inject(DB) private readonly pool: pg.Pool,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(API_CONFIG) private readonly cfg: ApiConfig,
  ) {}

  get maxAgeSeconds(): number {
    return this.cfg.sessionMaxHours * 3600;
  }

  async create(
    c: pg.ClientBase,
    s: { tenantId: string; userId: string; stage: SessionStage; userAgent?: string },
  ): Promise<{ token: string; sessionId: string }> {
    const token = newToken();
    const sessionId = uuidv7();
    const now = this.clock();
    await c.query(
      `insert into auth_session (id, tenant_id, user_id, token_hash, stage, created_at, last_seen_at, expires_at, user_agent)
       values ($1, $2, $3, $4, $5, $6, $6, $7, $8)`,
      [
        sessionId,
        s.tenantId,
        s.userId,
        tokenHash(token),
        s.stage,
        now,
        new Date(now.getTime() + this.maxAgeSeconds * 1000),
        s.userAgent?.slice(0, 200) ?? null,
      ],
    );
    return { token, sessionId };
  }

  /** New token for the same session (after a stage change), so an old cookie stops working. */
  async rotate(
    c: pg.ClientBase,
    sessionId: string,
    changes: { stage?: SessionStage; reauth?: boolean } = {},
  ): Promise<string> {
    const token = newToken();
    const now = this.clock();
    await c.query(
      `update auth_session set token_hash = $2, stage = coalesce($3, stage),
         reauth_at = case when $4 then $5 else reauth_at end, last_seen_at = $5
       where id = $1`,
      [sessionId, tokenHash(token), changes.stage ?? null, changes.reauth ?? false, now],
    );
    return token;
  }

  async revoke(c: pg.ClientBase, sessionId: string): Promise<void> {
    await c.query('update auth_session set revoked_at = $2 where id = $1 and revoked_at is null', [
      sessionId,
      this.clock(),
    ]);
  }

  async revokeAllFor(c: pg.ClientBase, userId: string, exceptSessionId?: string): Promise<void> {
    await c.query(
      'update auth_session set revoked_at = $2 where user_id = $1 and revoked_at is null and id is distinct from $3',
      [userId, this.clock(), exceptSessionId ?? null],
    );
  }

  /** The caller's session, or null when there is none or it has ended. */
  async resolve(req: Request): Promise<AuthContext | null> {
    const token = readCookie(req, SESSION_COOKIE);
    if (!token || token.length > 200) return null;
    const found = await this.pool.query<{ tenant_id: string; session_id: string }>(
      'select * from auth_session_lookup($1)',
      [tokenHash(token)],
    );
    const hit = found.rows[0];
    if (!hit) return null;
    const now = this.clock();
    return withScope(this.pool, { tenantId: hit.tenant_id }, async (c) => {
      const { rows } = await c.query<SessionRow>(
        'select id, user_id, stage, last_seen_at, expires_at, reauth_at, revoked_at from auth_session where id = $1',
        [hit.session_id],
      );
      const s = rows[0];
      if (!s || s.revoked_at) return null;
      const idleLimit = s.last_seen_at.getTime() + this.cfg.sessionIdleMinutes * 60_000;
      if (now.getTime() >= s.expires_at.getTime() || now.getTime() >= idleLimit) {
        await c.query('update auth_session set revoked_at = $2 where id = $1', [s.id, now]);
        return null;
      }
      const p = await loadPrincipal(c, s.user_id);
      if (!p || p.deactivated) return null;
      if (now.getTime() - s.last_seen_at.getTime() > 30_000) {
        await c.query('update auth_session set last_seen_at = $2 where id = $1', [s.id, now]);
      }
      return {
        ...p,
        tenantId: hit.tenant_id,
        sessionId: s.id,
        stage: s.stage,
        reauthAt: s.reauth_at,
      };
    });
  }

  /** Like resolve, but refuses with 401 unless the session is at the given stage. */
  async require(req: Request, stage: SessionStage = 'active'): Promise<AuthContext> {
    const ctx = await this.resolve(req);
    if (!ctx || ctx.stage !== stage) throw new ApiError('UNAUTHENTICATED');
    return ctx;
  }

  recentlyReauthenticated(ctx: AuthContext): boolean {
    return (
      ctx.reauthAt !== null &&
      this.clock().getTime() - ctx.reauthAt.getTime() <= this.cfg.reauthMinutes * 60_000
    );
  }
}
