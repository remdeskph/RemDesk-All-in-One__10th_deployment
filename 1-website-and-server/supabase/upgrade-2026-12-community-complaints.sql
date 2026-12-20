-- Upgrade for an EXISTING RemDesk database (schema.sql already applied). Safe to run more than once.
-- Adds: plagiarism / copyright complaints, the record of admin decisions, and indexes for "My posts" and reply notifications.
-- New installs do not need this file: supabase/schema.sql already contains these changes.
alter table app.community_reports add column if not exists kind text not null default 'inappropriate';
alter table app.community_reports add column if not exists details text not null default '';
alter table app.community_reports add column if not exists source text not null default '';
alter table app.community_reports add column if not exists decision_note text not null default '';
alter table app.community_reports add column if not exists decided_by text not null default '';
alter table app.community_reports add column if not exists decided_at bigint not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'reports_kind_check') then
    alter table app.community_reports add constraint reports_kind_check check (kind in ('inappropriate','plagiarism','copyright'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reports_details_check') then
    alter table app.community_reports add constraint reports_details_check check (char_length(details) <= 1000 and not app.has_code_link(details));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reports_source_check') then
    alter table app.community_reports add constraint reports_source_check check (char_length(source) <= 300 and not app.has_code_link(source));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reports_note_check') then
    alter table app.community_reports add constraint reports_note_check check (char_length(decision_note) <= 500);
  end if;
end $$;
create index if not exists reports_target on app.community_reports (target_id);
create index if not exists reports_decided on app.community_reports (decided_at desc) where status <> 'open';
create index if not exists comments_parent on app.comments (parent_id) where parent_id <> '';
create index if not exists posts_author on app.posts (author_id, created_at desc);
-- The grants at the end of schema.sql already cover new columns. Re-run the lockdown check (supabase/verify-lockdown.sql) afterwards.
