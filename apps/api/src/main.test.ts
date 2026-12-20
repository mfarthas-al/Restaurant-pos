import { createTestDatabase, type TestDb } from '@pos/db/testing';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Starts the real entry point (`pnpm run api:dev` runs it) the way a developer does: settings
 * only in a .env file, not in the environment. Catches settings read before .env is loaded.
 */
let db: TestDb;
let dir: string;
let child: ChildProcess | undefined;

beforeAll(async () => {
  db = await createTestDatabase();
  dir = mkdtempSync(join(tmpdir(), 'pos-main-'));
  writeFileSync(join(dir, 'pnpm-workspace.yaml'), 'packages: []\n');
}, 60_000);
afterAll(async () => {
  child?.kill();
  await db.drop();
  rmSync(dir, { recursive: true, force: true });
});

function start(env: Record<string, string>): Promise<string> {
  const port = String(3300 + Math.floor(Math.random() * 500));
  writeFileSync(
    join(dir, '.env'),
    Object.entries({ ...env, API_PORT: port })
      .map(([k, v]) => `${k}=${v}`)
      .join('\n'),
  );
  const cleanEnv = { ...process.env };
  delete cleanEnv.DATABASE_URL;
  delete cleanEnv.API_PORT;
  child = spawn(
    process.execPath,
    ['--import', import.meta.resolve('tsx'), fileURLToPath(new URL('./main.ts', import.meta.url))],
    {
      cwd: dir,
      env: {
        ...cleanEnv,
        TSX_TSCONFIG_PATH: fileURLToPath(new URL('../tsconfig.json', import.meta.url)),
      },
    },
  );
  return new Promise((resolve, reject) => {
    let out = '';
    const timer = setTimeout(() => reject(new Error(`No start within 60 s:\n${out}`)), 60_000);
    const read = (b: Buffer) => {
      out += b.toString();
      if (out.includes('listening on')) {
        clearTimeout(timer);
        resolve(port);
      }
    };
    child!.stdout!.on('data', read);
    child!.stderr!.on('data', read);
    child!.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Exited with ${code}:\n${out}`));
    });
  });
}

describe('API entry point', () => {
  it('starts with its settings only in .env and answers health', async () => {
    const port = await start({ DATABASE_URL: db.appUrl });
    const r = await fetch(`http://127.0.0.1:${port}/v1/health`);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ database: 'up' });
  }, 90_000);
});
