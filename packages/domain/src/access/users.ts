import { ROLES, grantFor, type RoleCode } from '@pos/contracts';

/**
 * Who may manage whom (DEC-087). Nobody manages their own account or anyone at their own level
 * or above; owners manage everyone, including other owners. A branch manager manages the
 * shift managers and cashiers of their own branch. The last active owner cannot be removed.
 */
export type Manager = { userId: string; role: RoleCode; branchIds: string[] | 'all' };
export type ManagedUser = { userId: string; role: RoleCode; branchId: string | null };
export type UserAction =
  'create' | 'reset_pin' | 'unlock' | 'deactivate' | 'reactivate' | 'change_role' | 'reset_own_pin';

export type Refusal<C extends string = string> = { ok: false; code: C; message: string };
export type Decision<C extends string = string> = { ok: true } | Refusal<C>;

export type UserActionCode =
  | 'FORBIDDEN'
  | 'SELF_MANAGEMENT'
  | 'ROLE_LIMIT'
  | 'LAST_OWNER'
  | 'REAUTH_REQUIRED'
  | 'VALIDATION_FAILED';

/** The wording shown on board B-08. */
export const USER_ACTION_MESSAGES = {
  FORBIDDEN: 'You can’t manage users here.',
  SELF_MANAGEMENT: 'This is you.',
  ROLE_LIMIT: 'Above what you can manage.',
  LAST_OWNER: 'The last owner can’t be removed.',
  REAUTH_REQUIRED: 'Enter your password and a new code first.',
  VALIDATION_FAILED: 'Choose a different role.',
} as const satisfies Record<UserActionCode, string>;

const refuse = (code: UserActionCode): Refusal<UserActionCode> => ({
  ok: false,
  code,
  message: USER_ACTION_MESSAGES[code],
});

const level = (r: RoleCode) => ROLES[r].level;

/** Can this manager hold a user of `role` at all (own level rule)? Owners can hold any role. */
const canHoldRole = (actor: Manager, role: RoleCode) =>
  actor.role === 'owner' || level(role) < level(actor.role);

const coversBranch = (actor: Manager, branchId: string | null) =>
  actor.branchIds === 'all' || (branchId !== null && actor.branchIds.includes(branchId));

export type UserActionContext = {
  /** Role after a change, or the role of a new user. */
  newRole?: RoleCode;
  /** Branch of a new user (null or omitted for owners). */
  branchId?: string | null;
  /** Active owners in the tenant right now. */
  activeOwners: number;
  /** The actor re-entered password and one-time code recently (sensitive actions). */
  reauthenticated?: boolean;
};

export function userActionDecision(
  actor: Manager,
  target: ManagedUser | null,
  action: UserAction,
  ctx: UserActionContext,
): Decision<UserActionCode> {
  if (action === 'reset_own_pin') {
    // Recovery path 2: only a sole owner, after re-authentication. Others ask a manager or another owner.
    if (!target || target.userId !== actor.userId) return refuse('VALIDATION_FAILED');
    if (actor.role !== 'owner' || ctx.activeOwners > 1) return refuse('SELF_MANAGEMENT');
    return ctx.reauthenticated ? { ok: true } : refuse('REAUTH_REQUIRED');
  }

  if (!grantFor(actor.role, 'users.manage')) return refuse('FORBIDDEN');

  if (action === 'create') {
    const role = ctx.newRole;
    if (!role) return refuse('VALIDATION_FAILED');
    if (!canHoldRole(actor, role)) return refuse('ROLE_LIMIT');
    if (role !== 'owner' && !coversBranch(actor, ctx.branchId ?? null)) return refuse('FORBIDDEN');
    return { ok: true };
  }

  if (!target) return refuse('VALIDATION_FAILED');
  if (target.userId === actor.userId) return refuse('SELF_MANAGEMENT');
  if (!canHoldRole(actor, target.role)) return refuse('ROLE_LIMIT');
  if (target.role !== 'owner' && !coversBranch(actor, target.branchId)) return refuse('FORBIDDEN');

  if (action === 'change_role') {
    const role = ctx.newRole;
    if (!role || role === target.role) return refuse('VALIDATION_FAILED');
    if (!canHoldRole(actor, role)) return refuse('ROLE_LIMIT');
    if (target.role === 'owner' && ctx.activeOwners <= 1) return refuse('LAST_OWNER');
  }
  if (action === 'deactivate' && target.role === 'owner' && ctx.activeOwners <= 1) {
    return refuse('LAST_OWNER');
  }
  return { ok: true };
}

/** The roles this manager may give (B-08 role picker and "+ New cashier or shift manager"). */
export function assignableRoles(actor: Manager): RoleCode[] {
  if (!grantFor(actor.role, 'users.manage')) return [];
  return (Object.keys(ROLES) as RoleCode[]).filter((r) => canHoldRole(actor, r));
}
