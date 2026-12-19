-- M1 manual check (doc 22): runs as the application role pos_app, so row-level security applies.
\pset footer off
\echo
\echo 1. No tenant chosen: the application sees no people at all (expect 0)
select count(*) as people_visible from app_user;

\echo 2. Scoped to Demo QSR: its seven staff, and no rows from the other tenant (expect 0)
begin;
select set_config('app.tenant_id', '01a290bf-8400-7001-9761-8bfaa534dd12', true) as scope \gset
select t.name as tenant, u.display_name as person from app_user u join tenant t on t.id = u.tenant_id order by 2;
select count(*) as other_tenant_rows_visible from app_user where tenant_id = '01a290bf-8400-7003-ae07-c24658d82abc';
commit;

\echo 3. Scoped to the other tenant: only its owner
begin;
select set_config('app.tenant_id', '01a290bf-8400-7003-ae07-c24658d82abc', true) as scope \gset
select t.name as tenant, u.display_name as person from app_user u join tenant t on t.id = u.tenant_id order by 2;
commit;
