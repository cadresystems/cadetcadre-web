-- First/last name kept in step with full_name. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active');

insert into public.roster (id, school_id, full_name) values
  ('10000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'De Almeida, Arthuro'),
  ('10000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Jane Doe');
select t.ok((select first_name = 'ARTHURO' and last_name = 'DE ALMEIDA' from public.roster
             where id = '10000000-0000-0000-0000-000000000001'), 'Insert with "Last, First" splits into first and last');
select t.ok((select first_name = 'JANE' and last_name = 'DOE' from public.roster
             where id = '10000000-0000-0000-0000-000000000002'), 'Insert with "First Last" splits too');

insert into public.roster (id, school_id, full_name, first_name, last_name) values
  ('10000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', '', ' john ', 'smith');
select t.ok((select full_name = 'SMITH, JOHN' and first_name = 'JOHN' from public.roster
             where id = '10000000-0000-0000-0000-000000000003'), 'Insert with first and last builds full_name');

update public.roster set last_name = 'Smith-Jones' where id = '10000000-0000-0000-0000-000000000003';
select t.ok((select full_name = 'SMITH-JONES, JOHN' from public.roster
             where id = '10000000-0000-0000-0000-000000000003'), 'Changing last name rebuilds full_name');

update public.roster set full_name = 'Doe, Janet' where id = '10000000-0000-0000-0000-000000000002';
select t.ok((select first_name = 'JANET' and last_name = 'DOE' from public.roster
             where id = '10000000-0000-0000-0000-000000000002'), 'Older pages that edit full_name keep first/last in step');

-- Sign-up path: the form sends "LAST, FIRST".
insert into public.school_settings (school_id, key, value) values
  ('a0000000-0000-0000-0000-000000000000', 'signupCode',
   jsonb_build_object('hash', encode(sha256(convert_to('CODE', 'UTF8')), 'hex')));
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'cadet@example.com',
   '{"age_13_plus":true,"school_slug":"school-a","signup_code":"CODE","profile":{"full_name":"Doe, Jane","account_type":"cadet"}}');
select t.ok((select first_name = 'JANE' and last_name = 'DOE' and full_name = 'DOE, JANE' from public.profiles
             where user_id = '00000000-0000-0000-0000-000000000001'), 'Sign-up stores first and last name separately');
