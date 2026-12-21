-- Roles above the school: Commander, MPC, Staff. Commander and MPC see the
-- property records of the units under the level; Staff doesn't. Run with
-- supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, branch, status) values
  ('a0000000-0000-0000-0000-000000000001', 'lincoln', 'Lincoln High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'harbor', 'Harbor High School', 'navy', 'active');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c1', 'commander@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c2', 'mpc@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c3', 'staff@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');
insert into public.s2_items (school_id, name, area, serial_number, is_active) values
  ('a0000000-0000-0000-0000-000000000001', 'M1903 drill rifle', 'Arms room', 'DR-001', true),
  ('a0000000-0000-0000-0000-000000000001', 'M1903 drill rifle', 'Arms room', 'DR-002', false),
  ('a0000000-0000-0000-0000-000000000002', 'Navy item', 'Supply', 'NV-1', true);
insert into public.uniform_requests (school_id, cadet_name, item, status) values
  ('a0000000-0000-0000-0000-000000000001', 'Pat Cadet', 'Beret', 'Pending');
insert into public.supply_requests (school_id, requested_by_uid, item, quantity, status) values
  ('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000aa', 'Boot polish', 4, 'Approved');
grant usage on schema t to service_role;
grant execute on all functions in schema t to service_role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select set_config('t.bde', public.create_network('jrotc_command', '6th Brigade', 'army', null, 'brigade')::text, false);
select set_config('t.reg', public.create_network('jrotc_command', 'Broward Regiment', null, current_setting('t.bde')::uuid, 'regiment')::text, false);
select public.network_add_member(current_setting('t.bde')::uuid, 'commander@cadetcadre.example', 'network_admin');
select public.network_add_member(current_setting('t.bde')::uuid, 'mpc@cadetcadre.example', 'network_mpc');
select public.network_add_member(current_setting('t.bde')::uuid, 'staff@cadetcadre.example');
select t.ok((select role = 'network_staff' from public.network_members where user_id = '00000000-0000-0000-0000-0000000000c3'),
  'people are added as Staff by default');
select t.fails($$ select public.network_add_member(current_setting('t.bde')::uuid, 'staff@cadetcadre.example', 'network_viewer') $$,
  'Viewer is gone');
reset role;

set role service_role;
select public.place_school('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.reg')::uuid);
select public.place_school('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.reg')::uuid);
reset role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000c2');
select t.ok((select count(*) = 1 and min(items) = 1 and min(items_retired) = 1 and min(uniform_pending) = 1 and min(supply_approved) = 1
             from public.network_property_units(current_setting('t.bde')::uuid)),
  'the MPC sees the property counts of the Army unit under the regiment, not the Navy one');
select set_config('t.link', (select link_id::text from public.network_property_units(current_setting('t.reg')::uuid)), false);
select t.ok((select count(*) filter (where section = 'item') = 2 and bool_and(name <> 'Pat Cadet')
             from public.network_property_detail(current_setting('t.link')::uuid)),
  'the MPC sees the unit''s property items, and no cadet names');
select t.ok(app.network_staff(current_setting('t.bde')::uuid), 'the MPC can approve units like Staff');
select t.ok(not app.network_admin(current_setting('t.bde')::uuid), 'the MPC cannot manage people');
select t.as('00000000-0000-0000-0000-0000000000c1');
select t.ok((select count(*) = 1 from public.network_property_units(current_setting('t.bde')::uuid)), 'the Commander sees property');
select t.as('00000000-0000-0000-0000-0000000000c3');
select t.fails($$ select * from public.network_property_units(current_setting('t.bde')::uuid) $$, 'Staff does not see property');
select t.fails($$ select * from public.network_property_detail(current_setting('t.link')::uuid) $$, 'Staff does not see a unit''s property');
select t.ok(app.network_staff(current_setting('t.bde')::uuid), 'Staff can approve units');
reset role;
select t.ok((select count(*) >= 2 from public.network_audit where action = 'property'), 'property views are logged for the school');
