import { z } from 'zod';
import type { GrantKind, PermissionCode, RoleCode } from './permissions';
import { RoleCodeSchema, Uuid } from './schemas';

/** Back-office sign-in (B-12, DEC-087). */
export const Email = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const LoginRequest = z.object({ email: Email, password: z.string().min(1).max(200) });
export type LoginRequest = z.infer<typeof LoginRequest>;

export const CodeRequest = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Six digits'),
});
export const PasswordResetRequest = z.object({ email: Email });
export const PasswordResetConfirm = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(10, 'Use at least 10 characters').max(200),
});
export const ReauthRequest = z.object({ password: z.string().min(1).max(200) });

export type BranchRef = { id: string; code: string; name: string };

/** The signed-in user (GET /v1/me). */
export type Me = {
  userId: string;
  displayName: string;
  email: string | null;
  role: RoleCode;
  roleLabel: string;
  level: number;
  tenant: { id: string; name: string };
  /** Branches this user works in; owners see every branch. */
  allBranches: boolean;
  branches: BranchRef[];
  /** How this user holds each permission (doc 20); missing = not allowed. */
  permissions: Partial<Record<PermissionCode, GrantKind>>;
  /** Last re-authentication (password + code), for sensitive actions. */
  reauthAt: string | null;
};

export type LoginResponse = { stage: 'mfa'; emailHint: string } | { stage: 'active'; me: Me };

/** Users and roles (B-08). */
export type UserStatus = 'active' | 'locked' | 'new_pin' | 'inactive';
export type UserRow = {
  id: string;
  displayName: string;
  email: string | null;
  role: RoleCode;
  roleLabel: string;
  level: number;
  branchId: string | null;
  branchName: string | null;
  status: UserStatus;
  /** What the signed-in manager may do with this user, and why not (B-08 messages). */
  actions: { allowed: boolean; reason?: string };
  pinSetAt: string | null;
  lastChange: { action: string; at: string; by: string | null } | null;
};

export type UserDetail = UserRow & {
  recent: { action: string; at: string; by: string | null; reason: string | null }[];
};

export type RoleMatrix = {
  roles: { code: RoleCode; label: string; level: number }[];
  permissions: {
    code: PermissionCode;
    label: string;
    enforcer: 'hub' | 'cloud';
    grants: Partial<Record<RoleCode, GrantKind>>;
  }[]; /** Branch settings (doc 15) the screen shows in words; example values until confirmed. */
  limits: {
    /** S-01: manual discount limit per role, percent of the order. */
    discountPct: Partial<Record<RoleCode, number>>;
    /** S-04: paid-outs above this amount, in minor units (cents), need a manager PIN. */
    paidOutOverMinor: number | null;
    /** S-10: wrong PIN tries before the PIN locks. */
    pinAttemptsBeforeLock: number | null;
  };
};

export const CreateUserRequest = z.object({
  displayName: z.string().trim().min(1).max(80),
  role: RoleCodeSchema,
  branchId: Uuid.nullable(),
  email: Email.nullable().optional(),
});
export const ChangeRoleRequest = z.object({
  role: RoleCodeSchema,
  branchId: Uuid.nullable().optional(),
});
export const ReasonRequest = z.object({ reason: z.string().trim().max(200).optional() });

/** Approvals (P-14, DEC-091). */
export const OverrideRequest = z.object({
  approverPin: z.string().regex(/^\d{4,6}$/),
  action: z.string().min(3).max(80),
  targetType: z.string().min(1).max(40),
  targetId: z.string().max(80).optional(),
  branchId: Uuid,
  amountMinor: z.number().int().optional(),
  discountPercent: z.number().min(0).max(100).optional(),
  reason: z.string().trim().max(200).optional(),
});
export type OverrideResponse = {
  token: string;
  approvalId: string;
  approvedBy: { userId: string; displayName: string; role: RoleCode };
  expiresAt: string;
};
