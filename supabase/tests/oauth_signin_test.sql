-- Finishing sign-up after Google / Microsoft sign-in. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');
insert into public.school_settings (school_id, key, value) values
  ('a0000000-0000-0000-0000-000000000000', 'signupCode', jsonb_build_object('hash', encode(sha256(convert_to('EAGLE', 'UTF8')), 'hex')));
insert into public.organizations (id, school_id, template, name, slug, join_policy) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'club', 'NHS', 'nhs', 'request');
insert into public.org_signup_codes (organization_id, code_hash)
  values ('0a000000-0000-0000-0000-000000000001', app.club_code_hash('NHS-2027'));

-- What a first Google sign-in creates: an auth user with provider metadata only.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'g.user@school-a.org', '{"full_name":"Jane Doe","email_verified":true}'),
  ('00000000-0000-0000-0000-0000000000d2', 'ms.user@school-a.org', '{"name":"Sam Roe"}'),
  ('00000000-0000-0000-0000-0000000000d3', 'club.user@school-a.org', '{"name":"Kim Poe"}');
select t.ok(not exists (select 1 from public.profiles where user_id::text like '00000000-0000-0000-0000-0000000000d%'),
            'Provider sign-in alone makes no profile');

set role anon;
select t.fails($$select public.complete_signup('{"age_13_plus":true,"school_slug":"school-a","signup_code":"EAGLE"}')$$, 'Signed-out callers cannot finish sign-up');
reset role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000d1');
select t.fails($$select public.complete_signup('{"age_13_plus":true,"school_slug":"school-a","signup_code":"WRONG","profile":{"full_name":"Doe, Jane"}}')$$,
               'Wrong unit code is refused');
select t.fails($$select public.complete_signup('{"age_13_plus":true,"school_slug":"school-b","signup_code":"EAGLE","profile":{"full_name":"Doe, Jane"}}')$$,
               'Code from another school is refused');
select t.fails($$select public.complete_signup('{"verified_school_id":"a0000000-0000-0000-0000-000000000000","profile":{"full_name":"Doe, Jane"}}')$$,
               'Forged verified ids are refused');
select t.fails($$select public.complete_signup('{"school_request":{"slug":"new-school","name":"New School"},"profile":{"full_name":"Doe, Jane"}}')$$,
               'Cannot request a school this way');
select public.complete_signup('{"age_13_plus":true,"school_slug":"school-a","signup_code":" EAGLE ","profile":{"account_type":"cadet","full_name":"Doe, Jane","rank":"C/PVT","company":"Alpha"}}');
reset role;
select t.ok((select school_id = 'a0000000-0000-0000-0000-000000000000' and not approved and role = 'cadet'
                    and full_name = 'DOE, JANE' and email = 'g.user@school-a.org' and company = 'Alpha'
             from public.profiles where user_id = '00000000-0000-0000-0000-0000000000d1'),
            'Cadet profile made, unapproved, with the provider email');

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000d1');
select t.fails($$select public.complete_signup('{"age_13_plus":true,"school_slug":"school-a","signup_code":"EAGLE","profile":{"full_name":"Doe, Jane"}}')$$,
               'Cannot sign up twice');
select t.as('00000000-0000-0000-0000-0000000000d2');
select public.complete_signup('{"age_13_plus":true,"school_slug":"school-a","signup_code":"EAGLE","profile":{"account_type":"instructor","full_name":"Roe, Sam","rank":"SFC","position":"Army Instructor"}}');
select t.as('00000000-0000-0000-0000-0000000000d3');
select t.fails($$select public.complete_signup('{"age_13_plus":true,"club_signup":{"age_13_plus":true,"school_slug":"school-a","code":"NHS-2027"},"profile":{"full_name":"K"}}')$$,
               'Club sign-up still needs a name');
select public.complete_signup('{"age_13_plus":true,"club_signup":{"age_13_plus":true,"school_slug":"school-a","code":"nhs-2027"},"profile":{"full_name":"Poe, Kim"}}');
reset role;
select t.ok((select not approved and extra ->> 'accountType' = 'instructor' from public.profiles
             where user_id = '00000000-0000-0000-0000-0000000000d2'), 'Instructor profile made, unapproved');
select t.ok((select extra ->> 'jrotc' = 'false' from public.profiles where user_id = '00000000-0000-0000-0000-0000000000d3')
            and (select status = 'pending' from public.memberships where user_id = '00000000-0000-0000-0000-0000000000d3'),
            'Club member gets a club-only profile and a pending request');

-- Email sign-up through the triggers still works.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'pw@example.com',
   '{"age_13_plus":true,"school_slug":"school-a","signup_code":"EAGLE","profile":{"full_name":"Lee, Pat"}}');
select t.ok((select not approved from public.profiles where user_id = '00000000-0000-0000-0000-0000000000e1'),
            'Email sign-up trigger unchanged');
select t.ok((select not (raw_user_meta_data ? 'signup_code') from auth.users where id = '00000000-0000-0000-0000-0000000000e1'),
            'Code still stripped from the account');
select t.fails($$insert into auth.users (email, raw_user_meta_data) values ('bad@example.com',
  '{"age_13_plus":true,"school_slug":"school-a","signup_code":"nope"}')$$, 'Email sign-up with a wrong code still refused');
