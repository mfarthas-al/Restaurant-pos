-- Reverses 0001. Drops every object 0001 created, in dependency order.
drop table if exists config_version;
drop table if exists audit_log;
drop table if exists user_role_assignment;
drop table if exists app_user;
drop table if exists role_permission;
drop table if exists role;
drop table if exists permission;
drop table if exists branch;
drop table if exists tenant;
drop function if exists forbid_change();
drop function if exists app_current_branch();
drop function if exists app_current_tenant();
revoke usage on schema public from pos_app;
