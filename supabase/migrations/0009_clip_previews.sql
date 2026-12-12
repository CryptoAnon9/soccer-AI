-- 0009: clip preview images.
-- Each clip gets a still frame saved next to its video as "<video path>.poster.jpg",
-- so feeds show a picture instantly instead of a black box while the video loads.
-- Safe to run more than once.

-- The clips bucket only accepted videos; allow the JPEG previews too.
update storage.buckets
set allowed_mime_types = array['video/mp4', 'video/quicktime', 'video/webm', 'image/jpeg']
where id = 'clips';

-- A preview can be fetched only by someone who can see the clip itself
-- (posts RLS applies inside the subquery), or by its owner. Same rule as the video.
drop policy if exists "clips read if post visible" on storage.objects;
create policy "clips read if post visible" on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'clips' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from public.posts p
        where p.video_path = regexp_replace(name, '\.poster\.jpg$', '')
      )
    )
  );

-- That lookup runs for every video and preview link, so index it.
create index if not exists posts_video_path_idx on public.posts (video_path);
