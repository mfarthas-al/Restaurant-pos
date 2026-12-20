import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { newToken, tokenHash, verifySecret } from '@pos/auth';
import {
  PERMISSION_CODES,
  ROLES,
  uuidv7,
  type ErrorCode,
  type OverrideResponse,
  type PermissionCode,
  type RoleCode,
} from '@pos/contracts';
import { approvalRequirement, decideApproval } from '@pos/domain';
import { discountApprovalLimits, readSettings, withScope } from '@pos/db';
import type pg from 'pg';
import type { AuthContext } from '../auth/sessions';
import { LoginThrottle } from '../auth/throttle';
import { writeAudit } from '../infra/audit';
import { ApiError } from '../infra/errors';
import { API_CONFIG, CLOCK, DB, type ApiConfig, type Clock } from '../infra/tokens';

export type OverrideInput = {
  approverPin: string;
  action: string;
  targetType: string;
  targetId?: string;
  branchId: string;
  amountMinor?: number;
  discountPercent?: number;
  reason?: string;
};

/** What an override token is for: one action on one target (P-14). */
export function targetHash(t: {
  action: string;
  targetType: string;
  targetId?: string | null;
  amountMinor?: number | null;
}): string {
  return createHash('sha256')
    .update([t.action, t.targetType, t.targetId ?? '', t.amountMinor ?? ''].join('|'))
    .digest('hex');
}

type Candidate = {
  id: string;
  display_name: string;
  pin_hash: string;
  pin_locked_at: Date | null;
  role: RoleCode;
};

/**
 * Approvals (DEC-091). The approver enters their PIN on the requester's screen; the PIN alone
 * identifies them (P-14). The requester's own PIN is always refused, and so is anyone without
 * the right to approve or over their limit. Every approval and refusal is audited.
 */
@Injectable()
export class ApprovalsService {
  constructor(
    @Inject(DB) private readonly pool: pg.Pool,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(API_CONFIG) private readonly cfg: ApiConfig,
    @Inject(LoginThrottle) private readonly throttle: LoginThrottle,
  ) {}

  async override(ctx: AuthContext, input: OverrideInput): Promise<OverrideResponse> {
    if (!(PERMISSION_CODES as string[]).includes(input.action))
      throw new ApiError('VALIDATION_FAILED', 'Unknown action');
    const action = input.action as PermissionCode;
    const requirement = approvalRequirement(ctx.role, action, { overThreshold: true });
    if (requirement === 'refused')
      throw new ApiError('FORBIDDEN', 'You can’t do this, even with approval.');
    if (ctx.branchIds !== 'all' && !ctx.branchIds.includes(input.branchId))
      throw new ApiError('FORBIDDEN');
    const key = `override:${ctx.sessionId}`;
    if (this.throttle.blocked(key)) throw new ApiError('TOO_MANY_ATTEMPTS');

    const now = this.clock();
    const out = await withScope(
      this.pool,
      { tenantId: ctx.tenantId },
      async (
        c,
      ): Promise<
        { ok: true; value: OverrideResponse } | { ok: false; code: ErrorCode; message: string }
      > => {
        const refuse = async (code: ErrorCode, message: string, approverId?: string) => {
          await writeAudit(c, {
            tenantId: ctx.tenantId,
            branchId: input.branchId,
            action: 'approval.refused',
            entityType: input.targetType,
            entityId: isUuid(input.targetId) ? input.targetId : null,
            actorUserId: ctx.userId,
            authorisedByUserId: approverId ?? null,
            after: {
              action,
              targetId: input.targetId ?? null,
              amountMinor: input.amountMinor ?? null,
              discountPercent: input.discountPercent ?? null,
            },
            reason: code,
            at: now,
          });
          return { ok: false as const, code, message };
        };

        const candidates = await this.candidates(c, input.branchId);
        const matches: Candidate[] = [];
        for (const cand of candidates)
          if (await verifySecret(cand.pin_hash, input.approverPin)) matches.push(cand);
        if (matches.length !== 1) {
          this.throttle.fail(key);
          return refuse('PIN_NOT_RECOGNISED', 'PIN not recognised.');
        }
        const approver = matches[0]!;
        const settings = await readSettings(c, { branchId: input.branchId, at: now });
        const decision = decideApproval({
          action,
          requesterId: ctx.userId,
          approver: {
            userId: approver.id,
            role: approver.role,
            active: true,
            locked: approver.pin_locked_at !== null,
          },
          limits: {
            discountPercent: discountApprovalLimits(settings) as Partial<Record<RoleCode, number>>,
          },
          discountPercent: input.discountPercent,
        });
        if (!decision.ok) {
          const detail =
            decision.code === 'APPROVER_IS_REQUESTER'
              ? `A different manager must approve. ${ctx.displayName} asked for this, so their own PIN can’t approve it.`
              : decision.message;
          return refuse(decision.code, detail, approver.id);
        }

        const approvalId = uuidv7();
        await c.query(
          `insert into approval (id, tenant_id, branch_id, action, target_type, target_id, amount_minor, reason, requested_by, approved_by, at)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            approvalId,
            ctx.tenantId,
            input.branchId,
            action,
            input.targetType,
            input.targetId ?? null,
            input.amountMinor ?? null,
            input.reason ?? null,
            ctx.userId,
            approver.id,
            now,
          ],
        );
        const token = newToken();
        const expiresAt = new Date(now.getTime() + this.cfg.overrideTokenSeconds * 1000);
        await c.query(
          `insert into override_token (id, tenant_id, approval_id, token_hash, action, target_hash, requested_by, expires_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            uuidv7(),
            ctx.tenantId,
            approvalId,
            tokenHash(token),
            action,
            targetHash(input),
            ctx.userId,
            expiresAt,
          ],
        );
        await writeAudit(c, {
          tenantId: ctx.tenantId,
          branchId: input.branchId,
          action: 'approval.granted',
          entityType: input.targetType,
          entityId: isUuid(input.targetId) ? input.targetId : null,
          actorUserId: ctx.userId,
          authorisedByUserId: approver.id,
          after: {
            action,
            approvalId,
            targetId: input.targetId ?? null,
            amountMinor: input.amountMinor ?? null,
          },
          reason: input.reason ?? null,
          at: now,
        });
        return {
          ok: true,
          value: {
            token,
            approvalId,
            approvedBy: {
              userId: approver.id,
              displayName: approver.display_name,
              role: approver.role,
            },
            expiresAt: expiresAt.toISOString(),
          },
        };
      },
    );
    if (!out.ok) throw new ApiError(out.code, out.message);
    this.throttle.clear(key);
    return out.value;
  }

  /**
   * Spends an override token: only by the requester, only for the approved action and target,
   * only once, only before it expires. Returns the approval to reference on the document.
   */
  async consume(
    c: pg.ClientBase,
    ctx: Pick<AuthContext, 'userId'>,
    token: string,
    target: {
      action: PermissionCode;
      targetType: string;
      targetId?: string | null;
      amountMinor?: number | null;
    },
  ): Promise<{ approvalId: string; approvedBy: string }> {
    const now = this.clock();
    const { rows } = await c.query<{
      id: string;
      approval_id: string;
      action: string;
      target_hash: string;
      requested_by: string;
      expires_at: Date;
      used_at: Date | null;
      approved_by: string;
    }>(
      `select t.id, t.approval_id, t.action, t.target_hash, t.requested_by, t.expires_at, t.used_at, a.approved_by
         from override_token t join approval a on a.id = t.approval_id where t.token_hash = $1 for update of t`,
      [tokenHash(token)],
    );
    const t = rows[0];
    if (
      !t ||
      t.used_at ||
      now.getTime() > t.expires_at.getTime() ||
      t.requested_by !== ctx.userId ||
      t.action !== target.action ||
      t.target_hash !== targetHash(target)
    ) {
      throw new ApiError('FORBIDDEN', 'This approval is not valid for this action. Ask again.');
    }
    await c.query('update override_token set used_at = $2 where id = $1', [t.id, now]);
    return { approvalId: t.approval_id, approvedBy: t.approved_by };
  }

  /** Active people who work in this branch (or every branch) and have a PIN. */
  private async candidates(c: pg.ClientBase, branchId: string): Promise<Candidate[]> {
    const { rows } = await c.query<Candidate>(
      `select distinct on (u.id) u.id, u.display_name, u.pin_hash, u.pin_locked_at, r.code as role
         from app_user u join user_role_assignment a on a.user_id = u.id join role r on r.id = a.role_id
        where u.deactivated_at is null and u.pin_hash is not null and (a.branch_id = $1 or a.branch_id is null)
        order by u.id, r.level desc`,
      [branchId],
    );
    return rows;
  }
}

function isUuid(v: string | undefined): v is string {
  return !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

export const ROLE_LABELS = ROLES;
