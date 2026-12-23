-- Tapping a push notification opens the thing it's about (the clip, the player card, the team)
-- instead of the Activity list. Same rules as before otherwise: no self-notifications, no blocked pairs.
create or replace function public.notify(
  target uuid, actor uuid, kind text,
  p_post uuid default null, p_athlete uuid default null, p_team uuid default null,
  p_body text default null, push_title text default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  link text;
begin
  if target is null or target = actor then return; end if;
  if exists (select 1 from blocks where (blocker_id = target and blocked_id = actor) or (blocker_id = actor and blocked_id = target)) then return; end if;
  if kind = 'like' then
    delete from notifications where user_id = target and actor_id = actor and type = 'like' and post_id = p_post;
  end if;
  insert into notifications (user_id, actor_id, type, post_id, athlete_id, team_id, body)
  values (target, actor, kind, p_post, p_athlete, p_team, left(p_body, 200));
  if push_title is not null then
    link := case
      when kind in ('like', 'comment', 'new_clip') and p_post is not null then '/clips/' || p_post
      when kind in ('follow', 'endorsement', 'view') and p_athlete is not null then '/athletes/' || p_athlete
      when kind in ('interest', 'invited', 'declined', 'rsvp', 'team_join', 'team_post') and p_team is not null then '/teams/' || p_team
      else '/activity'
    end;
    perform public.send_push(target, push_title, coalesce(left(p_body, 120), ''), jsonb_build_object('url', link));
  end if;
end $$;

revoke execute on function public.notify(uuid, uuid, text, uuid, uuid, uuid, text, text) from public, anon, authenticated;
