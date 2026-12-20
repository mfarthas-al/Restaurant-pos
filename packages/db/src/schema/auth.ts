import { bigint, pgTable, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';

// Mirrors migrations/0002_auth.up.sql. The drift test (schema.test.ts) fails if they differ.
const tz = (name: string) => timestamp(name, { withTimezone: true });

export const authSession = pgTable('auth_session', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  tokenHash: text('token_hash').notNull(),
  stage: text('stage').notNull(),
  createdAt: tz('created_at').notNull().defaultNow(),
  lastSeenAt: tz('last_seen_at').notNull().defaultNow(),
  expiresAt: tz('expires_at').notNull(),
  reauthAt: tz('reauth_at'),
  revokedAt: tz('revoked_at'),
  userAgent: text('user_agent'),
});

export const oneTimeCode = pgTable('one_time_code', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  sessionId: uuid('session_id').notNull(),
  purpose: text('purpose').notNull(),
  codeHash: text('code_hash').notNull(),
  expiresAt: tz('expires_at').notNull(),
  attempts: smallint('attempts').notNull().default(0),
  usedAt: tz('used_at'),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const passwordReset = pgTable('password_reset', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  tokenHash: text('token_hash').notNull(),
  expiresAt: tz('expires_at').notNull(),
  usedAt: tz('used_at'),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const approval = pgTable('approval', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  branchId: uuid('branch_id'),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id'),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }),
  reason: text('reason'),
  requestedBy: uuid('requested_by').notNull(),
  approvedBy: uuid('approved_by').notNull(),
  deviceId: uuid('device_id'),
  at: tz('at').notNull().defaultNow(),
});

export const overrideToken = pgTable('override_token', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  approvalId: uuid('approval_id').notNull(),
  tokenHash: text('token_hash').notNull(),
  action: text('action').notNull(),
  targetHash: text('target_hash').notNull(),
  requestedBy: uuid('requested_by').notNull(),
  expiresAt: tz('expires_at').notNull(),
  usedAt: tz('used_at'),
});

export const accountRecovery = pgTable('account_recovery', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  status: text('status').notNull().default('open'),
  identityCheckedBy: text('identity_checked_by'),
  identityEvidenceRef: text('identity_evidence_ref'),
  noticeSentAt: tz('notice_sent_at'),
  eligibleAt: tz('eligible_at'),
  completedAt: tz('completed_at'),
  createdAt: tz('created_at').notNull().defaultNow(),
});
