\set ON_ERROR_STOP 0
grant usage on schema public to authenticated, anon;
grant all on all tables in schema public to authenticated, anon;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c'),('00000000-0000-0000-0000-00000000000d'),('00000000-0000-0000-0000-00000000000e');
set role authenticated;
-- parent A
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
insert into profiles(id,role,display_name) values (auth.uid(),'parent','Parent A');
insert into athletes(id,owner_id,first_name,last_initial,birth_year,gender) values ('11111111-1111-1111-1111-111111111111',auth.uid(),'Max','B',2014,'boys');
insert into posts(id,athlete_id,author_id,video_path,visibility) values
 ('22222222-2222-2222-2222-222222222221','11111111-1111-1111-1111-111111111111',auth.uid(),'a/1.mp4','public'),
 ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111',auth.uid(),'a/2.mp4','private');
select 'owner sees', count(*) from posts;
\echo --- expect FAIL: parent tries to self-verify
update profiles set coach_verified=true where id=auth.uid();
select 'verified after attempt', coach_verified from profiles where id=auth.uid();
-- stranger B
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
insert into profiles(id,role,display_name) values (auth.uid(),'parent','Stranger B');
select 'stranger sees (expect 1)', count(*) from posts;
\echo --- expect FAIL: stranger posts on Max athlete
insert into posts(athlete_id,author_id,video_path) values ('11111111-1111-1111-1111-111111111111',auth.uid(),'b/x.mp4');
\echo --- stranger tries to make private clip public (expect UPDATE 0)
update posts set visibility='public' where id='22222222-2222-2222-2222-222222222222';
-- coach C
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false);
insert into profiles(id,role,display_name) values (auth.uid(),'coach','Coach C');
\echo --- expect FAIL: coach creates athlete
insert into athletes(owner_id,first_name,last_initial,birth_year,gender) values (auth.uid(),'X','Y',2014,'boys');
insert into teams(id,coach_id,club_name,team_name,birth_year,gender,level,town) values ('33333333-3333-3333-3333-333333333333',auth.uid(),'SHSC','2014 Blue',2014,'boys','travel','Huntington');
insert into openings(id,team_id,kind) values ('44444444-4444-4444-4444-444444444444','33333333-3333-3333-3333-333333333333','tryout');
select 'coach before interest (expect 1)', count(*) from posts;
-- parent A sends interest
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
insert into interests(opening_id,athlete_id,sender_id,note) values ('44444444-4444-4444-4444-444444444444','11111111-1111-1111-1111-111111111111',auth.uid(),'hi');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false);
select 'coach after interest (expect 2)', count(*) from posts;
select 'coach sees interest (expect 1)', count(*) from interests;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
select 'stranger sees interest (expect 0)', count(*) from interests;
-- comment + like
insert into comments(post_id,user_id,body) values ('22222222-2222-2222-2222-222222222221',auth.uid(),'nice goal');
\echo --- expect FAIL: comment on private post
insert into comments(post_id,user_id,body) values ('22222222-2222-2222-2222-222222222222',auth.uid(),'sneaky');
-- 3 reports hide
insert into reports(post_id,reporter_id,reason) values ('22222222-2222-2222-2222-222222222221',auth.uid(),'r1');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000c',false);
insert into reports(post_id,reporter_id,reason) values ('22222222-2222-2222-2222-222222222221',auth.uid(),'r2');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',false);
insert into profiles(id,role,display_name) values (auth.uid(),'parent','D');
insert into reports(post_id,reporter_id,reason) values ('22222222-2222-2222-2222-222222222221',auth.uid(),'r3');
select 'D sees after 3 reports (expect 0)', count(*) from posts;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
select 'owner still sees both (expect 2)', count(*) from posts;
-- comments disabled
update athletes set comments_enabled=false where id='11111111-1111-1111-1111-111111111111';
\echo --- expect FAIL: owner unhides
update posts set hidden=false where id='22222222-2222-2222-2222-222222222221';
set role postgres; update posts set hidden=false where id='22222222-2222-2222-2222-222222222221'; set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000d',false);
\echo --- expect FAIL: comments disabled
insert into comments(post_id,user_id,body) values ('22222222-2222-2222-2222-222222222221',auth.uid(),'hey');
\echo --- anonymous visitor
set role anon;
select set_config('request.jwt.claim.sub','',false);
select 'anon sees (expect 1)', count(*) from posts;
