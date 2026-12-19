-- 0001 foundation: tenancy, identity, roles with levels, audit log, config versions.
-- Docs: 05 (conventions), 13 DEC-013/014/015/055/087, 21 §1 and §4, 22 M1.
-- Every table that holds tenant data has RLS enabled and FORCED from this first migration.
-- The application connects as pos_app (no superuser, no BYPASSRLS); the scope is set per
-- transaction with set_config('app.tenant_id', ..., true) and optionally 'app.branch_id'.

-- Scope helpers ------------------------------------------------------------------------
create function app_current_tenant() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.tenant_id', true), '')::uuid $$;

create function app_current_branch() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.branch_id', true), '')::uuid $$;

-- Rows of append-only and immutable tables are never updated or deleted.
create function forbid_change() returns trigger
  language plpgsql
  as $$
begin
  raise exception '% is append-only: % is not allowed', tg_table_name, tg_op
    using errcode = 'P0001';
end
$$;

-- Tenancy -------------------------------------------------------------------------------
create table tenant (
  id uuid primary key,
  name text not null check (length(trim(name)) > 0),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);

create table branch (
  id uuid primary key,
  tenant_id uuid not null references tenant (id),
  code text not null check (code ~ '^[A-Z0-9-]{2,20}$'),
  name text not null check (length(trim(name)) > 0),
  timezone text not null default 'Asia/Colombo',
  created_at timestamptz not null default now(),
  unique (tenant_id, code),
  unique (tenant_id, id)
);

-- Identity and roles ----------------------------------------------------------------------
-- Global catalogue of permission codes (packages/contracts). Not tenant data.
create table permission (
  code text primary key check (code ~ '^[a-z_]+(\.[a-z_]+)+$'),
  enforcer text not null check (enforcer in ('hub', 'cloud')),
  label text not null,
  needs_approval boolean not null default false
);

create table role (
  id uuid primary key,
  tenant_id uuid not null references tenant (id),
  code text not null,
  name text not null,
  level smallint not null check (level between 1 and 4),
  is_system boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, code),
  unique (tenant_id, id)
);

create table role_permission (
  tenant_id uuid not null,
  role_id uuid not null,
  permission_code text not null references permission (code),
  grant_kind text not null
    check (grant_kind in ('do', 'ask', 'approve', 'ask_approve', 'do_then_ask', 'do_then_ask_approve')),
  scope text check (scope in ('own_branch', 'all_branches')),
  read_only boolean not null default false,
  flagged boolean not null default false,
  primary key (role_id, permission_code),
  foreign key (tenant_id, role_id) references role (tenant_id, id)
);

create table app_user (
  id uuid primary key,
  tenant_id uuid not null references tenant (id),
  display_name text not null check (length(trim(display_name)) > 0),
  email text check (email is null or email ~ '^[^@\s]+@[^@\s]+$'),
  password_hash text,
  pin_hash text,
  pin_must_change boolean not null default false,
  pin_failed_attempts smallint not null default 0 check (pin_failed_attempts >= 0),
  pin_locked_at timestamptz,
  pin_set_at timestamptz,
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1 check (version >= 1),
  unique (tenant_id, id)
);
-- Back-office sign-in is by email, so an email belongs to one user across all tenants.
create unique index app_user_email_key on app_user (lower(email)) where email is not null;

create table user_role_assignment (
  id uuid primary key,
  tenant_id uuid not null,
  user_id uuid not null,
  role_id uuid not null,
  branch_id uuid, -- null: every branch of the tenant (owners)
  created_at timestamptz not null default now(),
  foreign key (tenant_id, user_id) references app_user (tenant_id, id),
  foreign key (tenant_id, role_id) references role (tenant_id, id),
  foreign key (tenant_id, branch_id) references branch (tenant_id, id)
);
create unique index user_role_assignment_user_branch_key
  on user_role_assignment (user_id, coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- Audit log (append-only) -----------------------------------------------------------------
create table audit_log (
  id uuid primary key,
  tenant_id uuid not null references tenant (id),
  branch_id uuid,
  occurred_at timestamptz not null default now(),
  actor_user_id uuid,
  actor_device_id uuid,
  authorised_by_user_id uuid,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  reason text,
  request_id text,
  foreign key (tenant_id, branch_id) references branch (tenant_id, id)
);
create index audit_log_tenant_time_idx on audit_log (tenant_id, occurred_at desc);
create trigger audit_log_no_update_delete before update or delete on audit_log
  for each row execute function forbid_change();
create trigger audit_log_no_truncate before truncate on audit_log
  for each statement execute function forbid_change();

-- Versioned configuration (immutable, DEC-055) --------------------------------------------
create table config_version (
  id uuid primary key,
  tenant_id uuid not null references tenant (id),
  branch_id uuid, -- null: applies to the whole tenant
  kind text not null check (kind in (
    'tax_rule', 'charge', 'discount_preset', 'payment_method', 'rounding_policy',
    'receipt_header', 'routing', 'delivery_zone', 'settings')),
  parent_id uuid not null, -- the configuration item this is a version of
  version_no integer not null check (version_no >= 1),
  effective_from timestamptz not null,
  definition jsonb not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (tenant_id, kind, parent_id, version_no),
  foreign key (tenant_id, branch_id) references branch (tenant_id, id)
);
create index config_version_lookup_idx on config_version (tenant_id, kind, parent_id, effective_from desc);
create trigger config_version_no_update_delete before update or delete on config_version
  for each row execute function forbid_change();
create trigger config_version_no_truncate before truncate on config_version
  for each statement execute function forbid_change();

-- Row-level security ------------------------------------------------------------------------
alter table tenant enable row level security;
alter table tenant force row level security;
create policy tenant_scope on tenant
  using (id = app_current_tenant())
  with check (id = app_current_tenant());

alter table branch enable row level security;
alter table branch force row level security;
create policy tenant_scope on branch
  using (tenant_id = app_current_tenant() and (app_current_branch() is null or id = app_current_branch()))
  with check (tenant_id = app_current_tenant() and (app_current_branch() is null or id = app_current_branch()));

alter table role enable row level security;
alter table role force row level security;
create policy tenant_scope on role
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table role_permission enable row level security;
alter table role_permission force row level security;
create policy tenant_scope on role_permission
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

alter table app_user enable row level security;
alter table app_user force row level security;
create policy tenant_scope on app_user
  using (tenant_id = app_current_tenant())
  with check (tenant_id = app_current_tenant());

-- Tables with a branch_id: a branch-scoped session sees its branch and tenant-wide rows only.
alter table user_role_assignment enable row level security;
alter table user_role_assignment force row level security;
create policy tenant_scope on user_role_assignment
  using (tenant_id = app_current_tenant()
         and (app_current_branch() is null or branch_id is null or branch_id = app_current_branch()))
  with check (tenant_id = app_current_tenant()
         and (app_current_branch() is null or branch_id is null or branch_id = app_current_branch()));

alter table audit_log enable row level security;
alter table audit_log force row level security;
create policy tenant_scope on audit_log
  using (tenant_id = app_current_tenant()
         and (app_current_branch() is null or branch_id is null or branch_id = app_current_branch()))
  with check (tenant_id = app_current_tenant()
         and (app_current_branch() is null or branch_id is null or branch_id = app_current_branch()));

alter table config_version enable row level security;
alter table config_version force row level security;
create policy tenant_scope on config_version
  using (tenant_id = app_current_tenant()
         and (app_current_branch() is null or branch_id is null or branch_id = app_current_branch()))
  with check (tenant_id = app_current_tenant()
         and (app_current_branch() is null or branch_id is null or branch_id = app_current_branch()));

-- Privileges for the application role ---------------------------------------------------------
-- pos_app is created by the migration runner (it needs a password from the environment).
grant usage on schema public to pos_app;
grant execute on function app_current_tenant(), app_current_branch() to pos_app;
grant select on tenant, permission to pos_app; -- tenants are created by the platform admin script (DEC-049)
grant select, insert, update on branch, role, app_user to pos_app;
grant select, insert, update, delete on role_permission, user_role_assignment to pos_app;
grant select, insert on audit_log, config_version to pos_app; -- append-only
