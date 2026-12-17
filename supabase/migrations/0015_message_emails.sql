-- 0015: email alerts for unread messages.
--
--   * If a message sits unread for 10 minutes, the person gets ONE email for that chat
--     ("Coach Rivera sent you a message" / "wants to message you"), with a button to open it.
--   * No more emails for that chat until they've opened it again. Active chatters never get emailed.
--   * Respects the "Email alerts" setting; never emails banned accounts; never puts the message
--     text in the email. Player (teen) accounts follow the same overnight quiet hours as push.
--   * Runs every 5 minutes (pg_cron) and hands the list to the website's /api/hooks/messages
--     route, which sends the emails. Needs the same app_config rows as the other email alerts.
--
-- Run after 0010. Safe to run more than once.

alter table public.conversation_members add column if not exists emailed_at timestamptz;

create or replace function public.queue_message_emails() returns int
language plpgsql security definer set search_path = public as $$
declare
  site text := (select value from app_config where key = 'site_url');
  secret text := (select value from app_config where key = 'hook_secret');
  quiet boolean := extract(hour from (now() at time zone 'America/New_York')) < 7;
  batch jsonb;
  n int;
begin
  with due as (
    select m.conversation_id, m.user_id, m.status
    from conversation_members m
    join profiles p on p.id = m.user_id
    where m.status in ('accepted', 'request')
      and p.email_notifications and not p.banned
      and not (quiet and p.role = 'player')
      -- already emailed about this chat since they last opened it: wait for them
      and (m.emailed_at is null or m.emailed_at < m.last_read_at)
      and exists (
        select 1 from messages x
        where x.conversation_id = m.conversation_id
          and x.sender_id <> m.user_id
          and x.created_at > m.last_read_at
          and x.created_at < now() - interval '10 minutes'
          and x.created_at > now() - interval '3 days'   -- don't dig up old chats
      )
    limit 200
  ), marked as (
    update conversation_members cm set emailed_at = now()
    from due where cm.conversation_id = due.conversation_id and cm.user_id = due.user_id
    returning due.conversation_id, due.user_id, due.status
  )
  select jsonb_agg(jsonb_build_object('conversation_id', conversation_id, 'user_id', user_id, 'status', status)), count(*)
  into batch, n from marked;

  if n > 0 and site is not null and secret is not null then
    begin
      execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        using rtrim(site, '/') || '/api/hooks/messages',
              jsonb_build_object('items', batch),
              jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', secret);
    exception when others then
      raise notice 'message email hook failed: %', sqlerrm;
    end;
  end if;
  return coalesce(n, 0);
end $$;
revoke execute on function public.queue_message_emails() from anon, authenticated, public;

do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule('message-emails') where exists (select 1 from cron.job where jobname = 'message-emails');
  perform cron.schedule('message-emails', '*/5 * * * *', 'select public.queue_message_emails()');
exception when others then
  raise notice 'pg_cron not available; message emails not scheduled';
end $$;
