-- 0019: teams with rosters.
--
--   * Each team has a private invite link (/join/<code>). Only the coach can see or reset it.
--   * Tapping it adds the family's player card to the team right away (team_players).
--     The coach can remove anyone; families can leave.
--   * Only the coach and families on the team can see the roster.
--   * Coach and team families can message each other without going through Requests,
--     and the coach's own team doesn't count toward the daily new-chat limit.
--   * Teammates' clips show in each family's Following feed (and the coach's).
--   * Team announcements: the coach posts, every family on the team is notified.
--
-- Run after 0012 (uses linked parents). Safe to run more than once.

-- ---------- who's who on a team ----------
create table if not exists public.team_players (
  team_id uuid not null references public.teams(id) on delete cascade,
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  added_by uuid references public.profiles(id) on delete set null,
  joined_at timestamptz not null default now(),
  primary key (team_id, athlete_id)
);
create index if not exists team_players_athlete_idx on public.team_players (athlete_id);

-- Internal checks about any user (used inside other database functions; not callable from the app,
-- so nobody can ask "is this person on that team?" about someone else).
-- Card owner, or the parent linked to a teen who runs their own card.
create or replace function public.family_of_athlete(a uuid, u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from athletes ath
    where ath.id = a and (ath.owner_id = u or public.guardian_of(ath.owner_id) = u)
  )
$$;

create or replace function public.family_on_team(t uuid, u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from team_players tp join athletes ath on ath.id = tp.athlete_id
    where tp.team_id = t and (ath.owner_id = u or public.guardian_of(ath.owner_id) = u)
  )
$$;

-- A coach and a family on that coach's team (either way round).
create or replace function public.on_team_together(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from teams t
    where (t.coach_id = a and public.family_on_team(t.id, b))
       or (t.coach_id = b and public.family_on_team(t.id, a))
  )
$$;

-- The same questions about yourself, for permission rules.
create or replace function public.is_family_of_athlete(a uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.family_of_athlete(a, auth.uid()) $$;

create or replace function public.is_team_family(t uuid) returns boolean
language sql stable security definer set search_path = public as $$ select public.family_on_team(t, auth.uid()) $$;

create or replace function public.is_team_coach(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from teams where id = t and coach_id = auth.uid())
$$;

alter table public.team_players enable row level security;
drop policy if exists "roster: team and coach read" on public.team_players;
drop policy if exists "roster: coach removes, family leaves" on public.team_players;
create policy "roster: team and coach read" on public.team_players for select
  using (public.is_team_coach(team_id) or public.is_team_family(team_id));
-- Joining only happens through join_team() below.
create policy "roster: coach removes, family leaves" on public.team_players for delete
  using (public.is_team_coach(team_id) or public.is_family_of_athlete(athlete_id));
revoke all on public.team_players from anon;
grant select, delete on public.team_players to authenticated;
grant all on public.team_players to service_role;

-- ---------- invite links ----------
-- Kept apart from teams (which everyone can read) so only the coach can see the code.
create table if not exists public.team_invites (
  team_id uuid primary key references public.teams(id) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);
alter table public.team_invites enable row level security;
drop policy if exists "invites: coach reads" on public.team_invites;
create policy "invites: coach reads" on public.team_invites for select using (public.is_team_coach(team_id));
revoke all on public.team_invites from anon;
grant select on public.team_invites to authenticated;
grant all on public.team_invites to service_role;

-- 8 characters without look-alikes (no 0/O, 1/I/L): about a trillion possible codes.
create or replace function public.new_invite_code() returns text
language sql volatile set search_path = public as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, 8)
$$;

-- The coach's invite code for a team (made on first use).
create or replace function public.team_invite_code(t uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not public.is_team_coach(t) then raise exception 'Only the team''s coach can see its invite link.'; end if;
  select code into c from team_invites where team_id = t;
  if c is null then
    loop
      begin
        insert into team_invites (team_id, code) values (t, public.new_invite_code()) returning code into c;
        exit;
      exception when unique_violation then
        select code into c from team_invites where team_id = t;  -- made at the same moment
        exit when c is not null;
      end;
    end loop;
  end if;
  return c;
end $$;

-- New code; the old link stops working. Families already on the team stay.
create or replace function public.reset_team_invite(t uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not public.is_team_coach(t) then raise exception 'Only the team''s coach can reset its invite link.'; end if;
  loop
    begin
      insert into team_invites (team_id, code) values (t, public.new_invite_code())
      on conflict (team_id) do update set code = excluded.code, created_at = now()
      returning code into c;
      exit;
    exception when unique_violation then null;  -- code clash with another team: try again
    end;
  end loop;
  return c;
end $$;

-- What the join page shows before anyone signs in. Nothing about the players.
create or replace function public.team_by_invite(p_code text)
returns table (id uuid, club_name text, team_name text, birth_year int, gender text, level text, town text, league text, coach_name text, player_count bigint)
language sql stable security definer set search_path = public as $$
  select t.id, t.club_name, t.team_name, t.birth_year, t.gender, t.level, t.town, t.league,
         p.display_name, (select count(*) from team_players tp where tp.team_id = t.id)
  from team_invites i
  join teams t on t.id = i.team_id
  join profiles p on p.id = t.coach_id
  where i.code = upper(btrim(p_code)) and not p.banned
$$;

-- Adds the family's player card(s) to the team behind an invite code. Returns the team.
create or replace function public.join_team(p_code text, p_athletes uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me profiles%rowtype;
  t teams%rowtype;
  a uuid;
  added int := 0;
  names text;
  key text;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Sign in first.'; end if;
  if me.banned or me.terms_accepted_at is null then raise exception 'Your account can''t join teams right now.'; end if;
  if me.role = 'coach' then raise exception 'Coach accounts can''t join a team as a player. Families use this link.'; end if;
  select tm.* into t from team_invites i join teams tm on tm.id = i.team_id where i.code = upper(btrim(p_code));
  if t.id is null then raise exception 'This invite link doesn''t work anymore. Ask the coach for a new one.'; end if;
  if public.blocked_between(me.id, t.coach_id) or coalesce((select banned from profiles where id = t.coach_id), false) then
    raise exception 'You can''t join this team.';
  end if;
  if coalesce(array_length(p_athletes, 1), 0) = 0 then raise exception 'Pick a player to add.'; end if;
  if (select count(*) from team_players where team_id = t.id) + array_length(p_athletes, 1) > 60 then
    raise exception 'This team is full. Ask the coach.';
  end if;
  foreach a in array p_athletes loop
    if not public.family_of_athlete(a, me.id) then raise exception 'You can only add your own player.'; end if;
    insert into team_players (team_id, athlete_id, added_by) values (t.id, a, me.id) on conflict do nothing;
    if found then
      added := added + 1;
      names := coalesce(names || ', ', '') || (select first_name || ' ' || last_initial || '.' from athletes where id = a);
    end if;
  end loop;
  if added > 0 then
    perform public.notify(t.coach_id, me.id, 'team_join', null, p_athletes[1], t.id,
      names || ' joined ' || t.team_name, 'New player on ' || t.team_name);
  end if;
  -- A message request already waiting between this family and the coach goes straight to their chats.
  key := least(me.id::text, t.coach_id::text) || ':' || greatest(me.id::text, t.coach_id::text);
  update conversation_members cm set status = 'accepted'
  from conversations c
  where c.id = cm.conversation_id and c.pair_key = key and cm.status = 'request';
  return t.id;
end $$;

-- The roster, for the coach and families on the team. Only the coach gets the parent to message.
create or replace function public.team_roster(t uuid)
returns table (athlete_id uuid, first_name text, last_initial text, birth_year int, positions text[], joined_at timestamptz, mine boolean, contact_id uuid)
language sql stable security definer set search_path = public as $$
  select ath.id, ath.first_name, ath.last_initial, ath.birth_year, ath.positions, tp.joined_at,
         public.is_family_of_athlete(ath.id),
         case when public.is_team_coach(t) then
           case when owner.role = 'parent' then ath.owner_id else public.guardian_of(ath.owner_id) end
         end
  from team_players tp
  join athletes ath on ath.id = tp.athlete_id
  join profiles owner on owner.id = ath.owner_id
  where tp.team_id = t and (public.is_team_coach(t) or public.is_team_family(t))
  order by ath.first_name, ath.last_initial
$$;

-- Players whose clips show in your Following feed: who you follow, plus your teammates
-- (and, for a coach, the players on your teams). Never your own cards.
create or replace function public.following_athletes() returns setof uuid
language sql stable security definer set search_path = public as $$
  select athlete_id from follows where follower_id = auth.uid()
  union
  select tp2.athlete_id
  from team_players tp2
  where tp2.team_id in (
      select tp.team_id from team_players tp where public.is_family_of_athlete(tp.athlete_id)
      union
      select id from teams where coach_id = auth.uid()
    )
    and not public.is_family_of_athlete(tp2.athlete_id)
$$;

-- Private clips: also visible to the coach of a team the player is on.
create or replace function public.is_interested_coach(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from interests i
    join openings o on o.id = i.opening_id
    join teams t on t.id = o.team_id
    where i.athlete_id = a and t.coach_id = auth.uid()
  ) or exists (
    select 1 from team_players tp join teams t on t.id = tp.team_id
    where tp.athlete_id = a and t.coach_id = auth.uid()
  )
$$;

-- ---------- announcements ----------
create table if not exists public.team_posts (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists team_posts_recent_idx on public.team_posts (team_id, created_at desc);
alter table public.team_posts enable row level security;
drop policy if exists "team posts: team and coach read" on public.team_posts;
drop policy if exists "team posts: coach writes" on public.team_posts;
drop policy if exists "team posts: coach deletes" on public.team_posts;
create policy "team posts: team and coach read" on public.team_posts for select
  using (public.is_team_coach(team_id) or public.is_team_family(team_id));
create policy "team posts: coach writes" on public.team_posts for insert
  with check (author_id = auth.uid() and public.is_team_coach(team_id) and public.is_active());
create policy "team posts: coach deletes" on public.team_posts for delete using (public.is_team_coach(team_id));
revoke all on public.team_posts from anon;
grant select, insert, delete on public.team_posts to authenticated;
grant all on public.team_posts to service_role;

drop trigger if exists filter_team_posts on public.team_posts;
create trigger filter_team_posts before insert or update on public.team_posts
  for each row execute function public.reject_blocked_terms('body');

-- Every family on the team hears about it (card owners and linked parents, once each).
create or replace function public.inbox_team_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record;
  tname text := (select team_name from teams where id = new.team_id);
begin
  for r in
    select distinct u from (
      select ath.owner_id as u from team_players tp join athletes ath on ath.id = tp.athlete_id where tp.team_id = new.team_id
      union
      select public.guardian_of(ath.owner_id) from team_players tp join athletes ath on ath.id = tp.athlete_id where tp.team_id = new.team_id
    ) x where u is not null
  loop
    perform public.notify(r.u, new.author_id, 'team_post', null, null, new.team_id, new.body, tname || ': new update');
  end loop;
  return new;
end $$;
drop trigger if exists inbox_team_post on public.team_posts;
create trigger inbox_team_post after insert on public.team_posts for each row execute function public.inbox_team_post();

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like', 'comment', 'follow', 'interest', 'invited', 'declined', 'endorsement', 'rsvp', 'challenge', 'club_post', 'guardian', 'view', 'team_join', 'team_post'));

-- ---------- messaging ----------
-- Same as 0012, except a coach and the families on that coach's team skip Requests, an unverified
-- coach can still message their own team, and those chats don't count toward the daily limit.
create or replace function public.start_conversation(other uuid, body text, p_athlete uuid DEFAULT NULL::uuid, p_team uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me uuid := auth.uid();
  my_role text;
  my_verified boolean;
  their_role text;
  why text;
  key text;
  conv uuid;
  connected boolean;
  teammates boolean;
  started_today int;
  player uuid;
  guardian uuid;
begin
  why := public.message_block_reason(other);
  if why is not null then raise exception '%', why; end if;
  key := least(me::text, other::text) || ':' || greatest(me::text, other::text);
  select id into conv from conversations where pair_key = key;
  if conv is null then
    select role, coach_verified or college_verified into my_role, my_verified from profiles where id = me;
    select role into their_role from profiles where id = other;
    teammates := public.on_team_together(me, other);
    if my_role = 'coach' and not my_verified and not teammates then
      raise exception 'Only verified coaches can start a chat. Families can still message you.';
    end if;
    select count(*) into started_today from conversations where created_by = me and created_at > now() - interval '1 day';
    -- Messaging your own team's families doesn't count toward the daily limit.
    if not teammates and started_today >= (case when my_role = 'coach' then 20 else 10 end) then
      raise exception 'You''ve started a lot of new chats today. Try again tomorrow.';
    end if;

    if my_role = 'player' or their_role = 'player' then
      -- Recruiting chat: coach, player and the player's parent.
      player := case when my_role = 'player' then me else other end;
      guardian := public.guardian_of(player);
      insert into conversations (pair_key, created_by, kind, player_id) values (key, me, 'recruiting', player) returning id into conv;
      insert into conversation_members (conversation_id, user_id, status, last_read_at) values
        (conv, me, 'accepted', now()),
        (conv, other, 'request', 'epoch'),
        -- a teen's own message goes straight into the parent's chats; a coach's is a request for the parent too
        (conv, guardian, case when me = player then 'accepted' else 'request' end, 'epoch');
    else
      -- The family already showed interest in this coach's team (either direction): skip Requests.
      select exists (
        select 1 from interests i
        join athletes a on a.id = i.athlete_id
        join openings op on op.id = i.opening_id
        join teams t on t.id = op.team_id
        where (a.owner_id = me and t.coach_id = other) or (a.owner_id = other and t.coach_id = me)
      ) or teammates into connected;
      insert into conversations (pair_key, created_by) values (key, me) returning id into conv;
      insert into conversation_members (conversation_id, user_id, status, last_read_at) values
        (conv, me, 'accepted', now()),
        (conv, other, case when connected then 'accepted' else 'request' end, 'epoch');  -- so the first message shows as unread
    end if;
  end if;
  perform public.send_message(conv, body, p_athlete, p_team);
  return conv;
end $function$;

-- ---------- the new name in the clean-language message ----------
create or replace function public.reject_blocked_terms()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  col text;
  row_json jsonb := to_jsonb(new);
begin
  foreach col in array tg_argv loop
    if public.contains_blocked_term(row_json ->> col) then
      raise exception 'That text isn''t allowed on Wazza. Please keep it clean and don''t share contact info.'
        using errcode = 'P0001';
    end if;
  end loop;
  return new;
end $function$;

-- ---------- permissions ----------
-- Earlier drafts of this migration had two-argument versions of these; make sure none linger.
drop function if exists public.is_family_of_athlete(uuid, uuid);
drop function if exists public.is_team_family(uuid, uuid);
revoke execute on function public.family_of_athlete(uuid, uuid), public.family_on_team(uuid, uuid),
  public.on_team_together(uuid, uuid), public.new_invite_code() from public, anon, authenticated;
revoke execute on function public.team_invite_code(uuid), public.reset_team_invite(uuid), public.join_team(text, uuid[]),
  public.team_roster(uuid), public.following_athletes(), public.is_family_of_athlete(uuid), public.is_team_family(uuid),
  public.is_team_coach(uuid) from public, anon;
grant execute on function public.team_invite_code(uuid), public.reset_team_invite(uuid), public.join_team(text, uuid[]),
  public.team_roster(uuid), public.following_athletes(), public.is_family_of_athlete(uuid), public.is_team_family(uuid),
  public.is_team_coach(uuid) to authenticated;
-- The join page works before signing in, so families see which team they're joining.
grant execute on function public.team_by_invite(text) to anon, authenticated;
