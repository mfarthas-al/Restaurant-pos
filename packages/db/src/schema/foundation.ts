import {
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

// Mirrors migrations/0001_foundation.up.sql. The drift test (schema.test.ts) fails if they differ.
const tz = (name: string) => timestamp(name, { withTimezone: true });

export const tenant = pgTable('tenant', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  status: text('status').notNull().default('active'),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const branch = pgTable('branch', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  timezone: text('timezone').notNull().default('Asia/Colombo'),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const permission = pgTable('permission', {
  code: text('code').primaryKey(),
  enforcer: text('enforcer').notNull(),
  label: text('label').notNull(),
  needsApproval: boolean('needs_approval').notNull().default(false),
});

export const role = pgTable('role', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  level: smallint('level').notNull(),
  isSystem: boolean('is_system').notNull().default(true),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const rolePermission = pgTable(
  'role_permission',
  {
    tenantId: uuid('tenant_id').notNull(),
    roleId: uuid('role_id').notNull(),
    permissionCode: text('permission_code').notNull(),
    grantKind: text('grant_kind').notNull(),
    scope: text('scope'),
    readOnly: boolean('read_only').notNull().default(false),
    flagged: boolean('flagged').notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionCode] })],
);

export const appUser = pgTable('app_user', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  displayName: text('display_name').notNull(),
  email: text('email'),
  passwordHash: text('password_hash'),
  pinHash: text('pin_hash'),
  pinMustChange: boolean('pin_must_change').notNull().default(false),
  pinFailedAttempts: smallint('pin_failed_attempts').notNull().default(0),
  pinLockedAt: tz('pin_locked_at'),
  pinSetAt: tz('pin_set_at'),
  deactivatedAt: tz('deactivated_at'),
  createdAt: tz('created_at').notNull().defaultNow(),
  updatedAt: tz('updated_at').notNull().defaultNow(),
  version: integer('version').notNull().default(1),
});

export const userRoleAssignment = pgTable('user_role_assignment', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  roleId: uuid('role_id').notNull(),
  branchId: uuid('branch_id'),
  createdAt: tz('created_at').notNull().defaultNow(),
});

export const auditLog = pgTable('audit_log', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  branchId: uuid('branch_id'),
  occurredAt: tz('occurred_at').notNull().defaultNow(),
  actorUserId: uuid('actor_user_id'),
  actorDeviceId: uuid('actor_device_id'),
  authorisedByUserId: uuid('authorised_by_user_id'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id'),
  before: jsonb('before'),
  after: jsonb('after'),
  reason: text('reason'),
  requestId: text('request_id'),
});

export const configVersion = pgTable('config_version', {
  id: uuid('id').primaryKey(),
  tenantId: uuid('tenant_id').notNull(),
  branchId: uuid('branch_id'),
  kind: text('kind').notNull(),
  parentId: uuid('parent_id').notNull(),
  versionNo: integer('version_no').notNull(),
  effectiveFrom: tz('effective_from').notNull(),
  definition: jsonb('definition').notNull(),
  createdBy: uuid('created_by'),
  createdAt: tz('created_at').notNull().defaultNow(),
});
