-- Sign-up with a school access code. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

create schema t;
grant usage on schema t to anon, authenticated;
create function t.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
create function t.fails(sql text, msg text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then raise notice 'ok: % (%)', msg, sqlerrm; return; end;
  raise exception 'FAIL: % (expected an error, got none)', msg;
end $$;

grant execute on all functions in schema t to anon, authenticated;

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('e0000000-0000-0000-0000-000000000000', 'school-e', 'School E', 'pending');
insert into public.school_settings (school_id, key, value) values
  ('a0000000-0000-0000-0000-000000000000', 'signupCode',
   jsonb_build_object('hash', encode(sha256(convert_to('GOLDEN-EAGLE', 'UTF8')), 'hex'))),
  ('e0000000-0000-0000-0000-000000000000', 'signupCode',
   jsonb_build_object('hash', encode(sha256(convert_to('PENDING', 'UTF8')), 'hex')));

set role anon;
select t.ok(public.check_signup_code('school-a', 'GOLDEN-EAGLE'), 'Correct code checks out');
select t.ok(public.check_signup_code('school-a', '  GOLDEN-EAGLE  '), 'Code check ignores surrounding spaces');
select t.ok(not public.check_signup_code('school-a', 'wrong'), 'Wrong code is rejected');
select t.ok(not public.check_signup_code('school-e', 'PENDING'), 'Code for a pending school is rejected');
select t.ok(not public.check_signup_code('nope', 'GOLDEN-EAGLE'), 'Unknown school is rejected');
reset role;

-- What supabase.auth.signUp() does on the server.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'cadet@example.com',
   '{"school_slug":"school-a","signup_code":"GOLDEN-EAGLE","profile":{"full_name":"Doe, Jane","company":"Alpha","rank":"CPV","account_type":"cadet"}}');
select t.ok((select count(*) from public.profiles where user_id = '00000000-0000-0000-0000-000000000001'
             and school_id = 'a0000000-0000-0000-0000-000000000000' and role = 'cadet'
             and not approved and full_name = 'DOE, JANE' and company = 'Alpha') = 1,
            'Valid sign-up creates an unapproved cadet profile in that school');
select t.ok((select not (raw_user_meta_data ? 'signup_code') from auth.users
             where id = '00000000-0000-0000-0000-000000000001'), 'Access code is not stored on the account');

select t.fails($$insert into auth.users (email, raw_user_meta_data) values ('x@example.com',
  '{"school_slug":"school-a","signup_code":"wrong"}')$$, 'Sign-up with a wrong code is refused');
select t.fails($$insert into auth.users (email, raw_user_meta_data) values ('y@example.com',
  '{"school_slug":"school-e","signup_code":"PENDING"}')$$, 'Sign-up into a pending school is refused');

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000002', 'forger@example.com',
   '{"verified_school_id":"a0000000-0000-0000-0000-000000000000","school_id":"a0000000-0000-0000-0000-000000000000"}');
select t.ok((select count(*) from public.profiles where user_id = '00000000-0000-0000-0000-000000000002') = 0,
            'A forged school id without a code creates no profile');

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000003', 'boss@example.com',
   '{"school_slug":"school-a","signup_code":"GOLDEN-EAGLE","profile":{"full_name":"Boss, Big","role":"senior_army_instructor","approved":true}}');
select t.ok((select role = 'cadet' and not approved from public.profiles
             where user_id = '00000000-0000-0000-0000-000000000003'),
            'Sign-up cannot choose its own role or approval');
