import pg from 'pg';

/** Injection token. Explicit tokens are used everywhere (no reflection metadata needed). */
export const DB_HEALTH = Symbol('DB_HEALTH');

export interface DbHealth {
  /** Resolves true when the database answers within the timeout. */
  check(): Promise<boolean>;
  close(): Promise<void>;
}

export class PgDbHealth implements DbHealth {
  private readonly pool: pg.Pool;

  constructor(connectionString: string) {
    this.pool = new pg.Pool({ connectionString, max: 1, connectionTimeoutMillis: 2000 });
  }

  async check(): Promise<boolean> {
    try {
      await this.pool.query('select 1');
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
