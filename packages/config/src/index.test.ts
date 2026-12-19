import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { findRepoRoot, intEnv, loadLocalEnv, requireEnv } from './index';

describe('config', () => {
  afterEach(() => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith('POS_TEST_')) delete process.env[key];
    }
  });

  it('finds the repository root from a nested folder', () => {
    const root = mkdtempSync(join(tmpdir(), 'pos-cfg-'));
    writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages: []\n');
    const nested = join(root, 'apps', 'x', 'src');
    mkdirSync(nested, { recursive: true });
    expect(findRepoRoot(nested)).toBe(root);
  });

  it('loads .env without overriding values already set', () => {
    const root = mkdtempSync(join(tmpdir(), 'pos-cfg-'));
    writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages: []\n');
    writeFileSync(join(root, '.env'), 'POS_TEST_A=from-file\nPOS_TEST_B=from-file\n');
    process.env.POS_TEST_B = 'from-env';
    loadLocalEnv(root);
    expect(process.env.POS_TEST_A).toBe('from-file');
    expect(process.env.POS_TEST_B).toBe('from-env');
  });

  it('explains how to fix a missing variable', () => {
    delete process.env.POS_TEST_MISSING;
    expect(() => requireEnv('POS_TEST_MISSING')).toThrow(/bootstrap/);
  });

  it('parses integers and rejects junk', () => {
    process.env.POS_TEST_INT = '8080';
    expect(intEnv('POS_TEST_INT', 1)).toBe(8080);
    expect(intEnv('POS_TEST_NOT_SET', 7)).toBe(7);
    process.env.POS_TEST_INT = '80a';
    expect(() => intEnv('POS_TEST_INT', 1)).toThrow(/integer/);
  });
});
