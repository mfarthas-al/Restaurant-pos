import { canApprove, grantFor, type PermissionCode, type RoleCode } from '@pos/contracts';
import type { Decision, Manager } from './users';

/**
 * Approvals (DEC-091): the approver is always a different person from the requester, holds
 * the right to approve the action, and stays within their own limit (settings, doc 15).
 */
export type Requirement = 'allowed' | 'needs_approval' | 'refused';

/**
 * Does this role need someone else's approval for this action?
 * `overThreshold` is true when a "do, then ask" setting is passed (a reprint after the first,
 * a paid-out over S-04).
 */
export function approvalRequirement(
  role: RoleCode,
  action: PermissionCode,
  ctx: { overThreshold?: boolean } = {},
): Requirement {
  const kind = grantFor(role, action)?.kind;
  switch (kind) {
    case 'do':
      return 'allowed';
    case 'ask':
    case 'ask_approve':
      return 'needs_approval';
    case 'do_then_ask':
    case 'do_then_ask_approve':
      return ctx.overThreshold ? 'needs_approval' : 'allowed';
    default:
      return 'refused'; // no grant, or approve-only (can approve others, cannot ask)
  }
}

export type ApprovalCode =
  'APPROVER_IS_REQUESTER' | 'APPROVER_NO_PERMISSION' | 'APPROVER_OVER_LIMIT' | 'PIN_LOCKED';

export const APPROVAL_MESSAGES = {
  APPROVER_IS_REQUESTER: 'A different manager must approve.',
  APPROVER_NO_PERMISSION: 'This person can’t approve this.',
  APPROVER_OVER_LIMIT: 'This is above what this person can approve.',
  PIN_LOCKED: 'This PIN is locked.',
} as const satisfies Record<ApprovalCode, string>;

/** Per-role limits from branch settings. Missing role = no limit set = cannot approve above 0. */
export type ApprovalLimits = { discountPercent?: Partial<Record<RoleCode, number>> };

export type Approver = { userId: string; role: RoleCode; active: boolean; locked: boolean };

export function decideApproval(input: {
  action: PermissionCode;
  requesterId: string;
  approver: Approver;
  limits: ApprovalLimits;
  /** Manual discount being approved, as a percentage of the order (S-01). */
  discountPercent?: number;
}): Decision<ApprovalCode> {
  const { action, requesterId, approver, limits } = input;
  const refuse = (code: ApprovalCode) => ({
    ok: false as const,
    code,
    message: APPROVAL_MESSAGES[code],
  });
  if (approver.userId === requesterId) return refuse('APPROVER_IS_REQUESTER');
  if (!approver.active || !canApprove(approver.role, action))
    return refuse('APPROVER_NO_PERMISSION');
  if (approver.locked) return refuse('PIN_LOCKED');
  if (action === 'discount.manual' && input.discountPercent !== undefined) {
    const limit = limits.discountPercent?.[approver.role] ?? 0;
    if (input.discountPercent > limit) return refuse('APPROVER_OVER_LIMIT');
  }
  return { ok: true };
}

/**
 * Carry-over at day close (DEC-088). Normally a different manager approves (DEC-091); when no
 * other manager is on duty, a branch manager or owner may carry over alone: the carry-over is
 * flagged and the owner is told (DEC-093).
 */
export type CarryOverDecision =
  | { ok: true; singleManager: false }
  | { ok: true; singleManager: true; notifyOwner: true }
  | {
      ok: false;
      code: 'APPROVER_IS_REQUESTER' | 'FORBIDDEN' | 'APPROVER_NO_PERMISSION';
      message: string;
    };

export function carryOverDecision(input: {
  requester: Manager;
  otherManagerOnDuty: boolean;
  approverId?: string;
  approverRole?: RoleCode;
}): CarryOverDecision {
  const { requester, otherManagerOnDuty, approverId } = input;
  if (otherManagerOnDuty) {
    if (!approverId || approverId === requester.userId) {
      return {
        ok: false,
        code: 'APPROVER_IS_REQUESTER',
        message: APPROVAL_MESSAGES.APPROVER_IS_REQUESTER,
      };
    }
    if (input.approverRole && !canApprove(input.approverRole, 'business_day.carry_over')) {
      return {
        ok: false,
        code: 'APPROVER_NO_PERMISSION',
        message: APPROVAL_MESSAGES.APPROVER_NO_PERMISSION,
      };
    }
    return { ok: true, singleManager: false };
  }
  if (grantFor(requester.role, 'business_day.carry_over.single')) {
    return { ok: true, singleManager: true, notifyOwner: true };
  }
  return {
    ok: false,
    code: 'FORBIDDEN',
    message: 'A branch manager or owner must carry this over.',
  };
}
