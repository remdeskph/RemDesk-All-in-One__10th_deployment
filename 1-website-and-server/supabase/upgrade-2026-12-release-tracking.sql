-- Upgrade for an EXISTING RemDesk database (schema.sql already applied). Safe to run more than once. ADDS ONLY; nothing is changed or deleted.
-- Adds: the list of database updates that have been applied (app.schema_migrations) and a log of backups (app.backup_log).
-- It then looks at your database and records the earlier updates it can see are already there, so the Admin screen starts out accurate.
-- New installs do not need this file: supabase/schema.sql already contains these changes.
-- ---- Release tracking: which database updates have been applied, and a log of backups ----
create table if not exists app.schema_migrations (
  id text primary key check (char_length(id) <= 80),
  applied_at bigint not null,
  note text not null default '' check (char_length(note) <= 200)
);
create table if not exists app.backup_log (
  id uuid primary key,
  kind text not null check (kind in ('export','supabase','manual')),   -- export = downloaded from Admin; supabase/manual = the admin checked a backup outside the app
  summary text not null check (char_length(summary) <= 600),
  backup_at bigint not null default 0,                                  -- when the backup itself was taken, as far as is known
  created_at bigint not null,
  created_by text not null default ''
);
create index if not exists backup_log_recent on app.backup_log (created_at desc);

do $$ declare t text; begin
  foreach t in array array['schema_migrations','backup_log'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
  end loop;
end $$;
revoke all on app.schema_migrations, app.backup_log from public, anon, authenticated;
grant select, insert, update, delete on app.schema_migrations, app.backup_log to service_role;

-- Back-fill: record earlier updates only when their changes are really present.
insert into app.schema_migrations (id, applied_at, note)
select '2026-12-community-complaints', (extract(epoch from now()) * 1000)::bigint, 'detected when tracking was added'
where exists (select 1 from information_schema.columns where table_schema = 'app' and table_name = 'community_reports' and column_name = 'decided_at')
on conflict (id) do nothing;
insert into app.schema_migrations (id, applied_at, note)
select '2026-12-admin-suspensions', (extract(epoch from now()) * 1000)::bigint, 'detected when tracking was added'
where exists (select 1 from information_schema.columns where table_schema = 'app' and table_name = 'profiles' and column_name = 'suspended')
on conflict (id) do nothing;
insert into app.schema_migrations (id, applied_at, note)
select '2026-12-admin-alerts-support', (extract(epoch from now()) * 1000)::bigint, 'detected when tracking was added'
where to_regclass('app.alerts') is not null and to_regclass('app.announcements') is not null and to_regclass('app.support_tickets') is not null and to_regclass('app.system_issues') is not null and to_regclass('app.site_views') is not null
on conflict (id) do nothing;
insert into app.schema_migrations (id, applied_at, note) values ('2026-12-release-tracking', (extract(epoch from now()) * 1000)::bigint, 'this file') on conflict (id) do nothing;
-- Then re-run supabase/verify-lockdown.sql.
