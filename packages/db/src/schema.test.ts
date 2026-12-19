import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as schema from './schema';
import { createTestDatabase, type TestDb } from './testing';

type DbColumn = { table: string; column: string; type: string; nullable: boolean };

describe('Drizzle schema matches the migrated database (drift check)', () => {
  let db: TestDb;
  let columns: DbColumn[];
  beforeAll(async () => {
    db = await createTestDatabase();
    columns = (
      await db.admin.query<DbColumn>(
        `select table_name as table, column_name as column, data_type as type, is_nullable = 'YES' as nullable
         from information_schema.columns where table_schema = 'public' and table_name <> 'schema_migrations'`,
      )
    ).rows;
  });
  afterAll(async () => {
    await db?.drop();
  });

  const tables: PgTable[] = (Object.values(schema) as unknown[]).filter(
    (t): t is PgTable =>
      typeof t === 'object' && t !== null && Symbol.for('drizzle:IsDrizzleTable') in t,
  );

  it('has a Drizzle table for every database table and no extras', () => {
    const inDb = [...new Set(columns.map((c) => c.table))].sort();
    const inCode = tables.map((t) => getTableConfig(t).name).sort();
    expect(inCode).toEqual(inDb);
  });

  it('has the same columns, types and nullability', () => {
    for (const t of tables) {
      const cfg = getTableConfig(t);
      const dbCols = columns.filter((c) => c.table === cfg.name);
      const fromCode = cfg.columns
        .map((c) => ({ column: c.name, type: c.getSQLType(), nullable: !c.notNull }))
        .sort((a, b) => a.column.localeCompare(b.column));
      const fromDb = dbCols
        .map((c) => ({ column: c.column, type: c.type, nullable: c.nullable }))
        .sort((a, b) => a.column.localeCompare(b.column));
      expect(fromCode, cfg.name).toEqual(fromDb);
    }
  });
});
