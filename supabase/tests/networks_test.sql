-- Networks: brigades and national organizations see only what schools opted
-- into, only in their lane, totals first, names only when shared, and every
-- look is logged. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.districts (id, name) values ('d0000000-0000-0000-0000-000000000000', 'District');
insert into public.schools (id, slug, name, branch, district_id, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'army', 'd0000000-0000-0000-0000-000000000000', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'army', null, 'active'),
  ('c0000000-0000-0000-0000-000000000000', 'school-c', 'School C', 'navy', null, 'active');

-- School A: SAI, AI-level? (use SAI), S1 (70), 11 cadets; NHS adviser; school admin.
select t.user('00000000-0000-0000-0000-00000000a001', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-00000000a002', 'a0000000-0000-0000-0000-000000000000', 's1_adjutant');
do $$ begin
  for i in 1..11 loop
    perform t.user(('00000000-0000-0000-0000-0000000a01' || lpad(i::text, 2, '0'))::uuid, 'a0000000-0000-0000-0000-000000000000', 'cadet');
  end loop;
end $$;
select t.user('00000000-0000-0000-0000-00000000c001', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000c002', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
update public.profiles set extra = '{"jrotc": false}'
 where user_id in ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000c002');
insert into public.school_admins (school_id, user_id) values ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000c001');
insert into public.organizations (id, school_id, template, name, slug) values
  ('0a000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000000', 'club', 'NHS', 'nhs');
insert into public.memberships (organization_id, user_id, role, status) values
  ('0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000c002', 'adviser', 'active'),
  ('0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000a0101', 'member', 'active');
select set_config('t.jrotc_a', app.jrotc_org_id('a0000000-0000-0000-0000-000000000000')::text, false);

-- School B: SAI only. School C (Navy): SAI only.
select t.user('00000000-0000-0000-0000-00000000b001', 'b0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-0000000c0001', 'c0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select set_config('t.jrotc_b', app.jrotc_org_id('b0000000-0000-0000-0000-000000000000')::text, false);
select set_config('t.jrotc_c', app.jrotc_org_id('c0000000-0000-0000-0000-000000000000')::text, false);

-- Records at School A.
insert into public.service_hours (school_id, organization_id, linked_user_id, activity_name, total_hours, status, date) values
  ('a0000000-0000-0000-0000-000000000000', current_setting('t.jrotc_a')::uuid, '00000000-0000-0000-0000-0000000a0101', 'Color guard', 5, 'approved', current_date),
  ('a0000000-0000-0000-0000-000000000000', current_setting('t.jrotc_a')::uuid, '00000000-0000-0000-0000-0000000a0102', 'Parade', 3, 'pending', current_date),
  ('a0000000-0000-0000-0000-000000000000', '0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000a0101', 'Tutoring', 7, 'approved', current_date);
insert into public.attendance (school_id, organization_id, title, date, records) values
  ('a0000000-0000-0000-0000-000000000000', current_setting('t.jrotc_a')::uuid, 'Drill', current_date,
   '{"x1": "present", "x2": "present", "x3": "late", "x4": "unexcused"}');

-- People with no school: brigade commander, brigade staff, national admin; platform admin.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000e001', 'brigade.admin@example.org'),
  ('00000000-0000-0000-0000-00000000e002', 'brigade.viewer@example.org'),
  ('00000000-0000-0000-0000-00000000e003', 'national.admin@example.org'),
  ('00000000-0000-0000-0000-00000000e004', 'state.viewer@example.org'),
  ('00000000-0000-0000-0000-00000000f001', 'platform@example.org'),
  ('00000000-0000-0000-0000-00000000d001', 'district.admin@example.org'),
  ('00000000-0000-0000-0000-00000000d002', 'dai@example.org');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-00000000f001');
insert into public.district_members (user_id, district_id, role) values
  ('00000000-0000-0000-0000-00000000d001', 'd0000000-0000-0000-0000-000000000000', 'district_admin'),
  ('00000000-0000-0000-0000-00000000d002', 'd0000000-0000-0000-0000-000000000000', 'jrotc_district');

set role authenticated;

-- ── Creating networks ──────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000e001');
select t.fails($$ select public.create_network('jrotc_command', 'Rogue Brigade', 'army') $$, 'only platform admins create networks');

select t.as('00000000-0000-0000-0000-00000000f001');
select set_config('t.brigade', public.create_network('jrotc_command', '6th Brigade', 'army')::text, false);
select set_config('t.national', public.create_network('national_org', 'National Honor Society')::text, false);
select set_config('t.state', public.create_network('national_org', 'NHS Florida', null, current_setting('t.national')::uuid)::text, false);
select public.network_add_member(current_setting('t.brigade')::uuid, 'Brigade.Admin@example.org', 'network_admin');
select public.network_add_member(current_setting('t.national')::uuid, 'national.admin@example.org', 'network_admin');
select public.network_add_member(current_setting('t.state')::uuid, 'state.viewer@example.org', 'network_staff');
select t.fails($$ select public.network_add_member(current_setting('t.brigade')::uuid, 'nobody@example.org') $$, 'adding an unknown email fails');

-- ── Network admin sets up ──────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000e001');
select public.network_add_member(current_setting('t.brigade')::uuid, 'brigade.viewer@example.org', 'network_staff');
select public.set_network_join_code(current_setting('t.brigade')::uuid, 'BRIGADE-6-2027');
select t.ok(public.network_has_join_code(current_setting('t.brigade')::uuid), 'brigade admin set a join code');
select t.fails($$ select public.set_network_join_code(current_setting('t.national')::uuid, 'HIJACK-CODE') $$, 'brigade admin cannot touch another network');
select t.ok((select count(*) from public.networks) = 1, 'brigade admin sees only their network');
select t.ok((select count(*) from public.network_people(current_setting('t.national')::uuid)) = 0, 'no people list for other networks');
select t.ok((select count(*) from public.my_networks()) = 1, 'my_networks lists one network');

select t.as('00000000-0000-0000-0000-00000000e002');
select t.fails($$ select public.set_network_join_code(current_setting('t.brigade')::uuid, 'VIEWER-CODE-1') $$, 'staff cannot set the code');
select t.ok(not public.network_has_join_code(current_setting('t.brigade')::uuid), 'staff are not told about the code');

select t.as('00000000-0000-0000-0000-00000000e003');
select public.set_network_join_code(current_setting('t.national')::uuid, 'NHS-NATIONAL-1');
select t.fails($$ select public.set_network_join_code(current_setting('t.national')::uuid, 'brigade-6-2027') $$, 'codes are unique across networks');

-- ── Lanes: who can link what ───────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000a002');  -- S1, level 70
select t.fails($$ select public.request_network_link(current_setting('t.jrotc_a')::uuid, 'BRIGADE-6-2027') $$, 'cadet staff cannot link the unit');

select t.as('00000000-0000-0000-0000-00000000c001');  -- school admin
select t.fails($$ select public.request_network_link(current_setting('t.jrotc_a')::uuid, 'BRIGADE-6-2027') $$, 'school admin cannot link the JROTC unit');

select t.as('00000000-0000-0000-0000-00000000a001');  -- SAI
select t.fails($$ select public.request_network_link(current_setting('t.jrotc_a')::uuid, 'WRONG-CODE-99') $$, 'wrong code fails');
select t.fails($$ select public.request_network_link(current_setting('t.jrotc_a')::uuid, 'NHS-NATIONAL-1') $$, 'JROTC unit cannot join a national club network');
select t.fails($$ select public.request_network_link('0a000000-0000-0000-0000-00000000000a', 'NHS-NATIONAL-1') $$, 'SAI cannot link a club they do not lead');
select t.ok((select name from public.check_network_code(current_setting('t.jrotc_a')::uuid, 'brigade-6-2027')) = '6th Brigade', 'code preview names the brigade (case-insensitive)');
select set_config('t.link_a', public.request_network_link(current_setting('t.jrotc_a')::uuid, 'BRIGADE-6-2027')::text, false);
select t.ok((select count(*) from public.org_networks(current_setting('t.jrotc_a')::uuid) where status = 'requested') = 1, 'SAI sees the pending link');

select t.as('00000000-0000-0000-0000-0000000c0001');  -- Navy SAI
select t.fails($$ select public.request_network_link(current_setting('t.jrotc_c')::uuid, 'BRIGADE-6-2027') $$, 'a Navy unit cannot join an Army brigade');

select t.as('00000000-0000-0000-0000-00000000c002');  -- NHS adviser
select t.fails($$ select public.request_network_link('0a000000-0000-0000-0000-00000000000a', 'BRIGADE-6-2027') $$, 'a club cannot join a JROTC brigade');
select set_config('t.link_nhs', public.request_network_link('0a000000-0000-0000-0000-00000000000a', 'NHS-NATIONAL-1')::text, false);

select t.as('00000000-0000-0000-0000-00000000b001');
select set_config('t.link_b', public.request_network_link(current_setting('t.jrotc_b')::uuid, 'BRIGADE-6-2027')::text, false);

-- ── Approval ───────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000e002');  -- staff
select t.fails($$ select public.network_add_member(current_setting('t.brigade')::uuid, 'state.viewer@example.org') $$, 'staff cannot add people');
select t.ok((select count(*) from public.network_rollup(current_setting('t.brigade')::uuid)) = 0, 'nothing shows before approval');

select t.as('00000000-0000-0000-0000-00000000e001');
select t.ok((select count(*) from public.network_requests(current_setting('t.brigade')::uuid)) = 2, 'brigade admin sees two requests');
select t.fails($$ select public.decide_network_link(current_setting('t.link_nhs')::uuid, true) $$, 'brigade cannot approve the NHS link');
select public.decide_network_link(current_setting('t.link_a')::uuid, true);
select public.decide_network_link(current_setting('t.link_b')::uuid, false);
select t.fails($$ select public.decide_network_link(current_setting('t.link_b')::uuid, true) $$, 'a decided request cannot be decided again');

-- ── What the brigade sees ──────────────────────────────────────────────────
select t.ok((select count(*) from public.network_rollup(current_setting('t.brigade')::uuid)) = 1, 'brigade sees one unit');
select t.ok((select active_members from public.network_rollup(current_setting('t.brigade')::uuid)) = 13, 'unit totals: 13 active cadets');
select t.ok((select hours_year from public.network_rollup(current_setting('t.brigade')::uuid)) = 5, 'approved hours this year: 5');
select t.ok((select hours_pending from public.network_rollup(current_setting('t.brigade')::uuid)) = 3, 'pending hours: 3');
select t.ok((select attendance_rate from public.network_rollup(current_setting('t.brigade')::uuid)) = 75.0, 'attendance rate 75%');
select t.fails($$ select * from public.network_roster(current_setting('t.link_a')::uuid) $$, 'no names while the school shares totals only');
select t.ok(t.rows('select * from public.profiles') = 0, 'brigade reads no profiles');
select t.ok(t.rows('select * from public.service_hours') = 0, 'brigade reads no service hours rows');
select t.ok(t.rows('select * from public.attendance') = 0, 'brigade reads no attendance rows');
select t.ok(t.rows('select * from public.memberships') = 0, 'brigade reads no memberships');
select t.ok(t.rows('select * from public.organizations') = 0, 'brigade reads no organizations directly');
select t.fails($$ select * from public.network_rollup(current_setting('t.national')::uuid) $$, 'brigade cannot pull the national rollup');
select t.fails($$ select * from public.district_rollup('d0000000-0000-0000-0000-000000000000') $$, 'brigade cannot pull the district rollup');
select t.fails($$ insert into public.network_links (network_id, organization_id, school_id, status) values (current_setting('t.brigade')::uuid, current_setting('t.jrotc_c')::uuid, 'c0000000-0000-0000-0000-000000000000', 'active') $$, 'links cannot be written directly');
select t.fails($$ update public.network_links set share_level = 'roster' where id = current_setting('t.link_a')::uuid $$, 'network cannot raise sharing itself');
select t.fails($$ select public.set_network_share_level(current_setting('t.link_a')::uuid, 'roster') $$, 'network cannot raise sharing by function');

-- ── CadetCadre turns on names (not the unit: 20261222 district_school_visit) ─
select t.as('00000000-0000-0000-0000-00000000a001');
select t.fails($$ select public.set_network_share_level(current_setting('t.link_a')::uuid, 'roster') $$, 'the unit''s SAI does not set what a JROTC network sees');
select t.as('00000000-0000-0000-0000-00000000f001');
select public.set_network_share_level(current_setting('t.link_a')::uuid, 'roster');

select t.as('00000000-0000-0000-0000-00000000e002');  -- staff can read the roster now
select t.ok((select count(*) from public.network_roster(current_setting('t.link_a')::uuid)) = 13, 'roster lists 13 cadets once shared');
select t.ok((select hours_year from public.network_roster(current_setting('t.link_a')::uuid)
             where full_name like 'CADET 0000%' order by hours_year desc limit 1) = 5, 'roster shows approved hours only');

select t.as('00000000-0000-0000-0000-00000000a001');
select t.ok((select roster_views_30d from public.org_networks(current_setting('t.jrotc_a')::uuid)) = 2, 'school sees two roster views');
select t.ok((select count(*) from public.org_network_audit(current_setting('t.jrotc_a')::uuid)
             where viewer_email = 'brigade.viewer@example.org' and action = 'roster') = 2, 'audit names the viewer');
select t.ok((select count(*) from public.org_network_audit(current_setting('t.jrotc_a')::uuid)
             where viewer_email = 'brigade.admin@example.org' and action = 'rollup') > 0, 'totals views are logged per unit');
select t.ok((select last_viewed_at is not null from public.org_networks(current_setting('t.jrotc_a')::uuid)), 'school sees when the network last looked');

select t.as('00000000-0000-0000-0000-00000000c002');  -- NHS adviser cannot see JROTC links
select t.ok((select count(*) from public.org_networks(current_setting('t.jrotc_a')::uuid)) = 0, 'club adviser cannot see JROTC links');
select t.ok((select count(*) from public.network_links where organization_id = current_setting('t.jrotc_a')::uuid) = 0, 'or read them directly');

-- ── National office and its state chapter ──────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000e003');
select public.decide_network_link(current_setting('t.link_nhs')::uuid, true);
select t.ok((select count(*) from public.network_rollup(current_setting('t.national')::uuid)) = 1, 'national sees its one chapter');
select t.ok((select template from public.network_rollup(current_setting('t.national')::uuid)) = 'club', 'and it is the club, not JROTC');
select t.ok((select small from public.network_rollup(current_setting('t.national')::uuid)), 'small chapter is flagged');
select t.ok((select attendance_rate is null and meeting_required is null from public.network_rollup(current_setting('t.national')::uuid)), 'rates withheld under 10 members');
select t.fails($$ select * from public.network_roster(current_setting('t.link_a')::uuid) $$, 'national cannot read the brigade roster');

-- A state network under the national office.
select t.as('00000000-0000-0000-0000-00000000e004');
select t.ok((select count(*) from public.network_rollup(current_setting('t.state')::uuid)) = 0, 'state office sees only links under itself');
select t.fails($$ select * from public.network_rollup(current_setting('t.national')::uuid) $$, 'state viewer cannot read the national rollup');

select t.as('00000000-0000-0000-0000-00000000e003');
select t.ok((select count(*) from public.my_networks()) = 2, 'national admin reaches the state network under it');

-- ── Ending a link ──────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000a001');
select t.fails($$ select public.end_network_link(current_setting('t.link_a')::uuid) $$, 'the unit cannot unlink itself from a JROTC network');
select t.as('00000000-0000-0000-0000-00000000e001');
select public.end_network_link(current_setting('t.link_a')::uuid);
select t.as('00000000-0000-0000-0000-00000000e001');
select t.ok((select count(*) from public.network_rollup(current_setting('t.brigade')::uuid)) = 0, 'ended link disappears at once');
select t.fails($$ select * from public.network_roster(current_setting('t.link_a')::uuid) $$, 'and names stop at once');
select t.as('00000000-0000-0000-0000-00000000a001');
select t.ok((select share_level from public.org_networks(current_setting('t.jrotc_a')::uuid)) = 'rollup', 'sharing resets to totals when a link ends');
select public.request_network_link(current_setting('t.jrotc_a')::uuid, 'BRIGADE-6-2027');
select t.ok((select status from public.org_networks(current_setting('t.jrotc_a')::uuid)) = 'requested', 're-joining needs approval again');
select public.end_network_link(current_setting('t.link_a')::uuid);
select t.ok((select status from public.org_networks(current_setting('t.jrotc_a')::uuid)) = 'ended', 'the unit can take back a request that is not approved yet');

-- ── Districts keep their lanes ─────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000d001');
select t.ok((select count(*) from public.district_rollup('d0000000-0000-0000-0000-000000000000') where template = 'jrotc') = 0, 'district admin gets no JROTC totals');
select t.ok((select count(*) from public.district_rollup('d0000000-0000-0000-0000-000000000000') where org_name = 'NHS') = 1, 'district admin gets club totals');
select t.ok((select count(*) from public.my_networks() where kind = 'district') = 1, 'district shows in my_networks');
select t.as('00000000-0000-0000-0000-00000000d002');
select t.ok((select count(*) from public.district_rollup('d0000000-0000-0000-0000-000000000000') where template <> 'jrotc') = 0, 'JROTC district account gets no clubs');
select t.ok((select count(*) from public.district_rollup('d0000000-0000-0000-0000-000000000000') where template = 'jrotc') = 1, 'JROTC district account gets the unit');

-- ── Removing people ────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000e001');
select t.fails($$ select public.network_remove_member(current_setting('t.brigade')::uuid, '00000000-0000-0000-0000-00000000e001') $$, 'the last admin cannot remove themselves');
select public.network_remove_member(current_setting('t.brigade')::uuid, '00000000-0000-0000-0000-00000000e002');
select t.as('00000000-0000-0000-0000-00000000e002');
select t.ok((select count(*) from public.my_networks()) = 0, 'removed viewer loses the network');
select t.fails($$ select * from public.network_rollup(current_setting('t.brigade')::uuid) $$, 'and its rollup');

reset role;
