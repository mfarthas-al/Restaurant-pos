/**
 * PIN lockout (DEC-087, S-10): after `limit` wrong tries in a row the PIN locks
 * until a manager resets it. A correct PIN resets the count.
 */
export type PinState = { failedAttempts: number; lockedAt: Date | null };

export function afterWrongPin(state: PinState, limit: number, now: Date): PinState {
  if (state.lockedAt) return state;
  const failedAttempts = state.failedAttempts + 1;
  return { failedAttempts, lockedAt: failedAttempts >= limit ? now : null };
}

export function afterRightPin(state: PinState): PinState {
  return state.lockedAt ? state : { failedAttempts: 0, lockedAt: null };
}

export function triesLeft(state: PinState, limit: number): number {
  return state.lockedAt ? 0 : Math.max(0, limit - state.failedAttempts);
}
