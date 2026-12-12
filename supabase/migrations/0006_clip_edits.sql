-- Non-destructive clip edits: trim, playback speed, color "look", text label.
-- The original video file is untouched; players apply these when showing the clip.
alter table public.posts add column if not exists trim_start real check (trim_start >= 0);
alter table public.posts add column if not exists trim_end real check (trim_end > 0);
alter table public.posts add column if not exists speed real not null default 1 check (speed in (0.5, 1));
alter table public.posts add column if not exists look text not null default 'original'
  check (look in ('original', 'floodlights', 'golden', 'night', 'retro', 'spotlight'));
alter table public.posts add column if not exists label_text text check (char_length(label_text) <= 40);
alter table public.posts add column if not exists label_pos text not null default 'bottom' check (label_pos in ('top', 'center', 'bottom'));
alter table public.posts drop constraint if exists posts_trim_order;
alter table public.posts add constraint posts_trim_order check (trim_start is null or trim_end is null or trim_end > trim_start);

-- the bad-word filter now also checks labels
drop trigger if exists filter_posts on public.posts;
create trigger filter_posts before insert or update on public.posts
  for each row execute function public.reject_blocked_terms('caption', 'label_text');
