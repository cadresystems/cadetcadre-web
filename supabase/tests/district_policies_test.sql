-- Policy letters and DAI MOIs: the Commander uploads, visibility by level,
-- past versions kept and seen only by the district. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, branch, status) values
  ('a0000000-0000-0000-0000-000000000001', 'lincoln', 'Lincoln High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000004', 'elsewhere', 'Elsewhere High School', 'army', 'active');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c1', 'commander@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c2', 'staff@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');
select t.user('00000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000001', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000012', 'a0000000-0000-0000-0000-000000000001', 'army_instructor');
select t.user('00000000-0000-0000-0000-000000000013', 'a0000000-0000-0000-0000-000000000001', 'cadet');
select t.user('00000000-0000-0000-0000-000000000014', 'a0000000-0000-0000-0000-000000000001', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-000000000041', 'a0000000-0000-0000-0000-000000000004', 'senior_army_instructor');
update auth.users set email = id::text || '@example.test' where email is null;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select set_config('t.dist', public.create_network('jrotc_command', 'Broward District', null, null, 'district')::text, false);
select set_config('t.other', public.create_network('jrotc_command', 'Other District', null, null, 'district')::text, false);
select public.network_add_member(current_setting('t.dist')::uuid, 'commander@cadetcadre.example', 'network_admin');
select public.network_add_member(current_setting('t.dist')::uuid, 'staff@cadetcadre.example');
reset role;
set role service_role;
select public.place_school('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.dist')::uuid);
select public.place_school('a0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.other')::uuid);
reset role;

-- ── The Commander uploads ─────────────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000c1');
insert into public.district_docs (network_id, kind, number, title, visibility) values
  (current_setting('t.dist')::uuid, 'policy_letter', 'PL #1', 'Uniform wear', 'everyone'),
  (current_setting('t.dist')::uuid, 'moi', null, 'Instructor evaluations', 'instructors'),
  (current_setting('t.dist')::uuid, 'policy_letter', 'PL #2', 'SAI budget', 'sai');
select set_config('t.pl1', (select id::text from public.district_docs where number = 'PL #1'), false);
select set_config('t.moi', (select id::text from public.district_docs where kind = 'moi'), false);
select set_config('t.pl2', (select id::text from public.district_docs where number = 'PL #2'), false);
insert into public.district_doc_versions (doc_id, file_key, file_name) values
  (current_setting('t.pl1')::uuid, 'private/00000000-0000-0000-0000-0000000000c1/district_doc/a.pdf', 'PL1 v1.pdf'),
  (current_setting('t.moi')::uuid, 'private/00000000-0000-0000-0000-0000000000c1/district_doc/b.pdf', 'MOI.pdf'),
  (current_setting('t.pl2')::uuid, 'private/00000000-0000-0000-0000-0000000000c1/district_doc/c.pdf', 'PL2.pdf');
insert into public.district_doc_versions (doc_id, file_key, file_name, note) values
  (current_setting('t.pl1')::uuid, 'private/00000000-0000-0000-0000-0000000000c1/district_doc/d.pdf', 'PL1 v2.pdf', 'Updated PT uniform');
select t.ok((select v.version = 2 and v.file_name = 'PL1 v2.pdf' from public.district_docs d
             join public.district_doc_versions v on v.id = d.current_version_id where d.id = current_setting('t.pl1')::uuid),
  'a new upload becomes version 2 and the current one');
select set_config('t.v1', (select id::text from public.district_doc_versions where file_name = 'PL1 v1.pdf'), false);
select set_config('t.v2', (select id::text from public.district_doc_versions where file_name = 'PL1 v2.pdf'), false);
select t.fails($$ insert into public.district_doc_versions (doc_id, file_key, file_name)
  values (current_setting('t.pl1')::uuid, 'private/00000000-0000-0000-0000-000000000011/district_doc/x.pdf', 'x.pdf') $$,
  'a version can''t point at someone else''s upload');
select t.ok((select versions = 2 from public.district_doc_list(current_setting('t.dist')::uuid) where id = current_setting('t.pl1')::uuid),
  'the district list counts versions');

select t.as('00000000-0000-0000-0000-0000000000c2');
select t.ok((select count(*) = 4 from public.district_doc_versions), 'District Staff sees every document and version');
select t.ok(length(public.private_file_ticket('district_doc', current_setting('t.v1')::uuid)) = 64, 'and opens past versions');
select t.fails($$ insert into public.district_docs (network_id, kind, title)
  values (current_setting('t.dist')::uuid, 'moi', 'Staff MOI') $$, 'but only the Commander uploads');
select t.ok(t.rows($$ update public.district_docs set visibility = 'everyone' $$) = 0, 'or changes them');

-- ── Schools see them by level ─────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-000000000011');
select t.ok((select count(*) = 3 from public.district_docs), 'the SAI sees all three');
select t.ok((select count(*) = 3 from public.district_doc_list()), 'in the school list too');
select t.ok((select count(*) = 3 from public.district_doc_versions), 'only the current versions');
select t.ok(length(public.private_file_ticket('district_doc', current_setting('t.v2')::uuid)) = 64, 'and opens the current one');
select t.fails($$ select public.private_file_ticket('district_doc', current_setting('t.v1')::uuid) $$, 'but not a past one');
select t.ok(public.my_district_doc_count() = 3, 'the sidebar knows there are documents');

select t.as('00000000-0000-0000-0000-000000000012');
select t.ok((select array_agg(title order by title) = array['Instructor evaluations', 'Uniform wear'] from public.district_docs),
  'an AI sees everyone and instructor documents, not SAI-only');

select t.as('00000000-0000-0000-0000-000000000013');
select t.ok((select array_agg(title) = array['Uniform wear'] from public.district_docs), 'a cadet sees only everyone documents');
select t.fails($$ insert into public.district_docs (network_id, kind, title)
  values (current_setting('t.dist')::uuid, 'moi', 'Cadet MOI') $$, 'and uploads nothing');

select t.as('00000000-0000-0000-0000-000000000014');
select t.ok((select count(*) = 0 from public.district_docs), 'an unapproved account sees none');

select t.as('00000000-0000-0000-0000-000000000041');
select t.ok((select count(*) = 0 from public.district_docs), 'a school in another district sees none');
select t.ok(public.my_district_doc_count() = 0, 'and has no sidebar link');

-- ── Changes ───────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000c1');
update public.district_docs set visibility = 'sai' where id = current_setting('t.pl1')::uuid;
select t.as('00000000-0000-0000-0000-000000000013');
select t.ok((select count(*) = 0 from public.district_docs), 'a cadet loses a document made SAI-only');

select t.as('00000000-0000-0000-0000-0000000000c1');
select t.fails($$ update public.district_docs set current_version_id = (select id from public.district_doc_versions where file_name = 'MOI.pdf')
  where id = current_setting('t.pl1')::uuid $$, 'the current version must be the document''s own');
update public.district_docs set current_version_id = current_setting('t.v1')::uuid where id = current_setting('t.pl1')::uuid;
select t.ok((select current_version_id = current_setting('t.v1')::uuid from public.district_docs where id = current_setting('t.pl1')::uuid),
  'the Commander can go back to a past version');
delete from public.district_doc_versions where id = current_setting('t.v1')::uuid;
select t.ok((select current_version_id = current_setting('t.v2')::uuid from public.district_docs where id = current_setting('t.pl1')::uuid),
  'deleting the current version falls back to the newest one left');
delete from public.district_docs where id = current_setting('t.pl1')::uuid;
select t.ok((select count(*) = 2 from public.district_doc_versions), 'deleting a document deletes its versions');
reset role;

-- ── Platform admins (20261221100000) ──────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select t.ok((select count(*) = 2 from public.district_docs), 'a platform admin sees the district''s documents');
select t.ok((select count(*) = 2 from public.district_doc_list(current_setting('t.dist')::uuid)), 'and the district list');
select t.ok(not public.district_is_member(current_setting('t.dist')::uuid), 'but isn''t one of the district''s people');
select t.as('00000000-0000-0000-0000-0000000000c2');
select t.ok(public.district_is_member(current_setting('t.dist')::uuid), 'District Staff is');
select t.as('00000000-0000-0000-0000-000000000011');
select t.ok((select count(*) = 2 from public.district_doc_list()), 'the school list still shows only the SAI''s own district');
reset role;
