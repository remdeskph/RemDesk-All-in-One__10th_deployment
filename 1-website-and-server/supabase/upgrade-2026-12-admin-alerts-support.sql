-- Upgrade for an EXISTING RemDesk database (schema.sql already applied). Safe to run more than once.
-- Adds: the Admin Alerts, Announcements, Support and System-issues tables, and page-view counts for web analytics.
-- New installs do not need this file: supabase/schema.sql already contains these changes.
-- ---- Admin: alerts, announcements, support requests, system issues, page views ----
create table if not exists app.alerts (
  id uuid primary key,
  kind text not null check (kind in ('threat','breach','free_abuse')),
  level text not null check (level in ('critical','warning','watch')),
  source text not null check (source in ('post','comment','message','account','system')),
  user_id text not null default '',                 -- text, not a foreign key: the record must outlive the account
  target_id text not null default '',               -- the held post or comment, when there is one
  summary text not null check (char_length(summary) <= 200),
  excerpt text not null default '' check (char_length(excerpt) <= 1200),   -- shown to admins as plain text only
  held boolean not null default false,              -- true when the post or comment was kept from other students
  status text not null default 'open' check (status in ('open','resolved','false_alarm')),
  created_at bigint not null,
  decided_by text not null default '', decided_at bigint not null default 0, decision_note text not null default '' check (char_length(decision_note) <= 500)
);
create index if not exists alerts_open on app.alerts (status, created_at desc);
create index if not exists alerts_user on app.alerts (user_id, kind, created_at desc);

create table if not exists app.announcements (
  id uuid primary key,
  kind text not null check (kind in ('event','system','shoutout','general')),
  title text not null check (char_length(title) between 3 and 120 and not app.has_code_link(title)),
  body text not null check (char_length(body) between 3 and 2000 and not app.has_code_link(body)),
  event_at bigint not null default 0,
  shout_name text not null default '' check (char_length(shout_name) <= 60 and not app.has_code_link(shout_name)),
  status text not null default 'live' check (status in ('live','resolved','archived')),
  pinned boolean not null default false,
  expires_at bigint not null default 0,
  created_by text not null default '', created_at bigint not null, updated_at bigint not null
);
create index if not exists announcements_feed on app.announcements (status, created_at desc);

create table if not exists app.support_tickets (
  id uuid primary key,
  user_id uuid not null references app.profiles(id) on delete cascade,
  category text not null check (category in ('technical','account','billing','other')),
  subject text not null check (char_length(subject) between 3 and 120 and not app.has_code_link(subject)),
  message text not null check (char_length(message) between 10 and 2000 and not app.has_code_link(message)),
  context text not null default '' check (char_length(context) <= 300),
  status text not null default 'open' check (status in ('open','replied','resolved')),
  reply text not null default '' check (char_length(reply) <= 2000 and not app.has_code_link(reply)),
  replied_at bigint not null default 0, replied_by text not null default '',
  created_at bigint not null, updated_at bigint not null
);
create index if not exists support_status on app.support_tickets (status, created_at desc);
create index if not exists support_user on app.support_tickets (user_id, created_at desc);

create table if not exists app.system_issues (
  id uuid primary key,
  route text not null check (char_length(route) <= 120),
  message text not null check (char_length(message) <= 300),
  count integer not null default 1, first_seen bigint not null, last_seen bigint not null,
  status text not null default 'open' check (status in ('open','resolved','ignored'))
);
create index if not exists issues_status on app.system_issues (status, last_seen desc);

-- Page views for web analytics: one row per day and page. No cookie, IP address or account is stored.
create table if not exists app.site_views (day text not null check (day ~ '^\d{4}-\d{2}-\d{2}$'), page text not null check (char_length(page) <= 24), views integer not null default 0, primary key (day, page));

-- Lock the new tables down exactly like the others (RLS on and forced, no policies, nothing for the public roles).
do $$ declare t text; begin
  foreach t in array array['alerts','announcements','support_tickets','system_issues','site_views'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
  end loop;
end $$;
revoke all on app.alerts, app.announcements, app.support_tickets, app.system_issues, app.site_views from public, anon, authenticated;
grant select, insert, update, delete on app.alerts, app.announcements, app.support_tickets, app.system_issues, app.site_views to service_role;
-- Re-run supabase/verify-lockdown.sql afterwards.
