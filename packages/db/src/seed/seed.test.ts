import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GRANTS, PERMISSION_CODES } from '@pos/contracts';
import { withScope } from '../scope';
import { createTestDatabase, type TestDb } from '../testing';
import { SEED } from './ids';
import { seed } from './seed';
import { SETTINGS_REGISTER } from './settings-register';
import { verifySecret } from '@pos/auth';
import { discountApprovalLimits, pinAttemptLimit, readSettings } from '../settings';
import { DEMO_PASSWORD, DEMO_PINS } from './demo-credentials';

const count = async (db: TestDb, sql: string, params: unknown[] = []) =>
  (await db.admin.query<{ n: number }>(`select count(*)::int as n from ${sql}`, params)).rows[0]?.n;

describe('seed (sample data)', () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await createTestDatabase();
    const c = await db.admin.connect();
    try {
      expect((await seed(c)).createdNow).toBe(true);
    } finally {
      c.release();
    }
  });
  afterAll(async () => {
    await db?.drop();
  });

  it('loads two tenants, the seven Group 4 staff and one owner for the second tenant', async () => {
    expect(await count(db, 'tenant')).toBe(2);
    expect(await count(db, 'branch')).toBe(2);
    expect(await count(db, 'app_user where tenant_id = $1', [SEED.demoTenant])).toBe(7);
    expect(await count(db, 'app_user where tenant_id = $1', [SEED.otherTenant])).toBe(1);
  });

  it('creates the four roles with levels and the doc 20 grants for each tenant', async () => {
    const { rows } = await db.admin.query<{ code: string; level: number }>(
      'select code, level from role where tenant_id = $1 order by level',
      [SEED.demoTenant],
    );
    expect(rows).toEqual([
      { code: 'cashier', level: 1 },
      { code: 'shift_manager', level: 2 },
      { code: 'branch_manager', level: 3 },
      { code: 'owner', level: 4 },
    ]);
    const grantRows = PERMISSION_CODES.reduce((n, p) => n + Object.keys(GRANTS[p]).length, 0);
    expect(await count(db, 'role_permission where tenant_id = $1', [SEED.demoTenant])).toBe(
      grantRows,
    );
    expect(await count(db, 'permission')).toBe(PERMISSION_CODES.length);
  });

  it('keeps the user states from the Users board', async () => {
    const { rows } = await db.admin.query<{
      name: string;
      locked: boolean;
      newpin: boolean;
      inactive: boolean;
    }>(
      `select display_name as name, pin_locked_at is not null as locked, pin_must_change as newpin,
              deactivated_at is not null as inactive
       from app_user where tenant_id = $1 order by display_name`,
      [SEED.demoTenant],
    );
    const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
    expect(byName['Sanduni W.']?.locked).toBe(true);
    expect(byName['Ishara M.']?.newpin).toBe(true);
    expect(byName['Tharindu K.']?.inactive).toBe(true);
    expect(byName['Nimal P.']).toMatchObject({ locked: false, newpin: false, inactive: false });
  });

  it('gives the owner every branch and everyone else the Nugegoda branch', async () => {
    const { rows } = await db.admin.query<{ id: string; branch: string | null }>(
      'select user_id as id, branch_id as branch from user_role_assignment where tenant_id = $1',
      [SEED.demoTenant],
    );
    for (const r of rows) expect(r.branch).toBe(r.id === SEED.users.dilan ? null : SEED.nugegoda);
  });

  it('stores the doc 15 settings as version 1, every value marked example', async () => {
    const { rows } = await db.admin.query<{
      v: number;
      d: { register: Array<{ ref: string; status: string; value: unknown }> };
    }>(
      `select version_no as v, definition as d from config_version where tenant_id = $1 and kind = 'settings'`,
      [SEED.demoTenant],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.v).toBe(1);
    const reg = rows[0]?.d.register ?? [];
    expect(reg).toHaveLength(SETTINGS_REGISTER.length);
    expect(reg.every((r) => r.status === 'example')).toBe(true);
    expect(reg.find((r) => r.ref === 'S-01')?.value).toEqual({
      discountApprovalLimitPct: { shift_manager: 20, branch_manager: 50, owner: 100 },
    });
  });

  it('can run again without changing anything', async () => {
    const before = await count(db, 'role_permission');
    const c = await db.admin.connect();
    try {
      expect((await seed(c)).createdNow).toBe(false);
    } finally {
      c.release();
    }
    expect(await count(db, 'role_permission')).toBe(before);
    expect(await count(db, 'app_user')).toBe(8);
    expect(await count(db, 'config_version')).toBe(2);
    expect(await count(db, `audit_log where action = 'seed.loaded'`)).toBe(2);
  });

  it('the manual check, automated: each tenant sees only its own people (doc 22 M1)', async () => {
    const names = async (tenantId: string) =>
      withScope(db.app, { tenantId }, async (c) =>
        (
          await c.query<{ n: string }>('select display_name as n from app_user order by 1')
        ).rows.map((r) => r.n),
      );
    const demo = await names(SEED.demoTenant);
    expect(demo).toHaveLength(7);
    expect(demo).not.toContain('Other Owner');
    expect(await names(SEED.otherTenant)).toEqual(['Other Owner']);
  });
});

describe('demo sign-in values and settings (M2, local only)', () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await createTestDatabase();
    const c = await db.admin.connect();
    try {
      await seed(c);
    } finally {
      c.release();
    }
  });
  afterAll(async () => {
    await db?.drop();
  });

  it('gives the sample users Argon2id PINs and the back-office users a password', async () => {
    const { rows } = await db.admin.query<{
      id: string;
      pin_hash: string | null;
      password_hash: string | null;
    }>('select id, pin_hash, password_hash from app_user where tenant_id = $1', [SEED.demoTenant]);
    const byId = new Map(rows.map((r) => [r.id, r]));
    expect(await verifySecret(byId.get(SEED.users.kumari)?.pin_hash, DEMO_PINS.kumari!)).toBe(true);
    expect(await verifySecret(byId.get(SEED.users.kumari)?.password_hash, DEMO_PASSWORD)).toBe(
      true,
    );
    expect(byId.get(SEED.users.nimal)?.password_hash).toBeNull(); // POS-only staff need just a PIN
    expect(byId.get(SEED.users.ishara)?.pin_hash).toBeNull(); // chooses a new PIN
  });

  it('keeps changed values when the seed runs again', async () => {
    await db.admin.query(
      `update app_user set pin_hash = null, pin_must_change = true where id = $1`,
      [SEED.users.nimal],
    );
    const c = await db.admin.connect();
    try {
      await seed(c);
    } finally {
      c.release();
    }
    const { rows } = await db.admin.query('select pin_hash from app_user where id = $1', [
      SEED.users.nimal,
    ]);
    // pin_hash is filled again only because it was empty; a changed hash would have been kept
    expect(rows[0]?.pin_hash).toMatch(/^\$argon2id\$/);
  });

  it('reads S-10 and S-01 from the settings version, never from code', async () => {
    await withScope(db.app, { tenantId: SEED.demoTenant }, async (c) => {
      const s = await readSettings(c, { branchId: SEED.nugegoda });
      expect(pinAttemptLimit(s)).toBe(5);
      expect(discountApprovalLimits(s)).toEqual({
        shift_manager: 20,
        branch_manager: 50,
        owner: 100,
      });
    });
    expect(() => pinAttemptLimit(null)).toThrow(/S-10/);
  });
});

describe('settings register', () => {
  it('lists exactly the settings in doc 15', () => {
    const doc = readFileSync(
      resolve(import.meta.dirname, '..', '..', '..', '..', 'docs', '15-settings-to-confirm.md'),
      'utf8',
    );
    const refs = [...doc.matchAll(/^\| (S-\d+) \|/gm)].map((m) => m[1]);
    expect(SETTINGS_REGISTER.map((r) => r.ref)).toEqual(refs);
  });
});
