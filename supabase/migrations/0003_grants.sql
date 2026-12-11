-- Newer Supabase projects don't auto-grant table access to the API roles.
-- These grants only open the door; Row Level Security policies (0001/0002) still decide
-- exactly which rows each person can see or change.

grant usage on schema public to anon, authenticated, service_role;

-- signed-out visitors: read only (RLS limits it to public content)
grant select on all tables in schema public to anon;

-- signed-in users: read/write, filtered by RLS
grant select, insert, update, delete on all tables in schema public to authenticated;

-- server (service role): used only for moderated clip inserts, signing video links, account deletion
grant all on all tables in schema public to service_role;

grant usage, select on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;

-- the word list stays private (only database functions read it)
revoke all on public.blocked_terms from anon, authenticated;

-- apply the same to any tables added later
alter default privileges in schema public grant select on tables to anon;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
