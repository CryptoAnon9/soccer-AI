-- 0014: AI searches are saved, so they survive switching tabs, closing the app, or a refresh.
--
--   * Each AI Match or "Around the web" search is a row in match_runs: 'running' while it works,
--     then 'done' with its results (or 'error'). The app asks for your latest one when you come back.
--   * "Around the web" results for the same search (same age group, level, type, town) are shared
--     for 6 hours, so the next family gets them instantly and web-search costs stay down.
--     They hold only public listings (club sites, league pages, public posts), never anything personal.
--   * Still server-only: clients never read this table directly (no policies), same as before.
--
-- Safe to run more than once.

alter table public.match_runs add column if not exists kind text not null default 'match' check (kind in ('match', 'find'));
alter table public.match_runs add column if not exists status text not null default 'done' check (status in ('running', 'done', 'error'));
alter table public.match_runs add column if not exists request jsonb;
alter table public.match_runs add column if not exists request_key text;
alter table public.match_runs add column if not exists result jsonb;
alter table public.match_runs add column if not exists finished_at timestamptz;

create index if not exists match_runs_user_kind_idx on public.match_runs (user_id, kind, created_at desc);
create index if not exists match_runs_shared_idx on public.match_runs (kind, request_key, created_at desc) where status = 'done';
