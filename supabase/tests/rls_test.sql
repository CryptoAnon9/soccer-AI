-- Run against a scratch Postgres:
--   psql -f supabase/tests/local_stubs.sql -f supabase/migrations/0001_init.sql \
--        -f supabase/migrations/0002_app_store_safety.sql -f supabase/tests/rls_test.sql
-- Every line labelled "expect FAIL" should print an ERROR; every count should match its "expect".
\set ON_ERROR_STOP 0
grant usage on schema public to authenticated, anon;
grant all on all tables in schema public to authenticated, anon;
insert into auth.users values
 ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c'),
 ('00000000-0000-0000-0000-00000000000d'),('00000000-0000-0000-0000-00000000000e');
set role authenticated;

-- parent A
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
\echo --- expect FAIL: profile without accepting terms
insert into profiles(id,role,display_name) values (auth.uid(),'parent','Parent A');
insert into profiles(id,role,display_name,terms_accepted_at) values (auth.uid(),'parent','Parent A',now());
insert into athletes(id,owner_id,first_name,last_initial,birth_year,gender) values ('11111111-1111-1111-1111-111111111111',auth.uid(),'Max','B',2014,'boys');
\echo --- expect FAIL: clients cannot insert clips directly (server inserts after AI moderation)
insert into posts(athlete_id,author_id,video_path) values ('11111111-1111-1111-1111-111111111111',auth.uid(),'a/0.mp4');
set role postgres; -- stands in for the server's service-role insert
insert into posts(id,athlete_id,author_id,video_path,visibility) values
 ('22222222-2222-2222-2222-222222222221','11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-00000000000a','a/1.mp4','public'),
 ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-00000000000a','a/2.mp4','private');
select 'owner sees (expect 2)', count(*) from posts;
\echo --- expect FAIL: profanity in caption (blocked even for the server)
insert into posts(athlete_id,author_id,video_path,caption) values ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-00000000000a','a/3.mp4','what the FUCK a goal');
\echo --- expect FAIL: asking for off-platform contact
insert into posts(athlete_id,author_id,video_path,caption) values ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-00000000000a','a/3.mp4','snap me for more');
insert into posts(athlete_id,author_id,video_path,caption) values ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-00000000000a','a/3.mp4','Hat trick vs Middlesex! Classic finish');
set role authenticated;
select 'clean caption accepted (expect 3)', count(*) from posts;
\echo --- expect FAIL: self-verify
update profiles set coach_verified=true where id=auth.uid();
\echo --- expect FAIL: self-unban style edit of is_admin
update profiles set is_admin=true where id=auth.uid();

-- stranger B
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
insert into profiles(id,role,display_name,terms_accepted_at) values (auth.uid(),'parent','Stranger B',now());
select 'stranger sees public only (expect 2)', count(*) from posts;
\echo --- expect FAIL: stranger posts on another family athlete
insert into posts(athlete_id,author_id,video_path) values ('11111111-1111-1111-1111-111111111111',auth.uid(),'b/x.mp4');
insert into comments(post_id,user_id,body) values ('22222222-2222-2222-2222-222222222221',auth.uid(),'nice goal');
\echo --- expect FAIL: comment on private post
insert into comments(post_id,user_id,body) values ('22222222-2222-2222-2222-222222222222',auth.uid(),'sneaky');

-- A blocks B
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
insert into blocks(blocker_id,blocked_id) values (auth.uid(),'00000000-0000-0000-0000-00000000000b');
select 'A no longer sees B comment (expect 0)', count(*) from comments;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
select 'B no longer sees A clips (expect 0)', count(*) from posts;
select 'B no longer sees A athlete (expect 0)', count(*) from athletes;
\echo --- expect FAIL: B comments after being blocked
insert into comments(post_id,user_id,body) values ('22222222-2222-2222-2222-222222222221',auth.uid(),'hello again');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
delete from blocks where blocked_id='00000000-0000-0000-0000-00000000000b';

-- coach C
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false);
insert into profiles(id,role,display_name,terms_accepted_at) values (auth.uid(),'coach','Coach C',now());
\echo --- expect FAIL: coach creates athlete
insert into athletes(owner_id,first_name,last_initial,birth_year,gender) values (auth.uid(),'X','Y',2014,'boys');
insert into teams(id,coach_id,club_name,team_name,birth_year,gender,level,town) values ('33333333-3333-3333-3333-333333333333',auth.uid(),'SHSC','2014 Blue',2014,'boys','travel','Huntington');
insert into openings(id,team_id,kind) values ('44444444-4444-4444-4444-444444444444','33333333-3333-3333-3333-333333333333','tryout');
select 'coach before interest (expect 2)', count(*) from posts;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
insert into interests(opening_id,athlete_id,sender_id,note) values ('44444444-4444-4444-4444-444444444444','11111111-1111-1111-1111-111111111111',auth.uid(),'hi');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false);
select 'coach after interest sees private (expect 3)', count(*) from posts;
update interests set status='invited', coach_reply='Come Tuesday 6pm' where athlete_id='11111111-1111-1111-1111-111111111111';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
select 'stranger sees interest (expect 0)', count(*) from interests;

-- reports: 3 hides
insert into reports(post_id,reporter_id,reason) values ('22222222-2222-2222-2222-222222222221',auth.uid(),'r1');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false);
insert into reports(post_id,reporter_id,reason) values ('22222222-2222-2222-2222-222222222221',auth.uid(),'r2');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',false);
insert into profiles(id,role,display_name,terms_accepted_at) values (auth.uid(),'parent','D',now());
insert into reports(post_id,reporter_id,reason) values ('22222222-2222-2222-2222-222222222221',auth.uid(),'r3');
select 'D after 3 reports (expect 1)', count(*) from posts;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
\echo --- expect FAIL: owner unhides
update posts set hidden=false where id='22222222-2222-2222-2222-222222222221';

-- admin E bans A
set role postgres;
insert into profiles(id,role,display_name,terms_accepted_at,is_admin) values ('00000000-0000-0000-0000-00000000000e','coach','Admin',now(),true);
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000e',false);
select 'admin sees reports (expect 3)', count(*) from reports;
select public.admin_ban_user('00000000-0000-0000-0000-00000000000a', true);
select 'open reports after ban (expect 0)', count(*) from reports where not resolved;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',false);
select 'D sees banned user clips (expect 0)', count(*) from posts;
\echo --- expect FAIL: non-admin bans
select public.admin_ban_user('00000000-0000-0000-0000-00000000000b', true);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
\echo --- expect FAIL: banned user comments
insert into comments(post_id,user_id,body) values ('22222222-2222-2222-2222-222222222221',auth.uid(),'still here');
\echo --- expect FAIL: banned user unbans self
update profiles set banned=false where id=auth.uid();

set role anon;
select set_config('request.jwt.claim.sub','',false);
select 'anon sees (expect 0, owner banned)', count(*) from posts;

-- storage: video files follow post visibility
set role postgres;
grant usage on schema storage to anon, authenticated; grant select on storage.objects to anon, authenticated;
update profiles set banned=false where id='00000000-0000-0000-0000-00000000000a';
update posts set hidden=false;
insert into storage.objects(bucket_id,name) values ('clips','00000000-0000-0000-0000-00000000000a/1.mp4'),('clips','00000000-0000-0000-0000-00000000000a/2.mp4');
update posts set video_path='00000000-0000-0000-0000-00000000000a/1.mp4' where id='22222222-2222-2222-2222-222222222221';
update posts set video_path='00000000-0000-0000-0000-00000000000a/2.mp4' where id='22222222-2222-2222-2222-222222222222';
set role anon;
select set_config('request.jwt.claim.sub','',false);
select 'anon can fetch public video only (expect 1)', count(*) from storage.objects;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
select 'owner can fetch both videos (expect 2)', count(*) from storage.objects;
