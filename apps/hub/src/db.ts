import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export type HubDb = Database.Database;

/**
 * Opens the hub's SQLite database. The hub is the single writer of branch
 * operational state (DEC-006), so there is one connection per process.
 * WAL + synchronous=FULL keeps committed transactions on power loss (DEC-053, RD-2).
 */
export function openHubDb(dataDir: string, fileName = 'hub.sqlite'): HubDb {
  mkdirSync(dataDir, { recursive: true });
  const db = new Database(join(dataDir, fileName));
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = FULL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

export function sqliteInfo(db: HubDb): {
  journalMode: string;
  synchronous: number;
  foreignKeys: boolean;
} {
  return {
    journalMode: String(db.pragma('journal_mode', { simple: true })),
    synchronous: Number(db.pragma('synchronous', { simple: true })),
    foreignKeys: Number(db.pragma('foreign_keys', { simple: true })) === 1,
  };
}
