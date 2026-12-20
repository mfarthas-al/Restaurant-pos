import { Inject, Injectable } from '@nestjs/common';
import { newToken, tokenHash, type Mailer } from '@pos/auth';
import {
  PERMISSIONS,
  PERMISSION_CODES,
  ROLES,
  ROLE_CODES,
  grantFor,
  uuidv7,
  type GrantKind,
  type PermissionCode,
  type RoleCode,
  type RoleMatrix,
  type UserDetail,
  type UserRow,
  type UserStatus,
} from '@pos/contracts';
import { userActionDecision, type Manager, type ManagedUser, type UserAction } from '@pos/domain';
import {
  discountApprovalLimits,
  paidOutApprovalOver,
  pinAttemptLimit,
  readSettings,
  withScope,
} from '@pos/db';
import type pg from 'pg';
import type { AuthContext } from '../auth/sessions';
import { Sessions } from '../auth/sessions';
import { writeAudit } from '../infra/audit';
import { ApiError } from '../infra/errors';
import { API_CONFIG, CLOCK, DB, MAILER, type ApiConfig, type Clock } from '../infra/tokens';

type UserDbRow = {
  id: string;
  display_name: string;
  email: string | null;
  role: RoleCode;
  level: number;
  branch_id: string | null;
  branch_name: string | null;
  pin_hash: string | null;
  pin_must_change: boolean;
  pin_locked_at: Date | null;
  pin_set_at: Date | null;
  deactivated_at: Date | null;
  version: number;
};

const USER_SELECT = `
  select distinct on (u.id) u.id, u.display_name, u.email, r.code as role, r.level, a.branch_id, b.name as branch_name,
         u.pin_hash, u.pin_must_change, u.pin_locked_at, u.pin_set_at, u.deactivated_at, u.version
    from app_user u
    join user_role_assignment a on a.user_id = u.id
    join role r on r.id = a.role_id
    left join branch b on b.id = a.branch_id`;

export function statusOf(
  u: Pick<UserDbRow, 'deactivated_at' | 'pin_locked_at' | 'pin_hash' | 'pin_must_change'>,
): UserStatus {
  if (u.deactivated_at) return 'inactive';
  if (u.pin_locked_at) return 'locked';
  if (!u.pin_hash || u.pin_must_change) return 'new_pin';
  return 'active';
}

const asManager = (ctx: AuthContext): Manager => ({
  userId: ctx.userId,
  role: ctx.role,
  branchIds: ctx.branchIds,
});
const asManaged = (u: UserDbRow): ManagedUser => ({
  userId: u.id,
  role: u.role,
  branchId: u.branch_id,
});

export type { UserDetail, RoleMatrix };

/** Users and roles (B-08, DEC-087). Every change and every refusal is audited. */
@Injectable()
export class UsersService {
  constructor(
    @Inject(DB) private readonly pool: pg.Pool,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(API_CONFIG) private readonly cfg: ApiConfig,
    @Inject(Sessions) private readonly sessions: Sessions,
  ) {}

  private requireManage(ctx: AuthContext): void {
    if (!grantFor(ctx.role, 'users.manage'))
      throw new ApiError('FORBIDDEN', 'You can’t manage users here.');
  }

  async list(ctx: AuthContext, branchId?: string): Promise<UserRow[]> {
    this.requireManage(ctx);
    if (branchId && ctx.branchIds !== 'all' && !ctx.branchIds.includes(branchId))
      throw new ApiError('FORBIDDEN');
    return withScope(this.pool, { tenantId: ctx.tenantId }, async (c) => {
      const branches = branchId ? [branchId] : ctx.branchIds === 'all' ? null : ctx.branchIds;
      const { rows } = await c.query<UserDbRow>(
        `${USER_SELECT}
          where ($1::uuid[] is null or a.branch_id = any($1) or a.branch_id is null)
          order by u.id, r.level desc`,
        [branches],
      );
      const activeOwners = await this.activeOwners(c);
      const changes = await this.lastChanges(
        c,
        rows.map((r) => r.id),
      );
      return rows
        .sort((a, b) => b.level - a.level || a.display_name.localeCompare(b.display_name))
        .map((u) => this.toRow(ctx, u, activeOwners, changes.get(u.id) ?? null));
    });
  }

  roleMatrix(ctx: AuthContext): Promise<RoleMatrix> {
    if (!grantFor(ctx.role, 'backoffice.signin')) throw new ApiError('FORBIDDEN');
    return withScope(this.pool, { tenantId: ctx.tenantId }, async (c) => {
      const roles = await c.query<{ code: RoleCode; name: string; level: number }>(
        'select code, name, level from role order by level',
      );
      const grants = await c.query<{
        role: RoleCode;
        permission_code: PermissionCode;
        grant_kind: GrantKind;
      }>(
        'select r.code as role, rp.permission_code, rp.grant_kind from role_permission rp join role r on r.id = rp.role_id',
      );
      const byPerm = new Map<string, Partial<Record<RoleCode, GrantKind>>>();
      for (const g of grants.rows)
        byPerm.set(g.permission_code, { ...byPerm.get(g.permission_code), [g.role]: g.grant_kind });
      const settings = await readSettings(c, {
        branchId: ctx.branchIds === 'all' ? null : (ctx.branchIds[0] ?? null),
        at: this.clock(),
      });
      return {
        limits: {
          discountPct: discountApprovalLimits(settings) as Partial<Record<RoleCode, number>>,
          paidOutOverMinor: paidOutApprovalOver(settings),
          pinAttemptsBeforeLock: settings ? pinAttemptLimit(settings) : null,
        },
        roles: roles.rows.map((r) => ({ code: r.code, label: r.name, level: r.level })),
        permissions: PERMISSION_CODES.map((code) => ({
          code,
          label: PERMISSIONS[code].label,
          enforcer: PERMISSIONS[code].enforcer,
          grants: byPerm.get(code) ?? {},
        })),
      };
    });
  }

  async create(
    ctx: AuthContext,
    input: { displayName: string; role: RoleCode; branchId: string | null; email?: string | null },
  ): Promise<UserDetail> {
    const now = this.clock();
    const branchId =
      input.role === 'owner'
        ? null
        : (input.branchId ??
          (ctx.branchIds !== 'all' && ctx.branchIds.length === 1 ? ctx.branchIds[0]! : null));
    if (input.role !== 'owner' && !branchId)
      throw new ApiError('VALIDATION_FAILED', 'Choose a branch');
    const out = await withScope(this.pool, { tenantId: ctx.tenantId }, async (c) => {
      const activeOwners = await this.activeOwners(c);
      const d = userActionDecision(asManager(ctx), null, 'create', {
        newRole: input.role,
        branchId,
        activeOwners,
      });
      if (!d.ok) {
        await this.refused(c, ctx, 'create', null, d.code, { role: input.role, branchId });
        return d;
      }
      if (
        branchId &&
        (await c.query('select 1 from branch where id = $1', [branchId])).rowCount === 0
      ) {
        return {
          ok: false as const,
          code: 'VALIDATION_FAILED' as const,
          message: 'Unknown branch',
        };
      }
      if (
        input.email &&
        (await c.query('select 1 from auth_login_lookup($1)', [input.email])).rowCount
      ) {
        return {
          ok: false as const,
          code: 'CONFLICT' as const,
          message: 'This email is already used',
        };
      }
      const id = uuidv7();
      await c.query(
        `insert into app_user (id, tenant_id, display_name, email, pin_must_change, created_at, updated_at)
         values ($1, $2, $3, $4, true, $5, $5)`,
        [id, ctx.tenantId, input.displayName, input.email ?? null, now],
      );
      await c.query(
        `insert into user_role_assignment (id, tenant_id, user_id, role_id, branch_id)
         values ($1, $2, $3, (select id from role where code = $4), $5)`,
        [uuidv7(), ctx.tenantId, id, input.role, branchId],
      );
      await writeAudit(c, {
        tenantId: ctx.tenantId,
        branchId,
        action: 'user.created',
        entityType: 'app_user',
        entityId: id,
        actorUserId: ctx.userId,
        after: {
          displayName: input.displayName,
          role: input.role,
          branchId,
          email: input.email ?? null,
        },
        at: now,
      });
      if (input.email && grantFor(input.role, 'backoffice.signin'))
        await this.sendSetPassword(c, ctx.tenantId, id, input.email);
      return { ok: true as const, id };
    });
    if (!out.ok) throw new ApiError(out.code, out.message);
    return this.get(ctx, out.id);
  }

  async get(ctx: AuthContext, id: string): Promise<UserDetail> {
    return withScope(this.pool, { tenantId: ctx.tenantId }, async (c) => {
      const u = await this.load(c, id);
      if (!u || (u.id !== ctx.userId && !this.visible(ctx, u))) throw new ApiError('NOT_FOUND');
      const row = this.toRow(
        ctx,
        u,
        await this.activeOwners(c),
        (await this.lastChanges(c, [id])).get(id) ?? null,
      );
      const recent = await c.query<{
        action: string;
        occurred_at: Date;
        by: string | null;
        reason: string | null;
      }>(
        `select l.action, l.occurred_at, a.display_name as by, l.reason
           from audit_log l left join app_user a on a.id = l.actor_user_id
          where l.entity_type = 'app_user' and l.entity_id = $1
            and (l.action like 'user.%' or l.action in ('auth.login', 'auth.password_changed'))
            and l.action not like '%refused'
          order by l.occurred_at desc, l.id desc limit 5`,
        [id],
      );
      return {
        ...row,
        recent: recent.rows.map((r) => ({
          action: r.action,
          at: r.occurred_at.toISOString(),
          by: r.by,
          reason: r.reason,
        })),
      };
    });
  }

  /** reset-pin, unlock, deactivate, reactivate. */
  async act(
    ctx: AuthContext,
    id: string,
    action: 'reset_pin' | 'unlock' | 'deactivate' | 'reactivate',
    reason?: string,
  ): Promise<UserDetail> {
    const now = this.clock();
    const self = id === ctx.userId;
    const decisionAction: UserAction = self && action === 'reset_pin' ? 'reset_own_pin' : action;
    if (decisionAction !== 'reset_own_pin') this.requireManage(ctx);
    const out = await withScope(this.pool, { tenantId: ctx.tenantId }, async (c) => {
      const u = await this.load(c, id, true);
      if (!u || (!self && !this.visible(ctx, u)))
        return { ok: false as const, code: 'NOT_FOUND' as const, message: 'Not found' };
      const activeOwners = await this.activeOwners(c);
      const d = userActionDecision(asManager(ctx), asManaged(u), decisionAction, {
        activeOwners,
        reauthenticated: this.sessions.recentlyReauthenticated(ctx),
      });
      if (!d.ok) {
        await this.refused(c, ctx, decisionAction, u, d.code);
        return d;
      }
      const before = { status: statusOf(u) };
      switch (action) {
        case 'reset_pin': // the old PIN stops working; the user chooses a new one on the till (DEC-087)
          await c.query(
            `update app_user set pin_hash = null, pin_must_change = true, pin_failed_attempts = 0, pin_locked_at = null,
               updated_at = $2, version = version + 1 where id = $1`,
            [id, now],
          );
          break;
        case 'unlock':
          await c.query(
            `update app_user set pin_failed_attempts = 0, pin_locked_at = null, updated_at = $2, version = version + 1 where id = $1`,
            [id, now],
          );
          break;
        case 'deactivate':
          await c.query(
            `update app_user set deactivated_at = $2, updated_at = $2, version = version + 1 where id = $1`,
            [id, now],
          );
          await this.sessions.revokeAllFor(c, id);
          break;
        case 'reactivate': // back with a new PIN of their own choosing (board B-08)
          await c.query(
            `update app_user set deactivated_at = null, pin_hash = null, pin_must_change = true, pin_failed_attempts = 0,
               pin_locked_at = null, updated_at = $2, version = version + 1 where id = $1`,
            [id, now],
          );
          break;
      }
      const after = await this.load(c, id);
      await writeAudit(c, {
        tenantId: ctx.tenantId,
        branchId: u.branch_id,
        action: decisionAction === 'reset_own_pin' ? 'user.own_pin_reset' : `user.${action}`,
        entityType: 'app_user',
        entityId: id,
        actorUserId: ctx.userId,
        before,
        after: after ? { status: statusOf(after) } : undefined,
        reason: reason ?? null,
        at: now,
      });
      return { ok: true as const };
    });
    if (!out.ok) throw new ApiError(out.code, out.message);
    return this.get(ctx, id);
  }

  async changeRole(
    ctx: AuthContext,
    id: string,
    role: RoleCode,
    branchId?: string | null,
  ): Promise<UserDetail> {
    this.requireManage(ctx);
    const now = this.clock();
    const out = await withScope(this.pool, { tenantId: ctx.tenantId }, async (c) => {
      const u = await this.load(c, id, true);
      if (!u || (id !== ctx.userId && !this.visible(ctx, u)))
        return { ok: false as const, code: 'NOT_FOUND' as const, message: 'Not found' };
      const d = userActionDecision(asManager(ctx), asManaged(u), 'change_role', {
        newRole: role,
        activeOwners: await this.activeOwners(c),
      });
      if (!d.ok) {
        await this.refused(c, ctx, 'change_role', u, d.code, { role });
        return d;
      }
      const newBranch = role === 'owner' ? null : (branchId ?? u.branch_id);
      if (role !== 'owner' && !newBranch)
        return {
          ok: false as const,
          code: 'VALIDATION_FAILED' as const,
          message: 'Choose a branch',
        };
      if (newBranch && ctx.branchIds !== 'all' && !ctx.branchIds.includes(newBranch)) {
        return {
          ok: false as const,
          code: 'FORBIDDEN' as const,
          message: 'You can’t manage users here.',
        };
      }
      await c.query(
        'delete from user_role_assignment where user_id = $1 and role_id <> (select id from role where code = $2)',
        [id, u.role],
      );
      await c.query(
        `update user_role_assignment set role_id = (select id from role where code = $2), branch_id = $3 where user_id = $1`,
        [id, role, newBranch],
      );
      await c.query('update app_user set updated_at = $2, version = version + 1 where id = $1', [
        id,
        now,
      ]);
      await writeAudit(c, {
        tenantId: ctx.tenantId,
        branchId: newBranch ?? u.branch_id,
        action: 'user.role_changed',
        entityType: 'app_user',
        entityId: id,
        actorUserId: ctx.userId,
        before: { role: u.role, branchId: u.branch_id },
        after: { role, branchId: newBranch },
        at: now,
      });
      return { ok: true as const };
    });
    if (!out.ok) throw new ApiError(out.code, out.message);
    return this.get(ctx, id);
  }

  // ------------------------------------------------------------------------------------------

  private visible(ctx: AuthContext, u: UserDbRow): boolean {
    return ctx.branchIds === 'all' || u.branch_id === null || ctx.branchIds.includes(u.branch_id);
  }

  private async load(c: pg.ClientBase, id: string, lock = false): Promise<UserDbRow | null> {
    if (lock) await c.query('select 1 from app_user where id = $1 for update', [id]);
    const { rows } = await c.query<UserDbRow>(
      `${USER_SELECT} where u.id = $1 order by u.id, r.level desc`,
      [id],
    );
    return rows[0] ?? null;
  }

  private async activeOwners(c: pg.ClientBase): Promise<number> {
    const { rows } = await c.query<{ n: number }>(
      `select count(distinct u.id)::int as n from app_user u join user_role_assignment a on a.user_id = u.id
         join role r on r.id = a.role_id where r.level = 4 and u.deactivated_at is null`,
    );
    return rows[0]?.n ?? 0;
  }

  private async lastChanges(
    c: pg.ClientBase,
    ids: string[],
  ): Promise<Map<string, UserRow['lastChange']>> {
    const { rows } = await c.query<{
      entity_id: string;
      action: string;
      occurred_at: Date;
      by: string | null;
    }>(
      `select distinct on (l.entity_id) l.entity_id, l.action, l.occurred_at, u.display_name as by
         from audit_log l left join app_user u on u.id = l.actor_user_id
        where l.entity_type = 'app_user' and l.entity_id = any($1) and l.action like 'user.%' and l.action not like '%refused'
        order by l.entity_id, l.occurred_at desc, l.id desc`,
      [ids],
    );
    return new Map(
      rows.map((r) => [
        r.entity_id,
        { action: r.action, at: r.occurred_at.toISOString(), by: r.by },
      ]),
    );
  }

  private toRow(
    ctx: AuthContext,
    u: UserDbRow,
    activeOwners: number,
    lastChange: UserRow['lastChange'],
  ): UserRow {
    const d = userActionDecision(asManager(ctx), asManaged(u), 'reset_pin', { activeOwners });
    return {
      id: u.id,
      displayName: u.display_name,
      email: u.email,
      role: u.role,
      roleLabel: ROLES[u.role].label,
      level: u.level,
      branchId: u.branch_id,
      branchName: u.branch_name,
      status: statusOf(u),
      actions: d.ok ? { allowed: true } : { allowed: false, reason: d.message },
      pinSetAt: u.pin_set_at?.toISOString() ?? null,
      lastChange,
    };
  }

  private async refused(
    c: pg.ClientBase,
    ctx: AuthContext,
    action: string,
    u: UserDbRow | null,
    code: string,
    extra?: unknown,
  ) {
    await writeAudit(c, {
      tenantId: ctx.tenantId,
      branchId: u?.branch_id ?? null,
      action: `user.${action}_refused`,
      entityType: 'app_user',
      entityId: u?.id ?? null,
      actorUserId: ctx.userId,
      after: extra,
      reason: code,
      at: this.clock(),
    });
  }

  /** New back-office users choose their own password from an emailed link (never set by a manager). */
  private async sendSetPassword(
    c: pg.ClientBase,
    tenantId: string,
    userId: string,
    email: string,
  ): Promise<void> {
    const token = newToken();
    const now = this.clock();
    await c.query(
      `insert into password_reset (id, tenant_id, user_id, token_hash, expires_at, created_at) values ($1, $2, $3, $4, $5, $6)`,
      [uuidv7(), tenantId, userId, tokenHash(token), new Date(now.getTime() + 24 * 3_600_000), now],
    );
    await this.mailer.send({
      to: email,
      subject: 'Set your back-office password',
      text: `You have a back-office account. Open this link within 24 hours to choose your password:\n\n${this.cfg.backofficeUrl}/signin/reset#token=${token}`,
    });
  }
}

export const ALL_ROLES = ROLE_CODES;
