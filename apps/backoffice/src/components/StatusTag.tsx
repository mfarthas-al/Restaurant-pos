import type { UserStatus } from '@pos/contracts';

/** Status words from board B-08. Colour never stands alone. */
export const STATUS: Record<UserStatus, { label: string; tone: string; text: string }> = {
  active: { label: 'Active', tone: 'ready', text: 'Active. Can sign in with their PIN.' },
  locked: {
    label: 'PIN locked',
    tone: 'problem',
    text: 'PIN locked after too many wrong tries. They cannot sign in until a manager resets the PIN.',
  },
  new_pin: {
    label: 'Choosing new PIN',
    tone: 'waiting',
    text: 'PIN reset. The old PIN no longer works; the POS will ask for a new PIN at the next sign-in.',
  },
  inactive: {
    label: 'Deactivated',
    tone: 'neutral',
    text: 'Deactivated. Cannot sign in. Still shown on past orders and reports.',
  },
};

export function StatusTag({ status }: { status: UserStatus }) {
  const s = STATUS[status];
  return <span className={`tag tag-${s.tone}`}>{s.label}</span>;
}
