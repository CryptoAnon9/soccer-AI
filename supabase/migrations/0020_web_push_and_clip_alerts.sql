-- 0020: push notifications for the home-screen web app, and "new clip" alerts.
--
--   * Each browser that turns on notifications saves its push subscription here.
--   * send_push() (used by messages, team updates, coach replies, ...) now also reaches those
--     browsers, through the site's /api/hooks/push route (same site_url + hook_secret as the
--     email alerts in app_config).
--   * When a player posts a public clip, people who follow them, families on their teams and
--     their coaches get an Activity entry and a push. Limits: one alert per player per person
--     every 12 hours, and at most 5 clip pushes a day per person (beyond that, Activity only).
--     Anyone can turn clip alerts off in Settings.
--
-- Run after 0019. Safe to run more than once.

create table if not exists public.web_push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  user_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists web_push_user_idx on public.web_push_subscriptions (user_id);
alter table public.web_push_subscriptions enable row level security;
drop policy if exists "web push: own" on public.web_push_subscriptions;
create policy "web push: own" on public.web_push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.web_push_subscriptions from anon;
grant select, insert, update, delete on public.web_push_subscriptions to authenticated;
grant all on public.web_push_subscriptions to service_role;

alter table public.profiles add column if not exists clip_alerts boolean not null default true;

-- Same as before (phone app via Expo), plus browsers via the site.
create or replace function public.send_push(target uuid, title text, body text, data jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  msgs jsonb;
  site text := (select value from app_config where key = 'site_url');
  secret text := (select value from app_config where key = 'hook_secret');
begin
  -- Teens' phones stay quiet before 6am.
  if (select role from profiles where id = target) = 'player'
     and extract(hour from (now() at time zone 'America/New_York')) < 6 then
    return;
  end if;
  select jsonb_agg(jsonb_build_object('to', token, 'title', title, 'body', body, 'data', data, 'sound', 'default'))
    into msgs from push_tokens where user_id = target;
  if msgs is not null then
    execute 'select net.http_post(url := $1, body := $2, headers := $3)'
      using 'https://exp.host/--/api/v2/push/send', msgs, '{"Content-Type":"application/json"}'::jsonb;
  end if;
  if site is not null and secret is not null and exists (select 1 from web_push_subscriptions where user_id = target) then
    execute 'select net.http_post(url := $1, body := $2, headers := $3)'
      using rtrim(site, '/') || '/api/hooks/push',
            jsonb_build_object('user_id', target, 'title', title, 'body', body, 'url', coalesce(data->>'url', '/activity')),
            jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', secret);
  end if;
exception when others then
  raise notice 'push failed: %', sqlerrm;  -- never block the action that triggered it
end $$;

-- ---------- new clip alerts ----------
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like', 'comment', 'follow', 'interest', 'invited', 'declined', 'endorsement', 'rsvp', 'challenge', 'club_post', 'guardian', 'view', 'team_join', 'team_post', 'new_clip'));
create index if not exists notifications_new_clip_idx on public.notifications (user_id, type, created_at desc);

create or replace function public.inbox_new_clip() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  a athletes%rowtype;
  r record;
  pushes int;
  who text;
begin
  if new.visibility <> 'public' or new.hidden then return new; end if;
  select * into a from athletes where id = new.athlete_id;
  if a.id is null then return new; end if;
  who := a.first_name || ' ' || a.last_initial || '.';
  for r in
    select distinct u from (
      select follower_id as u from follows where athlete_id = new.athlete_id
      union  -- families of teammates (card owners and linked parents)
      select ath.owner_id from team_players me join team_players tp on tp.team_id = me.team_id
        join athletes ath on ath.id = tp.athlete_id where me.athlete_id = new.athlete_id and tp.athlete_id <> new.athlete_id
      union
      select public.guardian_of(ath.owner_id) from team_players me join team_players tp on tp.team_id = me.team_id
        join athletes ath on ath.id = tp.athlete_id where me.athlete_id = new.athlete_id and tp.athlete_id <> new.athlete_id
      union  -- coaches of their teams
      select t.coach_id from team_players me join teams t on t.id = me.team_id where me.athlete_id = new.athlete_id
    ) x
    where u is not null and u <> new.author_id and not public.family_of_athlete(new.athlete_id, u)
    limit 1000
  loop
    continue when not coalesce((select clip_alerts from profiles where id = r.u), true);
    continue when exists (select 1 from notifications where user_id = r.u and type = 'new_clip' and athlete_id = new.athlete_id and created_at > now() - interval '12 hours');
    select count(*) into pushes from notifications where user_id = r.u and type = 'new_clip' and created_at > now() - interval '24 hours';
    perform public.notify(r.u, new.author_id, 'new_clip', new.id, new.athlete_id, null, null, null);
    if pushes < 5 then
      perform public.send_push(r.u, who || ' posted a new clip', coalesce(left(new.caption, 100), 'Tap to watch'), jsonb_build_object('url', '/clips/' || new.id));
    end if;
  end loop;
  return new;
exception when others then
  raise notice 'clip alerts failed: %', sqlerrm;  -- never block posting
  return new;
end $$;
drop trigger if exists inbox_new_clip on public.posts;
create trigger inbox_new_clip after insert on public.posts for each row execute function public.inbox_new_clip();

revoke execute on function public.inbox_new_clip() from public, anon, authenticated;
