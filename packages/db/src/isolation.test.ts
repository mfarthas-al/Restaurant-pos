import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { uuidv7 } from '@pos/contracts';
import { appRoleProblems, assertSafeAppRole } from './role-check';
import { withScope, type Scope } from './scope';
import { createTestDatabase, type TestDb } from './testing';

/**
 * Tenant and branch isolation suite (doc 14 §5.1–5.2, doc 22 M1).
 * It discovers every table that holds tenant data, so a new table is covered automatically:
 * it must have RLS enabled and forced, and it must have a fixture below, or this suite fails.
 */

type Ids = ReturnType<typeof makeIds>;
const makeIds = () => ({
  tA: uuidv7(),
  tB: uuidv7(),
  bA1: uuidv7(),
  bA2: uuidv7(),
  bB1: uuidv7(),
  roleA: uuidv7(),
  roleB: uuidv7(),
  userA: uuidv7(),
  userB: uuidv7(),
  userA2: uuidv7(),
  userB2: uuidv7(),
  sessA: uuidv7(),
  sessB: uuidv7(),
  apprA: uuidv7(),
  apprB: uuidv7(),
});

type Spec = {
  /** Column that holds the tenant. */
  tenantCol: string;
  /** Table has a nullable branch_id: tenant-wide rows plus per-branch rows. */
  branchScoped: boolean;
  /** App role may not insert/update/delete here (tenant, or append-only tables). */
  appendOnly?: boolean;
  readOnly?: boolean;
  /** An INSERT of one row for `tenant`, as the app would write it. */
  insert: (ids: Ids, tenant: 'A' | 'B') => [string, unknown[]];
};

const tenantOf = (ids: Ids, t: 'A' | 'B') => (t === 'A' ? ids.tA : ids.tB);

const pick = (ids: Ids, t: 'A' | 'B') =>
  t === 'A'
    ? { tenant: ids.tA, user: ids.userA, user2: ids.userA2, sess: ids.sessA, appr: ids.apprA }
    : { tenant: ids.tB, user: ids.userB, user2: ids.userB2, sess: ids.sessB, appr: ids.apprB };
const hex64 = () => (uuidv7() + uuidv7()).replace(/-/g, '').slice(0, 64);

const SPECS: Record<string, Spec> = {
  tenant: {
    tenantCol: 'id',
    branchScoped: false,
    readOnly: true,
    insert: () => [`insert into tenant (id, name) values ($1, 'Intruder')`, [uuidv7()]],
  },
  branch: {
    tenantCol: 'tenant_id',
    branchScoped: false,
    insert: (ids, t) => [
      `insert into branch (id, tenant_id, code, name) values ($1, $2, $3, 'New branch')`,
      [uuidv7(), tenantOf(ids, t), `X${Math.floor(Math.random() * 1e6)}`],
    ],
  },
  role: {
    tenantCol: 'tenant_id',
    branchScoped: false,
    insert: (ids, t) => [
      `insert into role (id, tenant_id, code, name, level) values ($1, $2, $3, 'Extra', 1)`,
      [uuidv7(), tenantOf(ids, t), `extra_${Math.floor(Math.random() * 1e6)}`],
    ],
  },
  role_permission: {
    tenantCol: 'tenant_id',
    branchScoped: false,
    insert: (ids, t) => [
      `insert into role_permission (tenant_id, role_id, permission_code, grant_kind) values ($1, $2, 'order.create', 'do')`,
      [tenantOf(ids, t), t === 'A' ? ids.roleA : ids.roleB],
    ],
  },
  app_user: {
    tenantCol: 'tenant_id',
    branchScoped: false,
    insert: (ids, t) => [
      `insert into app_user (id, tenant_id, display_name) values ($1, $2, 'New person')`,
      [uuidv7(), tenantOf(ids, t)],
    ],
  },
  user_role_assignment: {
    tenantCol: 'tenant_id',
    branchScoped: true,
    // A new person and their role in one statement, so the insert never clashes with the fixtures.
    insert: (ids, t) => [
      `with person as (
         insert into app_user (id, tenant_id, display_name) values ($1, $2, 'New person') returning id, tenant_id
       )
       insert into user_role_assignment (id, tenant_id, user_id, role_id, branch_id)
       select $3, person.tenant_id, person.id, $4, $5 from person`,
      [
        uuidv7(),
        tenantOf(ids, t),
        uuidv7(),
        t === 'A' ? ids.roleA : ids.roleB,
        t === 'A' ? ids.bA2 : ids.bB1,
      ],
    ],
  },
  audit_log: {
    tenantCol: 'tenant_id',
    branchScoped: true,
    appendOnly: true,
    insert: (ids, t) => [
      `insert into audit_log (id, tenant_id, action, entity_type) values ($1, $2, 'test.insert', 'test')`,
      [uuidv7(), tenantOf(ids, t)],
    ],
  },
  auth_session: {
    tenantCol: 'tenant_id',
    branchScoped: false,
    insert: (ids, t) => [
      `insert into auth_session (id, tenant_id, user_id, token_hash, stage, expires_at)
       values ($1, $2, $3, $4, 'active', now() + interval '1 hour')`,
      [uuidv7(), pick(ids, t).tenant, pick(ids, t).user, hex64()],
    ],
  },
  one_time_code: {
    tenantCol: 'tenant_id',
    branchScoped: false,
    insert: (ids, t) => [
      `insert into one_time_code (id, tenant_id, user_id, session_id, purpose, code_hash, expires_at)
       values ($1, $2, $3, $4, 'sign_in', $5, now() + interval '10 minutes')`,
      [uuidv7(), pick(ids, t).tenant, pick(ids, t).user, pick(ids, t).sess, hex64()],
    ],
  },
  password_reset: {
    tenantCol: 'tenant_id',
    branchScoped: false,
    insert: (ids, t) => [
      `insert into password_reset (id, tenant_id, user_id, token_hash, expires_at)
       values ($1, $2, $3, $4, now() + interval '1 hour')`,
      [uuidv7(), pick(ids, t).tenant, pick(ids, t).user, hex64()],
    ],
  },
  approval: {
    tenantCol: 'tenant_id',
    branchScoped: true,
    appendOnly: true,
    insert: (ids, t) => [
      `insert into approval (id, tenant_id, action, target_type, requested_by, approved_by)
       values ($1, $2, 'order.view', 'test', $3, $4)`,
      [uuidv7(), pick(ids, t).tenant, pick(ids, t).user, pick(ids, t).user2],
    ],
  },
  override_token: {
    tenantCol: 'tenant_id',
    branchScoped: false,
    insert: (ids, t) => [
      `insert into override_token (id, tenant_id, approval_id, token_hash, action, target_hash, requested_by, expires_at)
       values ($1, $2, $3, $4, 'order.view', 'target', $5, now() + interval '60 seconds')`,
      [uuidv7(), pick(ids, t).tenant, pick(ids, t).appr, hex64(), pick(ids, t).user],
    ],
  },
  account_recovery: {
    tenantCol: 'tenant_id',
    branchScoped: false,
    readOnly: true,
    insert: (ids, t) => [
      `insert into account_recovery (id, tenant_id, user_id) values ($1, $2, $3)`,
      [uuidv7(), pick(ids, t).tenant, pick(ids, t).user],
    ],
  },
  config_version: {
    tenantCol: 'tenant_id',
    branchScoped: true,
    appendOnly: true,
    insert: (ids, t) => [
      `insert into config_version (id, tenant_id, kind, parent_id, version_no, effective_from, definition)
       values ($1, $2, 'settings', $3, 1, now(), '{}')`,
      [uuidv7(), tenantOf(ids, t), uuidv7()],
    ],
  },
};

async function seedFixtures(db: TestDb, ids: Ids): Promise<void> {
  const q = (sql: string, params: unknown[]) => db.admin.query(sql, params);
  await q(`insert into tenant (id, name) values ($1, 'Tenant A'), ($2, 'Tenant B')`, [
    ids.tA,
    ids.tB,
  ]);
  await q(
    `insert into branch (id, tenant_id, code, name) values ($1, $4, 'A1', 'A one'), ($2, $4, 'A2', 'A two'), ($3, $5, 'B1', 'B one')`,
    [ids.bA1, ids.bA2, ids.bB1, ids.tA, ids.tB],
  );
  await q(
    `insert into permission (code, enforcer, label) values ('order.view', 'hub', 'View'), ('order.create', 'hub', 'Create')`,
    [],
  );
  await q(
    `insert into role (id, tenant_id, code, name, level) values ($1, $2, 'cashier', 'Cashier', 1), ($3, $4, 'cashier', 'Cashier', 1)`,
    [ids.roleA, ids.tA, ids.roleB, ids.tB],
  );
  await q(
    `insert into role_permission (tenant_id, role_id, permission_code, grant_kind) values ($1, $2, 'order.view', 'do'), ($3, $4, 'order.view', 'do')`,
    [ids.tA, ids.roleA, ids.tB, ids.roleB],
  );
  await q(
    `insert into app_user (id, tenant_id, display_name) values ($1, $2, 'User A'), ($3, $4, 'User B'),
       ($5, $2, 'User A2'), ($6, $4, 'User B2')`,
    [ids.userA, ids.tA, ids.userB, ids.tB, ids.userA2, ids.userB2],
  );
  // Auth tables (0002): one row per tenant, inserted the way the API writes them.
  for (const t of ['A', 'B'] as const) {
    const p = pick(ids, t);
    await q(
      `insert into auth_session (id, tenant_id, user_id, token_hash, stage, expires_at)
       values ($1, $2, $3, $4, 'active', now() + interval '1 hour')`,
      [p.sess, p.tenant, p.user, hex64()],
    );
    for (const table of ['one_time_code', 'password_reset', 'account_recovery'] as const) {
      const [sql, params] = SPECS[table]!.insert(ids, t);
      await q(sql, params);
    }
  }
  // Branch-scoped tables: A has a row in A1, a row in A2 and a tenant-wide row; B has one row.
  for (const [tenant, branch] of [
    [ids.tA, ids.bA1],
    [ids.tA, ids.bA2],
    [ids.tA, null],
    [ids.tB, ids.bB1],
  ] as const) {
    const user = tenant === ids.tA ? ids.userA : ids.userB;
    const role = tenant === ids.tA ? ids.roleA : ids.roleB;
    await q(
      `insert into user_role_assignment (id, tenant_id, user_id, role_id, branch_id) values ($1, $2, $3, $4, $5)`,
      [uuidv7(), tenant, user, role, branch],
    );
    await q(
      `insert into audit_log (id, tenant_id, branch_id, action, entity_type) values ($1, $2, $3, 'fixture', 'test')`,
      [uuidv7(), tenant, branch],
    );
    await q(
      `insert into config_version (id, tenant_id, branch_id, kind, parent_id, version_no, effective_from, definition)
       values ($1, $2, $3, 'settings', $4, 1, now(), '{}')`,
      [uuidv7(), tenant, branch, uuidv7()],
    );
    const p = pick(ids, tenant === ids.tA ? 'A' : 'B');
    const approvalId = branch === null || tenant === ids.tB ? p.appr : uuidv7();
    await q(
      `insert into approval (id, tenant_id, branch_id, action, target_type, requested_by, approved_by)
       values ($1, $2, $3, 'order.view', 'test', $4, $5)`,
      [approvalId, tenant, branch, p.user, p.user2],
    );
  }
  for (const t of ['A', 'B'] as const) {
    const [sql, params] = SPECS.override_token!.insert(ids, t);
    await q(sql, params);
  }
}

describe('tenant and branch isolation (RLS)', () => {
  let db: TestDb;
  let ids: Ids;
  let tenantTables: string[];
  const asA: () => Scope = () => ({ tenantId: ids.tA });

  beforeAll(async () => {
    db = await createTestDatabase();
    ids = makeIds();
    await seedFixtures(db, ids);
    tenantTables = (
      await db.admin.query<{ t: string }>(
        `select distinct table_name as t from information_schema.columns
         where table_schema = 'public' and column_name = 'tenant_id'
         union select 'tenant' order by 1`,
      )
    ).rows.map((r) => r.t);
  });
  afterAll(async () => {
    await db?.drop();
  });

  it('the application connects as pos_app: not a superuser and cannot bypass RLS', async () => {
    const { rows } = await db.app.query<{ user: string; super: boolean; bypass: boolean }>(
      `select current_user as user, rolsuper as super, rolbypassrls as bypass from pg_roles where rolname = current_user`,
    );
    expect(rows[0]).toEqual({ user: 'pos_app', super: false, bypass: false });
  });

  it('the application role passes the safety check; the admin role fails it', async () => {
    const app = await db.app.connect();
    const admin = await db.admin.connect();
    try {
      expect(await appRoleProblems(app)).toEqual([]);
      expect((await appRoleProblems(admin)).join(' ')).toMatch(/superuser/);
    } finally {
      app.release();
      admin.release();
    }
    await expect(assertSafeAppRole(db.appUrl)).resolves.toBeUndefined();
    await expect(assertSafeAppRole(db.adminUrl)).rejects.toThrow(/Refusing to start/);
  });

  it('pos_app owns no tables: every table belongs to the migration (admin) role', async () => {
    const { rows } = await db.admin.query<{ owner: string; n: number }>(
      `select pg_get_userbyid(relowner) as owner, count(*)::int as n from pg_class
       where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') group by 1`,
    );
    expect(rows.map((r) => r.owner)).not.toContain('pos_app');
  });

  it('pos_app cannot get around RLS by any known route', async () => {
    const c = await db.app.connect();
    try {
      // 1. Turning row security off makes filtered queries fail instead of returning everything.
      await c.query('begin');
      await c.query('set local row_security = off');
      await expect(c.query('select * from app_user')).rejects.toThrow(/row-level security/);
      await c.query('rollback');
      // 2. Only the table owner can disable or un-force RLS.
      await expect(c.query('alter table app_user disable row level security')).rejects.toThrow(
        /must be owner/,
      );
      await expect(c.query('alter table app_user no force row level security')).rejects.toThrow(
        /must be owner/,
      );
      await expect(c.query('drop policy tenant_scope on app_user')).rejects.toThrow(
        /must be owner/,
      );
      // 3. It cannot become another role.
      await expect(c.query('set role pos_admin')).rejects.toThrow(/permission denied/);
      // 4. It cannot create a role with more rights.
      await expect(c.query(`create role escape bypassrls`)).rejects.toThrow(/permission denied/);
    } finally {
      await c.query('rollback').catch(() => undefined);
      c.release();
    }
  });

  it('every tenant table has RLS enabled and forced', async () => {
    const { rows } = await db.admin.query<{ t: string; on: boolean; forced: boolean }>(
      `select relname as t, relrowsecurity as on, relforcerowsecurity as forced
       from pg_class where relnamespace = 'public'::regnamespace and relname = any($1)`,
      [tenantTables],
    );
    expect(rows).toHaveLength(tenantTables.length);
    for (const r of rows)
      expect({ table: r.t, on: r.on, forced: r.forced }).toEqual({
        table: r.t,
        on: true,
        forced: true,
      });
  });

  it('every tenant table is covered by this suite', () => {
    expect(tenantTables.filter((t) => !(t in SPECS))).toEqual([]);
  });

  it('without a scope, the application sees nothing at all', async () => {
    for (const t of tenantTables) {
      const { rows } = await db.app.query<{ n: number }>(`select count(*)::int as n from ${t}`);
      expect({ t, n: rows[0]?.n }).toEqual({ t, n: 0 });
    }
  });

  it('tenant A sees only its own rows in every table', async () => {
    await withScope(db.app, asA(), async (c) => {
      for (const t of tenantTables) {
        const col = SPECS[t]?.tenantCol ?? 'tenant_id';
        const { rows } = await c.query<{ mine: number; theirs: number }>(
          `select count(*) filter (where ${col} = $1)::int as mine, count(*) filter (where ${col} <> $1)::int as theirs from ${t}`,
          [ids.tA],
        );
        expect({ t, theirs: rows[0]?.theirs }).toEqual({ t, theirs: 0 });
        expect(rows[0]?.mine, t).toBeGreaterThan(0);
      }
    });
  });

  it("tenant A cannot read tenant B's rows even by id", async () => {
    await withScope(db.app, asA(), async (c) => {
      expect((await c.query('select * from app_user where id = $1', [ids.userB])).rowCount).toBe(0);
      expect((await c.query('select * from branch where id = $1', [ids.bB1])).rowCount).toBe(0);
      expect((await c.query('select * from tenant where id = $1', [ids.tB])).rowCount).toBe(0);
    });
  });

  it("tenant A cannot change or delete tenant B's rows", async () => {
    for (const t of tenantTables) {
      const spec = SPECS[t];
      if (!spec || spec.readOnly || spec.appendOnly) continue;
      await withScope(db.app, asA(), async (c) => {
        const upd = await c.query(
          `update ${t} set ${spec.tenantCol} = ${spec.tenantCol} where ${spec.tenantCol} = $1`,
          [ids.tB],
        );
        expect({ t, updated: upd.rowCount }).toEqual({ t, updated: 0 });
      });
      if (t === 'role_permission' || t === 'user_role_assignment') {
        await withScope(db.app, asA(), async (c) => {
          const del = await c.query(`delete from ${t} where tenant_id = $1`, [ids.tB]);
          expect({ t, deleted: del.rowCount }).toEqual({ t, deleted: 0 });
        });
      }
    }
    const { rows } = await db.admin.query<{ n: number }>(
      `select count(*)::int as n from user_role_assignment where tenant_id = $1`,
      [ids.tB],
    );
    expect(rows[0]?.n).toBe(1);
  });

  it('tenant A cannot write rows into tenant B, in any table', async () => {
    for (const t of tenantTables) {
      const spec = SPECS[t];
      if (!spec) continue;
      const [sql, params] = spec.insert(ids, 'B');
      await expect(
        withScope(db.app, asA(), (c) => c.query(sql, params)),
        `insert into ${t} for tenant B`,
      ).rejects.toThrow(/row-level security|permission denied/);
    }
  });

  it('tenant A can write its own rows where the app is allowed to', async () => {
    for (const t of tenantTables) {
      const spec = SPECS[t];
      if (!spec || spec.readOnly) continue;
      const [sql, params] = spec.insert(ids, 'A');
      await withScope(db.app, asA(), (c) => c.query(sql, params));
    }
  });

  it('a row cannot be moved from tenant A to tenant B', async () => {
    await expect(
      withScope(db.app, asA(), (c) =>
        c.query('update app_user set tenant_id = $1 where id = $2', [ids.tB, ids.userA]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('the app cannot change append-only rows or the migrations table', async () => {
    await expect(
      withScope(db.app, asA(), (c) => c.query(`update audit_log set reason = 'x'`)),
    ).rejects.toThrow(/permission denied/);
    await expect(
      withScope(db.app, asA(), (c) => c.query(`delete from config_version`)),
    ).rejects.toThrow(/permission denied/);
    await expect(db.app.query('select * from schema_migrations')).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      db.app.query(`insert into permission (code, enforcer, label) values ('x.y', 'hub', 'x')`),
    ).rejects.toThrow(/permission denied/);
  });

  it('a branch-scoped session sees its branch and tenant-wide rows, never another branch', async () => {
    await withScope(db.app, { tenantId: ids.tA, branchId: ids.bA1 }, async (c) => {
      const branches = await c.query<{ id: string }>('select id from branch');
      expect(branches.rows.map((r) => r.id)).toEqual([ids.bA1]);
      for (const t of tenantTables.filter((x) => SPECS[x]?.branchScoped)) {
        const { rows } = await c.query<{ branch_id: string | null }>(
          `select branch_id from ${t} where tenant_id = $1`,
          [ids.tA],
        );
        const seen = new Set(rows.map((r) => r.branch_id));
        expect({ t, other: seen.has(ids.bA2) }).toEqual({ t, other: false });
        expect({ t, own: seen.has(ids.bA1), wide: seen.has(null) }).toEqual({
          t,
          own: true,
          wide: true,
        });
      }
    });
  });

  it('a branch-scoped session cannot write into another branch', async () => {
    await expect(
      withScope(db.app, { tenantId: ids.tA, branchId: ids.bA1 }, (c) =>
        c.query(
          `insert into audit_log (id, tenant_id, branch_id, action, entity_type) values ($1, $2, $3, 'x', 'x')`,
          [uuidv7(), ids.tA, ids.bA2],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('the scope ends with the transaction and never leaks to the next use of the connection', async () => {
    await withScope(db.app, asA(), async () => undefined);
    const clients = await Promise.all([
      db.app.connect(),
      db.app.connect(),
      db.app.connect(),
      db.app.connect(),
    ]);
    try {
      for (const c of clients) {
        const { rows } = await c.query<{ n: number }>('select count(*)::int as n from app_user');
        expect(rows[0]?.n).toBe(0);
      }
    } finally {
      clients.forEach((c) => c.release());
    }
  });

  it('rejects a scope that is not a UUIDv7', async () => {
    await expect(withScope(db.app, { tenantId: 'tenant-a' }, async () => 1)).rejects.toThrow(
      /UUIDv7/,
    );
  });

  it('the global permission catalogue is readable without a scope', async () => {
    const { rows } = await db.app.query<{ n: number }>('select count(*)::int as n from permission');
    expect(rows[0]?.n).toBe(2);
  });
});
