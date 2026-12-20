/**
 * Owner recovery by vendor support (DEC-087 path 4): identity check, then a 48-hour notice to
 * the registered email and phone, then a one-time recovery link. The owner can stop it during
 * the notice. Support never sees or sets a PIN.
 */
export const RECOVERY_NOTICE_HOURS = 48;

export type RecoveryState =
  | { status: 'open' }
  | { status: 'waiting'; identityCheckedBy: string; noticeSentAt: Date; eligibleAt: Date }
  | { status: 'completed'; completedAt?: Date }
  | { status: 'rejected' };

export type RecoveryEvent =
  | { type: 'identity_checked'; by: string; at: Date }
  | { type: 'complete'; at: Date }
  | { type: 'reject'; at: Date };

export type RecoveryResult =
  | { ok: true; next: RecoveryState }
  | { ok: false; code: 'INVALID_STATE' | 'TOO_EARLY'; message: string };

export function recoveryTransition(state: RecoveryState, event: RecoveryEvent): RecoveryResult {
  const invalid = {
    ok: false as const,
    code: 'INVALID_STATE' as const,
    message: `Cannot ${event.type} a ${state.status} recovery`,
  };
  switch (state.status) {
    case 'open':
      if (event.type === 'identity_checked') {
        return {
          ok: true,
          next: {
            status: 'waiting',
            identityCheckedBy: event.by,
            noticeSentAt: event.at,
            eligibleAt: new Date(event.at.getTime() + RECOVERY_NOTICE_HOURS * 3_600_000),
          },
        };
      }
      if (event.type === 'reject') return { ok: true, next: { status: 'rejected' } };
      return invalid;
    case 'waiting':
      if (event.type === 'complete') {
        if (event.at.getTime() < state.eligibleAt.getTime()) {
          return { ok: false, code: 'TOO_EARLY', message: 'The 48-hour notice has not ended yet' };
        }
        return { ok: true, next: { status: 'completed', completedAt: event.at } };
      }
      if (event.type === 'reject') return { ok: true, next: { status: 'rejected' } };
      return invalid;
    default:
      return invalid;
  }
}
