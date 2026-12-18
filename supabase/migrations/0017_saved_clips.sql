-- Saved clips (the bookmark button on every clip). Private: only you can see what you saved,
-- and nobody is told when you save their clip. Safe to run more than once.

create table if not exists public.saved_clips (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index if not exists saved_clips_user_recent on public.saved_clips (user_id, created_at desc);

alter table public.saved_clips enable row level security;

drop policy if exists "saved: read own" on public.saved_clips;
drop policy if exists "saved: add own" on public.saved_clips;
drop policy if exists "saved: remove own" on public.saved_clips;

create policy "saved: read own" on public.saved_clips for select using (user_id = auth.uid());
-- You can only save a clip you're allowed to see (the posts check runs under your own permissions,
-- so private clips and blocked accounts' clips can't be saved), and banned accounts can't save.
create policy "saved: add own" on public.saved_clips for insert with check (
  user_id = auth.uid()
  and public.is_active()
  and exists (select 1 from public.posts p where p.id = post_id)
);
create policy "saved: remove own" on public.saved_clips for delete using (user_id = auth.uid());

grant select, insert, delete on public.saved_clips to authenticated;
