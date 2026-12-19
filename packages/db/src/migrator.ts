import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type pg from 'pg';

/**
 * SQL migrations with up and down files (doc 04: SQL migrations checked in).
 * Files: migrations/NNNN_name.up.sql and NNNN_name.down.sql.
 * Each migration runs in its own transaction. An applied migration must never change:
 * its checksum is stored and checked on every run.
 */
export type Migration = {
  version: string;
  name: string;
  up: string;
  down: string;
  checksum: string;
};

export const MIGRATIONS_DIR = resolve(import.meta.dirname, '..', 'migrations');
const LOCK_ID = 727_274_001;

const normalise = (sql: string) => sql.replace(/\r\n/g, '\n');
export const checksumOf = (sql: string) =>
  createHash('sha256').update(normalise(sql)).digest('hex');

export function loadMigrations(dir: string = MIGRATIONS_DIR): Migration[] {
  const files = readdirSync(dir);
  const ups = files.filter((f) => /^\d{4}_[a-z0-9_]+\.up\.sql$/.test(f)).sort();
  return ups.map((file) => {
    const base = file.replace(/\.up\.sql$/, '');
    const downFile = `${base}.down.sql`;
    if (!files.includes(downFile)) throw new Error(`Migration ${base} has no ${downFile}`);
    const up = normalise(readFileSync(join(dir, file), 'utf8'));
    const down = normalise(readFileSync(join(dir, downFile), 'utf8'));
    const [version, ...rest] = base.split('_');
    return { version: version ?? base, name: rest.join('_'), up, down, checksum: checksumOf(up) };
  });
}

/** Creates or updates the application role: can log in, never superuser, never bypasses RLS. */
export async function ensureAppRole(client: pg.ClientBase, password: string): Promise<void> {
  const { rows } = await client.query<{ exists: boolean }>(
    `select exists (select 1 from pg_roles where rolname = 'pos_app') as exists`,
  );
  const verb = rows[0]?.exists ? 'alter' : 'create';
  const { rows: sql } = await client.query<{ q: string }>(
    `select format('${verb} role pos_app login password %L nosuperuser nobypassrls nocreatedb nocreaterole noinherit', $1::text) as q`,
    [password],
  );
  await client.query(sql[0]?.q ?? '');
}

async function ensureTable(client: pg.ClientBase): Promise<void> {
  await client.query(`create table if not exists schema_migrations (
    version text primary key,
    name text not null,
    checksum text not null,
    applied_at timestamptz not null default now()
  )`);
  await client.query('revoke all on schema_migrations from public');
}

type Applied = { version: string; name: string; checksum: string };

async function applied(client: pg.ClientBase): Promise<Applied[]> {
  const { rows } = await client.query<Applied>(
    'select version, name, checksum from schema_migrations order by version',
  );
  return rows;
}

function verify(done: Applied[], migrations: Migration[]): void {
  for (const row of done) {
    const file = migrations.find((m) => m.version === row.version);
    if (!file) throw new Error(`Applied migration ${row.version}_${row.name} has no file any more`);
    if (file.checksum !== row.checksum) {
      throw new Error(
        `Migration ${row.version}_${row.name} was changed after it was applied. ` +
          'Add a new migration instead (or reset a development database with "pnpm run db:reset").',
      );
    }
  }
}

async function withLock<T>(client: pg.ClientBase, fn: () => Promise<T>): Promise<T> {
  await client.query('select pg_advisory_lock($1)', [LOCK_ID]);
  try {
    return await fn();
  } finally {
    await client.query('select pg_advisory_unlock($1)', [LOCK_ID]);
  }
}

/** Applies every pending migration in order. Returns the versions applied. */
export async function migrateUp(
  client: pg.ClientBase,
  migrations: Migration[] = loadMigrations(),
): Promise<string[]> {
  return withLock(client, async () => {
    await ensureTable(client);
    const done = await applied(client);
    verify(done, migrations);
    const doneSet = new Set(done.map((d) => d.version));
    const out: string[] = [];
    for (const m of migrations) {
      if (doneSet.has(m.version)) continue;
      await client.query('begin');
      try {
        await client.query(m.up);
        await client.query(
          'insert into schema_migrations (version, name, checksum) values ($1, $2, $3)',
          [m.version, m.name, m.checksum],
        );
        await client.query('commit');
      } catch (err) {
        await client.query('rollback');
        throw new Error(`Migration ${m.version}_${m.name} failed: ${(err as Error).message}`, {
          cause: err,
        });
      }
      out.push(m.version);
    }
    return out;
  });
}

/** Reverses the last `steps` applied migrations, newest first. Returns the versions reversed. */
export async function migrateDown(
  client: pg.ClientBase,
  steps = 1,
  migrations: Migration[] = loadMigrations(),
): Promise<string[]> {
  return withLock(client, async () => {
    await ensureTable(client);
    const done = await applied(client);
    verify(done, migrations);
    const out: string[] = [];
    for (const row of done.reverse().slice(0, steps)) {
      const m = migrations.find((x) => x.version === row.version);
      if (!m) throw new Error(`No file for ${row.version}`);
      await client.query('begin');
      try {
        await client.query(m.down);
        await client.query('delete from schema_migrations where version = $1', [m.version]);
        await client.query('commit');
      } catch (err) {
        await client.query('rollback');
        throw new Error(`Reversing ${m.version}_${m.name} failed: ${(err as Error).message}`, {
          cause: err,
        });
      }
      out.push(m.version);
    }
    return out;
  });
}

export async function migrationStatus(
  client: pg.ClientBase,
  migrations: Migration[] = loadMigrations(),
): Promise<Array<{ version: string; name: string; applied: boolean }>> {
  await ensureTable(client);
  const done = new Set((await applied(client)).map((d) => d.version));
  return migrations.map((m) => ({
    version: m.version,
    name: m.name,
    applied: done.has(m.version),
  }));
}
