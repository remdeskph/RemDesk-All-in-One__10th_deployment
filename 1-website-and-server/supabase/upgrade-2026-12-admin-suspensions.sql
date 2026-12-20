-- Upgrade for an EXISTING RemDesk database (schema.sql already applied). Safe to run more than once.
-- Adds: account suspension (community and sharing only; the student's notebook is never affected) and indexes for the admin screens.
-- New installs do not need this file: supabase/schema.sql already contains these changes.
alter table app.profiles add column if not exists suspended boolean not null default false;
alter table app.profiles add column if not exists suspended_until bigint not null default 0;
alter table app.profiles add column if not exists suspend_reason text not null default '';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_suspend_reason_check') then
    alter table app.profiles add constraint profiles_suspend_reason_check check (char_length(suspend_reason) <= 300 and not app.has_code_link(suspend_reason));
  end if;
end $$;
create index if not exists profiles_created on app.profiles (created_at desc);
create index if not exists audit_ts on app.audit_log (ts desc);
create index if not exists audit_target on app.audit_log (target);
-- The grants at the end of schema.sql already cover new columns. Re-run supabase/verify-lockdown.sql afterwards.
