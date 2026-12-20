-- Levels lowest to highest: school -> Regiment / District -> Brigade ->
-- National Organization, plus Other. Branch optional. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, branch, status) values
  ('a0000000-0000-0000-0000-000000000001', 'lincoln', 'Lincoln High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'harbor', 'Harbor High School', 'navy', 'active');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');
grant usage on schema t to service_role;
grant execute on all functions in schema t to service_role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select set_config('t.nat', public.create_network('jrotc_command', 'JROTC National', null, null, 'national')::text, false);
select set_config('t.bde', public.create_network('jrotc_command', '6th Brigade', 'army', current_setting('t.nat')::uuid, 'brigade')::text, false);
select t.ok((select parent_id = current_setting('t.nat')::uuid from public.networks where id = current_setting('t.bde')::uuid),
  'a brigade goes under a national organization');
select t.fails($$ select public.create_network('jrotc_command', '7th Brigade', 'army', current_setting('t.bde')::uuid, 'brigade') $$,
  'a brigade cannot go under another brigade');
select t.fails($$ select public.create_network('jrotc_command', 'Battalion', 'army', null, 'battalion') $$, 'battalion is not a level');
select t.fails($$ select public.create_network('jrotc_command', 'Region 3', 'air_force', null, 'region') $$, 'region is not a level');
select set_config('t.reg', public.create_network('jrotc_command', 'Broward Regiment', null, null, 'regiment')::text, false);
select t.ok((select branch is null from public.networks where id = current_setting('t.reg')::uuid), 'a regiment can take all branches');
select public.set_network_parent(current_setting('t.reg')::uuid, current_setting('t.bde')::uuid);
select t.ok((select parent_id = current_setting('t.bde')::uuid from public.networks where id = current_setting('t.reg')::uuid),
  'an all-branch regiment goes under an Army-only brigade');
select set_config('t.nreg', public.create_network('jrotc_command', 'Navy Regiment', 'navy', current_setting('t.bde')::uuid, 'regiment')::text, false);
select t.ok((select parent_id = current_setting('t.bde')::uuid from public.networks where id = current_setting('t.nreg')::uuid),
  'a regiment goes under a brigade whatever its branch');
select set_config('t.nbde', public.create_network('jrotc_command', 'Navy Area', 'navy', current_setting('t.nat')::uuid, 'brigade')::text, false);
select public.set_network_parent(current_setting('t.nreg')::uuid, current_setting('t.nbde')::uuid);
select t.ok((select parent_id = current_setting('t.nbde')::uuid from public.networks where id = current_setting('t.nreg')::uuid),
  'a regiment can move to another brigade');
select set_config('t.dist', public.create_network('jrotc_command', 'Palm Beach District', 'army', current_setting('t.bde')::uuid, 'district')::text, false);
select t.fails($$ select public.create_network('jrotc_command', 'Sub', null, current_setting('t.reg')::uuid, 'district') $$,
  'a district cannot go under a regiment (same tier)');
select t.fails($$ select public.create_network('jrotc_command', 'Nat 2', null, current_setting('t.nat')::uuid, 'national') $$,
  'a national organization goes under nothing');
select set_config('t.other', public.create_network('jrotc_command', 'Florida JROTC Association', null, null, 'other')::text, false);
select public.set_network_parent(current_setting('t.reg')::uuid, current_setting('t.other')::uuid);
select t.ok((select parent_id = current_setting('t.other')::uuid from public.networks where id = current_setting('t.reg')::uuid),
  'Other can hold a regiment');
select t.fails($$ select public.set_network_parent(current_setting('t.other')::uuid, current_setting('t.nat')::uuid) $$,
  'Other goes under nothing');
select t.fails($$ select public.delete_network(current_setting('t.bde')::uuid) $$, 'cannot delete a level with levels under it');
reset role;

-- An all-branch regiment takes a Navy and an Army unit.
set role service_role;
select public.place_school('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.reg')::uuid);
select public.place_school('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.reg')::uuid);
select t.ok((select count(*) = 2 from public.network_links where network_id = current_setting('t.reg')::uuid and status = 'active'),
  'units of both branches sit under the all-branch regiment');
select t.fails($$ select public.place_school('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000aa', null,
  current_setting('t.dist')::uuid) $$, 'a Navy unit cannot go under an Army-only district');
reset role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select t.fails($$ select public.delete_network(current_setting('t.reg')::uuid) $$, 'cannot delete a level schools are linked to');
select public.delete_network(current_setting('t.dist')::uuid);
select t.ok(not exists (select 1 from public.networks where id = current_setting('t.dist')::uuid), 'a mistake can be deleted');
reset role;

-- An Army brigade over the all-branch regiment sees only its Army unit.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000bb', 'brigade@cadetcadre.example');
insert into public.network_members (network_id, user_id, role)
values (current_setting('t.bde')::uuid, '00000000-0000-0000-0000-0000000000bb', 'network_admin');
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select public.set_network_parent(current_setting('t.reg')::uuid, current_setting('t.bde')::uuid);
select t.as('00000000-0000-0000-0000-0000000000bb');
select t.ok((select array_agg(school_name order by school_name) = array['Lincoln High School']
             from public.network_rollup(current_setting('t.bde')::uuid)),
  'an Army brigade sees only the Army unit under an all-branch regiment');
select t.ok((select count(*) = 1 from public.network_links where network_id = current_setting('t.reg')::uuid),
  'an Army brigade reads only the Army link of the regiment');
select t.ok((select count(*) = 1 from public.network_rollup(current_setting('t.reg')::uuid)),
  'opening the regiment itself from the Army brigade still shows only the Army unit');
reset role;

-- Who can see the regiment: its own people, then the brigade's (Army units only).
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000cc', 'regiment@cadetcadre.example');
insert into public.network_members (network_id, user_id, role)
values (current_setting('t.reg')::uuid, '00000000-0000-0000-0000-0000000000cc', 'network_viewer');
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000cc');
select t.ok((select array_agg(email || ':' || steps || ':' || coalesce(scope, 'all') order by steps desc)
             = array['brigade@cadetcadre.example:1:army', 'regiment@cadetcadre.example:0:all']
             from public.network_viewers(current_setting('t.reg')::uuid)),
  'the regiment lists the Army brigade above it (Army units only), then its own people');
select t.ok((select count(*) = 0 from public.network_viewers(current_setting('t.bde')::uuid)),
  'a regiment member cannot list who sees the brigade above it');
reset role;
