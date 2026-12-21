-- DD 3200: instructors upload and see only their own; the district's people
-- see all of the district's; files open only through one-time tickets issued
-- under the caller's own row-level security. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, branch, status) values
  ('a0000000-0000-0000-0000-000000000001', 'lincoln', 'Lincoln High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'harbor', 'Harbor High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000003', 'elsewhere', 'Elsewhere High School', 'army', 'active');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c1', 'commander@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c2', 'staff@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c9', 'other-district@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');
select t.user('00000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000001', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000021', 'a0000000-0000-0000-0000-000000000002', 'army_instructor');
select t.user('00000000-0000-0000-0000-000000000031', 'a0000000-0000-0000-0000-000000000003', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000019', 'a0000000-0000-0000-0000-000000000001', 'battalion_commander');
update auth.users set email = id::text || '@example.test' where email is null;
grant usage on schema t to service_role;
grant execute on all functions in schema t to service_role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select set_config('t.dist', public.create_network('jrotc_command', 'Broward District', null, null, 'district')::text, false);
select set_config('t.other', public.create_network('jrotc_command', 'Other District', null, null, 'district')::text, false);
select public.network_add_member(current_setting('t.dist')::uuid, 'commander@cadetcadre.example', 'network_admin');
select public.network_add_member(current_setting('t.dist')::uuid, 'staff@cadetcadre.example');
select public.network_add_member(current_setting('t.other')::uuid, 'other-district@cadetcadre.example', 'network_admin');
reset role;
set role service_role;
select public.place_school('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.dist')::uuid);
select public.place_school('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.dist')::uuid);
select public.place_school('a0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.other')::uuid);
reset role;

-- ── Instructors upload their own ───────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-000000000011');
insert into public.dd3200_forms (file_key, file_name)
values ('private/00000000-0000-0000-0000-000000000011/dd3200/a.pdf', 'Lin DD3200 2026.pdf');
select t.ok((select school_id = 'a0000000-0000-0000-0000-000000000001' from public.dd3200_forms), 'an instructor uploads their DD 3200');
select t.fails($$ insert into public.dd3200_forms (file_key, file_name)
  values ('private/00000000-0000-0000-0000-000000000021/dd3200/b.pdf', 'not mine.pdf') $$,
  'a row can''t point at someone else''s file');
select t.fails($$ insert into public.dd3200_forms (file_key, file_name)
  values ('documents/x.pdf', 'public.pdf') $$, 'or at a file outside private storage');
insert into public.dd3200_forms (user_id, file_key, file_name)
values ('00000000-0000-0000-0000-000000000021', 'private/00000000-0000-0000-0000-000000000011/dd3200/c.pdf', 'for B.pdf');
select t.ok((select user_id = '00000000-0000-0000-0000-000000000011' from public.dd3200_forms where file_name = 'for B.pdf'),
  'naming someone else as the owner is ignored: the uploader owns the row');
delete from public.dd3200_forms where file_name = 'for B.pdf';
select set_config('t.form', (select id::text from public.dd3200_forms), false);
select set_config('t.ticket', public.private_file_ticket('dd3200', current_setting('t.form')::uuid), false);
select t.ok(length(current_setting('t.ticket')) = 64, 'the instructor can open their own form');

select t.as('00000000-0000-0000-0000-000000000021');
insert into public.dd3200_forms (file_key, file_name)
values ('private/00000000-0000-0000-0000-000000000021/dd3200/b.pdf', 'Ward DD3200.pdf');
select t.ok((select count(*) = 1 from public.dd3200_forms), 'another instructor sees only their own');
select t.fails($$ select public.private_file_ticket('dd3200', current_setting('t.form')::uuid) $$,
  'and can''t open someone else''s');
select t.ok(t.rows($$ delete from public.dd3200_forms where id = current_setting('t.form')::uuid $$) = 0,
  'or delete it');

select t.as('00000000-0000-0000-0000-000000000019');
select t.fails($$ insert into public.dd3200_forms (file_key, file_name)
  values ('private/00000000-0000-0000-0000-000000000019/dd3200/x.pdf', 'cadet.pdf') $$, 'cadets don''t upload a DD 3200');
select t.ok((select count(*) = 0 from public.dd3200_forms), 'and see none');

-- ── The district sees its instructors' forms ──────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000c2');
select t.ok((select count(*) = 2 from public.dd3200_forms), 'District Staff sees every form in the district');
select t.ok(length(public.private_file_ticket('dd3200', current_setting('t.form')::uuid)) = 64, 'and can open them');
select t.ok((select count(*) = 2 and count(form_id) = 2 from public.district_dd3200(current_setting('t.dist')::uuid)),
  'the district list shows each instructor with their newest form');
select t.ok(t.rows($$ delete from public.dd3200_forms $$) = 0, 'the district can''t delete instructors'' forms');

select t.as('00000000-0000-0000-0000-0000000000c9');
select t.ok((select count(*) = 0 from public.dd3200_forms), 'another district sees none of them');
select t.fails($$ select * from public.district_dd3200(current_setting('t.dist')::uuid) $$, 'or the list');

select t.as('00000000-0000-0000-0000-0000000000aa');
select t.ok((select count(*) = 0 from public.dd3200_forms), 'CadetCadre platform admins don''t see personnel forms');
reset role;

-- ── Tickets ───────────────────────────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-000000000011');
select t.fails($$ select * from public.take_private_file_ticket(current_setting('t.ticket')) $$, 'only the Worker trades tickets');
select t.fails($$ select public.private_file_ticket('nope', current_setting('t.form')::uuid) $$, 'unknown kinds are refused');
reset role;
set role service_role;
select t.ok((select file_key = 'private/00000000-0000-0000-0000-000000000011/dd3200/a.pdf'
             from public.take_private_file_ticket(current_setting('t.ticket'))), 'the Worker trades a ticket for the file');
select t.ok((select count(*) = 0 from public.take_private_file_ticket(current_setting('t.ticket'))), 'a ticket works once');
reset role;
update app.private_file_tickets set expires_at = now() - interval '1 second';
select set_config('t.old', (select token from app.private_file_tickets limit 1), false);
set role service_role;
select t.ok((select count(*) = 0 from public.take_private_file_ticket(current_setting('t.old'))), 'an expired ticket is refused');
reset role;

-- Own delete works.
set role authenticated;
select t.as('00000000-0000-0000-0000-000000000011');
select t.ok(t.rows($$ delete from public.dd3200_forms where id = current_setting('t.form')::uuid $$) = 1, 'an instructor deletes their own');
reset role;
