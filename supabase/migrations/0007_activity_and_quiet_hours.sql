-- Activity inbox (likes, comments, follows, interest, invites) + overnight quiet hours for player accounts.
-- Safe to run more than once.

create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,   -- who sees it
  actor_id uuid references public.profiles(id) on delete cascade,           -- who did it
  type text not null check (type in ('like', 'comment', 'follow', 'interest', 'invited', 'declined', 'endorsement', 'rsvp', 'challenge', 'club_post')),
  post_id uuid references public.posts(id) on delete cascade,
  athlete_id uuid references public.athletes(id) on delete cascade,
  team_id uuid references public.teams(id) on delete cascade,
  body text check (char_length(body) <= 200),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists "notifications own read" on public.notifications;
drop policy if exists "notifications own update" on public.notifications;
drop policy if exists "notifications own delete" on public.notifications;
create policy "notifications own read" on public.notifications for select using (user_id = auth.uid());
create policy "notifications own update" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications own delete" on public.notifications for delete using (user_id = auth.uid());
grant select, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;

-- ---------- quiet hours: no push to player (minor) accounts midnight to 6am New York time ----------
-- (NY SAFE for Kids Act). Activity still lands in the inbox.
create or replace function public.send_push(target uuid, title text, body text, data jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
declare
  msgs jsonb;
begin
  if (select role from profiles where id = target) = 'player'
     and extract(hour from (now() at time zone 'America/New_York')) < 6 then
    return;
  end if;
  select jsonb_agg(jsonb_build_object('to', token, 'title', title, 'body', body, 'data', data, 'sound', 'default'))
    into msgs from push_tokens where user_id = target;
  if msgs is null then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://exp.host/--/api/v2/push/send', msgs, '{"Content-Type":"application/json"}'::jsonb;
exception when others then
  raise notice 'push failed: %', sqlerrm;
end $$;

-- ---------- one place to create a notification (skips self-actions and blocked pairs) ----------
create or replace function public.notify(
  target uuid, actor uuid, kind text,
  p_post uuid default null, p_athlete uuid default null, p_team uuid default null,
  p_body text default null, push_title text default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  if target is null or target = actor then return; end if;
  if exists (select 1 from blocks where (blocker_id = target and blocked_id = actor) or (blocker_id = actor and blocked_id = target)) then return; end if;
  if kind = 'like' then
    delete from notifications where user_id = target and actor_id = actor and type = 'like' and post_id = p_post;
  end if;
  insert into notifications (user_id, actor_id, type, post_id, athlete_id, team_id, body)
  values (target, actor, kind, p_post, p_athlete, p_team, left(p_body, 200));
  if push_title is not null then
    perform public.send_push(target, push_title, coalesce(left(p_body, 120), ''), jsonb_build_object('url', '/activity'));
  end if;
end $$;

create or replace function public.display_name_of(u uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select display_name from profiles where id = u), 'Someone')
$$;

create or replace function public.inbox_like() returns trigger language plpgsql security definer set search_path = public as $$
declare a uuid; owner uuid;
begin
  select p.athlete_id, at.owner_id into a, owner from posts p join athletes at on at.id = p.athlete_id where p.id = new.post_id;
  perform public.notify(owner, new.user_id, 'like', new.post_id, a);
  return new;
end $$;
drop trigger if exists likes_inbox on public.likes;
create trigger likes_inbox after insert on public.likes for each row execute function public.inbox_like();

create or replace function public.inbox_comment() returns trigger language plpgsql security definer set search_path = public as $$
declare a uuid; owner uuid;
begin
  select p.athlete_id, at.owner_id into a, owner from posts p join athletes at on at.id = p.athlete_id where p.id = new.post_id;
  perform public.notify(owner, new.user_id, 'comment', new.post_id, a, null, new.body,
    public.display_name_of(new.user_id) || ' commented on a clip');
  return new;
end $$;
drop trigger if exists comments_inbox on public.comments;
create trigger comments_inbox after insert on public.comments for each row execute function public.inbox_comment();

create or replace function public.inbox_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify((select owner_id from athletes where id = new.athlete_id), new.follower_id, 'follow', null, new.athlete_id, null, null,
    public.display_name_of(new.follower_id) || ' started following');
  return new;
end $$;
drop trigger if exists follows_inbox on public.follows;
create trigger follows_inbox after insert on public.follows for each row execute function public.inbox_follow();

-- interest + coach replies (push for these is already sent by notify_interest)
create or replace function public.inbox_interest() returns trigger language plpgsql security definer set search_path = public as $$
declare t uuid; coach uuid;
begin
  select o.team_id, tm.coach_id into t, coach from openings o join teams tm on tm.id = o.team_id where o.id = new.opening_id;
  if tg_op = 'INSERT' then
    perform public.notify(coach, new.sender_id, 'interest', null, new.athlete_id, t, new.note);
  elsif new.status is distinct from old.status and new.status in ('invited', 'declined') then
    perform public.notify(new.sender_id, coach, new.status, null, new.athlete_id, t, new.coach_reply);
  end if;
  return new;
end $$;
drop trigger if exists interests_inbox on public.interests;
create trigger interests_inbox after insert or update on public.interests for each row execute function public.inbox_interest();
