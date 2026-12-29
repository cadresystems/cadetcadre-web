-- The gaps closed by *_security_hardening.sql. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1
insert into public.schools (id, slug, name, status) values
  ('a1000000-0000-0000-0000-000000000000', 'hard-a', 'School A', 'active'),
  ('b1000000-0000-0000-0000-000000000000', 'hard-b', 'School B', 'active');
select t.user('a1000000-0000-0000-0000-0000000000a1', 'a1000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('a1000000-0000-0000-0000-0000000000a2', 'a1000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
select t.user('b1000000-0000-0000-0000-0000000000b1', 'b1000000-0000-0000-0000-000000000000', 'senior_army_instructor');

insert into public.special_teams (school_id, key, name, leadership, commander_emails, internal_notes) values
  ('a1000000-0000-0000-0000-000000000000', 'raiders', 'Raiders',
   '[{"name":"DOE, JANE","rank":"C/SGT","teamRole":"Commander","email":"jane.doe@example.com"}]',
   '{jane.doe@example.com}', 'private note');
insert into public.events (school_id, title, date, is_private) values
  ('a1000000-0000-0000-0000-000000000000', 'Open house', '2027-01-10', false),
  ('a1000000-0000-0000-0000-000000000000', 'Command meeting', '2027-01-11', true);
insert into public.school_settings (school_id, key, value) values
  ('a1000000-0000-0000-0000-000000000000', 'meetingLogsSheet', '{"sheetId":"x"}'),
  ('a1000000-0000-0000-0000-000000000000', 'companies', '["Alpha"]'),
  ('a1000000-0000-0000-0000-000000000000', 'signupCode',
   jsonb_build_object('hash', encode(sha256(convert_to('RIGHT-CODE', 'UTF8')), 'hex')));

-- Visitors
set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select t.ok((select leadership_public #>> '{0,name}' from public.special_teams) = 'DOE, JANE', 'visitors still see team leaders'' names');
select t.ok((select leadership_public::text from public.special_teams) not like '%@%', 'visitors do not see team leaders'' emails');
select t.fails('select leadership from public.special_teams', 'visitors cannot select the raw leadership column');
select t.fails('select commander_emails from public.special_teams', 'visitors cannot select commander emails');
select t.fails('select internal_notes from public.special_teams', 'visitors cannot select internal notes');
select t.ok((select count(*) from public.events) = 1, 'visitors see public events only');
select t.ok((select count(*) from public.school_settings where key = 'companies') = 1, 'visitors still read public settings');
select t.ok((select count(*) from public.school_settings where key = 'meetingLogsSheet') = 0, 'visitors cannot read the meeting-log sheet id');
select t.fails('select * from public.org_members(gen_random_uuid())', 'visitors cannot call member functions');

-- Sign-up codes
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.5"}', false);
select t.ok(public.check_signup_code('hard-a', 'RIGHT-CODE'), 'the right code works');
select count(*) from (select public.check_signup_code('hard-a', 'guess-' || g) from generate_series(1, 30) g) x;
select t.fails($$select public.check_signup_code('hard-a', 'guess-31')$$, 'after 30 wrong codes that address has to wait');
select t.ok(public.check_signup_code('hard-b', 'x') = false, 'another school is counted separately');
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.6"}', false);
select t.ok(public.check_signup_code('hard-a', 'RIGHT-CODE'), 'another address is not affected');
select set_config('request.headers', '', false);

-- Members
set role authenticated;
select t.as('a1000000-0000-0000-0000-0000000000a2');
select t.ok((select count(*) from public.events where school_id = 'a1000000-0000-0000-0000-000000000000') = 1, 'a cadet does not see private events');
select t.as('a1000000-0000-0000-0000-0000000000a1');
select t.ok((select count(*) from public.events where school_id = 'a1000000-0000-0000-0000-000000000000') = 2, 'the instructor sees private events');
select t.as('b1000000-0000-0000-0000-0000000000b1');
select t.ok((select count(*) from public.events where school_id = 'a1000000-0000-0000-0000-000000000000') = 1, 'another school''s instructor does not see them');
select t.fails($$update public.service_hours set total_hours = 99$$, 'columns outside the grant cannot be updated');
reset role;

-- Login email -> profile email, and the Worker's two-step question
select set_config('request.jwt.claims', '', false);
update auth.users set email = 'New.Address@example.com' where id = 'a1000000-0000-0000-0000-0000000000a2';
select t.ok((select email from public.profiles where user_id = 'a1000000-0000-0000-0000-0000000000a2') = 'new.address@example.com', 'the profile follows the login email');
select t.ok(not public.two_step_required_of('a1000000-0000-0000-0000-0000000000a2'), 'a plain cadet does not need two-step');
insert into auth.mfa_factors (user_id) values ('a1000000-0000-0000-0000-0000000000a2');
select t.ok(public.two_step_required_of('a1000000-0000-0000-0000-0000000000a2'), 'a cadet who turned two-step on must pass it');
