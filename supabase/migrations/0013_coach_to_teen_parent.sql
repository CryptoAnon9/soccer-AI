-- 0013: coaches can reach the parent of a teen who runs their own player card.
--
--   * card_parent(athlete): the parent to contact about a player card. For a parent-run card
--     that's the owner; for a teen-run card it's the teen's linked parent (from 0012).
--     Only verified coaches (club or college) can look this up.
--   * A message to that parent can carry the "About <player>" card.
--   * NCAA dates for D1/D2 college coaches also count a parent's linked teens' cards.
--
-- Run after 0012. Safe to run more than once.

create or replace function public.card_parent(athlete uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case when p.role = 'parent' then a.owner_id
              when p.role = 'player' then public.guardian_of(a.owner_id) end
  from athletes a join profiles p on p.id = a.owner_id
  where a.id = athlete
    and exists (select 1 from profiles me where me.id = auth.uid() and me.role = 'coach' and (me.coach_verified or me.college_verified))
$$;
grant execute on function public.card_parent(uuid) to authenticated;
revoke execute on function public.card_parent(uuid) from anon, public;

-- Earliest D1/D2 contact date for a person: their own cards, plus (for a parent) their linked teens' cards.
create or replace function public.recruiting_opens_on(u uuid) returns date
language sql stable security definer set search_path = public as $$
  select make_date(min(grad_year) - 2, 6, 15) from athletes
  where grad_year is not null
    and (owner_id = u or owner_id in (select player_id from guardian_links where parent_id = u and status = 'accepted'))
$$;

-- Same as 0012, except an "About" card may also be a teen-run card whose linked parent is in the chat.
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
    update conversation_members set status = 'accepted' where conversation_id = conv and user_id = me;
  end if;
  if p_athlete is not null and not exists (
    select 1 from athletes a join conversation_members m on m.conversation_id = conv
      and (m.user_id = a.owner_id or m.user_id = public.guardian_of(a.owner_id))
    where a.id = p_athlete) then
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
