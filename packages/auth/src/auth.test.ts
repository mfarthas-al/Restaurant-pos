import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DevMailbox,
  MemoryMailbox,
  afterRightPin,
  afterWrongPin,
  checkOneTimeCode,
  checkPin,
  hashPassword,
  hashPin,
  newOneTimeCode,
  newToken,
  tokenHash,
  triesLeft,
  verifySecret,
} from './index';

describe('PINs and passwords (Argon2id)', () => {
  it('accepts 4 to 6 digits only (DEC-087)', () => {
    for (const ok of ['1234', '12345', '123456']) expect(() => checkPin(ok)).not.toThrow();
    for (const bad of ['123', '1234567', '12a4', ' 1234', ''])
      expect(() => checkPin(bad)).toThrow(/4 to 6 digits/);
  });

  it('hashes with Argon2id and verifies only the right value', async () => {
    const h = await hashPin('4821');
    expect(h).toMatch(/^\$argon2id\$/);
    expect(await verifySecret(h, '4821')).toBe(true);
    expect(await verifySecret(h, '4822')).toBe(false);
  });

  it('never stores the same hash twice for the same PIN (salted)', async () => {
    expect(await hashPin('4821')).not.toBe(await hashPin('4821'));
  });

  it('treats a missing or broken hash as no match', async () => {
    expect(await verifySecret(null, '1234')).toBe(false);
    expect(await verifySecret('not-a-hash', '1234')).toBe(false);
  });

  it('requires passwords of at least 10 characters', async () => {
    await expect(hashPassword('short')).rejects.toThrow(/at least 10/);
    expect(
      await verifySecret(await hashPassword('a long enough secret'), 'a long enough secret'),
    ).toBe(true);
  });
});

describe('PIN lockout (S-10)', () => {
  const now = new Date('2026-12-21T10:00:00+05:30');
  it('locks after the configured number of wrong tries in a row', () => {
    let s = { failedAttempts: 0, lockedAt: null as Date | null };
    for (let i = 0; i < 4; i++) s = afterWrongPin(s, 5, now);
    expect(s).toEqual({ failedAttempts: 4, lockedAt: null });
    expect(triesLeft(s, 5)).toBe(1);
    s = afterWrongPin(s, 5, now);
    expect(s.lockedAt).toEqual(now);
    expect(triesLeft(s, 5)).toBe(0);
  });

  it('a right PIN resets the count, but never unlocks a locked PIN', () => {
    expect(afterRightPin({ failedAttempts: 3, lockedAt: null })).toEqual({
      failedAttempts: 0,
      lockedAt: null,
    });
    const locked = { failedAttempts: 5, lockedAt: now };
    expect(afterRightPin(locked)).toBe(locked);
    expect(afterWrongPin(locked, 5, new Date())).toBe(locked);
  });
});

describe('tokens and one-time codes', () => {
  it('makes long random tokens and stores only their hash', () => {
    const t = newToken();
    expect(t.length).toBeGreaterThanOrEqual(43);
    expect(tokenHash(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(newToken()).not.toBe(t);
  });

  it('makes six-digit codes', () => {
    for (let i = 0; i < 50; i++) expect(newOneTimeCode()).toMatch(/^\d{6}$/);
  });

  it('accepts a code once, before it expires, within five attempts', () => {
    const now = new Date('2026-12-21T10:00:00Z');
    const stored = {
      codeHash: tokenHash('123456'),
      expiresAt: new Date('2026-12-21T10:10:00Z'),
      usedAt: null,
      attempts: 0,
    };
    expect(checkOneTimeCode(stored, '123456', now)).toEqual({ ok: true });
    expect(checkOneTimeCode(stored, '654321', now)).toEqual({ ok: false, reason: 'wrong' });
    expect(checkOneTimeCode(stored, '123456', new Date('2026-12-21T10:10:01Z'))).toEqual({
      ok: false,
      reason: 'expired',
    });
    expect(checkOneTimeCode({ ...stored, usedAt: now }, '123456', now)).toEqual({
      ok: false,
      reason: 'used',
    });
    expect(checkOneTimeCode({ ...stored, attempts: 5 }, '123456', now)).toEqual({
      ok: false,
      reason: 'too_many_attempts',
    });
  });
});

describe('dev mailbox (DEC-095)', () => {
  it('writes each email to a local file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-mail-'));
    await new DevMailbox(dir).send({
      to: 'dilan@demo.pos.local',
      subject: 'Your sign-in code',
      text: 'Code: 123456',
    });
    const files = readdirSync(dir);
    expect(files).toHaveLength(1);
    expect(readFileSync(join(dir, files[0] ?? ''), 'utf8')).toContain('Subject: Your sign-in code');
  });

  it('keeps emails in memory for tests', async () => {
    const m = new MemoryMailbox();
    await m.send({ to: 'a@x.lk', subject: 's', text: 't' });
    expect(m.last('a@x.lk')?.subject).toBe('s');
  });
});
