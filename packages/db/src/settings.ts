import type pg from 'pg';

/**
 * Reads branch settings (doc 15) from the latest settings version in force (DEC-055).
 * Values are never constants in code (doc 22 §1). Runs inside a tenant scope.
 */
export type SettingsSnapshot = {
  versionId: string;
  values: Record<string, unknown>;
};

export async function readSettings(
  c: pg.ClientBase,
  opts: { branchId?: string | null; at?: Date } = {},
): Promise<SettingsSnapshot | null> {
  const { rows } = await c.query<{
    id: string;
    definition: { register?: { ref: string; value: unknown }[] };
  }>(
    `select id, definition from config_version
      where kind = 'settings' and effective_from <= $2
        and ($1::uuid is null or branch_id = $1 or branch_id is null)
      order by (branch_id is not null) desc, effective_from desc, version_no desc
      limit 1`,
    [opts.branchId ?? null, opts.at ?? new Date()],
  );
  const row = rows[0];
  if (!row) return null;
  const values: Record<string, unknown> = {};
  for (const r of row.definition.register ?? []) values[r.ref] = r.value;
  return { versionId: row.id, values };
}

/** S-10: wrong PIN attempts before the PIN locks. */
export function pinAttemptLimit(s: SettingsSnapshot | null): number {
  const v = (s?.values['S-10'] as { pinAttemptsBeforeLock?: unknown } | undefined)
    ?.pinAttemptsBeforeLock;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) {
    throw new Error('Setting S-10 (wrong PIN attempts before lock) is missing or not valid');
  }
  return v;
}

/** S-01: manual discount approval limit per role, in percent. */
export function discountApprovalLimits(s: SettingsSnapshot | null): Record<string, number> {
  const v = (s?.values['S-01'] as { discountApprovalLimitPct?: Record<string, number> } | undefined)
    ?.discountApprovalLimitPct;
  return v ?? {};
}

/** S-04: paid-outs above this amount (minor units) need a manager PIN; null when not set. */
export function paidOutApprovalOver(s: SettingsSnapshot | null): number | null {
  const v = (s?.values['S-04'] as { paidOutApprovalOverMinor?: unknown } | undefined)
    ?.paidOutApprovalOverMinor;
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null;
}
