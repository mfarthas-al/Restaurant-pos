import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { uuidv7 } from '@pos/contracts';
import { withScope } from './scope';
import { seed } from './seed/seed';
import { SEED } from './seed/ids';
import { createTestDatabase, type TestDb } from './testing';

/** Rules of migration 0002 (DEC-087, DEC-091, doc 21 §0 and §4). Uses the seeded demo tenant. */
describe('0002 auth rules', () => {
  let db: TestDb;
  const demo = { tenantId: SEED.demoTenant };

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

  describe('approvals (DEC-091)', () => {
    it('refuses an approval by the person who asked', async () => {
      await expect(
        withScope(db.app, demo, (c) =>
          c.query(
            `insert into approval (id, tenant_id, action, target_type, requested_by, approved_by)
             values ($1, $2, 'order.void', 'order_line', $3, $3)`,
            [uuidv7(), SEED.demoTenant, SEED.users.ruwan],
          ),
        ),
      ).rejects.toThrow(/approval_check/);
    });

    it('keeps approvals append-only', async () => {
      const id = uuidv7();
      await withScope(db.app, demo, (c) =>
        c.query(
          `insert into approval (id, tenant_id, action, target_type, requested_by, approved_by)
           values ($1, $2, 'order.void', 'order_line', $3, $4)`,
          [id, SEED.demoTenant, SEED.users.nimal, SEED.users.kumari],
        ),
      );
      await expect(
        withScope(db.app, demo, (c) =>
          c.query(`update approval set reason = 'x' where id = $1`, [id]),
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(db.admin.query(`delete from approval where id = $1`, [id])).rejects.toThrow(
        /append-only/,
      );
    });
  });

  describe('last owner (DEC-087)', () => {
    it('refuses to deactivate the only active owner', async () => {
      await expect(
        withScope(db.app, demo, (c) =>
          c.query(`update app_user set deactivated_at = now() where id = $1`, [SEED.users.dilan]),
        ),
      ).rejects.toThrow(/last owner/);
    });

    it('refuses to demote or remove the only owner', async () => {
      await expect(
        withScope(db.app, demo, (c) =>
          c.query(
            `update user_role_assignment set role_id = (select id from role where code = 'cashier')
             where user_id = $1`,
            [SEED.users.dilan],
          ),
        ),
      ).rejects.toThrow(/last owner/);
      await expect(
        withScope(db.app, demo, (c) =>
          c.query(`delete from user_role_assignment where user_id = $1`, [SEED.users.dilan]),
        ),
      ).rejects.toThrow(/last owner/);
    });

    it('allows it when another owner remains, even when swapped in one transaction', async () => {
      await withScope(db.app, demo, async (c) => {
        await c.query(
          `update user_role_assignment set role_id = (select id from role where code = 'owner'), branch_id = null
           where user_id = $1`,
          [SEED.users.kumari],
        );
        await c.query(`update app_user set deactivated_at = now() where id = $1`, [
          SEED.users.dilan,
        ]);
      }); // committed: the check at commit sees Kumari as the remaining owner
      // put the seed back
      await db.admin.query(`update app_user set deactivated_at = null where id = $1`, [
        SEED.users.dilan,
      ]);
      await db.admin.query(
        `update user_role_assignment set role_id = (select id from role where tenant_id = $2 and code = 'branch_manager'),
           branch_id = $3 where user_id = $1`,
        [SEED.users.kumari, SEED.demoTenant, SEED.nugegoda],
      );
    });

    it('never blocks changes to other roles, even in a tenant without owners', async () => {
      const t = uuidv7();
      const role = uuidv7();
      const user = uuidv7();
      await db.admin.query(`insert into tenant (id, name) values ($1, 'No owners')`, [t]);
      await db.admin.query(
        `insert into role (id, tenant_id, code, name, level) values ($1, $2, 'cashier', 'Cashier', 1)`,
        [role, t],
      );
      await db.admin.query(
        `insert into app_user (id, tenant_id, display_name) values ($1, $2, 'X')`,
        [user, t],
      );
      await db.admin.query(
        `insert into user_role_assignment (id, tenant_id, user_id, role_id) values ($1, $2, $3, $4)`,
        [uuidv7(), t, user, role],
      );
      await withScope(db.app, { tenantId: t }, async (c) => {
        await c.query(`update app_user set deactivated_at = now() where id = $1`, [user]);
        await c.query(`delete from user_role_assignment where user_id = $1`, [user]);
      });
    });
  });

  describe('lookups before the tenant is known (doc 21 §0)', () => {
    it('finds the tenant for an email, case-insensitive, and returns only IDs', async () => {
      const { rows, fields } = await db.app.query(`select * from auth_login_lookup($1)`, [
        '  Kumari@Demo.POS.local ',
      ]);
      expect(fields.map((f) => f.name)).toEqual(['tenant_id', 'user_id']);
      expect(rows).toEqual([{ tenant_id: SEED.demoTenant, user_id: SEED.users.kumari }]);
      expect((await db.app.query(`select * from auth_login_lookup('nobody@x.lk')`)).rowCount).toBe(
        0,
      );
    });

    it('is the only way in: without a scope the tables stay hidden', async () => {
      expect((await db.app.query(`select * from app_user`)).rowCount).toBe(0);
      expect((await db.app.query(`select * from auth_session`)).rowCount).toBe(0);
    });

    it('has no other SECURITY DEFINER functions than the reviewed ones', async () => {
      const { rows } = await db.admin.query<{ name: string }>(
        `select proname as name from pg_proc where prosecdef and pronamespace = 'public'::regnamespace order by 1`,
      );
      expect(rows.map((r) => r.name)).toEqual([
        'auth_login_lookup',
        'auth_password_reset_lookup',
        'auth_session_lookup',
        'ensure_tenant_keeps_owner',
      ]);
    });

    it('the app role cannot call the owner check directly', async () => {
      await expect(db.app.query(`select ensure_tenant_keeps_owner()`)).rejects.toThrow(
        /permission denied|trigger functions can only be called as triggers/,
      );
    });
  });

  describe('account recovery (DEC-087 path 4)', () => {
    const insert = (status: string, extra = '') =>
      db.admin.query(
        `insert into account_recovery (id, tenant_id, user_id, status, identity_checked_by, notice_sent_at, eligible_at, completed_at)
         values ($1, $2, $3, $4, ${extra || 'null, null, null, null'})`,
        [uuidv7(), SEED.demoTenant, SEED.users.dilan, status],
      );

    it('cannot wait without an identity check and a 48-hour notice', async () => {
      await expect(insert('waiting')).rejects.toThrow(/check/);
      await expect(
        insert('waiting', `'support:anu', now(), now() + interval '47 hours', null`),
      ).rejects.toThrow(/check/);
      await insert('waiting', `'support:anu', now(), now() + interval '48 hours', null`);
    });

    it('cannot complete before the notice period ends', async () => {
      await expect(
        insert('completed', `'support:anu', now(), now() + interval '48 hours', now()`),
      ).rejects.toThrow(/check/);
    });

    it('the app can read recovery state but never write it', async () => {
      await expect(
        withScope(db.app, demo, (c) =>
          c.query(`insert into account_recovery (id, tenant_id, user_id) values ($1, $2, $3)`, [
            uuidv7(),
            SEED.demoTenant,
            SEED.users.dilan,
          ]),
        ),
      ).rejects.toThrow(/permission denied/);
    });
  });
});
