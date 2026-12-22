-- 0018: quick-start copies of clips.
-- Each clip gets a small 720p copy saved next to it as "<video path>.fast.mp4" (made by the site
-- after posting). Anyone who can see a clip can also load its copy and preview image; same rule
-- as the video itself. Safe to run more than once.

drop policy if exists "clips read if post visible" on storage.objects;
create policy "clips read if post visible" on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'clips' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from public.posts p
        where p.video_path = regexp_replace(name, '\.(poster\.jpg|fast\.mp4)$', '')
      )
    )
  );
