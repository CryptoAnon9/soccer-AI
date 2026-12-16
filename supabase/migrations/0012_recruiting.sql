-- 0012: college recruiting messages, with a parent in every chat.
--
--   * College coaches: a coach applies with their school, division and staff page link; an admin
--     approves (college_verified). Only approved college coaches can message player accounts.
--   * Parent link: a teen player links one parent account by email; the parent accepts.
--     A teen with no linked parent can't send or receive any messages.
--   * Recruiting chats always have three people: the college coach, the player and the linked
--     parent. The parent reads everything and can reply. If the teen links a different parent
--     later, that parent is added to existing chats on the next message.
--   * NCAA dates: D1 and D2 coaches can't contact a player or their family until June 15 after
--     the player's sophomore year (from the graduation year on the player card). D3, NAIA and
--     JUCO coaches can contact anytime. Players can write to any college coach anytime.
--   * Club and youth coaches still can't message players; they go through the parent.
--   * Blocks between any two of the three people close the chat for both of them.
--
-- Run after 0010 and 0011. Safe to run more than once.

-- ---------- college coach status ----------
alter table public.profiles add column if not exists college_school text check (char_length(college_school) <= 120);
alter table public.profiles add column if not exists college_division text check (college_division in ('D1', 'D2', 'D3', 'NAIA', 'JUCO'));
alter table public.profiles add column if not exists college_staff_url text check (char_length(college_staff_url) <= 300);
alter table public.profiles add column if not exists college_verified boolean not null default false;

-- Users can't set these themselves (only through request_college_status, or an admin).
drop policy if exists "profiles insert self" on public.profiles;
create policy "profiles insert self" on public.profiles for insert with check (
  id = auth.uid() and is_admin = false and coach_verified = false and banned = false
  and terms_accepted_at is not null
  and college_verified = false and college_school is null and college_division is null and college_staff_url is null
);
drop policy if exists "profiles update self" on public.profiles;
create policy "profiles update self" on public.profiles for update
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = (select p.role from profiles p where p.id = auth.uid())
    and is_admin = (select p.is_admin from profiles p where p.id = auth.uid())
    and coach_verified = (select p.coach_verified from profiles p where p.id = auth.uid())
    and banned = (select p.banned from profiles p where p.id = auth.uid())
    and college_verified = (select p.college_verified from profiles p where p.id = auth.uid())
    and college_school is not distinct from (select p.college_school from profiles p where p.id = auth.uid())
    and college_division is not distinct from (select p.college_division from profiles p where p.id = auth.uid())
    and college_staff_url is not distinct from (select p.college_staff_url from profiles p where p.id = auth.uid())
  );

-- A coach applies (or re-applies) for college status. Changing anything needs approval again.
create or replace function public.request_college_status(school text, division text, staff_url text)
returns void language plpgsql security definer set search_path = public as $$
declare admin_id uuid;
begin
  if (select role from profiles where id = auth.uid()) is distinct from 'coach' then
    raise exception 'Only coach accounts can apply as a college coach.';
  end if;
  if coalesce(btrim(school), '') = '' then raise exception 'Add your school.'; end if;
  if division not in ('D1', 'D2', 'D3', 'NAIA', 'JUCO') then raise exception 'Pick your division.'; end if;
  if coalesce(btrim(staff_url), '') !~* '^https?://' then
    raise exception 'Add the link to your page on the school''s athletics staff directory.';
  end if;
  update profiles set college_school = left(btrim(school), 120), college_division = division,
    college_staff_url = left(btrim(staff_url), 300), college_verified = false
  where id = auth.uid();
  for admin_id in select id from profiles where is_admin loop
    perform public.send_push(admin_id, 'College coach to verify', left(btrim(school), 100), jsonb_build_object('url', '/admin'));
  end loop;
end $$;

-- ---------- graduation year on the player card ----------
alter table public.athletes add column if not exists grad_year int check (grad_year between 2020 and 2045);

-- First day a D1/D2 coach may contact this person: June 15 after the sophomore year of their
-- earliest-graduating player card (a teen's own card, or a parent's kids). Null if no grad year.
create or replace function public.recruiting_opens_on(u uuid) returns date
language sql stable security definer set search_path = public as $$
  select make_date(min(grad_year) - 2, 6, 15) from athletes where owner_id = u and grad_year is not null
$$;

-- ---------- parent links ----------
create table if not exists public.guardian_links (
  player_id uuid primary key references public.profiles(id) on delete cascade,   -- one parent per teen
  parent_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now()
);
create index if not exists guardian_links_parent_idx on public.guardian_links (parent_id);
alter table public.guardian_links enable row level security;
drop policy if exists "guardian links own" on public.guardian_links;
create policy "guardian links own" on public.guardian_links for select
  using (player_id = auth.uid() or parent_id = auth.uid());
revoke insert, update, delete on public.guardian_links from anon, authenticated;
grant select on public.guardian_links to authenticated;
grant all on public.guardian_links to service_role;

create or replace function public.guardian_of(player uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select parent_id from guardian_links where player_id = player and status = 'accepted'
$$;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like', 'comment', 'follow', 'interest', 'invited', 'declined', 'endorsement', 'rsvp', 'challenge', 'club_post', 'guardian'));

-- A teen asks a parent account to link. The answer is the same whether or not the email
-- belongs to a parent account, so this can't be used to look people up.
create or replace function public.link_parent(parent_email text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  me uuid := auth.uid();
  target uuid;
begin
  if (select role from profiles where id = me) is distinct from 'player' then
    raise exception 'Only player accounts link a parent.';
  end if;
  if exists (select 1 from guardian_links where player_id = me and status = 'accepted') then
    raise exception 'You already have a linked parent. Remove them first to link someone else.';
  end if;
  if (select count(*) from notifications where actor_id = me and type = 'guardian' and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many requests today. Try again tomorrow.';
  end if;
  select p.id into target from auth.users u join profiles p on p.id = u.id
  where lower(u.email) = lower(btrim(parent_email)) and p.role = 'parent' and not p.banned;
  if target is null then return; end if;
  insert into guardian_links (player_id, parent_id, status) values (me, target, 'pending')
  on conflict (player_id) do update set parent_id = excluded.parent_id, status = 'pending', created_at = now();
  perform public.notify(target, me, 'guardian', null, null, null, 'wants to link you as their parent', 'Parent link request');
end $$;

create or replace function public.respond_guardian_link(player uuid, accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if accept then
    update guardian_links set status = 'accepted' where player_id = player and parent_id = auth.uid() and status = 'pending';
    if found then
      perform public.notify(player, auth.uid(), 'guardian', null, null, null, 'accepted your parent link', 'Parent linked');
    end if;
  else
    delete from guardian_links where player_id = player and parent_id = auth.uid() and status = 'pending';
  end if;
end $$;

-- Either side can remove the link (the teen's own, or a parent removing one of theirs).
create or replace function public.remove_guardian_link(other uuid default null) returns void
language sql security definer set search_path = public as $$
  delete from guardian_links
  where (player_id = auth.uid()) or (parent_id = auth.uid() and player_id = other)
$$;

-- My links. A teen only sees the parent's name once they accept.
create or replace function public.my_guardian_links()
returns table (player_id uuid, parent_id uuid, other_name text, status text, i_am text)
language sql stable security definer set search_path = public as $$
  select g.player_id, g.parent_id,
         case when g.player_id = auth.uid() and g.status = 'pending' then null
              else (select display_name from profiles where id = case when g.player_id = auth.uid() then g.parent_id else g.player_id end) end,
         g.status, case when g.player_id = auth.uid() then 'player' else 'parent' end
  from guardian_links g
  where g.player_id = auth.uid() or g.parent_id = auth.uid()
  order by g.created_at desc
$$;

-- ---------- recruiting chats ----------
alter table public.conversations add column if not exists kind text not null default 'direct' check (kind in ('direct', 'recruiting'));
alter table public.conversations add column if not exists player_id uuid references public.profiles(id) on delete cascade;

create or replace function public.blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;

-- A chat is hidden from me if anyone else in it is blocked (either way) or banned.
create or replace function public.conversation_visible(conv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from conversation_members o
    where o.conversation_id = conv and o.user_id <> auth.uid() and not public.can_see_user(o.user_id)
  )
$$;
drop policy if exists "hide blocked chats" on public.messages;
create policy "hide blocked chats" on public.messages as restrictive for select
  using (public.is_admin() or public.conversation_visible(conversation_id));

-- The names and roles of the people in one of my chats.
create or replace function public.conversation_people(conv uuid)
returns table (user_id uuid, display_name text, role text, college_school text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.role, case when p.college_verified then p.college_school end
  from conversation_members m join profiles p on p.id = m.user_id
  where m.conversation_id = conv and public.is_conversation_member(conv)
$$;

-- Why I can't message this person, or null if I can.
create or replace function public.message_block_reason(other uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles%rowtype;
  them profiles%rowtype;
  coach profiles%rowtype;
  player profiles%rowtype;
  guardian uuid;
  opens date;
begin
  select * into me from profiles where id = auth.uid();
  select * into them from profiles where id = other;
  if me.id is null then return 'Sign in to send messages.'; end if;
  if them.id is null or them.id = me.id then return 'That account isn''t available.'; end if;
  if me.banned or me.terms_accepted_at is null then return 'Your account can''t send messages.'; end if;
  if them.banned then return 'That account isn''t available.'; end if;
  if public.blocked_between(me.id, other) then return 'You can''t message this person.'; end if;

  if me.role = 'player' or them.role = 'player' then
    -- Recruiting: one player and one approved college coach, with the player's parent included.
    if me.role = 'player' and them.role = 'player' then return 'Players can message college coaches, with a parent included.'; end if;
    if me.role = 'player' then player := me; coach := them; else player := them; coach := me; end if;
    if coach.role <> 'coach' or not coach.college_verified then
      return case when me.role = 'player'
        then 'Players can message verified college coaches. Other coaches reach you through your parent.'
        else 'Coaches reach players through their parent. Only verified college coaches can message players directly.' end;
    end if;
    guardian := public.guardian_of(player.id);
    if guardian is null then
      return case when me.role = 'player'
        then 'Link a parent account first. Your parent is included in every recruiting chat.'
        else 'This player hasn''t linked a parent account yet, so they can''t get messages.' end;
    end if;
    if public.blocked_between(guardian, coach.id) or coalesce((select banned from profiles where id = guardian), false) then
      return 'You can''t message this person.';
    end if;
    if me.id = coach.id and coach.college_division in ('D1', 'D2') then
      opens := public.recruiting_opens_on(player.id);
      if opens is null then
        return 'NCAA rules: D1 and D2 coaches can contact players from June 15 after sophomore year. This player hasn''t added a graduation year yet.';
      elsif opens > (now() at time zone 'America/New_York')::date then
        return 'NCAA rules: D1 and D2 coaches can contact this player starting ' || to_char(opens, 'FMMonth FMDD, YYYY') || '.';
      end if;
    end if;
    return null;
  end if;

  if me.role <> 'coach' and them.role <> 'coach' then return 'Parents can message coaches and clubs.'; end if;
  -- NCAA rules cover families too: a D1/D2 coach can't contact a parent before their kid's date.
  if me.role = 'coach' and me.college_verified and me.college_division in ('D1', 'D2') and them.role = 'parent' then
    opens := public.recruiting_opens_on(them.id);
    if opens is null then
      return 'NCAA rules: D1 and D2 coaches can contact families from June 15 after the player''s sophomore year. Their player card has no graduation year yet.';
    elsif opens > (now() at time zone 'America/New_York')::date then
      return 'NCAA rules: D1 and D2 coaches can contact this family starting ' || to_char(opens, 'FMMonth FMDD, YYYY') || '.';
    end if;
  end if;
  return null;
end $$;

create or replace function public.send_message(conv uuid, body text, p_athlete uuid default null, p_team uuid default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  c conversations%rowtype;
  coach uuid;
  guardian uuid;
  other uuid;
  why text;
  my_status text;
  msg_id bigint;
  clean text := btrim(body);
  sender_name text;
  sent int;
  r record;
begin
  select * into c from conversations where id = conv;
  select status into my_status from conversation_members where conversation_id = conv and user_id = me;
  if my_status is null then raise exception 'Chat not found.'; end if;

  if c.kind = 'recruiting' then
    select m.user_id into coach from conversation_members m join profiles p on p.id = m.user_id
      where m.conversation_id = conv and p.role = 'coach' limit 1;
    guardian := public.guardian_of(c.player_id);
    if me = coach then why := public.message_block_reason(c.player_id);
    elsif me = c.player_id then why := public.message_block_reason(coach);
    elsif (select banned from profiles where id = me) then why := 'Your account can''t send messages.';
    elsif not public.conversation_visible(conv) then why := 'You can''t message here.';
    end if;
    if why is not null then raise exception '%', why; end if;
    -- The teen's current parent is always in the chat.
    if guardian is not null and not exists (select 1 from conversation_members where conversation_id = conv and user_id = guardian) then
      insert into conversation_members (conversation_id, user_id, status, last_read_at) values (conv, guardian, 'accepted', 'epoch');
    end if;
  else
    select user_id into other from conversation_members where conversation_id = conv and user_id <> me limit 1;
    why := public.message_block_reason(other);
    if why is not null then raise exception '%', why; end if;
  end if;

  if clean = '' then raise exception 'Write a message first.'; end if;
  if my_status in ('request', 'declined') then
    -- Replying to a request accepts it (even one you declined earlier).
    update conversation_members set status = 'accepted' where conversation_id = conv and user_id = me;
  end if;
  -- An "About" card may only point at a player or team that belongs to someone in the chat.
  if p_athlete is not null and not exists (
    select 1 from athletes a join conversation_members m on m.user_id = a.owner_id and m.conversation_id = conv where a.id = p_athlete) then
    p_athlete := null;
  end if;
  if p_team is not null and not exists (
    select 1 from teams t join conversation_members m on m.user_id = t.coach_id and m.conversation_id = conv where t.id = p_team) then
    p_team := null;
  end if;
  if (select count(*) from messages where sender_id = me and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'You''re sending messages too fast. Wait a minute and try again.';
  end if;
  select count(*) into sent from messages where conversation_id = conv and sender_id = me;
  if not exists (select 1 from conversation_members where conversation_id = conv and user_id <> me and status = 'accepted')
     and sent >= 5 then
    raise exception 'They haven''t accepted your message request yet.';
  end if;

  insert into messages (conversation_id, sender_id, body, athlete_id, team_id)
  values (conv, me, clean, p_athlete, p_team) returning id into msg_id;
  update conversations set last_message_at = now() where id = conv;
  update conversation_members set last_read_at = now() where conversation_id = conv and user_id = me;

  sender_name := public.display_name_of(me);
  for r in select user_id, status from conversation_members where conversation_id = conv and user_id <> me loop
    if r.status = 'accepted' then
      perform public.send_push(r.user_id, sender_name, left(clean, 120), jsonb_build_object('url', '/messages/' || conv));
    elsif r.status = 'request' and sent = 0 then
      perform public.send_push(r.user_id, 'New message request', sender_name || ' wants to message you', jsonb_build_object('url', '/messages?tab=requests'));
    end if;
  end loop;
  return msg_id;
end $$;

-- Opens (or reuses) the chat with someone and sends the first message. Returns the chat id.
create or replace function public.start_conversation(other uuid, body text, p_athlete uuid default null, p_team uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  my_role text;
  my_verified boolean;
  their_role text;
  why text;
  key text;
  conv uuid;
  connected boolean;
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
    if my_role = 'coach' and not my_verified then
      raise exception 'Only verified coaches can start a chat. Families can still message you.';
    end if;
    select count(*) into started_today from conversations where created_by = me and created_at > now() - interval '1 day';
    if started_today >= (case when my_role = 'coach' then 20 else 10 end) then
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
      ) into connected;
      insert into conversations (pair_key, created_by) values (key, me) returning id into conv;
      insert into conversation_members (conversation_id, user_id, status, last_read_at) values
        (conv, me, 'accepted', now()),
        (conv, other, case when connected then 'accepted' else 'request' end, 'epoch');  -- so the first message shows as unread
    end if;
  end if;
  perform public.send_message(conv, body, p_athlete, p_team);
  return conv;
end $$;

-- ---------- inbox ----------
-- other_* is who the chat is "with": for a coach, the player (or parent); for a player or parent,
-- the coach. third_name is the extra person in a recruiting chat (the parent, or for the parent the teen).
drop function if exists public.message_counts();
drop function if exists public.my_conversations(boolean);
create function public.my_conversations(include_declined boolean default false)
returns table (
  conversation_id uuid, other_id uuid, other_name text, other_role text, other_verified boolean,
  status text, last_body text, last_sender uuid, last_at timestamptz, unread boolean,
  kind text, third_name text, other_school text
) language sql stable security definer set search_path = public as $$
  with mine as (
    select c.*, me.status as my_status, me.last_read_at,
      (select m.user_id from conversation_members m join profiles p on p.id = m.user_id
        where m.conversation_id = c.id and p.role = 'coach' and m.user_id <> auth.uid() limit 1) as coach_other
    from conversation_members me join conversations c on c.id = me.conversation_id
    where me.user_id = auth.uid() and (include_declined or me.status <> 'declined')
  ), who as (
    select x.*,
      case
        when x.kind = 'direct' then (select user_id from conversation_members where conversation_id = x.id and user_id <> auth.uid() limit 1)
        when x.coach_other is null then x.player_id         -- I'm the coach: the chat is with the player
        else x.coach_other                                -- I'm the player or parent: with the coach
      end as other_id,
      case
        when x.kind = 'direct' then null
        when auth.uid() = x.player_id or x.coach_other is null then   -- player or coach: the parent
          (select p.display_name from conversation_members m join profiles p on p.id = m.user_id
            where m.conversation_id = x.id and p.role = 'parent' order by m.last_read_at desc limit 1)
        else (select display_name from profiles where id = x.player_id)   -- parent: their teen
      end as third_name
    from mine x
  )
  select w.id, w.other_id, p.display_name, p.role, (p.coach_verified or p.college_verified), w.my_status,
         lm.body, lm.sender_id, coalesce(lm.created_at, w.created_at),
         (lm.sender_id is not null and lm.sender_id <> auth.uid() and lm.created_at > w.last_read_at),
         w.kind, w.third_name, case when p.college_verified then p.college_school end
  from who w
  join profiles p on p.id = w.other_id
  left join lateral (
    select m.body, m.sender_id, m.created_at from messages m
    where m.conversation_id = w.id order by m.created_at desc limit 1
  ) lm on true
  where public.conversation_visible(w.id)
  order by coalesce(lm.created_at, w.created_at) desc
$$;

create function public.message_counts() returns table (unread int, requests int)
language sql stable security definer set search_path = public as $$
  select count(*) filter (where status = 'accepted' and unread)::int,
         count(*) filter (where status = 'request')::int
  from public.my_conversations(false)
$$;

grant execute on function public.send_message(uuid, text, uuid, uuid), public.start_conversation(uuid, text, uuid, uuid),
  public.my_conversations(boolean), public.message_counts(), public.message_block_reason(uuid),
  public.conversation_people(uuid), public.request_college_status(text, text, text), public.link_parent(text),
  public.respond_guardian_link(uuid, boolean), public.remove_guardian_link(uuid), public.my_guardian_links(),
  public.recruiting_opens_on(uuid) to authenticated;
revoke execute on function public.send_message(uuid, text, uuid, uuid), public.start_conversation(uuid, text, uuid, uuid),
  public.my_conversations(boolean), public.message_counts(), public.message_block_reason(uuid),
  public.conversation_people(uuid), public.request_college_status(text, text, text), public.link_parent(text),
  public.respond_guardian_link(uuid, boolean), public.remove_guardian_link(uuid), public.my_guardian_links(),
  public.recruiting_opens_on(uuid), public.guardian_of(uuid), public.blocked_between(uuid, uuid) from anon, public;
