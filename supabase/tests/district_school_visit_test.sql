-- District staff visit a linked school and read it as its SAI would: that one
-- school, JROTC only, nothing written, every visit logged. Run with
-- supabase/tests/run.sh.
\set ON_ERROR_STOP 1

-- One request through the API while visiting p_school: the pre-request hook,
-- then the query, in one transaction, as PostgREST does it.
create function t.visit_header(p_school text) returns void language sql as $$
  select set_config('request.headers', json_build_object('x-visit-school', p_school)::text, true)
$$;

insert into public.schools (id, slug, name, branch, status) values
  ('a0000000-0000-0000-0000-000000000001', 'lincoln', 'Lincoln High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'harbor', 'Harbor High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000003', 'elsewhere', 'Elsewhere High School', 'army', 'active');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c1', 'commander@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c2', 'staff@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c3', 'mpc@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c5', 'brigade@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c9', 'other-district@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');
select t.user('00000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000001', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000012', 'a0000000-0000-0000-0000-000000000001', 'cadet', 'Alpha');
select t.user('00000000-0000-0000-0000-000000000022', 'a0000000-0000-0000-0000-000000000002', 'cadet', 'Alpha');
select t.user('00000000-0000-0000-0000-000000000032', 'a0000000-0000-0000-0000-000000000003', 'cadet', 'Alpha');
-- A district staff member who is also an instructor at another school.
select t.user('00000000-0000-0000-0000-000000000021', 'a0000000-0000-0000-0000-000000000002', 'senior_army_instructor');
update auth.users set email = id::text || '@example.test' where email is null;
insert into public.roster (school_id, full_name, company, rank) values
  ('a0000000-0000-0000-0000-000000000001', 'Lin Cadet', 'Alpha', 'CDT'),
  ('a0000000-0000-0000-0000-000000000002', 'Har Cadet', 'Alpha', 'CDT'),
  ('a0000000-0000-0000-0000-000000000003', 'Els Cadet', 'Alpha', 'CDT');
insert into public.organizations (school_id, template, name, slug) values
  ('a0000000-0000-0000-0000-000000000001', 'club', 'Lincoln Key Club', 'key-club');
insert into public.conversations (school_id, participant_user_ids) values
  ('a0000000-0000-0000-0000-000000000001', array['00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000012']::uuid[]);
grant usage on schema t to service_role;
grant execute on all functions in schema t to service_role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select set_config('t.brig', public.create_network('jrotc_command', 'Sixth Brigade', null, null, 'brigade')::text, false);
select set_config('t.dist', public.create_network('jrotc_command', 'Broward District', null, null, 'district')::text, false);
select public.set_network_parent(current_setting('t.dist')::uuid, current_setting('t.brig')::uuid);
select set_config('t.other', public.create_network('jrotc_command', 'Other District', null, null, 'district')::text, false);
select public.network_add_member(current_setting('t.dist')::uuid, 'commander@cadetcadre.example', 'network_admin');
select public.network_add_member(current_setting('t.dist')::uuid, 'staff@cadetcadre.example');
select public.network_add_member(current_setting('t.dist')::uuid, 'mpc@cadetcadre.example', 'network_mpc');
select public.network_add_member(current_setting('t.dist')::uuid, '00000000-0000-0000-0000-000000000021@example.test');
select public.network_add_member(current_setting('t.brig')::uuid, 'brigade@cadetcadre.example', 'network_admin');
select public.network_add_member(current_setting('t.other')::uuid, 'other-district@cadetcadre.example', 'network_admin');
reset role;
set role service_role;
select public.place_school('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.dist')::uuid);
select public.place_school('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.dist')::uuid);
select public.place_school('a0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.other')::uuid);
reset role;

-- ── The list, and who may start a visit ────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000c2');
select t.ok((select count(*) = 2 and bool_and(can_visit) from public.district_schools(current_setting('t.dist')::uuid)),
  'district staff list the district''s schools');
select t.ok((select cadets = 1 and instructors = 1 and last_visit is null from public.district_schools(current_setting('t.dist')::uuid) where school_name like 'Lincoln%'),
  'with cadet and instructor counts');
select t.ok((select count(*) = 0 from public.roster), 'before visiting, district staff read no roster');
select t.fails($$ select public.visit_school(current_setting('t.dist')::uuid, 'a0000000-0000-0000-0000-000000000003') $$,
  'no visiting a school of another district');
select t.fails($$ select public.visit_school(current_setting('t.other')::uuid, 'a0000000-0000-0000-0000-000000000003') $$,
  'or through a district you''re not on');
begin;
select t.visit_header('a0000000-0000-0000-0000-000000000001');
select t.fails($$ select app.check_request() $$, 'the header alone does nothing: a visit must be started (and logged) first');
rollback;

select t.as('00000000-0000-0000-0000-0000000000c5');
select t.fails($$ select public.visit_school(current_setting('t.dist')::uuid, 'a0000000-0000-0000-0000-000000000001') $$,
  'brigade staff can''t visit through a district under them');
select t.fails($$ select public.visit_school(current_setting('t.brig')::uuid, 'a0000000-0000-0000-0000-000000000001') $$,
  'or through the brigade');
select t.ok((select not bool_or(can_visit) from public.district_schools(current_setting('t.dist')::uuid)), 'and the list says so');
select t.as('00000000-0000-0000-0000-000000000011');
select t.fails($$ select public.visit_school(current_setting('t.dist')::uuid, 'a0000000-0000-0000-0000-000000000002') $$,
  'an SAI can''t visit another school');
select t.fails($$ select * from public.district_schools(current_setting('t.dist')::uuid) $$, 'or list the district''s schools');
select t.as_aal1('00000000-0000-0000-0000-0000000000c2');
select t.fails($$ select public.visit_school(current_setting('t.dist')::uuid, 'a0000000-0000-0000-0000-000000000001') $$,
  'no visit without two-step verification');

-- ── A visit reads what the SAI reads ───────────────────────────────────────
select t.as('00000000-0000-0000-0000-000000000011');
select set_config('t.sai_roster', (select count(*) from public.roster)::text, false),
       set_config('t.sai_profiles', (select count(*) from public.profiles)::text, false),
       set_config('t.sai_roles', (select count(*) from public.organization_roles where organization_id = app.jrotc_org_id(app.my_school_id()))::text, false),
       set_config('t.sai_members', (select count(*) from public.memberships)::text, false);

select t.as('00000000-0000-0000-0000-0000000000c2');
select t.ok((select school_name = 'Lincoln High School' and network_name = 'Broward District'
  from public.visit_school(current_setting('t.dist')::uuid, 'a0000000-0000-0000-0000-000000000001')), 'district staff start a visit');
begin;
select t.visit_header('a0000000-0000-0000-0000-000000000001');
select app.check_request();
select t.ok(app.my_level() = 100 and app.my_role() = 'senior_army_instructor'
  and app.my_school_id() = 'a0000000-0000-0000-0000-000000000001', 'the visitor counts as the school''s SAI');
select t.ok((select count(*)::text = current_setting('t.sai_roster') and bool_and(full_name = 'Lin Cadet') from public.roster), 'same roster as the SAI');
select t.ok((select count(*)::text = current_setting('t.sai_profiles') from public.profiles), 'same accounts');
select t.ok((select count(*)::text = current_setting('t.sai_roles') from public.organization_roles), 'same JROTC roles');
select t.ok((select count(*)::text = current_setting('t.sai_members') from public.memberships), 'same members');
select t.ok((select count(*) = 1 and bool_and(role = 'senior_army_instructor' and level = 100 and 'administrator' = any (permissions))
  from public.my_organizations()), 'the portal gets the SAI''s role in the JROTC unit');
select t.ok((select count(*) = 0 from public.conversations), 'other people''s private messages stay private');
select t.ok((select count(*) = 0 from public.organizations where template <> 'jrotc' and school_id = app.visiting()), 'clubs stay out of a visit');
-- View only.
select t.fails($$ update public.roster set rank = 'X' $$, 'a visit can''t change a record');
select t.fails($$ insert into public.roster (full_name) values ('New') $$, 'or add one');
select t.fails($$ delete from public.roster $$, 'or delete one');
select t.fails($$ select set_config('transaction_read_only', 'off', true) $$, 'and the read-only lock can''t be lifted');
rollback;
select t.ok((select count(*) = 0 from public.roster), 'without the header the visitor is themselves again');
begin;
select t.visit_header('a0000000-0000-0000-0000-000000000002');
select t.fails($$ select app.check_request() $$, 'visiting one school doesn''t open another');
rollback;
begin;
select t.visit_header('not-a-school');
select t.fails($$ select app.check_request() $$, 'a made-up school is refused');
rollback;

-- Commander, MPC and a CadetCadre admin can visit too.
select t.as('00000000-0000-0000-0000-0000000000c1');
select t.ok((select count(*) = 1 from public.visit_school(current_setting('t.dist')::uuid, 'a0000000-0000-0000-0000-000000000001')), 'so can the Commander');
select t.as('00000000-0000-0000-0000-0000000000c3');
select t.ok((select count(*) = 1 from public.visit_school(current_setting('t.dist')::uuid, 'a0000000-0000-0000-0000-000000000001')), 'and the MPC');
select t.as('00000000-0000-0000-0000-0000000000aa');
select t.ok((select count(*) = 1 from public.visit_school(current_setting('t.dist')::uuid, 'a0000000-0000-0000-0000-000000000001')), 'and a CadetCadre admin');
begin;
select t.visit_header('a0000000-0000-0000-0000-000000000001');
select app.check_request();
select t.ok((select count(*) = 1 from public.roster) and not app.is_platform_admin(), 'who then sees that school only');
rollback;

-- A visitor with their own school: the two never mix.
select t.as('00000000-0000-0000-0000-000000000021');
select public.visit_school(current_setting('t.dist')::uuid, 'a0000000-0000-0000-0000-000000000001');
begin;
select t.visit_header('a0000000-0000-0000-0000-000000000001');
select app.check_request();
select t.ok((select count(*) = 1 and bool_and(full_name = 'Lin Cadet') from public.roster), 'an instructor on the district staff sees the visited roster');
select t.ok((select count(*) = 0 from public.profiles where school_id <> app.visiting()), 'and not their own school''s accounts, theirs included');
rollback;
select t.ok((select bool_and(full_name = 'Har Cadet') from public.roster), 'and their own school afterwards');

-- ── The school sees the visits, and can't stop them ────────────────────────
select t.as('00000000-0000-0000-0000-000000000011');
select set_config('t.org', (select id from public.organizations where template = 'jrotc')::text, false);
select t.ok((select count(*) = 5 from public.org_network_audit(current_setting('t.org')::uuid) where action = 'visit'), 'the SAI sees each visit');
select set_config('t.link', (select link_id from public.org_networks(current_setting('t.org')::uuid))::text, false);
select t.fails($$ select public.set_network_share_level(current_setting('t.link')::uuid, 'roster') $$, 'the unit no longer sets what its network sees');
select t.fails($$ select public.end_network_link(current_setting('t.link')::uuid) $$, 'or unlinks itself');

-- ── A visit ends ───────────────────────────────────────────────────────────
reset role;
update app.school_visits set started_at = now() - interval '13 hours' where user_id = '00000000-0000-0000-0000-0000000000c2';
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000c2');
begin;
select t.visit_header('a0000000-0000-0000-0000-000000000001');
select t.fails($$ select app.check_request() $$, 'after 12 hours');
rollback;
select t.as('00000000-0000-0000-0000-0000000000c1');
select public.network_remove_member(current_setting('t.dist')::uuid, '00000000-0000-0000-0000-0000000000c3');
select t.as('00000000-0000-0000-0000-0000000000c3');
begin;
select t.visit_header('a0000000-0000-0000-0000-000000000001');
select t.fails($$ select app.check_request() $$, 'as soon as the person leaves the district');
rollback;
select t.as('00000000-0000-0000-0000-0000000000aa');
select public.end_network_link(current_setting('t.link')::uuid);
select t.as('00000000-0000-0000-0000-0000000000c1');
begin;
select t.visit_header('a0000000-0000-0000-0000-000000000001');
select t.fails($$ select app.check_request() $$, 'and as soon as the school is unlinked');
rollback;
