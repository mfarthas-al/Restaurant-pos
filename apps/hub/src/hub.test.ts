import type { AddressInfo } from 'node:net';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openHubDb, sqliteInfo, type HubDb } from './db';
import { createHubServer } from './server';

describe('branch hub (dev mode)', () => {
  let db: HubDb | undefined;
  afterEach(() => {
    db?.close();
    db = undefined;
  });

  it('opens SQLite in WAL mode with full sync and foreign keys on', () => {
    db = openHubDb(mkdtempSync(join(tmpdir(), 'pos-hub-')));
    expect(sqliteInfo(db)).toEqual({ journalMode: 'wal', synchronous: 2, foreignKeys: true });
  });

  it('keeps committed rows after the database is closed and reopened', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-hub-'));
    const first = openHubDb(dir);
    first.exec('create table t (id text primary key)');
    first.prepare('insert into t values (?)').run('a');
    first.close();
    db = openHubDb(dir);
    expect(db.prepare('select count(*) as n from t').get()).toEqual({ n: 1 });
  });

  it('serves /v1/health and a problem+json 404', async () => {
    db = openHubDb(mkdtempSync(join(tmpdir(), 'pos-hub-')));
    const server = createHubServer(db);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const { port } = server.address() as AddressInfo;
    try {
      const ok = await fetch(`http://127.0.0.1:${port}/v1/health`);
      expect(ok.status).toBe(200);
      expect(await ok.json()).toMatchObject({
        status: 'ok',
        service: 'branch-hub',
        sqlite: { journalMode: 'wal' },
      });
      const missing = await fetch(`http://127.0.0.1:${port}/nope`);
      expect(missing.status).toBe(404);
      expect(missing.headers.get('content-type')).toBe('application/problem+json');
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});
