-- 0002 auth: back-office sessions, one-time codes, password resets, approvals (DEC-091),
-- single-use override tokens, account recovery (DEC-087), last-owner protection.
-- Docs: 13 DEC-019/087/091, 19 B-08/B-12/P-14, 21 §0 and §4, 22 M2.

-- Sessions ------------------------------------------------------------------------------------
-- The cookie holds a random token; only its SHA-256 is stored. Owners pass a one-time code
-- before the session becomes active (stage 'mfa' -> 'active').
create table auth_session (
  id uuid primary key,
  tenant_id uuid not null references tenant (id),
  user_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  stage text not null check (stage in ('mfa', 'active')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null, -- absolute end; idle expiry is checked against last_seen_at
  reauth_at timestamptz, -- last time the user re-entered password and code (sensitive actions)
  revoked_at timestamptz,
  user_agent text,
  foreign key (tenant_id, user_id) references app_user (tenant_id, id),
  unique (tenant_id, id)
);
create index auth_session_user_idx on auth_session (tenant_id, user_id) where revoked_at is null;

create table one_time_code (
  id uuid primary key,
  tenant_id uuid not null references tenant (id),
  user_id uuid not null,
  session_id uuid not null,
  purpose text not null check (purpose in ('sign_in', 'reauth')),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  attempts smallint not null default 0 check (attempts >= 0),
  used_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, user_id) references app_user (tenant_id, id),
  foreign key (tenant_id, session_id) references auth_session (tenant_id, id)
);
create index one_time_code_session_idx on one_time_code (session_id, created_at desc);

create table password_reset (
  id uuid primary key,
  tenant_id uuid not null references tenant (id),
  user_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, user_id) references app_user (tenant_id, id)
);

-- Approvals (DEC-091): the approver is always a different person from the requester.
-- Refused attempts are written to audit_log with action 'approval.refused'.
create table approval (
  id uuid primary key,
  tenant_id uuid not null references tenant (id),
  branch_id uuid,
  action text not null references permission (code),
  target_type text not null,
  target_id text,
  amount_minor bigint,
  reason text,
  requested_by uuid not null,
  approved_by uuid not null,
  device_id uuid,
  at timestamptz not null default now(),
  check (requested_by <> approved_by),
  foreign key (tenant_id, branch_id) references branch (tenant_id, id),
  foreign key (tenant_id, requested_by) references app_user (tenant_id, id),
  foreign key (tenant_id, approved_by) references app_user (tenant_id, id),
  unique (tenant_id, id)
);
create index approval_tenant_time_idx on approval (tenant_id, at desc);
create trigger approval_no_update_delete before update or delete on approval
  for each row execute function forbid_change();
create trigger approval_no_truncate before truncate on approval
  for each statement execute function forbid_change();

-- An approval is handed to the requester as a single-use token for one action on one target.
create table override_token (
  id uuid primary key,
  tenant_id uuid not null references tenant (id),
  approval_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  action text not null references permission (code),
  target_hash text not null,
  requested_by uuid not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  foreign key (tenant_id, approval_id) references approval (tenant_id, id),
  foreign key (tenant_id, requested_by) references app_user (tenant_id, id)
);

-- Owner recovery by vendor support (DEC-087 path 4). Written by the platform admin script.
create table account_recovery (
  id uuid primary key,
  tenant_id uuid not null references tenant (id),
  user_id uuid not null,
  status text not null default 'open' check (status in ('open', 'waiting', 'completed', 'rejected')),
  identity_checked_by text,
  identity_evidence_ref text,
  notice_sent_at timestamptz,
  eligible_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'waiting' or (identity_checked_by is not null and notice_sent_at is not null
                                 and eligible_at >= notice_sent_at + interval '48 hours')),
  check (status <> 'completed' or (completed_at is not null and completed_at >= eligible_at)),
  foreign key (tenant_id, user_id) references app_user (tenant_id, id)
);

-- Last-owner protection (DEC-087) --------------------------------------------------------------
-- Checked at commit, so a role swap inside one transaction is allowed. Runs as the table owner
-- so that it counts every owner of the tenant, whatever branch scope the session has.
create function ensure_tenant_keeps_owner() returns trigger
  language plpgsql security definer set search_path = public, pg_temp
  as $$
declare
  t uuid := old.tenant_id;
  was_owner boolean;
begin
  if tg_table_name = 'app_user' then
    was_owner := exists (select 1 from user_role_assignment a join role r on r.id = a.role_id
                          where a.user_id = old.id and r.level = 4);
  else
    was_owner := exists (select 1 from role r where r.id = old.role_id and r.level = 4);
  end if;
  if was_owner and not exists (
    select 1 from user_role_assignment a
      join role r on r.id = a.role_id and r.level = 4
      join app_user u on u.id = a.user_id and u.deactivated_at is null
     where a.tenant_id = t
  ) then
    raise exception 'The last owner can''t be removed' using errcode = 'P0002';
  end if;
  return null;
end
$$;

create constraint trigger app_user_keeps_owner
  after update of deactivated_at on app_user
  deferrable initially deferred
  for each row
  when (old.deactivated_at is null and new.deactivated_at is not null)
  execute function ensure_tenant_keeps_owner();

create constraint trigger user_role_assignment_keeps_owner
  after update of role_id or delete on user_role_assignment
  deferrable initially deferred
  for each row
  execute function ensure_tenant_keeps_owner();

-- Narrow lookups before the tenant is known ------------------------------------------------------
-- Sign-in arrives with only an email, and a cookie or reset link with only a token, so the
-- tenant is not yet known and RLS hides every row. These functions return only the IDs needed
-- to open the right tenant scope; everything else is then read under RLS. Doc 21 §0.
create function auth_login_lookup(p_email text) returns table (tenant_id uuid, user_id uuid)
  language sql stable security definer set search_path = public, pg_temp
  as $$ select u.tenant_id, u.id from app_user u where lower(u.email) = lower(trim(p_email)) $$;

create function auth_session_lookup(p_token_hash text) returns table (tenant_id uuid, session_id uuid)
  language sql stable security definer set search_path = public, pg_temp
  as $$ select s.tenant_id, s.id from auth_session s where s.token_hash = p_token_hash $$;

create function auth_password_reset_lookup(p_token_hash text) returns table (tenant_id uuid, reset_id uuid)
  language sql stable security definer set search_path = public, pg_temp
  as $$ select r.tenant_id, r.id from password_reset r where r.token_hash = p_token_hash $$;

revoke execute on function ensure_tenant_keeps_owner(),
  auth_login_lookup(text), auth_session_lookup(text), auth_password_reset_lookup(text)
  from public;
grant execute on function auth_login_lookup(text), auth_session_lookup(text),
  auth_password_reset_lookup(text) to pos_app;

-- Row-level security --------------------------------------------------------------------------------
alter table auth_session enable row level security;
alter table auth_session force row level security;
create policy tenant_scope on auth_session
  using (tenant_id = app_current_tenant()) with check (tenant_id = app_current_tenant());

alter table one_time_code enable row level security;
alter table one_time_code force row level security;
create policy tenant_scope on one_time_code
  using (tenant_id = app_current_tenant()) with check (tenant_id = app_current_tenant());

alter table password_reset enable row level security;
alter table password_reset force row level security;
create policy tenant_scope on password_reset
  using (tenant_id = app_current_tenant()) with check (tenant_id = app_current_tenant());

alter table approval enable row level security;
alter table approval force row level security;
create policy tenant_scope on approval
  using (tenant_id = app_current_tenant()
         and (app_current_branch() is null or branch_id is null or branch_id = app_current_branch()))
  with check (tenant_id = app_current_tenant()
         and (app_current_branch() is null or branch_id is null or branch_id = app_current_branch()));

alter table override_token enable row level security;
alter table override_token force row level security;
create policy tenant_scope on override_token
  using (tenant_id = app_current_tenant()) with check (tenant_id = app_current_tenant());

alter table account_recovery enable row level security;
alter table account_recovery force row level security;
create policy tenant_scope on account_recovery
  using (tenant_id = app_current_tenant()) with check (tenant_id = app_current_tenant());

-- Privileges ------------------------------------------------------------------------------------------
grant select, insert, update on auth_session, one_time_code, password_reset, override_token to pos_app;
grant select, insert on approval to pos_app; -- append-only
grant select on account_recovery to pos_app; -- written by the platform admin script only
