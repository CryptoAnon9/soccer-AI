-- Pitchside: youth soccer clips + team finder
-- Safety model:
--   * Kids under 13 never have their own login. A parent account owns their athlete profile (COPPA).
--   * Players 13+ may have their own account.
--   * Athletes are shown publicly by first name + last initial only. No exact address, no school, no DOB.
--   * Clips are public by default; owner can set a clip to private. Private clips are visible only to
--     the owner and to coaches of teams the athlete has expressed interest in.
--   * Any signed-in user can report a clip. A clip with 3+ open reports is auto-hidden pending review.
--   * There is no direct messaging. Coaches respond to "interest" requests, which go to the account owner
--     (the parent for under-13s).

create extension if not exists "pgcrypto";

-- ---------- profiles (one per auth user) ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('parent', 'player', 'coach')),
  display_name text not null,
  town text,
  is_admin boolean not null default false,
  coach_verified boolean not null default false, -- set by admin after club / SafeSport check
  created_at timestamptz not null default now()
);

-- ---------- athletes (the player card; owned by a parent or a 13+ player) ----------
create table public.athletes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  first_name text not null,
  last_initial text not null check (char_length(last_initial) = 1),
  birth_year int not null check (birth_year between 2005 and 2025),
  gender text not null check (gender in ('boys', 'girls', 'coed')),
  positions text[] not null default '{}',
  level text not null default 'rec' check (level in ('rec', 'intramural', 'travel', 'premier', 'academy')),
  town text,
  bio text check (char_length(bio) <= 500),
  looking_for_team boolean not null default false,
  comments_enabled boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.athletes (owner_id);
create index on public.athletes (birth_year, gender, looking_for_team);

-- ---------- teams + openings ----------
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.profiles(id) on delete cascade,
  club_name text not null,
  team_name text not null,
  birth_year int not null,
  gender text not null check (gender in ('boys', 'girls', 'coed')),
  level text not null check (level in ('rec', 'intramural', 'travel', 'premier', 'academy')),
  league text,
  town text not null,
  practice_schedule text,
  annual_cost text,
  description text check (char_length(description) <= 2000),
  created_at timestamptz not null default now()
);
create index on public.teams (birth_year, gender, level);

create table public.openings (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  kind text not null default 'roster' check (kind in ('roster', 'tryout', 'guest')),
  positions text[] not null default '{}',
  details text check (char_length(details) <= 2000),
  event_date date,
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.openings (team_id, is_open);

-- athlete (via owner) tells a team "we're interested"
create table public.interests (
  id uuid primary key default gen_random_uuid(),
  opening_id uuid not null references public.openings(id) on delete cascade,
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  note text check (char_length(note) <= 1000),
  coach_reply text check (char_length(coach_reply) <= 1000),
  status text not null default 'sent' check (status in ('sent', 'invited', 'declined')),
  created_at timestamptz not null default now(),
  unique (opening_id, athlete_id)
);

-- ---------- clips / social ----------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  caption text check (char_length(caption) <= 500),
  video_path text not null, -- path inside the private "clips" storage bucket
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  hidden boolean not null default false, -- set by report threshold or admin
  created_at timestamptz not null default now()
);
create index on public.posts (created_at desc);
create index on public.posts (athlete_id);

create table public.likes (
  post_id uuid references public.posts(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);

create table public.follows (
  follower_id uuid references public.profiles(id) on delete cascade,
  athlete_id uuid references public.athletes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, athlete_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.posts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) <= 500),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  check (post_id is not null or comment_id is not null)
);

-- ---------- helper functions ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false)
$$;

create or replace function public.owns_athlete(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from athletes where id = a and owner_id = auth.uid())
$$;

-- coach of a team this athlete expressed interest in
create or replace function public.is_interested_coach(a uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from interests i
    join openings o on o.id = i.opening_id
    join teams t on t.id = o.team_id
    where i.athlete_id = a and t.coach_id = auth.uid()
  )
$$;

create or replace function public.can_view_post(p public.posts) returns boolean
language sql stable security definer set search_path = public as $$
  select
    public.owns_athlete(p.athlete_id)
    or public.is_admin()
    or (not p.hidden and (p.visibility = 'public' or public.is_interested_coach(p.athlete_id)))
$$;

-- auto-hide after 3 unresolved reports
create or replace function public.auto_hide_reported() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.post_id is not null and
     (select count(*) from reports where post_id = new.post_id and not resolved) >= 3 then
    update posts set hidden = true where id = new.post_id;
  end if;
  if new.comment_id is not null and
     (select count(*) from reports where comment_id = new.comment_id and not resolved) >= 3 then
    delete from comments where id = new.comment_id;
  end if;
  return new;
end $$;
create trigger reports_auto_hide after insert on public.reports
  for each row execute function public.auto_hide_reported();

-- only admins (or the report trigger, which runs as definer) can change a post's hidden flag
create or replace function public.guard_hidden() returns trigger
language plpgsql as $$
begin
  if new.hidden is distinct from old.hidden
     and auth.uid() is not null and not public.is_admin()
     and current_user <> 'postgres' then
    raise exception 'Only moderators can hide or unhide clips';
  end if;
  return new;
end $$;
create trigger posts_guard_hidden before update on public.posts
  for each row execute function public.guard_hidden();

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.athletes enable row level security;
alter table public.teams enable row level security;
alter table public.openings enable row level security;
alter table public.interests enable row level security;
alter table public.posts enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.follows enable row level security;
alter table public.reports enable row level security;

-- profiles: names are public; you can only create/edit your own, and can't self-verify or self-admin
create policy "profiles readable" on public.profiles for select using (true);
create policy "profiles insert self" on public.profiles for insert
  with check (id = auth.uid() and is_admin = false and coach_verified = false);
create policy "profiles update self" on public.profiles for update
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and is_admin = (select p.is_admin from profiles p where p.id = auth.uid())
    and coach_verified = (select p.coach_verified from profiles p where p.id = auth.uid())
  );

-- athletes: public card; only owner (parent or 13+ player) can write
create policy "athletes readable" on public.athletes for select using (true);
create policy "athletes owner insert" on public.athletes for insert with check (
  owner_id = auth.uid()
  and exists (select 1 from profiles where id = auth.uid() and role in ('parent', 'player'))
);
create policy "athletes owner update" on public.athletes for update using (owner_id = auth.uid());
create policy "athletes owner delete" on public.athletes for delete using (owner_id = auth.uid());

-- teams/openings: public; only coaches write their own
create policy "teams readable" on public.teams for select using (true);
create policy "teams coach insert" on public.teams for insert with check (
  coach_id = auth.uid() and exists (select 1 from profiles where id = auth.uid() and role = 'coach')
);
create policy "teams coach update" on public.teams for update using (coach_id = auth.uid());
create policy "teams coach delete" on public.teams for delete using (coach_id = auth.uid());

create policy "openings readable" on public.openings for select using (true);
create policy "openings coach write" on public.openings for all
  using (exists (select 1 from teams t where t.id = team_id and t.coach_id = auth.uid()))
  with check (exists (select 1 from teams t where t.id = team_id and t.coach_id = auth.uid()));

-- interests: visible to the sender and the team's coach only
create policy "interests visible to parties" on public.interests for select using (
  sender_id = auth.uid()
  or exists (select 1 from openings o join teams t on t.id = o.team_id
             where o.id = opening_id and t.coach_id = auth.uid())
);
create policy "interests owner insert" on public.interests for insert with check (
  sender_id = auth.uid() and public.owns_athlete(athlete_id)
);
create policy "interests coach reply" on public.interests for update using (
  exists (select 1 from openings o join teams t on t.id = o.team_id
          where o.id = opening_id and t.coach_id = auth.uid())
);
create policy "interests sender delete" on public.interests for delete using (sender_id = auth.uid());

-- posts
create policy "posts visible" on public.posts for select using (public.can_view_post(posts));
create policy "posts owner insert" on public.posts for insert with check (
  author_id = auth.uid() and public.owns_athlete(athlete_id) and hidden = false
);
create policy "posts owner update" on public.posts for update
  using (public.owns_athlete(athlete_id) or public.is_admin());
create policy "posts owner delete" on public.posts for delete
  using (public.owns_athlete(athlete_id) or public.is_admin());

-- likes
create policy "likes readable" on public.likes for select using (true);
create policy "likes self" on public.likes for insert with check (
  user_id = auth.uid() and exists (select 1 from posts p where p.id = post_id and public.can_view_post(p))
);
create policy "likes unlike" on public.likes for delete using (user_id = auth.uid());

-- comments: only on visible posts whose athlete allows comments; author or athlete owner can delete
create policy "comments readable" on public.comments for select using (
  exists (select 1 from posts p where p.id = post_id and public.can_view_post(p))
);
create policy "comments insert" on public.comments for insert with check (
  user_id = auth.uid()
  and exists (
    select 1 from posts p join athletes a on a.id = p.athlete_id
    where p.id = post_id and a.comments_enabled and public.can_view_post(p)
  )
);
create policy "comments delete" on public.comments for delete using (
  user_id = auth.uid()
  or public.is_admin()
  or exists (select 1 from posts p where p.id = post_id and public.owns_athlete(p.athlete_id))
);

-- follows
create policy "follows readable" on public.follows for select using (true);
create policy "follows self" on public.follows for insert with check (follower_id = auth.uid());
create policy "follows unfollow" on public.follows for delete using (follower_id = auth.uid());

-- reports: anyone signed in can file; only admins read/resolve
create policy "reports insert" on public.reports for insert with check (reporter_id = auth.uid());
create policy "reports admin read" on public.reports for select using (public.is_admin());
create policy "reports admin update" on public.reports for update using (public.is_admin());

-- ---------- storage: private bucket, files stored under <uid>/... ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clips', 'clips', false, 104857600, array['video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do nothing;

create policy "clips upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'clips' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "clips delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'clips' and (storage.foldername(name))[1] = auth.uid()::text);
-- Reads go through server-generated signed URLs, issued only after the posts RLS check passes.
