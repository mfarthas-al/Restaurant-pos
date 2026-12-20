import { uuidv7 } from '@pos/contracts';
import type pg from 'pg';

/** One row in the append-only audit log (doc 05). Every approval, refusal and user change. */
export type AuditEntry = {
  tenantId: string;
  branchId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  actorUserId?: string | null;
  authorisedByUserId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  at: Date;
};

export async function writeAudit(c: pg.ClientBase, e: AuditEntry): Promise<void> {
  await c.query(
    `insert into audit_log (id, tenant_id, branch_id, occurred_at, actor_user_id, authorised_by_user_id,
       action, entity_type, entity_id, before, after, reason)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      uuidv7(),
      e.tenantId,
      e.branchId ?? null,
      e.at,
      e.actorUserId ?? null,
      e.authorisedByUserId ?? null,
      e.action,
      e.entityType,
      e.entityId ?? null,
      e.before === undefined ? null : JSON.stringify(e.before),
      e.after === undefined ? null : JSON.stringify(e.after),
      e.reason ?? null,
    ],
  );
}
