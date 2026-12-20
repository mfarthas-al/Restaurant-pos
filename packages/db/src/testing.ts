import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { loadLocalEnv, requireEnv } from '@pos/config';
import { ensureAppRole, migrateUp, type Migration } from './migrator';
import { withCredentials, withDatabase } from './urls';

export type TestDb = {
  name: string;
  adminUrl: string;
  appUrl: string;
  /** Superuser connection: migrations and fixtures. Bypasses RLS. */
  admin: pg.Pool;
  /** Application connection (pos_app): RLS applies. */
  app: pg.Pool;
  drop: () => Promise<void>;
};

/**
 * Creates a throwaway database on the local (or CI) Postgres, migrated to the latest version.
 * Each test file gets its own database, so test files can run in parallel.
 */
export async function createTestDatabase(
  options: {
    migrate?: boolean;
    migrations?: Migration[];
    /** Fixed name, replaced if it exists (end-to-end runs). */ name?: string;
  } = {},
): Promise<TestDb> {
  loadLocalEnv();
  const serverUrl = requireEnv('DATABASE_ADMIN_URL');
  const appPassword = process.env.POS_APP_DB_PASSWORD || 'pos_app_dev';
  const name = options.name ?? `pos_test_${randomBytes(6).toString('hex')}`;
  if (!/^pos_[a-z0-9_]+$/.test(name)) throw new Error(`Not a test database name: ${name}`);

  const root = new pg.Client({ connectionString: serverUrl });
  await root.connect();
  try {
    // Test files run in parallel; roles are shared by the whole server, so one at a time.
    await root.query('select pg_advisory_lock(727274002)');
    try {
      await ensureAppRole(root, appPassword);
    } finally {
      await root.query('select pg_advisory_unlock(727274002)');
    }
    if (options.name) await root.query(`drop database if exists ${name} with (force)`);
    await root.query(`create database ${name}`);
  } finally {
    await root.end();
  }

  const adminUrl = withDatabase(serverUrl, name);
  const appUrl = withCredentials(adminUrl, 'pos_app', appPassword);
  const admin = new pg.Pool({ connectionString: adminUrl, max: 4 });
  if (options.migrate !== false) {
    const client = await admin.connect();
    try {
      await migrateUp(client, options.migrations);
    } finally {
      client.release();
    }
  }
  const app = new pg.Pool({ connectionString: appUrl, max: 4 });

  return {
    name,
    adminUrl,
    appUrl,
    admin,
    app,
    drop: async () => {
      await app.end();
      await admin.end();
      const c = new pg.Client({ connectionString: serverUrl });
      await c.connect();
      try {
        await c.query(`drop database if exists ${name} with (force)`);
      } finally {
        await c.end();
      }
    },
  };
}
