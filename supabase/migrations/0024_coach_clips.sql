-- 0024: coaches can post clips.
--
--   1. Team clips: a clip can belong to a team instead of a player. Only that team's coach posts them.
--      Public team clips show in the feed and on the team page; private ones only to the coach and
--      the team's families. Likes, comments, saves, reports and moderation work like any clip.
--   2. Clip requests: a coach uploads a clip of a player on their roster and sends it to the family.
--      Nothing is posted until the family approves it (they also pick public or private). Declining
--      just closes the request. The coach never posts to a kid's card directly.
--
-- Safe to run more than once.

-- ---------- 1. team clips ----------
alter table public.posts alter column athlete_id drop not null;
alter table public.posts add column if not exists team_id uuid references public.teams(id) on delete cascade;
create index if not exists posts_team on public.posts(team_id) where team_id is not null;
alter table public.posts drop constraint if exists posts_player_or_team;
alter table public.posts add constraint posts_player_or_team check ((athlete_id is null) <> (team_id is null));

create or replace function public.can_view_post(p public.posts) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    public.is_admin()
    or (p.athlete_id is not null and public.owns_athlete(p.athlete_id))
    or (p.team_id is not null and public.is_team_coach(p.team_id))
    or (not p.hidden and (
      p.visibility = 'public'
      or (p.athlete_id is not null and public.is_interested_coach(p.athlete_id))
      or (p.team_id is not null and public.is_team_family(p.team_id))
    )),
  false)
$$;

-- Blocking and bans: for a team clip the person to check is the coach who posted it.
drop policy if exists "hide blocked/banned posts" on public.posts;
create policy "hide blocked/banned posts" on public.posts as restrictive for select
  using (public.can_see_user(coalesce(public.athlete_owner(athlete_id), author_id)));

drop policy if exists "active+unblocked: comments" on public.comments;
create policy "active+unblocked: comments" on public.comments as restrictive for insert with check (
  public.is_active()
  and public.can_see_user((select coalesce(public.athlete_owner(p.athlete_id), p.author_id) from posts p where p.id = post_id))
);

-- The coach can change visibility of and delete their team's clips (families still manage their players' clips).
drop policy if exists "posts owner update" on public.posts;
create policy "posts owner update" on public.posts for update
  using ((athlete_id is not null and public.owns_athlete(athlete_id)) or (team_id is not null and public.is_team_coach(team_id)) or public.is_admin());
drop policy if exists "posts owner delete" on public.posts;
create policy "posts owner delete" on public.posts for delete
  using ((athlete_id is not null and public.owns_athlete(athlete_id)) or (team_id is not null and public.is_team_coach(team_id)) or public.is_admin());
-- Direct inserts stay player-only; team clips are created by the site after its safety check.
drop policy if exists "posts owner insert" on public.posts;
create policy "posts owner insert" on public.posts for insert with check (
  author_id = auth.uid() and athlete_id is not null and public.owns_athlete(athlete_id) and hidden = false
);

-- Likes and comments on a team clip notify the coach.
create or replace function public.inbox_like() returns trigger language plpgsql security definer set search_path = public as $$
declare a uuid; owner uuid; t uuid;
begin
  select p.athlete_id, p.team_id, coalesce(at.owner_id, tm.coach_id) into a, t, owner
    from posts p left join athletes at on at.id = p.athlete_id left join teams tm on tm.id = p.team_id where p.id = new.post_id;
  perform public.notify(owner, new.user_id, 'like', new.post_id, a, t);
  return new;
end $$;

create or replace function public.inbox_comment() returns trigger language plpgsql security definer set search_path = public as $$
declare a uuid; owner uuid; t uuid;
begin
  select p.athlete_id, p.team_id, coalesce(at.owner_id, tm.coach_id) into a, t, owner
    from posts p left join athletes at on at.id = p.athlete_id left join teams tm on tm.id = p.team_id where p.id = new.post_id;
  perform public.notify(owner, new.user_id, 'comment', new.post_id, a, t, new.body,
    public.display_name_of(new.user_id) || ' commented on a clip');
  return new;
end $$;

-- (New-clip alerts already skip clips with no player, so team clips don't send them.)

-- ---------- 2. clip requests (coach -> family) ----------
create table if not exists public.clip_offers (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  coach_id uuid not null references public.profiles(id) on delete cascade,
  video_path text not null,
  caption text check (char_length(caption) <= 500),
  trim_start real, trim_end real, speed real not null default 1, look text not null default 'original',
  label_text text, label_pos text not null default 'bottom',
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  post_id uuid references public.posts(id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists clip_offers_athlete on public.clip_offers(athlete_id, status);
create index if not exists clip_offers_coach on public.clip_offers(coach_id, created_at desc);
alter table public.clip_offers enable row level security;

-- The coach who sent it and the player's family can see it. Nobody inserts or edits directly:
-- the site creates requests after its safety check, and families answer with respond_clip_offer().
drop policy if exists "clip offers: coach and family" on public.clip_offers;
create policy "clip offers: coach and family" on public.clip_offers for select
  using (coach_id = auth.uid() or public.is_family_of_athlete(athlete_id) or public.is_admin());

-- The family can watch the clip before deciding (adds pending requests to the clip-file rule).
drop policy if exists "clips read if post visible" on storage.objects;
create policy "clips read if post visible" on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'clips' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (select 1 from public.posts p where p.video_path = regexp_replace(name, '\.(poster\.jpg|fast\.mp4)$', ''))
      or exists (select 1 from public.clip_offers o where o.video_path = regexp_replace(name, '\.(poster\.jpg|fast\.mp4)$', ''))
    )
  );

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like', 'comment', 'follow', 'interest', 'invited', 'declined', 'endorsement', 'rsvp', 'challenge', 'club_post', 'guardian', 'view', 'team_join', 'team_post', 'new_clip', 'reel_ready', 'comment_like', 'clip_offer', 'clip_offer_ok'));

-- Tell the family (and a teen's guardian) about a new request, with a push.
create or replace function public.inbox_clip_offer() returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid; guardian uuid; coach text; player text;
begin
  select ath.owner_id, public.guardian_of(ath.owner_id), ath.first_name into owner, guardian, player from athletes ath where ath.id = new.athlete_id;
  coach := public.display_name_of(new.coach_id);
  perform public.notify(owner, new.coach_id, 'clip_offer', null, new.athlete_id, new.team_id, new.caption,
    coach || ' sent a clip of ' || player);
  if guardian is not null and guardian <> owner then
    perform public.notify(guardian, new.coach_id, 'clip_offer', null, new.athlete_id, new.team_id, new.caption,
      coach || ' sent a clip of ' || player);
  end if;
  return new;
end $$;
drop trigger if exists clip_offers_inbox on public.clip_offers;
create trigger clip_offers_inbox after insert on public.clip_offers for each row execute function public.inbox_clip_offer();

-- The family answers. Approving posts the clip to the player's card (as the family's own post).
create or replace function public.respond_clip_offer(offer uuid, accept boolean, vis text default 'public')
returns uuid language plpgsql security definer set search_path = public as $$
declare o clip_offers; new_post uuid;
begin
  select * into o from clip_offers where id = offer for update;
  if o.id is null or not public.is_family_of_athlete(o.athlete_id) then
    raise exception 'This clip request isn''t for your player.' using errcode = 'P0001';
  end if;
  if o.status <> 'pending' then
    raise exception 'This clip request was already answered.' using errcode = 'P0001';
  end if;
  if not public.is_active() then
    raise exception 'Your account can''t post right now.' using errcode = 'P0001';
  end if;
  if not accept then
    update clip_offers set status = 'declined', decided_at = now() where id = offer;
    return null;
  end if;
  insert into posts (athlete_id, author_id, video_path, caption, visibility, trim_start, trim_end, speed, look, label_text, label_pos)
  values (o.athlete_id, auth.uid(), o.video_path, o.caption, case when vis = 'private' then 'private' else 'public' end,
          o.trim_start, o.trim_end, o.speed, o.look, o.label_text, o.label_pos)
  returning id into new_post;
  update clip_offers set status = 'approved', decided_at = now(), post_id = new_post where id = offer;
  perform public.notify(o.coach_id, auth.uid(), 'clip_offer_ok', new_post, o.athlete_id, o.team_id, null, null);
  return new_post;
end $$;
revoke execute on function public.respond_clip_offer(uuid, boolean, text) from public, anon;
grant execute on function public.respond_clip_offer(uuid, boolean, text) to authenticated;
revoke execute on function public.inbox_clip_offer() from public, anon, authenticated;

-- Push taps: a clip request opens the approve screen; "family added your clip" opens the clip.
create or replace function public.notify(
  target uuid, actor uuid, kind text,
  p_post uuid default null, p_athlete uuid default null, p_team uuid default null,
  p_body text default null, push_title text default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  link text;
begin
  if target is null or target = actor then return; end if;
  if exists (select 1 from blocks where (blocker_id = target and blocked_id = actor) or (blocker_id = actor and blocked_id = target)) then return; end if;
  if kind = 'like' then
    delete from notifications where user_id = target and actor_id = actor and type = 'like' and post_id = p_post;
  end if;
  insert into notifications (user_id, actor_id, type, post_id, athlete_id, team_id, body)
  values (target, actor, kind, p_post, p_athlete, p_team, left(p_body, 200));
  if push_title is not null then
    link := case
      when kind = 'clip_offer' then '/offers'
      when kind in ('like', 'comment', 'new_clip', 'clip_offer_ok') and p_post is not null then '/clips/' || p_post
      when kind in ('follow', 'endorsement', 'view') and p_athlete is not null then '/athletes/' || p_athlete
      when kind in ('interest', 'invited', 'declined', 'rsvp', 'team_join', 'team_post') and p_team is not null then '/teams/' || p_team
      else '/activity'
    end;
    perform public.send_push(target, push_title, coalesce(left(p_body, 120), ''), jsonb_build_object('url', link));
  end if;
end $$;
revoke execute on function public.notify(uuid, uuid, text, uuid, uuid, uuid, text, text) from public, anon, authenticated;

-- (A version of this file defaulted look to 'none', which clips don't accept.)
alter table public.clip_offers alter column look set default 'original';
update public.clip_offers set look = 'original' where look not in ('original', 'floodlights', 'golden', 'night', 'retro', 'spotlight');
