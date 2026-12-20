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
select t.fails($$ select public.set_network_parent(current_setting('t.reg')::uuid, current_setting('t.bde')::uuid) $$,
  'an all-branch regiment cannot go under an Army-only brigade');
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
