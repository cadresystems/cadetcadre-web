-- Army annual compliance checklist: the district sets the items, Army units
-- start blank and check off their part, the district checks off its part and
-- sees everyone's progress. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, branch, status) values
  ('a0000000-0000-0000-0000-000000000001', 'lincoln', 'Lincoln High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'harbor', 'Harbor High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000003', 'bay', 'Bay High School', 'navy', 'active'),
  ('a0000000-0000-0000-0000-000000000004', 'elsewhere', 'Elsewhere High School', 'army', 'active');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c1', 'commander@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c2', 'staff@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c9', 'other-district@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');
select t.user('00000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000001', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000012', 'a0000000-0000-0000-0000-000000000001', 'battalion_commander');
select t.user('00000000-0000-0000-0000-000000000013', 'a0000000-0000-0000-0000-000000000001', 's1_adjutant');
select t.user('00000000-0000-0000-0000-000000000014', 'a0000000-0000-0000-0000-000000000001', 'cadet');
select t.user('00000000-0000-0000-0000-000000000021', 'a0000000-0000-0000-0000-000000000002', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000031', 'a0000000-0000-0000-0000-000000000003', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000041', 'a0000000-0000-0000-0000-000000000004', 'senior_army_instructor');
update auth.users set email = id::text || '@example.test' where email is null;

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
select public.place_school('a0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.dist')::uuid);
select public.place_school('a0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.other')::uuid);
reset role;
-- The S1 gets the new permission; the plain cadet doesn't.
select t.grant('a0000000-0000-0000-0000-000000000001', 's1_adjutant', 'work_compliance');

-- ── The district sets up the year ─────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000c2');
insert into public.compliance_items (network_id, school_year, section, title, checked_by, sort) values
  (current_setting('t.dist')::uuid, 2026, 'Supply', 'Annual inventory signed', 'unit', 1),
  (current_setting('t.dist')::uuid, 2026, 'Supply', 'Hand receipt reviewed', 'district', 2),
  (current_setting('t.dist')::uuid, 2026, 'Admin', 'Unit report submitted', 'either', 3);
select t.ok((select count(*) = 3 from public.compliance_items), 'District Staff adds the year''s items');
select t.fails($$ insert into public.compliance_items (network_id, school_year, title)
  values (current_setting('t.dist')::uuid, 2026, ' annual INVENTORY signed') $$, 'no duplicate items in a year');
select set_config('t.inv', (select id::text from public.compliance_items where title = 'Annual inventory signed'), false);
select set_config('t.hr', (select id::text from public.compliance_items where title = 'Hand receipt reviewed'), false);
select set_config('t.ur', (select id::text from public.compliance_items where title = 'Unit report submitted'), false);
select t.ok((select count(*) = 2 and sum(items) = 6 and sum(done) = 0
             from public.district_compliance(current_setting('t.dist')::uuid, 2026)),
  'each Army unit starts the year blank (the Navy unit has no checklist)');

select t.as('00000000-0000-0000-0000-0000000000c9');
select t.ok((select count(*) = 0 from public.compliance_items), 'another district sees none of it');
select t.fails($$ insert into public.compliance_items (network_id, school_year, title)
  values (current_setting('t.dist')::uuid, 2026, 'Sneaky') $$, 'or adds to it');
select t.fails($$ select * from public.district_compliance(current_setting('t.dist')::uuid, 2026) $$, 'or sees the progress');

-- ── The unit fills out its part ───────────────────────────────────────────
select t.as('00000000-0000-0000-0000-000000000011');
select t.ok((select count(*) = 3 from public.compliance_items), 'the SAI sees the district''s items');
select t.ok((select count(*) = 1 from public.my_compliance_districts()), 'and which district they come from');
insert into public.compliance_checks (item_id, school_id, done) values (current_setting('t.inv')::uuid, 'a0000000-0000-0000-0000-000000000001', true);
select t.ok((select done_by = '00000000-0000-0000-0000-000000000011' and done_at is not null and network_id = current_setting('t.dist')::uuid
             from public.compliance_checks), 'the SAI checks off a unit item, stamped with who and when');
select t.fails($$ insert into public.compliance_checks (item_id, school_id, done)
  values (current_setting('t.hr')::uuid, 'a0000000-0000-0000-0000-000000000001', true) $$,
  'but not an item only the district checks');
select t.fails($$ insert into public.compliance_checks (item_id, school_id, done)
  values (current_setting('t.inv')::uuid, 'a0000000-0000-0000-0000-000000000002', true) $$,
  'or another unit''s checklist');

select t.as('00000000-0000-0000-0000-000000000013');
insert into public.compliance_checks (item_id, school_id, done, note)
values (current_setting('t.ur')::uuid, 'a0000000-0000-0000-0000-000000000001', false, 'Draft with the SAI');
select t.ok((select count(*) = 2 from public.compliance_checks), 'a cadet with the permission works on it too');
select t.as('00000000-0000-0000-0000-000000000012');
update public.compliance_checks set done = true where item_id = current_setting('t.ur')::uuid;
select t.ok((select done and done_by = '00000000-0000-0000-0000-000000000012' and note = 'Draft with the SAI'
             from public.compliance_checks where item_id = current_setting('t.ur')::uuid),
  'the Battalion Commander (Administrator) checks it off');

select t.as('00000000-0000-0000-0000-000000000014');
select t.ok((select count(*) = 0 from public.compliance_items), 'other cadets don''t see the checklist');
select t.fails($$ insert into public.compliance_checks (item_id, school_id, done)
  values (current_setting('t.hr')::uuid, 'a0000000-0000-0000-0000-000000000001', true) $$, 'or work on it');

select t.as('00000000-0000-0000-0000-000000000021');
select t.ok((select count(*) = 0 from public.compliance_checks), 'another unit doesn''t see Lincoln''s answers');
select t.ok(t.rows($$ update public.compliance_checks set done = false $$) = 0, 'or change them');

select t.as('00000000-0000-0000-0000-000000000031');
select t.ok((select count(*) = 0 from public.compliance_items), 'a Navy unit has no Army checklist');
select t.ok((select count(*) = 0 from public.my_compliance_districts()), 'or district for it');

select t.as('00000000-0000-0000-0000-000000000011');
select t.fails($$ insert into public.compliance_items (network_id, school_year, title)
  values (current_setting('t.dist')::uuid, 2026, 'My own item') $$, 'units don''t add items');

-- ── The district checks its part and sees progress ────────────────────────
select t.as('00000000-0000-0000-0000-0000000000c1');
insert into public.compliance_checks (item_id, school_id, done) values (current_setting('t.hr')::uuid, 'a0000000-0000-0000-0000-000000000001', true);
select t.ok((select count(*) = 3 from public.compliance_checks), 'the Commander checks off a district item and sees the unit''s answers');
select t.fails($$ insert into public.compliance_checks (item_id, school_id, done)
  values (current_setting('t.inv')::uuid, 'a0000000-0000-0000-0000-000000000002', true) $$,
  'but not a unit-only item');
select t.fails($$ insert into public.compliance_checks (item_id, school_id, done)
  values (current_setting('t.ur')::uuid, 'a0000000-0000-0000-0000-000000000003', true) $$,
  'or a non-Army unit');
select t.ok((select done = 3 and items = 3 from public.district_compliance(current_setting('t.dist')::uuid, 2026)
             where school_name = 'Lincoln High School'), 'Lincoln is 3 of 3');
select t.ok((select done = 0 from public.district_compliance(current_setting('t.dist')::uuid, 2026)
             where school_name = 'Harbor High School'), 'Harbor hasn''t started');
select t.ok((select count(*) = 3 from public.compliance_people(array['00000000-0000-0000-0000-000000000011',
  '00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000021']::uuid[])),
  'names of the people who checked items (not others)');

-- Unchecking clears who and when.
update public.compliance_checks set done = false where item_id = current_setting('t.hr')::uuid;
select t.ok((select done_by is null and done_at is null from public.compliance_checks where item_id = current_setting('t.hr')::uuid),
  'unchecking clears who and when');

-- Changing who checks an item carries over to the answers.
update public.compliance_items set checked_by = 'unit' where id = current_setting('t.hr')::uuid;
select t.ok((select checked_by = 'unit' from public.compliance_checks where item_id = current_setting('t.hr')::uuid),
  'answers follow a change of who checks');
select t.ok(t.rows($$ update public.compliance_checks set done = true where item_id = current_setting('t.hr')::uuid $$) = 0,
  'so the district can''t tick it any more');

-- A new year starts blank; deleting an item deletes its answers.
insert into public.compliance_items (network_id, school_year, title) values (current_setting('t.dist')::uuid, 2027, 'Annual inventory signed');
select t.ok((select sum(done) = 0 and sum(items) = 2 from public.district_compliance(current_setting('t.dist')::uuid, 2027)),
  'next year starts blank');
delete from public.compliance_items where id = current_setting('t.inv')::uuid;
select t.ok((select count(*) = 2 from public.compliance_checks), 'deleting an item deletes its answers');
reset role;

select t.ok('work_compliance' = any(app.permission_keys()), 'the new permission is in the catalog');

-- ── Platform admins (20261221100000) ──────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select t.ok((select count(*) = 2 from public.district_compliance(current_setting('t.dist')::uuid, 2026)),
  'a platform admin sees unit progress');
insert into public.compliance_items (network_id, school_year, title) values (current_setting('t.dist')::uuid, 2026, 'Added by CadetCadre');
select t.ok((select count(*) = 1 from public.compliance_items where title = 'Added by CadetCadre'), 'and can set up items');
reset role;
