-- Player résumé, coach shortlist + endorsements, club pages, tryout RSVPs + reminders,
-- weekly challenges, profile editing support. Safe to run more than once.

-- ============ 6. Player résumé ============
create table if not exists public.athlete_history (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  season text not null check (char_length(season) between 2 and 20),
  team_name text not null check (char_length(team_name) between 1 and 80),
  club text check (char_length(club) <= 80),
  level text check (level in ('rec', 'intramural', 'travel', 'premier', 'academy')),
  honors text check (char_length(honors) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists athlete_history_athlete_idx on public.athlete_history (athlete_id);
alter table public.athlete_history enable row level security;
drop policy if exists "history readable" on public.athlete_history;
drop policy if exists "history owner write" on public.athlete_history;
create policy "history readable" on public.athlete_history for select using (exists (select 1 from athletes a where a.id = athlete_id));
create policy "history owner write" on public.athlete_history for all
  using (public.owns_athlete(athlete_id)) with check (public.owns_athlete(athlete_id) and public.is_active());
drop trigger if exists filter_history on public.athlete_history;
create trigger filter_history before insert or update on public.athlete_history
  for each row execute function public.reject_blocked_terms('season', 'team_name', 'club', 'honors');

alter table public.athletes add column if not exists featured_post_id uuid references public.posts(id) on delete set null;
create or replace function public.check_featured_post() returns trigger language plpgsql as $$
begin
  if new.featured_post_id is not null and not exists (select 1 from posts where id = new.featured_post_id and athlete_id = new.id) then
    raise exception 'You can only pin one of this player''s own clips.';
  end if;
  return new;
end $$;
drop trigger if exists athletes_featured_check on public.athletes;
create trigger athletes_featured_check before insert or update of featured_post_id on public.athletes
  for each row execute function public.check_featured_post();

-- ============ 7. Coach shortlist (private to the coach) ============
create table if not exists public.shortlists (
  coach_id uuid references public.profiles(id) on delete cascade,
  athlete_id uuid references public.athletes(id) on delete cascade,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  primary key (coach_id, athlete_id)
);
alter table public.shortlists enable row level security;
drop policy if exists "shortlist own" on public.shortlists;
create policy "shortlist own" on public.shortlists for all
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid() and exists (select 1 from profiles where id = auth.uid() and role = 'coach') and public.is_active());

-- ============ 8. Endorsements (verified coaches only) ============
create table if not exists public.endorsements (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  coach_id uuid not null references public.profiles(id) on delete cascade,
  skill text not null check (skill in ('first_touch', 'vision', 'work_rate', 'leadership', 'finishing', 'defending', 'speed', 'dribbling', 'passing', 'shot_stopping', 'coachable', 'teammate')),
  created_at timestamptz not null default now(),
  unique (athlete_id, coach_id, skill)
);
alter table public.endorsements enable row level security;
drop policy if exists "endorsements readable" on public.endorsements;
drop policy if exists "endorsements verified coach insert" on public.endorsements;
drop policy if exists "endorsements remove" on public.endorsements;
create policy "endorsements readable" on public.endorsements for select using (exists (select 1 from athletes a where a.id = athlete_id) and public.can_see_user(coach_id));
create policy "endorsements verified coach insert" on public.endorsements for insert with check (
  coach_id = auth.uid() and public.is_active()
  and exists (select 1 from profiles where id = auth.uid() and role = 'coach' and coach_verified)
  and public.can_see_user(public.athlete_owner(athlete_id))
);
create policy "endorsements remove" on public.endorsements for delete using (coach_id = auth.uid() or public.owns_athlete(athlete_id) or public.is_admin());

create or replace function public.inbox_endorsement() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify(public.athlete_owner(new.athlete_id), new.coach_id, 'endorsement', null, new.athlete_id, null,
    replace(initcap(replace(new.skill, '_', ' ')), 'Work Rate', 'Work rate'),
    public.display_name_of(new.coach_id) || ' endorsed your player');
  return new;
end $$;
drop trigger if exists endorsements_inbox on public.endorsements;
create trigger endorsements_inbox after insert on public.endorsements for each row execute function public.inbox_endorsement();

-- ============ 9. Club pages ============
create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  town text check (char_length(town) <= 80),
  website text check (char_length(website) <= 200),
  description text check (char_length(description) <= 2000),
  logo_url text check (char_length(logo_url) <= 500),
  created_at timestamptz not null default now()
);
alter table public.clubs enable row level security;
drop policy if exists "clubs readable" on public.clubs;
drop policy if exists "clubs coach create" on public.clubs;
drop policy if exists "clubs owner update" on public.clubs;
drop policy if exists "clubs owner delete" on public.clubs;
create policy "clubs readable" on public.clubs for select using (public.can_see_user(owner_id));
create policy "clubs coach create" on public.clubs for insert with check (
  owner_id = auth.uid() and public.is_active() and exists (select 1 from profiles where id = auth.uid() and role = 'coach'));
create policy "clubs owner update" on public.clubs for update using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());
create policy "clubs owner delete" on public.clubs for delete using (owner_id = auth.uid() or public.is_admin());
drop trigger if exists filter_clubs on public.clubs;
create trigger filter_clubs before insert or update on public.clubs
  for each row execute function public.reject_blocked_terms('name', 'town', 'description');

-- coaches join a club; the club owner approves
create table if not exists public.club_members (
  club_id uuid references public.clubs(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  primary key (club_id, user_id)
);
alter table public.club_members enable row level security;
drop policy if exists "members readable" on public.club_members;
drop policy if exists "members request" on public.club_members;
drop policy if exists "members owner approve" on public.club_members;
drop policy if exists "members leave or remove" on public.club_members;
create policy "members readable" on public.club_members for select using (
  status = 'active' or user_id = auth.uid() or exists (select 1 from clubs c where c.id = club_id and c.owner_id = auth.uid()));
create policy "members request" on public.club_members for insert with check (
  user_id = auth.uid() and status = 'pending' and public.is_active() and exists (select 1 from profiles where id = auth.uid() and role = 'coach'));
create policy "members owner approve" on public.club_members for update
  using (exists (select 1 from clubs c where c.id = club_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from clubs c where c.id = club_id and c.owner_id = auth.uid()));
create policy "members leave or remove" on public.club_members for delete using (
  user_id = auth.uid() or exists (select 1 from clubs c where c.id = club_id and c.owner_id = auth.uid()));

create or replace function public.is_club_coach(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from clubs where id = c and owner_id = auth.uid())
      or exists (select 1 from club_members where club_id = c and user_id = auth.uid() and status = 'active')
$$;

alter table public.teams add column if not exists club_id uuid references public.clubs(id) on delete set null;
create or replace function public.check_team_club() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.club_id is not null and (tg_op = 'INSERT' or new.club_id is distinct from old.club_id)
     and auth.uid() is not null and not public.is_club_coach(new.club_id) then
    raise exception 'Join the club (and get approved) before adding a team to it.';
  end if;
  return new;
end $$;
drop trigger if exists teams_club_check on public.teams;
create trigger teams_club_check before insert or update of club_id on public.teams
  for each row execute function public.check_team_club();

create table if not exists public.club_follows (
  user_id uuid references public.profiles(id) on delete cascade,
  club_id uuid references public.clubs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, club_id)
);
alter table public.club_follows enable row level security;
drop policy if exists "club follows readable" on public.club_follows;
drop policy if exists "club follows own" on public.club_follows;
create policy "club follows readable" on public.club_follows for select using (true);
create policy "club follows own" on public.club_follows for all using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_active());

create table if not exists public.club_posts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
alter table public.club_posts enable row level security;
drop policy if exists "club posts readable" on public.club_posts;
drop policy if exists "club posts coach write" on public.club_posts;
drop policy if exists "club posts coach delete" on public.club_posts;
create policy "club posts readable" on public.club_posts for select using (exists (select 1 from clubs c where c.id = club_id));
create policy "club posts coach write" on public.club_posts for insert with check (author_id = auth.uid() and public.is_active() and public.is_club_coach(club_id));
create policy "club posts coach delete" on public.club_posts for delete using (author_id = auth.uid() or exists (select 1 from clubs c where c.id = club_id and c.owner_id = auth.uid()) or public.is_admin());
drop trigger if exists filter_club_posts on public.club_posts;
create trigger filter_club_posts before insert or update on public.club_posts
  for each row execute function public.reject_blocked_terms('body');

create or replace function public.inbox_club_post() returns trigger language plpgsql security definer set search_path = public as $$
declare f uuid; club_name text := (select name from clubs where id = new.club_id);
begin
  for f in select user_id from club_follows where club_id = new.club_id loop
    perform public.notify(f, new.author_id, 'club_post', null, null, null, club_name || ': ' || new.body);
  end loop;
  return new;
end $$;
drop trigger if exists club_posts_inbox on public.club_posts;
create trigger club_posts_inbox after insert on public.club_posts for each row execute function public.inbox_club_post();

-- public bucket for club logos (written only by the server after an AI check)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- ============ 10. Tryout events + RSVP ============
alter table public.openings add column if not exists event_time text check (char_length(event_time) <= 20);
alter table public.openings add column if not exists location text check (char_length(location) <= 160);
drop trigger if exists filter_openings on public.openings;
create trigger filter_openings before insert or update on public.openings
  for each row execute function public.reject_blocked_terms('details', 'location');

create table if not exists public.rsvps (
  opening_id uuid references public.openings(id) on delete cascade,
  athlete_id uuid references public.athletes(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (opening_id, athlete_id)
);
alter table public.rsvps enable row level security;
drop policy if exists "rsvps parties read" on public.rsvps;
drop policy if exists "rsvps owner insert" on public.rsvps;
drop policy if exists "rsvps owner delete" on public.rsvps;
create policy "rsvps parties read" on public.rsvps for select using (
  sender_id = auth.uid()
  or exists (select 1 from openings o join teams t on t.id = o.team_id where o.id = opening_id and t.coach_id = auth.uid()));
create policy "rsvps owner insert" on public.rsvps for insert with check (
  sender_id = auth.uid() and public.owns_athlete(athlete_id) and public.is_active()
  and exists (select 1 from openings o where o.id = opening_id and o.is_open and o.kind = 'tryout'));
create policy "rsvps owner delete" on public.rsvps for delete using (sender_id = auth.uid());

create or replace function public.rsvp_count(o uuid) returns bigint
language sql stable security definer set search_path = public as $$ select count(*) from rsvps where opening_id = o $$;

create or replace function public.inbox_rsvp() returns trigger language plpgsql security definer set search_path = public as $$
declare t uuid; coach uuid;
begin
  select o.team_id, tm.coach_id into t, coach from openings o join teams tm on tm.id = o.team_id where o.id = new.opening_id;
  perform public.notify(coach, new.sender_id, 'rsvp', null, new.athlete_id, t);
  return new;
end $$;
drop trigger if exists rsvps_inbox on public.rsvps;
create trigger rsvps_inbox after insert on public.rsvps for each row execute function public.inbox_rsvp();

-- reminder the day before (run daily by pg_cron)
create or replace function public.send_tryout_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in
    select distinct rv.sender_id, o.team_id, t.club_name || ' ' || t.team_name as team, o.event_time, o.location
    from rsvps rv join openings o on o.id = rv.opening_id join teams t on t.id = o.team_id
    where o.event_date = ((now() at time zone 'America/New_York')::date + 1) and o.is_open
  loop
    insert into notifications (user_id, actor_id, type, team_id, body)
    values (r.sender_id, null, 'rsvp', r.team_id, 'Reminder: ' || r.team || ' tryout is tomorrow' || coalesce(' at ' || r.event_time, '') || coalesce(', ' || r.location, ''));
    perform public.send_push(r.sender_id, 'Tryout tomorrow', r.team || coalesce(' at ' || r.event_time, ''), jsonb_build_object('url', '/teams/' || r.team_id));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.send_tryout_reminders() from public, anon, authenticated;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule('tryout-reminders') where exists (select 1 from cron.job where jobname = 'tryout-reminders');
  perform cron.schedule('tryout-reminders', '0 22 * * *', 'select public.send_tryout_reminders()'); -- 5pm New York (winter)
exception when others then
  raise notice 'pg_cron not available; tryout reminders not scheduled';
end $$;

-- ============ 11. Weekly challenges ============
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 80),
  description text check (char_length(description) <= 500),
  starts_on date not null,
  ends_on date not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
alter table public.challenges enable row level security;
drop policy if exists "challenges readable" on public.challenges;
drop policy if exists "challenges admin write" on public.challenges;
create policy "challenges readable" on public.challenges for select using (true);
create policy "challenges admin write" on public.challenges for all using (public.is_admin()) with check (public.is_admin());

alter table public.posts add column if not exists challenge_id uuid references public.challenges(id) on delete set null;
create or replace function public.check_challenge_open() returns trigger language plpgsql as $$
begin
  if new.challenge_id is not null and (tg_op = 'INSERT' or new.challenge_id is distinct from old.challenge_id)
     and not exists (select 1 from challenges where id = new.challenge_id
                     and (now() at time zone 'America/New_York')::date between starts_on and ends_on) then
    raise exception 'That challenge is closed.';
  end if;
  return new;
end $$;
drop trigger if exists posts_challenge_check on public.posts;
create trigger posts_challenge_check before insert or update of challenge_id on public.posts
  for each row execute function public.check_challenge_open();

-- ============ grants for the new tables ============
grant select on public.athlete_history, public.endorsements, public.clubs, public.club_members, public.club_follows, public.club_posts, public.challenges to anon;
grant select, insert, update, delete on public.athlete_history, public.shortlists, public.endorsements, public.clubs, public.club_members, public.club_follows, public.club_posts, public.rsvps, public.challenges to authenticated;
grant all on public.athlete_history, public.shortlists, public.endorsements, public.clubs, public.club_members, public.club_follows, public.club_posts, public.rsvps, public.challenges to service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;
revoke all on function public.send_tryout_reminders() from public, anon, authenticated;

-- ============ lock down internal functions (only triggers/server may call these) ============
revoke execute on function public.send_push(uuid, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.notify(uuid, uuid, text, uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function public.send_tryout_reminders() from public, anon, authenticated;
