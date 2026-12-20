import { z } from 'zod';

/** Error codes returned in problem+json bodies (doc 09). Clients switch on `code`, never on text. */
export const ERROR_CODES = {
  VALIDATION_FAILED: { status: 400, title: 'Some fields are not valid' },
  UNAUTHENTICATED: { status: 401, title: 'Sign in first' },
  FORBIDDEN: { status: 403, title: 'You don’t have access to this' },
  NOT_FOUND: { status: 404, title: 'Not found' },
  CONFLICT: { status: 409, title: 'This was changed by someone else' },
  IDEMPOTENCY_KEY_REUSED: {
    status: 422,
    title: 'This request key was already used for a different request',
  },
  INTERNAL_ERROR: { status: 500, title: 'Something went wrong on our side' },
  TENANT_SCOPE_MISSING: { status: 500, title: 'No tenant scope was set for this request' },
  // Approvals (DEC-091)
  APPROVER_IS_REQUESTER: { status: 403, title: 'A different manager must approve' },
  APPROVER_NO_PERMISSION: { status: 403, title: 'This person can’t approve this' },
  APPROVER_OVER_LIMIT: { status: 403, title: 'This is above what this person can approve' },
  // User management (DEC-087)
  ROLE_LIMIT: { status: 403, title: 'Above what you can manage' },
  SELF_MANAGEMENT: { status: 403, title: 'You can’t change your own role or account here' },
  LAST_OWNER: { status: 409, title: 'The last owner can’t be removed' },
  PIN_LOCKED: { status: 423, title: 'This PIN is locked' },
  // Sign-in (B-12)
  INVALID_CREDENTIALS: { status: 401, title: 'Email or password is not right' },
  CODE_INVALID: { status: 401, title: 'That code is not right or has expired' },
  REAUTH_REQUIRED: { status: 403, title: 'Enter your password and a new code first' },
  TOO_MANY_ATTEMPTS: { status: 429, title: 'Too many tries. Wait a few minutes and try again' },
  PIN_NOT_RECOGNISED: { status: 401, title: 'PIN not recognised' },
} as const satisfies Record<string, { status: number; title: string }>;

export type ErrorCode = keyof typeof ERROR_CODES;

export const ProblemDetails = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int().min(400).max(599),
  code: z.enum(Object.keys(ERROR_CODES) as [ErrorCode, ...ErrorCode[]]),
  detail: z.string().optional(),
  instance: z.string().optional(),
  errors: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
});
export type ProblemDetails = z.infer<typeof ProblemDetails>;

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

export function problem(
  code: ErrorCode,
  detail?: string,
  extra: Partial<ProblemDetails> = {},
): ProblemDetails {
  const { status, title } = ERROR_CODES[code];
  return {
    type: `https://errors.pos.local/${code.toLowerCase().replace(/_/g, '-')}`,
    title,
    status,
    code,
    ...(detail === undefined ? {} : { detail }),
    ...extra,
  };
}
