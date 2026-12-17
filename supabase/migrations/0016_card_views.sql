-- 0016: "A coach viewed your player card" (like LinkedIn's "who viewed your profile").
--
--   * Only VERIFIED coaches (club or college) are counted. Unverified accounts are never recorded.
--   * The family hears about it at most once per coach per card per week (activity + push).
--   * Whoever runs the card (the parent, or a teen for their own card) can see which coaches
--     looked in the last 30 days. Nobody else can read views.
--   * A coach never records views of their own cards; blocked pairs are skipped.
--
-- Run after 0012 (uses college_verified). Safe to run more than once.

create table if not exists public.card_views (
  athlete_id uuid not null references public.athletes(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  first_viewed timestamptz not null default now(),
  last_viewed timestamptz not null default now(),
  notified_at timestamptz,
  views int not null default 1,
  primary key (athlete_id, viewer_id)
);
create index if not exists card_views_recent_idx on public.card_views (athlete_id, last_viewed desc);
alter table public.card_views enable row level security;  -- no policies: read/write only through the functions below
revoke all on public.card_views from anon, authenticated;
grant all on public.card_views to service_role;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like', 'comment', 'follow', 'interest', 'invited', 'declined', 'endorsement', 'rsvp', 'challenge', 'club_post', 'guardian', 'view'));

-- Called when a card is opened. Does nothing unless the viewer is a verified coach.
create or replace function public.record_card_view(athlete uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  me profiles%rowtype;
  owner uuid;
  first_name text;
  was timestamptz;
  label text;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null or me.role <> 'coach' or me.banned or not (me.coach_verified or me.college_verified) then return; end if;
  select a.owner_id, a.first_name into owner, first_name from athletes a where a.id = athlete;
  if owner is null or owner = me.id then return; end if;
  if exists (select 1 from blocks where (blocker_id = owner and blocked_id = me.id) or (blocker_id = me.id and blocked_id = owner)) then return; end if;

  insert into card_views (athlete_id, viewer_id) values (athlete, me.id)
  on conflict (athlete_id, viewer_id) do update set last_viewed = now(), views = card_views.views + 1
  returning notified_at into was;

  -- Tell the family at most once a week per coach.
  if was is null or was < now() - interval '7 days' then
    update card_views set notified_at = now() where athlete_id = record_card_view.athlete and viewer_id = me.id;
    label := case when me.college_verified and me.college_school is not null then ' (' || me.college_school || ')' else '' end;
    perform public.notify(owner, me.id, 'view', null, athlete, null,
      label || ' viewed ' || coalesce(first_name, 'your') || '''s player card', 'A coach viewed ' || coalesce(first_name, 'your') || '''s card');
  end if;
end $$;

-- For whoever runs the card: verified coaches who viewed it in the last 30 days.
create or replace function public.card_viewers(athlete uuid)
returns table (viewer_id uuid, display_name text, school text, division text, last_viewed timestamptz, views int)
language sql stable security definer set search_path = public as $$
  select v.viewer_id, p.display_name, case when p.college_verified then p.college_school end,
         case when p.college_verified then p.college_division end, v.last_viewed, v.views
  from card_views v
  join profiles p on p.id = v.viewer_id
  join athletes a on a.id = v.athlete_id
  where v.athlete_id = athlete and a.owner_id = auth.uid()
    and v.last_viewed > now() - interval '30 days' and not p.banned
    and public.can_see_user(v.viewer_id)
  order by v.last_viewed desc
  limit 50
$$;

grant execute on function public.record_card_view(uuid), public.card_viewers(uuid) to authenticated;
revoke execute on function public.record_card_view(uuid), public.card_viewers(uuid) from anon, public;
