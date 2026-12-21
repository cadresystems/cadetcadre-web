-- A CadetCadre admin runs a school's setup for it; the school's SAI then
-- looks it over once. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');
select t.user('00000000-0000-0000-0000-00000000a001', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-00000000b001', 'b0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select t.ok((public.school_setup_status('a0000000-0000-0000-0000-000000000000') ->> 'as_admin')::boolean
            and (public.school_setup_status('a0000000-0000-0000-0000-000000000000') ->> 'jrotc_lead')::boolean
            and (public.school_setup_status('a0000000-0000-0000-0000-000000000000') ->> 'can_setup')::boolean,
  'an admin runs setup for a school, with the JROTC steps');
select public.save_school_profile('School A High', 'SAHS', '{"contact_email": "jrotc@a.test"}', '{"accent": "#123ABC"}',
  'a0000000-0000-0000-0000-000000000000');
select t.ok((select name = 'School A High' from public.schools where slug = 'school-a'), 'the admin saves the school''s info');
insert into public.school_settings (school_id, key, value)
values ('a0000000-0000-0000-0000-000000000000', 'companies', '{"names": ["Alpha", "Bravo"]}');
select t.ok((select count(*) = 1 from public.school_settings where key = 'companies'), 'the admin saves the companies');
select public.complete_school_setup('a0000000-0000-0000-0000-000000000000');
select t.ok((select setup_completed_at is not null and setup_reviewed_at is null from public.schools where slug = 'school-a'),
  'finishing for them opens the portal, still to be looked over');

-- The SAI sees it marked as set up by CadetCadre, then looks it over.
select t.as('00000000-0000-0000-0000-00000000a001');
select t.ok((public.school_setup_status() ->> 'by_cadetcadre')::boolean and not (public.school_setup_status() ->> 'as_admin')::boolean,
  'the SAI sees "set up by CadetCadre"');
select t.ok((public.school_setup_status('b0000000-0000-0000-0000-000000000000') ->> 'school_id') = 'a0000000-0000-0000-0000-000000000000',
  'an SAI can''t point the wizard at another school');
select public.save_school_profile('School A JROTC', null, '{}', '{}', 'b0000000-0000-0000-0000-000000000000');
select t.ok((select name = 'School B' from public.schools where slug = 'school-b'), 'a school''s p_school is ignored: School B is untouched');
select t.fails($$insert into public.school_settings (school_id, key, value)
  values ('b0000000-0000-0000-0000-000000000000', 'companies', '{}')$$, 'and it can''t write another school''s settings');
select public.complete_school_setup();
select t.ok((select setup_reviewed_at is not null from public.schools where slug = 'school-a'), '"Looks good" marks it looked over');
reset role;
