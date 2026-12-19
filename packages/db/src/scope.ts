import type pg from 'pg';
import { isUuidV7 } from '@pos/contracts';

/**
 * The tenant (and optionally branch) a piece of work runs for (DEC-013, DEC-014).
 * Row-level security reads these from transaction-local settings, so a scope can
 * never leak into the next request that reuses the pooled connection.
 */
export type Scope = { tenantId: string; branchId?: string | null };

function check(id: string, what: string): void {
  if (!isUuidV7(id)) throw new TypeError(`${what} must be a UUIDv7, got "${id}"`);
}

/** Runs `fn` in one transaction with the scope set. Commits on success, rolls back on error. */
export async function withScope<T>(
  pool: pg.Pool,
  scope: Scope,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  check(scope.tenantId, 'tenantId');
  if (scope.branchId) check(scope.branchId, 'branchId');
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(
      `select set_config('app.tenant_id', $1, true), set_config('app.branch_id', $2, true)`,
      [scope.tenantId, scope.branchId ?? ''],
    );
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (err) {
    await client.query('rollback').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
