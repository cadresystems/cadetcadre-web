-- Club-only sign-up with a club's code. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 's1_adjutant');
select t.user('00000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
update public.profiles set extra = '{"jrotc": false}' where user_id = '00000000-0000-0000-0000-0000000000a4';
insert into public.school_admins (school_id, user_id) values ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a4');
insert into public.organizations (id, school_id, template, name, slug, join_policy) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'club', 'NHS', 'nhs', 'request'),
  ('0a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'club', 'Chess', 'chess', 'open'),
  ('0b000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000000', 'club', 'B NHS', 'nhs', 'request');
insert into public.memberships (organization_id, user_id, role, status) values
  ('0a000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 'president', 'active');

-- Setting codes
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a2');  -- NHS president (80)
select public.set_org_signup_code('0a000000-0000-0000-0000-000000000001', 'nhs-2027');
select t.ok(public.org_has_signup_code('0a000000-0000-0000-0000-000000000001'), 'President sets the NHS code');
select t.fails($$select public.set_org_signup_code('0a000000-0000-0000-0000-000000000002', 'chess-club')$$,
               'Cannot set another club''s code');
select t.fails($$select public.set_org_signup_code('0a000000-0000-0000-0000-000000000001', 'abc')$$, 'Codes need 6+ characters');
select t.fails($$select * from public.org_signup_codes$$, 'Nobody reads code hashes directly');
select t.as('00000000-0000-0000-0000-0000000000a4');  -- school admin (activities director)
select public.set_org_signup_code('0a000000-0000-0000-0000-000000000002', 'CHESS-KING');
select t.fails($$select public.set_org_signup_code('0a000000-0000-0000-0000-000000000002', 'NHS-2027')$$,
               'Two clubs at a school cannot share a code');
select t.fails($$select public.set_org_signup_code(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'JROTC-CODE')$$,
               'JROTC has no club code');
reset role;
select t.as('');

set role anon;
select t.ok(public.check_club_code('school-a', ' nhs-2027 ') = 'NHS', 'Code check is case- and space-insensitive and names the club');
select t.ok(public.check_club_code('school-b', 'NHS-2027') is null, 'Code only works at its own school');
select t.ok(public.check_club_code('school-a', 'wrong-code') is null, 'Wrong code: nothing');
reset role;

-- What supabase.auth.signUp() does
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'club@example.com',
   '{"age_13_plus":true,"club_signup":{"age_13_plus":true,"school_slug":"school-a","code":"NHS-2027"},"profile":{"full_name":"Doe, Jane","phone":"5615551234"}}');
select t.ok((select school_id = 'a0000000-0000-0000-0000-000000000000' and not approved and full_name = 'DOE, JANE'
                    and extra ->> 'jrotc' = 'false'
             from public.profiles where user_id = '00000000-0000-0000-0000-0000000000c1'),
            'Club sign-up makes a club-only profile at the club''s school');
select t.ok(not exists (select 1 from public.memberships m join public.organizations o on o.id = m.organization_id
                        where m.user_id = '00000000-0000-0000-0000-0000000000c1' and o.template = 'jrotc'),
            'No JROTC membership');
select t.ok((select status = 'pending' and role = 'member' from public.memberships
             where user_id = '00000000-0000-0000-0000-0000000000c1' and organization_id = '0a000000-0000-0000-0000-000000000001'),
            'Request-to-join club: pending request');
select t.ok((select not (raw_user_meta_data -> 'club_signup' ? 'code') from auth.users
             where id = '00000000-0000-0000-0000-0000000000c1'), 'The code is not stored on the account');

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c2', 'chess@example.com',
   '{"age_13_plus":true,"club_signup":{"age_13_plus":true,"school_slug":"school-a","code":"chess-king"},"profile":{"full_name":"Roe, Sam"}}');
select t.ok((select status from public.memberships where user_id = '00000000-0000-0000-0000-0000000000c2') = 'active',
            'Open club: member at once');

select t.fails($$insert into auth.users (email, raw_user_meta_data) values ('x@example.com',
  '{"age_13_plus":true,"club_signup":{"age_13_plus":true,"school_slug":"school-a","code":"wrong-code"},"profile":{"full_name":"X Y"}}')$$, 'Wrong club code is refused');
select t.fails($$insert into auth.users (email, raw_user_meta_data) values ('y@example.com',
  '{"age_13_plus":true,"club_signup":{"age_13_plus":true,"school_slug":"school-b","code":"NHS-2027"},"profile":{"full_name":"X Y"}}')$$, 'Code from another school is refused');
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c3', 'forge@example.com',
   '{"verified_org_id":"0a000000-0000-0000-0000-000000000001","verified_school_id":"a0000000-0000-0000-0000-000000000000"}');
select t.ok(not exists (select 1 from public.profiles where user_id = '00000000-0000-0000-0000-0000000000c3'),
            'Forged verified ids are ignored');

-- JROTC sign-up still works the same
insert into public.school_settings (school_id, key, value) values
  ('a0000000-0000-0000-0000-000000000000', 'signupCode', jsonb_build_object('hash', encode(sha256(convert_to('EAGLE', 'UTF8')), 'hex')));
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c4', 'cadet@example.com',
   '{"age_13_plus":true,"school_slug":"school-a","signup_code":"EAGLE","profile":{"full_name":"Poe, Al","account_type":"cadet"}}');
select t.ok((select m.status from public.memberships m join public.organizations o on o.id = m.organization_id
             where m.user_id = '00000000-0000-0000-0000-0000000000c4' and o.template = 'jrotc') = 'pending',
            'JROTC sign-up still makes a pending JROTC member');

-- JROTC staff don't see club-only accounts; the club's leader does (through org_members)
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a3');  -- S1 user manager
select t.ok(not exists (select 1 from public.profiles where user_id = '00000000-0000-0000-0000-0000000000c1'),
            'JROTC user managers do not see club-only accounts');
select t.ok(exists (select 1 from public.profiles where user_id = '00000000-0000-0000-0000-0000000000c4'),
            'They still see JROTC applicants');
select t.ok(t.rows($$update public.profiles set approved = true where user_id = '00000000-0000-0000-0000-0000000000c1'$$) = 0,
            'JROTC staff cannot approve a club-only account into JROTC');
select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok(exists (select 1 from public.org_members('0a000000-0000-0000-0000-000000000001')
                    where user_id = '00000000-0000-0000-0000-0000000000c1' and status = 'pending'),
            'NHS president sees the new request');
update public.memberships set status = 'active' where user_id = '00000000-0000-0000-0000-0000000000c1';
select t.as('00000000-0000-0000-0000-0000000000c1');
select t.ok(app.in_org('0a000000-0000-0000-0000-000000000001') and coalesce(app.my_level(), 0) = 0,
            'Approved club member: in the club, no JROTC access');
select t.ok(exists (select 1 from public.profiles where user_id = auth.uid()), 'A club-only member reads their own profile');
reset role;
