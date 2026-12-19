import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { uuidv7 } from '@pos/contracts';
import {
  checksumOf,
  loadMigrations,
  migrateDown,
  migrateUp,
  migrationStatus,
  type Migration,
} from './migrator';
import { createTestDatabase, type TestDb } from './testing';

const tables = async (db: TestDb) =>
  (
    await db.admin.query<{ t: string }>(
      `select table_name as t from information_schema.tables where table_schema = 'public' order by 1`,
    )
  ).rows.map((r) => r.t);

describe('migration runner', () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await createTestDatabase({ migrate: false });
  });
  afterAll(async () => {
    await db?.drop();
  });

  it('every migration has an up and a down file', () => {
    const ms = loadMigrations();
    expect(ms.length).toBeGreaterThan(0);
    for (const m of ms) {
      expect(m.up.length).toBeGreaterThan(0);
      expect(m.down.length).toBeGreaterThan(0);
    }
  });

  it('starts with everything pending, then applies all migrations once', async () => {
    const c = await db.admin.connect();
    try {
      expect((await migrationStatus(c)).every((m) => !m.applied)).toBe(true);
      const applied = await migrateUp(c);
      expect(applied).toEqual(loadMigrations().map((m) => m.version));
      expect(await migrateUp(c)).toEqual([]);
      expect((await migrationStatus(c)).every((m) => m.applied)).toBe(true);
    } finally {
      c.release();
    }
    expect(await tables(db)).toEqual(
      expect.arrayContaining([
        'tenant',
        'branch',
        'app_user',
        'role',
        'audit_log',
        'config_version',
      ]),
    );
  });

  it('goes all the way down and back up again', async () => {
    const c = await db.admin.connect();
    try {
      const all = loadMigrations().length;
      expect(await migrateDown(c, all)).toHaveLength(all);
      expect(await tables(db)).toEqual(['schema_migrations']);
      const fns = await c.query(`select proname from pg_proc where proname like 'app_current_%'`);
      expect(fns.rowCount).toBe(0);
      expect(await migrateUp(c)).toHaveLength(all);
    } finally {
      c.release();
    }
  });

  it('refuses to run when an applied migration was edited', async () => {
    const edited: Migration[] = loadMigrations().map((m, i) =>
      i === 0 ? { ...m, up: m.up + '\n-- edited', checksum: checksumOf(m.up + '\n-- edited') } : m,
    );
    const c = await db.admin.connect();
    try {
      await expect(migrateUp(c, edited)).rejects.toThrow(/changed after it was applied/);
    } finally {
      c.release();
    }
  });

  it('rolls a failing migration back completely', async () => {
    const bad: Migration = {
      version: '9999',
      name: 'broken',
      up: 'create table half_done (id int); select * from no_such_table;',
      down: 'drop table half_done;',
      checksum: checksumOf('broken'),
    };
    const c = await db.admin.connect();
    try {
      await expect(migrateUp(c, [...loadMigrations(), bad])).rejects.toThrow(/9999_broken failed/);
      expect(await tables(db)).not.toContain('half_done');
      expect(
        (await migrationStatus(c, [...loadMigrations(), bad])).find((m) => m.version === '9999')
          ?.applied,
      ).toBe(false);
    } finally {
      c.release();
    }
  });
});

describe('0001 foundation rules', () => {
  let db: TestDb;
  const tenantA = uuidv7();
  const tenantB = uuidv7();
  beforeAll(async () => {
    db = await createTestDatabase();
    await db.admin.query(`insert into tenant (id, name) values ($1, 'A'), ($2, 'B')`, [
      tenantA,
      tenantB,
    ]);
  });
  afterAll(async () => {
    await db?.drop();
  });

  it('audit log rows can never be changed, deleted or truncated', async () => {
    const id = uuidv7();
    await db.admin.query(
      `insert into audit_log (id, tenant_id, action, entity_type) values ($1, $2, 'test.created', 'test')`,
      [id, tenantA],
    );
    await expect(
      db.admin.query(`update audit_log set action = 'x' where id = $1`, [id]),
    ).rejects.toThrow(/append-only/);
    await expect(db.admin.query(`delete from audit_log where id = $1`, [id])).rejects.toThrow(
      /append-only/,
    );
    await expect(db.admin.query(`truncate audit_log`)).rejects.toThrow(/append-only/);
  });

  it('config versions are immutable and numbered once per item (DEC-055)', async () => {
    const parent = uuidv7();
    const insert = (version: number) =>
      db.admin.query(
        `insert into config_version (id, tenant_id, kind, parent_id, version_no, effective_from, definition)
         values ($1, $2, 'settings', $3, $4, now(), '{}')`,
        [uuidv7(), tenantA, parent, version],
      );
    await insert(1);
    await expect(insert(1)).rejects.toThrow(/duplicate key/);
    await expect(
      db.admin.query(`update config_version set definition = '{"x":1}'`),
    ).rejects.toThrow(/append-only/);
    await expect(db.admin.query(`delete from config_version`)).rejects.toThrow(/append-only/);
  });

  it('role levels are 1 to 4 (DEC-087)', async () => {
    await expect(
      db.admin.query(
        `insert into role (id, tenant_id, code, name, level) values ($1, $2, 'x', 'X', 5)`,
        [uuidv7(), tenantA],
      ),
    ).rejects.toThrow(/check constraint/);
  });

  it('a user of one tenant can never be given a role of another tenant', async () => {
    const user = uuidv7();
    const roleB = uuidv7();
    await db.admin.query(
      `insert into app_user (id, tenant_id, display_name) values ($1, $2, 'Nimal P.')`,
      [user, tenantA],
    );
    await db.admin.query(
      `insert into role (id, tenant_id, code, name, level) values ($1, $2, 'cashier', 'Cashier', 1)`,
      [roleB, tenantB],
    );
    await expect(
      db.admin.query(
        `insert into user_role_assignment (id, tenant_id, user_id, role_id) values ($1, $2, $3, $4)`,
        [uuidv7(), tenantA, user, roleB],
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it('an email signs in to one account only, whatever its case', async () => {
    await db.admin.query(
      `insert into app_user (id, tenant_id, display_name, email) values ($1, $2, 'Kumari', 'kumari@example.lk')`,
      [uuidv7(), tenantA],
    );
    await expect(
      db.admin.query(
        `insert into app_user (id, tenant_id, display_name, email) values ($1, $2, 'K', 'Kumari@Example.lk')`,
        [uuidv7(), tenantB],
      ),
    ).rejects.toThrow(/duplicate key/);
  });
});
