import { hash, verify } from '@node-rs/argon2';

/**
 * Argon2id for passwords and PINs (DEC-019). Parameters follow the OWASP minimum
 * (19 MiB memory, 2 iterations, 1 lane); hashes carry their parameters, so they can be raised later.
 */
const OPTIONS = {
  algorithm: 2, // Argon2id (the library's const enum cannot be imported under verbatimModuleSyntax)
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export const MIN_PASSWORD_LENGTH = 10;

export class PolicyError extends Error {
  constructor(
    readonly code: 'PIN_FORMAT' | 'PASSWORD_TOO_SHORT' | 'PASSWORD_TOO_LONG',
    message: string,
  ) {
    super(message);
  }
}

/** PINs are 4 to 6 digits (DEC-087). */
export function checkPin(pin: string): void {
  if (!/^\d{4,6}$/.test(pin)) throw new PolicyError('PIN_FORMAT', 'A PIN is 4 to 6 digits');
}

export function checkPassword(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new PolicyError('PASSWORD_TOO_SHORT', `Use at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (password.length > 200)
    throw new PolicyError('PASSWORD_TOO_LONG', 'Use at most 200 characters');
}

export async function hashPassword(password: string): Promise<string> {
  checkPassword(password);
  return hash(password, OPTIONS);
}

export async function hashPin(pin: string): Promise<string> {
  checkPin(pin);
  return hash(pin, OPTIONS);
}

/** Never throws for a bad or empty hash: a missing hash simply does not match. */
export async function verifySecret(
  storedHash: string | null | undefined,
  candidate: string,
): Promise<boolean> {
  if (!storedHash) return false;
  try {
    return await verify(storedHash, candidate);
  } catch {
    return false;
  }
}

/** A hash of a random value, used to spend the same time when no user exists (no account probing by timing). */
let dummy: Promise<string> | undefined;
export function dummyHash(): Promise<string> {
  dummy ??= hash('not-a-real-secret-for-timing-only', OPTIONS);
  return dummy;
}
