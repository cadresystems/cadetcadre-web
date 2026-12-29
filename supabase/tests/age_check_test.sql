-- Sign-up needs the 13-or-older answer (20261229041000_age_check.sql).
\set ON_ERROR_STOP 1
insert into public.schools (id, slug, name, status) values ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active');
insert into public.school_settings (school_id, key, value) values ('a0000000-0000-0000-0000-000000000000', 'signupCode',
  jsonb_build_object('hash', encode(sha256('EAGLE'::bytea), 'hex')));

select t.fails($$insert into auth.users (email, raw_user_meta_data) values ('a@example.com',
  '{"school_slug":"school-a","signup_code":"EAGLE","profile":{"full_name":"Doe, Jane"}}')$$, 'No answer, no account');
select t.fails($$insert into auth.users (email, raw_user_meta_data) values ('a@example.com',
  '{"age_13_plus":false,"school_slug":"school-a","signup_code":"EAGLE","profile":{"full_name":"Doe, Jane"}}')$$, 'Under 13, no account');
insert into auth.users (email, raw_user_meta_data) values ('a@example.com',
  '{"age_13_plus":true,"school_slug":"school-a","signup_code":"EAGLE","profile":{"full_name":"Doe, Jane"}}');
select t.ok((select count(*) from public.profiles) = 1, '13 or older signs up');
insert into auth.users (email) values ('invited@example.com');
select t.ok(true, 'Accounts made by staff don''t need it');

-- Google / Microsoft
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'kid@example.com');
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000e1');
select t.fails($$select public.complete_signup('{"school_slug":"school-a","signup_code":"EAGLE","profile":{"full_name":"Kid, A"}}')$$,
  'Finishing a Google sign-up needs the answer too');
select public.decline_underage_signup();
reset role;
select t.ok(not exists (select 1 from auth.users where email = 'kid@example.com'), 'Under 13 after Google sign-in: the login is deleted');
select t.as((select user_id::text from public.profiles));
set role authenticated;
select t.fails($$select public.decline_underage_signup()$$, 'A real account can''t be deleted this way');
reset role;
