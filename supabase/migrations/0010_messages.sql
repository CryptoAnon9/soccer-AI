-- 0010: direct messages between coaches and parents (version 1).
--
-- Safety rules, all enforced here in the database:
--   * Adults only: player accounts (teens) can't send or receive messages. Coaches reach a teen
--     through their parent. (U.S. Center for SafeSport MAAPP: coach-to-minor electronic
--     communication must include a parent; version 2 will add parent-copied teen chats.)
--   * Every chat includes a coach: coach <-> parent and coach <-> coach. No parent <-> parent.
--   * Only verified coaches can start a chat. Parents can start a chat with any coach.
--   * A first message from someone new lands in Requests until accepted, unless the family
--     already showed interest in that coach's team. Declining is silent.
--   * Blocked or banned users can't message each other; the bad-words filter covers messages.
--   * Limits: new chats per day (coaches 20, parents 10), 30 messages a minute, and 5 messages
--     before the other person accepts a request.
--   * Only the two people in a chat can read it. Moderators can read a chat only after one of
--     its messages is reported.
--
-- All writes go through the functions below (no direct inserts or updates). Safe to run more than once.

-- ---------- tables ----------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  pair_key text not null unique,                  -- one chat per pair: "<smaller uuid>:<larger uuid>"
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('accepted', 'request', 'declined')),
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members (user_id);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  athlete_id uuid references public.athletes(id) on delete set null,   -- "About Ava M." card
  team_id uuid references public.teams(id) on delete set null,         -- "About U13 Girls" card
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at);
create index if not exists messages_sender_idx on public.messages (sender_id, created_at);

drop trigger if exists filter_messages on public.messages;
create trigger filter_messages before insert or update on public.messages
  for each row execute function public.reject_blocked_terms('body');

-- ---------- helpers ----------
create or replace function public.is_conversation_member(conv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_members where conversation_id = conv and user_id = auth.uid())
$$;

-- The other person in one of MY chats (null for chats I'm not in).
create or replace function public.conversation_other(conv uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select o.user_id from conversation_members o
  where o.conversation_id = conv and o.user_id <> auth.uid()
    and exists (select 1 from conversation_members me where me.conversation_id = conv and me.user_id = auth.uid())
  limit 1
$$;

-- Why I can't message this person, or null if I can.
create or replace function public.message_block_reason(other uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  me profiles%rowtype;
  them profiles%rowtype;
begin
  select * into me from profiles where id = auth.uid();
  select * into them from profiles where id = other;
  if me.id is null then return 'Sign in to send messages.'; end if;
  if them.id is null or them.id = me.id then return 'That account isn''t available.'; end if;
  if me.banned or me.terms_accepted_at is null then return 'Your account can''t send messages.'; end if;
  if them.banned then return 'That account isn''t available.'; end if;
  if me.role = 'player' or them.role = 'player' then
    return 'Messages are between coaches and parents. Coaches reach players through their parent.';
  end if;
  if me.role <> 'coach' and them.role <> 'coach' then return 'Parents can message coaches and clubs.'; end if;
  if exists (select 1 from blocks where (blocker_id = me.id and blocked_id = other) or (blocker_id = other and blocked_id = me.id)) then
    return 'You can''t message this person.';
  end if;
  return null;
end $$;

-- ---------- reading ----------
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

drop policy if exists "conversations members read" on public.conversations;
create policy "conversations members read" on public.conversations for select
  using (public.is_conversation_member(id));

drop policy if exists "members own row read" on public.conversation_members;
create policy "members own row read" on public.conversation_members for select
  using (user_id = auth.uid());

drop policy if exists "messages members read" on public.messages;
create policy "messages members read" on public.messages for select
  using (public.is_conversation_member(conversation_id));

-- Blocking someone hides your shared chat from both of you.
drop policy if exists "hide blocked chats" on public.messages;
create policy "hide blocked chats" on public.messages as restrictive for select
  using (public.is_admin() or public.can_see_user(public.conversation_other(conversation_id)));

-- Moderators read a chat only once one of its messages has been reported.
alter table public.reports add column if not exists message_id bigint references public.messages(id) on delete cascade;
alter table public.reports drop constraint if exists reports_target_check;
alter table public.reports add constraint reports_target_check
  check (num_nonnulls(post_id, comment_id, team_id, athlete_id, message_id) = 1);

create or replace function public.conversation_reported(conv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from reports r join messages m on m.id = r.message_id where m.conversation_id = conv)
$$;
drop policy if exists "messages admin read reported" on public.messages;
create policy "messages admin read reported" on public.messages for select
  using (public.is_admin() and public.conversation_reported(conversation_id));

-- Only members may report a message.
create or replace function public.check_message_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.message_id is not null and not exists (
    select 1 from messages m join conversation_members cm on cm.conversation_id = m.conversation_id
    where m.id = new.message_id and cm.user_id = new.reporter_id
  ) then
    raise exception 'You can only report messages in your own chats.';
  end if;
  return new;
end $$;
drop trigger if exists reports_check_message on public.reports;
create trigger reports_check_message before insert on public.reports
  for each row execute function public.check_message_report();

-- ---------- writing (functions only) ----------
revoke insert, update, delete on public.conversations, public.conversation_members, public.messages from anon, authenticated;
grant select on public.conversations, public.conversation_members, public.messages to authenticated;
grant all on public.conversations, public.conversation_members, public.messages to service_role;

create or replace function public.send_message(conv uuid, body text, p_athlete uuid default null, p_team uuid default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  other uuid;
  why text;
  my_status text;
  their_status text;
  msg_id bigint;
  clean text := btrim(body);
  sender_name text;
begin
  select status into my_status from conversation_members where conversation_id = conv and user_id = me;
  if my_status is null then raise exception 'Chat not found.'; end if;
  select user_id, status into other, their_status from conversation_members where conversation_id = conv and user_id <> me;
  why := public.message_block_reason(other);
  if why is not null then raise exception '%', why; end if;
  if clean = '' then raise exception 'Write a message first.'; end if;
  if my_status in ('request', 'declined') then
    -- Replying to a request accepts it (even one you declined earlier).
    update conversation_members set status = 'accepted' where conversation_id = conv and user_id = me;
  end if;
  -- An "About" card may only point at a player or team that belongs to one of the two of us.
  if p_athlete is not null and not exists (select 1 from athletes where id = p_athlete and owner_id in (me, other)) then
    p_athlete := null;
  end if;
  if p_team is not null and not exists (select 1 from teams where id = p_team and coach_id in (me, other)) then
    p_team := null;
  end if;
  if (select count(*) from messages where sender_id = me and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'You''re sending messages too fast. Wait a minute and try again.';
  end if;
  if their_status in ('request', 'declined')
     and (select count(*) from messages where conversation_id = conv and sender_id = me) >= 5 then
    raise exception 'They haven''t accepted your message request yet.';
  end if;

  insert into messages (conversation_id, sender_id, body, athlete_id, team_id)
  values (conv, me, clean, p_athlete, p_team) returning id into msg_id;
  update conversations set last_message_at = now() where id = conv;
  update conversation_members set last_read_at = now() where conversation_id = conv and user_id = me;

  sender_name := public.display_name_of(me);
  if their_status = 'accepted' then
    perform public.send_push(other, sender_name, left(clean, 120), jsonb_build_object('url', '/messages/' || conv));
  elsif their_status = 'request' and (select count(*) from messages where conversation_id = conv and sender_id = me) = 1 then
    perform public.send_push(other, 'New message request', sender_name || ' wants to message you', jsonb_build_object('url', '/messages?tab=requests'));
  end if;
  return msg_id;
end $$;

-- Opens (or reuses) the chat with someone and sends the first message. Returns the chat id.
create or replace function public.start_conversation(other uuid, body text, p_athlete uuid default null, p_team uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  my_role text;
  my_verified boolean;
  why text;
  key text;
  conv uuid;
  connected boolean;
  started_today int;
begin
  why := public.message_block_reason(other);
  if why is not null then raise exception '%', why; end if;
  key := least(me::text, other::text) || ':' || greatest(me::text, other::text);
  select id into conv from conversations where pair_key = key;
  if conv is null then
    select role, coach_verified into my_role, my_verified from profiles where id = me;
    if my_role = 'coach' and not my_verified then
      raise exception 'Only verified coaches can start a chat. Families can still message you.';
    end if;
    select count(*) into started_today from conversations where created_by = me and created_at > now() - interval '1 day';
    if started_today >= (case when my_role = 'coach' then 20 else 10 end) then
      raise exception 'You''ve started a lot of new chats today. Try again tomorrow.';
    end if;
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
  perform public.send_message(conv, body, p_athlete, p_team);
  return conv;
end $$;

-- Accept or decline a message request. Declining is silent: the sender isn't told.
create or replace function public.respond_to_request(conv uuid, accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update conversation_members
  set status = case when accept then 'accepted' else 'declined' end, last_read_at = now()
  where conversation_id = conv and user_id = auth.uid() and status in ('request', 'declined');
end $$;

create or replace function public.mark_conversation_read(conv uuid) returns void
language sql security definer set search_path = public as $$
  update conversation_members set last_read_at = now() where conversation_id = conv and user_id = auth.uid()
$$;

-- ---------- inbox ----------
-- My chats with the other person's name and role, the last message and whether it's unread.
-- Blocked or banned people's chats are left out; declined requests only show if asked for.
create or replace function public.my_conversations(include_declined boolean default false)
returns table (
  conversation_id uuid, other_id uuid, other_name text, other_role text, other_verified boolean,
  status text, last_body text, last_sender uuid, last_at timestamptz, unread boolean
) language sql stable security definer set search_path = public as $$
  select c.id, o.user_id, p.display_name, p.role, p.coach_verified, me.status,
         lm.body, lm.sender_id, coalesce(lm.created_at, c.created_at),
         (lm.sender_id is not null and lm.sender_id <> auth.uid() and lm.created_at > me.last_read_at)
  from conversation_members me
  join conversations c on c.id = me.conversation_id
  join conversation_members o on o.conversation_id = c.id and o.user_id <> me.user_id
  join profiles p on p.id = o.user_id
  left join lateral (
    select m.body, m.sender_id, m.created_at from messages m
    where m.conversation_id = c.id order by m.created_at desc limit 1
  ) lm on true
  where me.user_id = auth.uid()
    and (include_declined or me.status <> 'declined')
    and public.can_see_user(o.user_id)
  order by coalesce(lm.created_at, c.created_at) desc
$$;

-- Badge numbers: unread chats, and pending requests.
create or replace function public.message_counts() returns table (unread int, requests int)
language sql stable security definer set search_path = public as $$
  select count(*) filter (where status = 'accepted' and unread)::int,
         count(*) filter (where status = 'request')::int
  from public.my_conversations(false)
$$;

grant execute on function public.send_message(uuid, text, uuid, uuid), public.start_conversation(uuid, text, uuid, uuid),
  public.respond_to_request(uuid, boolean), public.mark_conversation_read(uuid), public.my_conversations(boolean),
  public.message_counts(), public.message_block_reason(uuid) to authenticated;
revoke execute on function public.send_message(uuid, text, uuid, uuid), public.start_conversation(uuid, text, uuid, uuid),
  public.respond_to_request(uuid, boolean), public.mark_conversation_read(uuid), public.my_conversations(boolean),
  public.message_counts(), public.message_block_reason(uuid) from anon, public;

-- ---------- live updates ----------
-- New messages reach open chats instantly (Supabase Realtime respects the read rules above).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
    execute 'alter publication supabase_realtime add table public.messages';
  end if;
end $$;
