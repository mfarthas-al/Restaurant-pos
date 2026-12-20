import { ROLES, type GrantKind, type Me, type PermissionCode, type RoleCode } from '@pos/contracts';
import type pg from 'pg';

/** A user with their highest role and the branches they work in. */
export type Principal = {
  userId: string;
  displayName: string;
  email: string | null;
  role: RoleCode;
  level: number;
  branchIds: string[] | 'all';
  deactivated: boolean;
};

export async function loadPrincipal(c: pg.ClientBase, userId: string): Promise<Principal | null> {
  const { rows } = await c.query<{
    id: string;
    display_name: string;
    email: string | null;
    deactivated_at: Date | null;
    role: RoleCode;
    level: number;
    branch_id: string | null;
  }>(
    `select u.id, u.display_name, u.email, u.deactivated_at, r.code as role, r.level, a.branch_id
       from app_user u
       join user_role_assignment a on a.user_id = u.id
       join role r on r.id = a.role_id
      where u.id = $1
      order by r.level desc`,
    [userId],
  );
  const top = rows[0];
  if (!top) return null;
  const branchIds = rows.some((r) => r.branch_id === null)
    ? ('all' as const)
    : [...new Set(rows.map((r) => r.branch_id as string))];
  return {
    userId: top.id,
    displayName: top.display_name,
    email: top.email,
    role: top.role,
    level: top.level,
    branchIds,
    deactivated: top.deactivated_at !== null,
  };
}

export async function buildMe(
  c: pg.ClientBase,
  tenantId: string,
  p: Principal,
  reauthAt: Date | null,
): Promise<Me> {
  const tenant = await c.query<{ id: string; name: string }>(
    'select id, name from tenant where id = $1',
    [tenantId],
  );
  const branches = await c.query<{ id: string; code: string; name: string }>(
    p.branchIds === 'all'
      ? 'select id, code, name from branch order by name'
      : 'select id, code, name from branch where id = any($1) order by name',
    p.branchIds === 'all' ? [] : [p.branchIds],
  );
  const grants = await c.query<{ permission_code: PermissionCode; grant_kind: GrantKind }>(
    `select rp.permission_code, rp.grant_kind from role_permission rp join role r on r.id = rp.role_id
      where r.code = $1 order by 1`,
    [p.role],
  );
  return {
    userId: p.userId,
    displayName: p.displayName,
    email: p.email,
    role: p.role,
    roleLabel: ROLES[p.role].label,
    level: p.level,
    tenant: tenant.rows[0] ?? { id: tenantId, name: '' },
    allBranches: p.branchIds === 'all',
    branches: branches.rows,
    permissions: Object.fromEntries(grants.rows.map((g) => [g.permission_code, g.grant_kind])),
    reauthAt: reauthAt?.toISOString() ?? null,
  };
}
