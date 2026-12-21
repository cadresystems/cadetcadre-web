-- Instructor certifications: own uploads, Army-only Good Teacher Certificate,
-- district visibility, current = expires last, and the 90/30-day reminders.
-- Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, branch, status) values
  ('a0000000-0000-0000-0000-000000000001', 'lincoln', 'Lincoln High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'harbor', 'Harbor High School', 'navy', 'active'),
  ('a0000000-0000-0000-0000-000000000003', 'elsewhere', 'Elsewhere High School', 'army', 'active');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c1', 'commander@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c2', 'staff@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c9', 'other-district@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000b1', 'brigade@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');
select t.user('00000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000001', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000021', 'a0000000-0000-0000-0000-000000000002', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000031', 'a0000000-0000-0000-0000-000000000003', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000019', 'a0000000-0000-0000-0000-000000000001', 'battalion_commander');
update auth.users set email = id::text || '@example.test' where email is null;
grant usage on schema t to service_role;
grant execute on all functions in schema t to service_role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select set_config('t.brigade', public.create_network('jrotc_command', 'South Brigade', null, null, 'brigade')::text, false);
select set_config('t.dist', public.create_network('jrotc_command', 'Broward District', null, current_setting('t.brigade')::uuid, 'district')::text, false);
select set_config('t.other', public.create_network('jrotc_command', 'Other District', null, null, 'district')::text, false);
select public.network_add_member(current_setting('t.dist')::uuid, 'commander@cadetcadre.example', 'network_admin');
select public.network_add_member(current_setting('t.dist')::uuid, 'staff@cadetcadre.example');
select public.network_add_member(current_setting('t.other')::uuid, 'other-district@cadetcadre.example', 'network_admin');
select public.network_add_member(current_setting('t.brigade')::uuid, 'brigade@cadetcadre.example', 'network_admin');
reset role;
set role service_role;
select public.place_school('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.dist')::uuid);
select public.place_school('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.dist')::uuid);
select public.place_school('a0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.other')::uuid);
reset role;

-- ── Uploads ───────────────────────────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-000000000011');
insert into public.instructor_certs (cert_type, expires_on, file_key, file_name)
values ('first_aid', current_date + 60, 'private/00000000-0000-0000-0000-000000000011/cert/a.pdf', 'CPR card.pdf');
select t.ok((select school_id = 'a0000000-0000-0000-0000-000000000001' from public.instructor_certs), 'an instructor uploads a certificate');
insert into public.instructor_certs (cert_type, expires_on, file_key, file_name)
values ('good_teacher', current_date + 20, 'private/00000000-0000-0000-0000-000000000011/cert/b.pdf', 'GTC.pdf');
select t.ok((select count(*) = 2 from public.instructor_certs), 'an Army instructor uploads a Good Teacher Certificate');
select t.fails($$ insert into public.instructor_certs (cert_type, expires_on, file_key, file_name)
  values ('first_aid', current_date + 10, 'private/00000000-0000-0000-0000-000000000021/cert/x.pdf', 'x.pdf') $$,
  'a row can''t point at someone else''s file');
select t.fails($$ insert into public.instructor_certs (cert_type, expires_on, file_key, file_name)
  values ('first_aid', current_date + 10, 'private/00000000-0000-0000-0000-000000000011/dd3200/x.pdf', 'x.pdf') $$,
  'or at a file of another kind');
select t.fails($$ insert into public.instructor_certs (cert_type, issued_on, expires_on, file_key, file_name)
  values ('first_aid', current_date, current_date - 1, 'private/00000000-0000-0000-0000-000000000011/cert/y.pdf', 'y.pdf') $$,
  'a certificate can''t expire before it was issued');
select t.fails($$ insert into public.instructor_certs (cert_type, expires_on, file_key, file_name)
  values ('other', current_date + 10, 'private/00000000-0000-0000-0000-000000000011/cert/z.pdf', 'z.pdf') $$,
  'only the two certificate types');
select set_config('t.fa', (select id::text from public.instructor_certs where cert_type = 'first_aid'), false);
select t.ok(length(public.private_file_ticket('cert', current_setting('t.fa')::uuid)) = 64, 'the instructor opens their own');

select t.as('00000000-0000-0000-0000-000000000021');
select t.fails($$ insert into public.instructor_certs (cert_type, expires_on, file_key, file_name)
  values ('good_teacher', current_date + 200, 'private/00000000-0000-0000-0000-000000000021/cert/g.pdf', 'g.pdf') $$,
  'the Good Teacher Certificate is Army-only');
insert into public.instructor_certs (cert_type, expires_on, file_key, file_name)
values ('first_aid', current_date + 400, 'private/00000000-0000-0000-0000-000000000021/cert/c.pdf', 'Navy CPR.pdf');
select t.ok((select count(*) = 1 from public.instructor_certs), 'another instructor sees only their own');
select t.fails($$ select public.private_file_ticket('cert', current_setting('t.fa')::uuid) $$, 'and can''t open someone else''s');

select t.as('00000000-0000-0000-0000-000000000019');
select t.fails($$ insert into public.instructor_certs (cert_type, expires_on, file_key, file_name)
  values ('first_aid', current_date + 10, 'private/00000000-0000-0000-0000-000000000019/cert/c.pdf', 'c.pdf') $$,
  'cadets don''t upload certificates');
select t.ok((select count(*) = 0 from public.instructor_certs), 'and see none');

-- ── District ──────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000c2');
select t.ok((select count(*) = 3 from public.instructor_certs), 'District Staff sees every certificate in the district');
select t.ok(length(public.private_file_ticket('cert', current_setting('t.fa')::uuid)) = 64, 'and opens them');
select t.ok((select count(*) = 2 from public.district_certs(current_setting('t.dist')::uuid)), 'the district list has both instructors');
select t.ok((select needs_good_teacher and first_aid_expires_on = current_date + 60 and good_teacher_id is not null
             from public.district_certs(current_setting('t.dist')::uuid) where school_name = 'Lincoln High School'),
  'with their current certificates');
select t.ok((select not needs_good_teacher from public.district_certs(current_setting('t.dist')::uuid)
             where school_name = 'Harbor High School'), 'a Navy instructor doesn''t need the Good Teacher Certificate');
select t.ok(t.rows($$ delete from public.instructor_certs $$) = 0, 'the district can''t delete certificates');

select t.as('00000000-0000-0000-0000-0000000000c9');
select t.ok((select count(*) = 0 from public.instructor_certs), 'another district sees none');
select t.fails($$ select * from public.district_certs(current_setting('t.dist')::uuid) $$, 'or the list');
select t.as('00000000-0000-0000-0000-0000000000aa');
select t.ok((select count(*) = 0 from public.instructor_certs), 'platform admins don''t see certificates');
reset role;

-- ── Reminders ─────────────────────────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-000000000011');
select t.fails($$ select * from public.cert_reminders_due() $$, 'only the Worker reads reminders');
select t.fails($$ select public.mark_cert_reminded(current_setting('t.fa')::uuid, 90) $$, 'or marks them');
reset role;

set role service_role;
select t.ok((select count(*) = 2 from public.cert_reminders_due()), 'two certificates are within 90 days');
select t.ok((select stage = 90 from public.cert_reminders_due() where cert_type = 'first_aid'), '60 days out: the 90-day reminder');
select t.ok((select stage = 30 from public.cert_reminders_due() where cert_type = 'good_teacher'), '20 days out: the 30-day reminder');
select t.ok((select district_emails = array['commander@cadetcadre.example', 'staff@cadetcadre.example']
             from public.cert_reminders_due() where cert_type = 'first_aid'),
  'the district''s staff get it too (not the brigade above it)');
select t.ok((select email = '00000000-0000-0000-0000-000000000011@example.test' from public.cert_reminders_due() limit 1),
  'and the instructor');
select public.mark_cert_reminded(cert_id, stage) from public.cert_reminders_due();
select t.ok((select count(*) = 0 from public.cert_reminders_due()), 'a reminder goes out once');
select t.ok((select count(*) = 1 from public.cert_reminders_due(current_date + 30)), 'and the 30-day one comes later');
select t.ok((select count(*) = 0 from public.cert_reminders_due(current_date + 70)), 'nothing for expired certificates');
reset role;

select t.ok((select reminded_90_at is not null and reminded_30_at is not null from public.instructor_certs where cert_type = 'good_teacher'),
  'the 30-day reminder also counts as the 90-day one');

-- A renewal replaces the old certificate, which gets no more reminders.
set role authenticated;
select t.as('00000000-0000-0000-0000-000000000011');
insert into public.instructor_certs (cert_type, expires_on, file_key, file_name)
values ('first_aid', current_date + 730, 'private/00000000-0000-0000-0000-000000000011/cert/new.pdf', 'CPR renewed.pdf');
reset role;
set role service_role;
select t.ok((select count(*) = 0 from public.cert_reminders_due(current_date + 30)), 'a renewal stops the old certificate''s reminders');
reset role;
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000c1');
select t.ok((select first_aid_expires_on = current_date + 730 from public.district_certs(current_setting('t.dist')::uuid)
             where school_name = 'Lincoln High School'), 'and shows as current');
select t.as('00000000-0000-0000-0000-000000000011');
select t.ok(t.rows($$ delete from public.instructor_certs where id = current_setting('t.fa')::uuid $$) = 1, 'instructors delete their own');
reset role;
