import type pg from 'pg';
import { hashPassword, hashPin } from '@pos/auth';
import {
  GRANTS,
  PERMISSIONS,
  PERMISSION_CODES,
  ROLES,
  ROLE_CODES,
  uuidv7,
  type RoleCode,
} from '@pos/contracts';
import { DEMO_PASSWORD, DEMO_PINS } from './demo-credentials';
import { SEED } from './ids';
import { SETTINGS_REGISTER } from './settings-register';
import { EXAMPLE_SETTING_VALUES } from './settings-values';

/**
 * Sample data for local development and demos (doc 22 §1: the Nugegoda branch from the designs),
 * plus a second tenant used to check isolation by hand. Runs as the admin connection because
 * tenants are created by the platform admin (DEC-049). Safe to run again: fixed IDs, no duplicates.
 */

type SeedUser = {
  id: string;
  /** Key into DEMO_PINS. */
  key?: string;
  name: string;
  role: RoleCode;
  email?: string;
  state?: 'locked' | 'new_pin' | 'inactive';
  branch: 'all' | 'nugegoda';
};

// Group 4 Users board (G4-8).
const DEMO_USERS: SeedUser[] = [
  {
    id: SEED.users.dilan,
    key: 'dilan',
    name: 'Dilan F.',
    role: 'owner',
    email: 'dilan@demo.pos.local',
    branch: 'all',
  },
  {
    id: SEED.users.kumari,
    key: 'kumari',
    name: 'Kumari P.',
    role: 'branch_manager',
    email: 'kumari@demo.pos.local',
    branch: 'nugegoda',
  },
  {
    id: SEED.users.ruwan,
    key: 'ruwan',
    name: 'Ruwan S.',
    role: 'shift_manager',
    branch: 'nugegoda',
  },
  { id: SEED.users.nimal, key: 'nimal', name: 'Nimal P.', role: 'cashier', branch: 'nugegoda' },
  {
    id: SEED.users.sanduni,
    key: 'sanduni',
    name: 'Sanduni W.',
    role: 'cashier',
    state: 'locked',
    branch: 'nugegoda',
  },
  {
    id: SEED.users.ishara,
    key: 'ishara',
    name: 'Ishara M.',
    role: 'cashier',
    state: 'new_pin',
    branch: 'nugegoda',
  },
  {
    id: SEED.users.tharindu,
    key: 'tharindu',
    name: 'Tharindu K.',
    role: 'cashier',
    state: 'inactive',
    branch: 'nugegoda',
  },
];

export type SeedResult = { tenants: number; users: number; createdNow: boolean };

/** Role IDs are derived per tenant on first insert and looked up afterwards. */
async function ensureRoles(c: pg.ClientBase, tenantId: string): Promise<Record<RoleCode, string>> {
  for (const code of ROLE_CODES) {
    await c.query(
      `insert into role (id, tenant_id, code, name, level) values ($1, $2, $3, $4, $5)
       on conflict (tenant_id, code) do nothing`,
      [uuidv7(), tenantId, code, ROLES[code].label, ROLES[code].level],
    );
  }
  const { rows } = await c.query<{ id: string; code: RoleCode }>(
    'select id, code from role where tenant_id = $1',
    [tenantId],
  );
  const ids = Object.fromEntries(rows.map((r) => [r.code, r.id])) as Record<RoleCode, string>;
  for (const permission of PERMISSION_CODES) {
    for (const [role, grant] of Object.entries(GRANTS[permission]) as [
      RoleCode,
      NonNullable<(typeof GRANTS)[typeof permission][RoleCode]>,
    ][]) {
      await c.query(
        `insert into role_permission (tenant_id, role_id, permission_code, grant_kind, scope, read_only, flagged)
         values ($1, $2, $3, $4, $5, $6, $7) on conflict (role_id, permission_code) do nothing`,
        [
          tenantId,
          ids[role],
          permission,
          grant.kind,
          grant.scope ?? null,
          grant.readOnly ?? false,
          grant.flagged ?? false,
        ],
      );
    }
  }
  return ids;
}

async function ensureUser(
  c: pg.ClientBase,
  tenantId: string,
  branchId: string,
  roleIds: Record<RoleCode, string>,
  u: SeedUser,
): Promise<void> {
  await c.query(
    `insert into app_user (id, tenant_id, display_name, email, pin_must_change, pin_failed_attempts, pin_locked_at, deactivated_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict (id) do nothing`,
    [
      u.id,
      tenantId,
      u.name,
      u.email ?? null,
      u.state === 'new_pin',
      u.state === 'locked' ? 5 : 0,
      u.state === 'locked' ? new Date('2026-12-19T18:42:00+05:30') : null,
      u.state === 'inactive' ? new Date('2026-12-01T09:00:00+05:30') : null,
    ],
  );
  // Local demo sign-in values (Argon2id, DEC-019). Only set when missing, so changes made while
  // testing are kept when the seed runs again.
  const pin = u.key ? DEMO_PINS[u.key] : undefined;
  if (pin) {
    await c.query(
      `update app_user set pin_hash = $2, pin_set_at = '2026-12-20T09:00:00+05:30' where id = $1 and pin_hash is null`,
      [u.id, await hashPin(pin)],
    );
  }
  if (u.email) {
    await c.query(
      `update app_user set password_hash = $2 where id = $1 and password_hash is null`,
      [u.id, await hashPassword(DEMO_PASSWORD)],
    );
  }
  const exists = await c.query('select 1 from user_role_assignment where user_id = $1', [u.id]);
  if (exists.rowCount === 0) {
    await c.query(
      `insert into user_role_assignment (id, tenant_id, user_id, role_id, branch_id) values ($1, $2, $3, $4, $5)`,
      [uuidv7(), tenantId, u.id, roleIds[u.role], u.branch === 'all' ? null : branchId],
    );
  }
}

function settingsDefinition() {
  return {
    note: 'Example values from doc 15. Nothing here is confirmed yet (DEC-064, DEC-090).',
    register: SETTINGS_REGISTER.map((r) => ({
      ...r,
      status: 'example' as const,
      value: (EXAMPLE_SETTING_VALUES as Record<string, unknown>)[r.ref] ?? null,
    })),
  };
}

async function ensureTenant(
  c: pg.ClientBase,
  t: {
    id: string;
    name: string;
    branchId: string;
    branchCode: string;
    branchName: string;
    settingsItem: string;
  },
  users: SeedUser[],
): Promise<boolean> {
  const created = await c.query(
    `insert into tenant (id, name) values ($1, $2) on conflict (id) do nothing`,
    [t.id, t.name],
  );
  await c.query(
    `insert into branch (id, tenant_id, code, name) values ($1, $2, $3, $4) on conflict (id) do nothing`,
    [t.branchId, t.id, t.branchCode, t.branchName],
  );
  const roleIds = await ensureRoles(c, t.id);
  for (const u of users) await ensureUser(c, t.id, t.branchId, roleIds, u);
  await c.query(
    `insert into config_version (id, tenant_id, branch_id, kind, parent_id, version_no, effective_from, definition)
     values ($1, $2, $3, 'settings', $4, 1, '2026-12-20T00:00:00+05:30', $5)
     on conflict (tenant_id, kind, parent_id, version_no) do nothing`,
    [uuidv7(), t.id, t.branchId, t.settingsItem, JSON.stringify(settingsDefinition())],
  );
  if (created.rowCount === 1) {
    await c.query(
      `insert into audit_log (id, tenant_id, action, entity_type, entity_id, after, reason)
       values ($1, $2, 'seed.loaded', 'tenant', $2, $3, 'Sample data for local development')`,
      [uuidv7(), t.id, JSON.stringify({ users: users.length, branch: t.branchName })],
    );
  }
  return created.rowCount === 1;
}

export async function seed(c: pg.ClientBase): Promise<SeedResult> {
  await c.query('begin');
  try {
    for (const code of PERMISSION_CODES) {
      const p = PERMISSIONS[code] as { enforcer: string; label: string; approval?: boolean };
      await c.query(
        `insert into permission (code, enforcer, label, needs_approval) values ($1, $2, $3, $4)
         on conflict (code) do update set enforcer = excluded.enforcer, label = excluded.label, needs_approval = excluded.needs_approval`,
        [code, p.enforcer, p.label, p.approval ?? false],
      );
    }
    const demo = await ensureTenant(
      c,
      {
        id: SEED.demoTenant,
        name: 'Demo QSR (sample data)',
        branchId: SEED.nugegoda,
        branchCode: 'NUG',
        branchName: 'Nugegoda',
        settingsItem: SEED.settingsItem,
      },
      DEMO_USERS,
    );
    await ensureTenant(
      c,
      {
        id: SEED.otherTenant,
        name: 'Other Restaurant (isolation check)',
        branchId: SEED.kandy,
        branchCode: 'KDY',
        branchName: 'Kandy',
        settingsItem: SEED.settingsItemOther,
      },
      [
        {
          id: SEED.users.otherOwner,
          name: 'Other Owner',
          role: 'owner',
          email: 'owner@other.pos.local',
          branch: 'all',
        },
      ],
    );
    await c.query('commit');
    return { tenants: 2, users: DEMO_USERS.length + 1, createdNow: demo };
  } catch (err) {
    await c.query('rollback');
    throw err;
  }
}
