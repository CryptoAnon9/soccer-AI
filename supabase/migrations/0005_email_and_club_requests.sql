-- Email alerts + "Bring this club to Pitchside" requests.

-- ---------- per-user email preference ----------
alter table public.profiles add column email_notifications boolean not null default true;

-- ---------- private app settings (site URL + webhook secret for email alerts) ----------
create table public.app_config (key text primary key, value text not null);
alter table public.app_config enable row level security; -- no policies: only definer functions read it
revoke all on public.app_config from anon, authenticated;
-- Fill in after deploying (see APP_STORE.md / setup steps):
--   insert into app_config values ('site_url', 'https://YOUR-SITE.vercel.app'), ('hook_secret', 'SAME-AS-VERCEL-HOOK_SECRET')
--   on conflict (key) do update set value = excluded.value;

-- Calls the website's /api/hooks/interest route, which sends the emails.
create or replace function public.email_hook_interest() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  site text := (select value from app_config where key = 'site_url');
  secret text := (select value from app_config where key = 'hook_secret');
  evt text;
begin
  if site is null or secret is null then return new; end if;
  if tg_op = 'INSERT' then evt := 'new';
  elsif new.status is distinct from old.status and new.status in ('invited', 'declined') then evt := 'status';
  else return new;
  end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using rtrim(site, '/') || '/api/hooks/interest',
          jsonb_build_object('interest_id', new.id, 'event', evt),
          jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', secret);
  return new;
exception when others then
  raise notice 'email hook failed: %', sqlerrm; -- never block the family's or coach's action
  return new;
end $$;
create trigger interests_email_hook after insert or update on public.interests
  for each row execute function public.email_hook_interest();

-- ---------- club requests from AI Match web results ----------
create table public.club_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  club_name text not null check (char_length(club_name) <= 120),
  url text not null check (char_length(url) <= 500),
  domain text not null check (char_length(domain) <= 200),
  town text check (char_length(town) <= 80),
  created_at timestamptz not null default now(),
  unique (user_id, domain)
);
alter table public.club_requests enable row level security;
create policy "club requests own insert" on public.club_requests for insert with check (user_id = auth.uid() and public.is_active());
create policy "club requests own read" on public.club_requests for select using (user_id = auth.uid() or public.is_admin());
grant select, insert on public.club_requests to authenticated;
grant all on public.club_requests to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Admin view: most-requested clubs
create or replace function public.admin_top_club_requests()
returns table (domain text, club_name text, url text, requests bigint, towns text, last_requested timestamptz)
language sql stable security definer set search_path = public as $$
  select domain,
         (array_agg(club_name order by created_at desc))[1],
         (array_agg(url order by created_at desc))[1],
         count(*),
         string_agg(distinct town, ', '),
         max(created_at)
  from club_requests
  where public.is_admin()
  group by domain
  order by count(*) desc, max(created_at) desc
  limit 50
$$;
