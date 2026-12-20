-- Upgrade for an EXISTING RemDesk database (schema.sql already applied). Safe to run more than once. Additive only: no data is removed.
-- Adds Messages: message settings, chats, messages and blocks, and lets the admin Alerts tab hold reported-message alerts.
-- New installs do not need this file: supabase/schema.sql already contains these changes.

-- ---- Messages: one-to-one text chats (see backend/core/messages.js for the safeguards) ----
create table if not exists app.dm_settings (             -- messages are OFF until the student turns them on
  user_id uuid primary key references app.profiles(id) on delete cascade,
  open boolean not null default false,
  updated_at bigint not null default 0
);
create table if not exists app.conversations (
  id uuid primary key,
  user_a uuid not null references app.profiles(id) on delete cascade,
  user_b uuid not null references app.profiles(id) on delete cascade,
  initiator uuid not null references app.profiles(id) on delete cascade,   -- who sent the first message (a request the other student must accept)
  status text not null default 'pending' check (status in ('pending','active','declined')),
  created_at bigint not null,
  updated_at bigint not null default 0,
  last_at bigint not null default 0,                                        -- time of the latest DELIVERED message; 0 = none delivered yet
  last_text text not null default '' check (char_length(last_text) <= 100),
  last_from text not null default '',
  read_a bigint not null default 0,
  read_b bigint not null default 0,
  unique (user_a, user_b), check (user_a < user_b), check (initiator in (user_a, user_b))
);
create index if not exists conversations_a on app.conversations (user_a, updated_at desc);
create index if not exists conversations_b on app.conversations (user_b, updated_at desc);
create table if not exists app.messages (
  id uuid primary key,
  conversation_id uuid not null references app.conversations(id) on delete cascade,
  sender_id uuid not null references app.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 1000 and not app.has_code_link(body)),   -- plain text only; emptied when the sender deletes it
  status text not null default 'sent' check (status in ('sent','held','removed')),                    -- held = a possible threat, never delivered
  created_at bigint not null
);
create index if not exists messages_chat on app.messages (conversation_id, created_at desc);
create table if not exists app.message_blocks (
  blocker_id uuid not null references app.profiles(id) on delete cascade,
  blocked_id uuid not null references app.profiles(id) on delete cascade,
  created_at bigint not null,
  primary key (blocker_id, blocked_id), check (blocker_id <> blocked_id)
);
create index if not exists message_blocks_blocked on app.message_blocks (blocked_id);

-- Alerts may now also be 'message_report' (a student reported a chat). The old rule is replaced by the wider one; every existing row still passes it.
alter table app.alerts drop constraint if exists alerts_kind_check;
alter table app.alerts add constraint alerts_kind_check check (kind in ('threat','breach','free_abuse','message_report'));

-- Same lock-down as every other table: row level security on and forced, no policies, nothing for the public roles.
alter table app.dm_settings enable row level security;    alter table app.dm_settings force row level security;
alter table app.conversations enable row level security;  alter table app.conversations force row level security;
alter table app.messages enable row level security;       alter table app.messages force row level security;
alter table app.message_blocks enable row level security; alter table app.message_blocks force row level security;
revoke all on app.dm_settings, app.conversations, app.messages, app.message_blocks from public, anon, authenticated;
grant select, insert, update, delete on app.dm_settings, app.conversations, app.messages, app.message_blocks to service_role;

insert into app.schema_migrations (id, applied_at, note) values ('2026-12-messages', (extract(epoch from now()) * 1000)::bigint, 'Messages')
on conflict (id) do nothing;
-- Re-run supabase/verify-lockdown.sql afterwards.
