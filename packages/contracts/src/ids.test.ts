import { describe, expect, it } from 'vitest';
import { isUuidV7, uuidv7, uuidV7Time } from './ids';

describe('uuidv7 (DEC-010)', () => {
  it('has the UUIDv7 layout: version 7 and the RFC variant', () => {
    const id = uuidv7();
    expect(isUuidV7(id)).toBe(true);
    expect(id[14]).toBe('7');
    expect('89ab').toContain(id[19]);
  });

  it('carries its creation time', () => {
    const t = Date.UTC(2026, 11, 20, 9, 30, 0);
    expect(uuidV7Time(uuidv7(t + 10_000))).toBe(t + 10_000);
  });

  it('sorts in creation order, even many in the same millisecond', () => {
    const fixed = Date.UTC(2027, 0, 1);
    const ids = Array.from({ length: 5000 }, () => uuidv7(fixed));
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('never goes backwards if the clock does', () => {
    const a = uuidv7(Date.UTC(2027, 5, 1, 12));
    const b = uuidv7(Date.UTC(2027, 5, 1, 11));
    expect(b > a).toBe(true);
  });

  it('rejects other UUID versions', () => {
    expect(isUuidV7('123e4567-e89b-42d3-a456-426614174000')).toBe(false);
    expect(() => uuidV7Time('not-a-uuid')).toThrow();
  });
});
