-- Districts, regiments and brigades made by a platform admin, and placing a
-- school under them at setup. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, branch, status) values
  ('a0000000-0000-0000-0000-000000000001', 'lincoln', 'Lincoln High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'harbor', 'Harbor High School', 'navy', 'active');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');
select t.user('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000001', 'senior_army_instructor');
grant usage on schema t to service_role;
grant execute on all functions in schema t to service_role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000c1');
select t.fails($$ select public.create_district('Rogue County Schools') $$, 'only platform admins create districts');
select t.fails($$ select public.create_network('jrotc_command', 'Rogue Regiment', 'army', null, 'regiment') $$, 'only platform admins create networks');

select t.as('00000000-0000-0000-0000-0000000000aa');
select set_config('t.district', public.create_district('Broward County Public Schools', 'FL')::text, false);
select t.fails($$ select public.create_district('  ') $$, 'a district needs a name');
select set_config('t.brigade', public.create_network('jrotc_command', '6th Brigade', 'army', null, 'brigade')::text, false);
select set_config('t.regiment', public.create_network('jrotc_command', 'Broward Regiment', 'army',
  current_setting('t.brigade')::uuid, 'regiment')::text, false);
select set_config('t.navy', public.create_network('jrotc_command', 'Area 6', 'navy', null, 'brigade')::text, false);
select t.ok((select level = 'regiment' and parent_id = current_setting('t.brigade')::uuid from public.networks
             where id = current_setting('t.regiment')::uuid), 'a regiment sits under its brigade');
select t.fails($$ select public.create_network('jrotc_command', 'Mixed', 'navy', current_setting('t.regiment')::uuid, 'regiment') $$,
  'a regiment cannot go under another regiment');
select set_config('t.old', public.create_network('jrotc_command', 'Old style', 'army')::text, false);
select t.ok((select level = 'brigade' from public.networks where id = current_setting('t.old')::uuid), 'the old 3-argument call still makes a brigade');
select t.fails($$ select public.place_school('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000aa',
  current_setting('t.district')::uuid, null) $$, 'browsers cannot place schools');
reset role;

-- The Worker places a school during setup.
set role service_role;
select public.place_school('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000aa',
  current_setting('t.district')::uuid, current_setting('t.regiment')::uuid);
select t.ok((select district_id = current_setting('t.district')::uuid from public.schools
             where id = 'a0000000-0000-0000-0000-000000000001'), 'the school is in its district');
select t.ok((select status = 'active' and share_level = 'rollup' from public.network_links
             where network_id = current_setting('t.regiment')::uuid), 'the regiment link is active, totals only');
select t.ok((select count(*) = 1 from public.network_audit
             where network_id = current_setting('t.regiment')::uuid and action = 'link_approved'), 'the placement is logged');
select t.fails($$ select public.place_school('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000aa',
  null, current_setting('t.regiment')::uuid) $$, 'a Navy unit cannot go under an Army regiment');
select t.fails($$ select public.place_school('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1',
  null, current_setting('t.navy')::uuid) $$, 'only a platform admin can be the one placing');
select public.place_school('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000aa',
  null, current_setting('t.navy')::uuid);
select t.ok((select count(*) = 1 from public.network_links where network_id = current_setting('t.navy')::uuid), 'a Navy unit goes under a Navy brigade');
reset role;
