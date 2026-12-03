-- "Request your school" sign-up and platform-admin review. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active');

set role anon;
select t.ok(public.school_slug_available('lincoln-hs'), 'A free address is available');
select t.ok(not public.school_slug_available('school-a'), 'A taken address is not available');
select t.ok(not public.school_slug_available('www'), 'A reserved address is not available');
select t.ok(not public.school_slug_available('Bad Slug'), 'A malformed address is not available');
select t.ok(not public.school_slug_available('a'), 'A one-letter address is not available');
select t.ok(not public.school_slug_available('ends-'), 'An address ending in a dash is not available');
reset role;

-- What supabase.auth.signUp() does on the server.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'sai@lincoln.example',
   '{"school_request":{"name":"Lincoln High School","slug":"Lincoln-HS","branch":"army","city":"Springfield","state":"IL","district_name":"Springfield USD","cadet_count":"140","message":"Hi"},
     "profile":{"full_name":"Smith, Pat","phone":"555-0100","title":"Senior Army Instructor"}}');

select t.ok((select status = 'pending' and name = 'Lincoln High School' and city = 'Springfield'
             from public.schools where slug = 'lincoln-hs'), 'Request creates a pending school');
select t.ok((select role = 'senior_army_instructor' and approved and full_name = 'SMITH, PAT'
             from public.profiles where user_id = '00000000-0000-0000-0000-0000000000f1'),
            'Requester becomes the school''s senior instructor');
select t.ok((select contact_email = 'sai@lincoln.example' and cadet_count = 140 and district_name = 'Springfield USD'
             from public.school_requests r join public.schools s on s.id = r.school_id where s.slug = 'lincoln-hs'),
            'Request details are recorded');

select t.fails($$insert into auth.users (email, raw_user_meta_data) values ('x@example.com',
  '{"school_request":{"name":"Copy","slug":"lincoln-hs"},"profile":{"full_name":"X Y"}}')$$,
  'A second request for a taken address is refused');
select t.fails($$insert into auth.users (email, raw_user_meta_data) values ('y@example.com',
  '{"school_request":{"name":"Admin","slug":"admin"},"profile":{"full_name":"X Y"}}')$$,
  'A request for a reserved address is refused');
select t.fails($$insert into auth.users (email, raw_user_meta_data) values ('z@example.com',
  '{"school_request":{"name":"Navy School","slug":"navy-school","branch":"space"},"profile":{"full_name":"X Y"}}')$$,
  'A request with an unknown branch is refused');

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f2', 'forger@example.com',
   '{"school_request":{"name":"Forged School","slug":"forged"},"school_founder":true,"profile":{"full_name":"Forge, R"}}');
select t.ok((select count(*) from public.profiles where user_id = '00000000-0000-0000-0000-0000000000f2'
             and role = 'senior_army_instructor') = 1, 'Founder flag comes from the trigger, not the client (still a normal request)');

-- Pending school: the founder can see the request but has no access level.
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000f1');
select t.ok(coalesce(app.my_level(), 0) = 0, 'Founder of a pending school has no access yet');
select t.ok((select count(*) from public.school_requests) = 1, 'Founder sees their own request');
select t.ok((select count(*) from public.schools where slug = 'lincoln-hs') = 1, 'Founder sees their pending school');
select t.fails($$select public.review_school_request((select id from public.schools where slug = 'lincoln-hs'), true)$$,
  'Founder cannot approve their own school');
reset role;

set role anon;
select t.ok((select count(*) from public.schools where slug = 'lincoln-hs') = 0, 'Pending schools are not public');
reset role;

-- Platform admin reviews.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select t.ok(public.is_platform_admin(), 'Platform admin is recognized');
select t.ok((select count(*) from public.school_requests) = 2, 'Platform admin sees every request');
select public.review_school_request((select id from public.schools where slug = 'lincoln-hs'), true, 'Verified by phone');
select public.review_school_request((select id from public.schools where slug = 'forged'), false);
select t.fails($$select public.review_school_request((select id from public.schools where slug = 'lincoln-hs'), true)$$,
  'An already-reviewed request cannot be reviewed again');
reset role;

select t.ok((select status from public.schools where slug = 'lincoln-hs') = 'active', 'Approved school is active');
select t.ok((select status from public.schools where slug = 'forged') = 'declined', 'Declined school is declined');
select t.ok((select reviewed_by = '00000000-0000-0000-0000-0000000000aa' and decision_note = 'Verified by phone'
             from public.school_requests r join public.schools s on s.id = r.school_id where s.slug = 'lincoln-hs'),
            'Review is recorded');

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000f1');
select t.ok(app.my_level() = 100, 'Founder gets senior instructor access once approved');
reset role;
