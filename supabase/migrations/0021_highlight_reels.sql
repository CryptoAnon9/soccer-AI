-- 0021: highlight reels. A family picks 2-8 of their player's clips; the site stitches them (with
-- each clip's trim) after a title card into one video, saved as "<owner>/reels/<id>.mp4".
--
--   * Only the player's family (card owner or linked parent) can make, see while it's being made,
--     or delete a reel.
--   * A reel is public (shareable link) only if every clip in it is public; otherwise only the
--     family can watch it.
--   * Made by the site's video converter; the family gets a notification when it's ready.
--
-- Run after 0019 (uses is_family_of_athlete). Safe to run more than once.

create table if not exists public.reels (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  post_ids uuid[] not null check (array_length(post_ids, 1) between 2 and 8),
  subtitle text check (char_length(subtitle) <= 80),
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  status text not null default 'making' check (status in ('making', 'ready', 'failed')),
  error text,
  video_path text,
  seconds numeric,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists reels_athlete_idx on public.reels (athlete_id, created_at desc);
create index if not exists reels_owner_recent_idx on public.reels (owner_id, created_at desc);

alter table public.reels enable row level security;
drop policy if exists "reels: family or public" on public.reels;
drop policy if exists "reels: family makes" on public.reels;
drop policy if exists "reels: family deletes" on public.reels;
create policy "reels: family or public" on public.reels for select
  using (public.is_family_of_athlete(athlete_id) or (visibility = 'public' and status = 'ready'));
-- Only a new, not-yet-made reel; the converter (service role) fills in the rest.
create policy "reels: family makes" on public.reels for insert
  with check (owner_id = auth.uid() and public.is_family_of_athlete(athlete_id) and public.is_active()
              and status = 'making' and video_path is null and error is null
              -- every clip must be this player's and one you can see
              and not exists (
                select 1 from unnest(post_ids) pid
                where not exists (select 1 from public.posts p where p.id = pid and p.athlete_id = reels.athlete_id)
              )
              -- public only if every clip in it is public
              and (visibility = 'private' or not exists (
                select 1 from unnest(post_ids) pid join public.posts p on p.id = pid where p.visibility <> 'public'))
              -- at most 10 reels a day per account
              and (select count(*) from public.reels r where r.owner_id = auth.uid() and r.created_at > now() - interval '1 day') < 10);
create policy "reels: family deletes" on public.reels for delete using (public.is_family_of_athlete(athlete_id));
-- The public share page reads reels on the server, so signed-out visitors never query this table.
revoke all on public.reels from anon;
grant select, insert, delete on public.reels to authenticated;
grant all on public.reels to service_role;

-- A clip made private (or hidden by moderators) later makes every reel it's in private too.
create or replace function public.reels_follow_clip_privacy() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.visibility = 'private' and old.visibility <> 'private') or (new.hidden and not old.hidden) then
    update reels set visibility = 'private' where new.id = any(post_ids) and visibility = 'public';
  end if;
  return new;
end $$;
drop trigger if exists reels_follow_clip_privacy on public.posts;
create trigger reels_follow_clip_privacy after update of visibility, hidden on public.posts
  for each row execute function public.reels_follow_clip_privacy();

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like', 'comment', 'follow', 'interest', 'invited', 'declined', 'endorsement', 'rsvp', 'challenge', 'club_post', 'guardian', 'view', 'team_join', 'team_post', 'new_clip', 'reel_ready'));
