-- App Store Guideline 1.2 (user-generated content) requirements:
--   1. filter objectionable material from being posted  -> blocked_terms trigger + AI clip check (/api/moderate)
--   2. report offensive content, respond in a timely way -> reports (0001) + admin push alert + /admin queue
--   3. block abusive users                               -> blocks table, enforced in RLS
--   4. published contact info                            -> /support page + in-app link
-- Plus: terms acceptance (EULA), user bans, push notifications, account deletion (via /api/account/delete).

-- ---------- profiles: bans + terms ----------
alter table public.profiles add column banned boolean not null default false;
alter table public.profiles add column terms_accepted_at timestamptz;

drop policy "profiles insert self" on public.profiles;
create policy "profiles insert self" on public.profiles for insert with check (
  id = auth.uid() and is_admin = false and coach_verified = false and banned = false
  and terms_accepted_at is not null
);

drop policy "profiles update self" on public.profiles;
create policy "profiles update self" on public.profiles for update
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and is_admin = (select p.is_admin from profiles p where p.id = auth.uid())
    and coach_verified = (select p.coach_verified from profiles p where p.id = auth.uid())
    and banned = (select p.banned from profiles p where p.id = auth.uid())
  );
create policy "profiles admin update" on public.profiles for update using (public.is_admin()) with check (public.is_admin());

-- signed in, not banned, accepted terms
create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and not banned and terms_accepted_at is not null)
$$;

-- ---------- blocking ----------
create table public.blocks (
  blocker_id uuid references public.profiles(id) on delete cascade,
  blocked_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.blocks enable row level security;
create policy "blocks own read" on public.blocks for select using (blocker_id = auth.uid());
create policy "blocks own insert" on public.blocks for insert with check (blocker_id = auth.uid());
create policy "blocks own delete" on public.blocks for delete using (blocker_id = auth.uid());

-- true when the viewer may see content from this user: not blocked either way, not banned
create or replace function public.can_see_user(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select other = auth.uid() or public.is_admin() or (
    not exists (
      select 1 from blocks
      where (blocker_id = auth.uid() and blocked_id = other)
         or (blocker_id = other and blocked_id = auth.uid())
    )
    and not coalesce((select banned from profiles where id = other), false)
  )
$$;

create or replace function public.athlete_owner(a uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select owner_id from athletes where id = a
$$;

-- RESTRICTIVE policies are AND-ed with the existing ones.
create policy "hide blocked/banned athletes" on public.athletes as restrictive for select using (public.can_see_user(owner_id));
create policy "hide blocked/banned teams" on public.teams as restrictive for select using (public.can_see_user(coach_id));
create policy "hide blocked/banned posts" on public.posts as restrictive for select using (public.can_see_user(public.athlete_owner(athlete_id)));
create policy "hide blocked/banned comments" on public.comments as restrictive for select using (public.can_see_user(user_id));

-- active users only can create things; no interaction across a block
create policy "active: athletes" on public.athletes as restrictive for insert with check (public.is_active());
create policy "active: teams" on public.teams as restrictive for insert with check (public.is_active());
create policy "active: openings" on public.openings as restrictive for insert with check (public.is_active());
create policy "active: posts" on public.posts as restrictive for insert with check (public.is_active());
create policy "active: likes" on public.likes as restrictive for insert with check (public.is_active());
create policy "active: follows" on public.follows as restrictive for insert with check (public.is_active());
create policy "active+unblocked: comments" on public.comments as restrictive for insert with check (
  public.is_active()
  and public.can_see_user((select public.athlete_owner(p.athlete_id) from posts p where p.id = post_id))
);
create policy "active+unblocked: interests" on public.interests as restrictive for insert with check (
  public.is_active()
  and public.can_see_user((select t.coach_id from openings o join teams t on t.id = o.team_id where o.id = opening_id))
);

-- ---------- objectionable-text filter ----------
create table public.blocked_terms (term text primary key);
alter table public.blocked_terms enable row level security; -- no policies: only definer functions and admins (via SQL editor) see it
insert into public.blocked_terms (term) values
  ('fuck'), ('fucking'), ('fucker'), ('motherfucker'), ('shit'), ('bullshit'), ('bitch'), ('bitches'),
  ('cunt'), ('dick'), ('dickhead'), ('cock'), ('pussy'), ('asshole'), ('bastard'), ('slut'), ('whore'),
  ('porn'), ('nude'), ('nudes'), ('sex'), ('sexy'), ('horny'), ('kill yourself'), ('kys'),
  ('retard'), ('retarded'), ('fag'), ('faggot'), ('nigger'), ('nigga'), ('spic'), ('chink'), ('kike'),
  ('tranny'), ('snapchat'), ('snap me'), ('dm me'), ('text me'), ('kik'), ('telegram'), ('whatsapp')
on conflict do nothing;
-- note: the last few block attempts to move kids into private messaging off-platform.

create or replace function public.contains_blocked_term(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select t is not null and exists (
    select 1 from blocked_terms b
    where lower(t) ~ ('(^|[^a-z0-9])' || regexp_replace(b.term, '([.*+?^${}()|\[\]\\])', '\\\1', 'g') || '($|[^a-z0-9])')
  )
$$;

-- trigger args = column names to check
create or replace function public.reject_blocked_terms() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  col text;
  row_json jsonb := to_jsonb(new);
begin
  foreach col in array tg_argv loop
    if public.contains_blocked_term(row_json ->> col) then
      raise exception 'That text isn''t allowed on Pitchside. Please keep it clean and don''t share contact info.'
        using errcode = 'P0001';
    end if;
  end loop;
  return new;
end $$;

create trigger filter_posts before insert or update on public.posts for each row execute function public.reject_blocked_terms('caption');
create trigger filter_comments before insert or update on public.comments for each row execute function public.reject_blocked_terms('body');
create trigger filter_athletes before insert or update on public.athletes for each row execute function public.reject_blocked_terms('first_name', 'bio', 'town');
create trigger filter_profiles before insert or update on public.profiles for each row execute function public.reject_blocked_terms('display_name', 'town');
create trigger filter_teams before insert or update on public.teams for each row execute function public.reject_blocked_terms('club_name', 'team_name', 'description', 'practice_schedule');
create trigger filter_openings before insert or update on public.openings for each row execute function public.reject_blocked_terms('details');
create trigger filter_interests before insert or update on public.interests for each row execute function public.reject_blocked_terms('note', 'coach_reply');

-- ---------- push notifications (Expo push service via pg_net) ----------
create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text,
  updated_at timestamptz not null default now()
);
alter table public.push_tokens enable row level security;
create policy "push own" on public.push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());

do $$ begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net not available; push notifications disabled';
end $$;

create or replace function public.send_push(target uuid, title text, body text, data jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
declare
  msgs jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', token, 'title', title, 'body', body, 'data', data, 'sound', 'default'))
    into msgs from push_tokens where user_id = target;
  if msgs is null then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using 'https://exp.host/--/api/v2/push/send', msgs, '{"Content-Type":"application/json"}'::jsonb;
exception when others then
  -- never let a notification failure block the user's action
  raise notice 'push failed: %', sqlerrm;
end $$;

create or replace function public.notify_interest() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  coach uuid; team_label text; player text;
begin
  select t.coach_id, t.team_name into coach, team_label
    from openings o join teams t on t.id = o.team_id where o.id = new.opening_id;
  select first_name || ' ' || last_initial || '.' into player from athletes where id = new.athlete_id;
  if tg_op = 'INSERT' then
    perform public.send_push(coach, 'New player interest', player || ' is interested in ' || team_label,
      jsonb_build_object('url', '/teams/' || (select team_id from openings where id = new.opening_id)));
  elsif new.status is distinct from old.status and new.status in ('invited', 'declined') then
    perform public.send_push(new.sender_id,
      case new.status when 'invited' then team_label || ' invited ' || player || '!' else 'Update from ' || team_label end,
      coalesce(new.coach_reply, 'Tap to see the coach''s reply'),
      jsonb_build_object('url', '/me'));
  end if;
  return new;
end $$;
create trigger interests_notify after insert or update on public.interests
  for each row execute function public.notify_interest();

create or replace function public.notify_admins_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare admin_id uuid;
begin
  for admin_id in select id from profiles where is_admin loop
    perform public.send_push(admin_id, 'New report', left(new.reason, 120), jsonb_build_object('url', '/admin'));
  end loop;
  return new;
end $$;
create trigger reports_notify_admins after insert on public.reports
  for each row execute function public.notify_admins_report();

-- ---------- admin moderation helpers ----------
create policy "admin read all interests" on public.interests for select using (public.is_admin());
create or replace function public.admin_ban_user(target uuid, ban boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update profiles set banned = ban where id = target;
  -- banning hides everything they posted (RLS) and auto-resolves reports on their content
  if ban then
    update reports r set resolved = true
     where not resolved and (
       r.post_id in (select p.id from posts p join athletes a on a.id = p.athlete_id where a.owner_id = target)
       or r.comment_id in (select c.id from comments c where c.user_id = target));
  end if;
end $$;

-- ---------- clips can only be created by the server after AI moderation ----------
-- (src/lib/posts.ts inserts with the service role after checking ownership + moderating frames)
drop policy "posts owner insert" on public.posts;

-- ---------- mobile app video access ----------
-- A video file can be fetched (signed URL) only if the viewer can see a post that uses it
-- (posts RLS applies inside this subquery), or it's in their own upload folder.
create policy "clips read if post visible" on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'clips' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (select 1 from public.posts p where p.video_path = name)
    )
  );

-- ---------- reports can also target a team listing or a player card ----------
alter table public.reports add column team_id uuid references public.teams(id) on delete cascade;
alter table public.reports add column athlete_id uuid references public.athletes(id) on delete cascade;
alter table public.reports drop constraint reports_check;
alter table public.reports add constraint reports_target_check
  check (num_nonnulls(post_id, comment_id, team_id, athlete_id) = 1);
