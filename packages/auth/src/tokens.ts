import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** Opaque bearer secrets (session cookies, reset links): 32 random bytes, stored only as SHA-256. */
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Six-digit one-time code (owner sign-in, re-authentication). */
export function newOneTimeCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === y.length && timingSafeEqual(x, y);
}

export type CodeCheck =
  { ok: true } | { ok: false; reason: 'expired' | 'used' | 'too_many_attempts' | 'wrong' };

export const ONE_TIME_CODE_MINUTES = 10;
export const ONE_TIME_CODE_MAX_ATTEMPTS = 5;

/** Decides whether a one-time code may be accepted. The caller records attempts and use. */
export function checkOneTimeCode(
  stored: { codeHash: string; expiresAt: Date; usedAt: Date | null; attempts: number },
  candidate: string,
  now: Date,
): CodeCheck {
  if (stored.usedAt) return { ok: false, reason: 'used' };
  if (stored.attempts >= ONE_TIME_CODE_MAX_ATTEMPTS)
    return { ok: false, reason: 'too_many_attempts' };
  if (now.getTime() > stored.expiresAt.getTime()) return { ok: false, reason: 'expired' };
  return sameHash(stored.codeHash, tokenHash(candidate))
    ? { ok: true }
    : { ok: false, reason: 'wrong' };
}
