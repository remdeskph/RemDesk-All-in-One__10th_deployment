-- Run this in the Supabase SQL editor AFTER schema.sql, to PROVE the public roles are locked out.
-- Every statement below must FAIL with "permission denied" (or return no schema). If any returns rows, STOP and do not launch.
begin; set local role anon;
  select * from app.profiles limit 1;      -- expect: ERROR permission denied for schema app
rollback;
begin; set local role authenticated;
  select * from app.posts limit 1;         -- expect: ERROR permission denied for schema app
rollback;
begin; set local role authenticated;
  insert into app.posts (id, author_id, category_id, title, description, body, created_at)
  values (gen_random_uuid(), gen_random_uuid(), 1, 'x', 'x', 'this should never be accepted', 0);   -- expect: ERROR permission denied
rollback;
begin; set local role anon;
  select app.rl_hit('probe', 1000, 1);    -- expect: ERROR permission denied for schema app / function
rollback;
-- Row level security must be on and forced for every table (all rows below must show true / true):
select c.relname, c.relrowsecurity as rls_on, c.relforcerowsecurity as rls_forced
from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and c.relkind = 'r' order by 1;
-- There must be no policies at all (deny-everything design). Expect: 0 rows.
select * from pg_policies where schemaname = 'app';
-- Nothing may be granted to the public roles. Expect: 0 rows.
select grantee, table_name, privilege_type from information_schema.role_table_grants where table_schema = 'app' and grantee in ('anon','authenticated','PUBLIC');
