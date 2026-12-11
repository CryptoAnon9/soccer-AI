-- Tracks AI Match runs so web-search costs stay capped per account per day.
-- Only the server (service role) reads/writes this table.
create table public.match_runs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  web_searches int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.match_runs (user_id, created_at desc);
alter table public.match_runs enable row level security; -- no policies: clients can't touch it
revoke all on public.match_runs from anon, authenticated;
grant all on public.match_runs to service_role;
