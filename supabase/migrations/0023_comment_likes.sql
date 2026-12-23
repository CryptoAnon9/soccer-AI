-- Like a comment (the heart next to each comment, like TikTok and Instagram).
-- Anyone who can see a comment can see its likes; you can only add or remove your own.
-- The comment's author gets a quiet Activity note (no push), at most once per person per comment.

create table if not exists public.comment_likes (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists comment_likes_user on public.comment_likes(user_id);
alter table public.comment_likes enable row level security;

drop policy if exists "comment likes readable" on public.comment_likes;
create policy "comment likes readable" on public.comment_likes for select
  using (exists (select 1 from public.comments c where c.id = comment_id));
drop policy if exists "comment likes self" on public.comment_likes;
create policy "comment likes self" on public.comment_likes for insert
  with check (user_id = auth.uid() and public.is_active() and exists (select 1 from public.comments c where c.id = comment_id));
drop policy if exists "comment likes unlike" on public.comment_likes;
create policy "comment likes unlike" on public.comment_likes for delete using (user_id = auth.uid());

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('like', 'comment', 'follow', 'interest', 'invited', 'declined', 'endorsement', 'rsvp', 'challenge', 'club_post', 'guardian', 'view', 'team_join', 'team_post', 'new_clip', 'reel_ready', 'comment_like'));

create or replace function public.inbox_comment_like() returns trigger language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select cm.user_id, cm.post_id, cm.body, p.athlete_id into c
    from comments cm join posts p on p.id = cm.post_id where cm.id = new.comment_id;
  if c.user_id is null then return new; end if;
  -- liking, unliking and liking again doesn't stack up notes
  if exists (select 1 from notifications where user_id = c.user_id and actor_id = new.user_id and type = 'comment_like'
             and post_id = c.post_id and body = left(c.body, 200)) then return new; end if;
  perform public.notify(c.user_id, new.user_id, 'comment_like', c.post_id, c.athlete_id, null, c.body);
  return new;
end $$;
revoke execute on function public.inbox_comment_like() from public, anon, authenticated;
drop trigger if exists comment_likes_inbox on public.comment_likes;
create trigger comment_likes_inbox after insert on public.comment_likes for each row execute function public.inbox_comment_like();
