-- District PLCs: the Commander makes groups of instructors from different
-- schools and picks a leader; the leader records meetings, attendance and
-- notes; members see their group; other schools' people see nothing.
-- Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, branch, status) values
  ('a0000000-0000-0000-0000-000000000001', 'lincoln', 'Lincoln High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000002', 'harbor', 'Harbor High School', 'army', 'active'),
  ('a0000000-0000-0000-0000-000000000003', 'elsewhere', 'Elsewhere High School', 'army', 'active');
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c1', 'commander@cadetcadre.example'),
  ('00000000-0000-0000-0000-0000000000c2', 'staff@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');
-- Instructors at Lincoln and Harbor (in the district), and one at Elsewhere (not).
select t.user('00000000-0000-0000-0000-000000000011', 'a0000000-0000-0000-0000-000000000001', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000012', 'a0000000-0000-0000-0000-000000000001', 'army_instructor');
select t.user('00000000-0000-0000-0000-000000000021', 'a0000000-0000-0000-0000-000000000002', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000031', 'a0000000-0000-0000-0000-000000000003', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-000000000019', 'a0000000-0000-0000-0000-000000000001', 'battalion_commander');
update auth.users set email = id::text || '@example.test' where email is null;
grant usage on schema t to service_role;
grant execute on all functions in schema t to service_role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select set_config('t.dist', public.create_network('jrotc_command', 'Broward District', null, null, 'district')::text, false);
select public.network_add_member(current_setting('t.dist')::uuid, 'commander@cadetcadre.example', 'network_admin');
select public.network_add_member(current_setting('t.dist')::uuid, 'staff@cadetcadre.example');
reset role;

set role service_role;
select public.place_school('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.dist')::uuid);
select public.place_school('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000aa', null, current_setting('t.dist')::uuid);
reset role;

-- ── The Commander builds the groups ────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000c1');
select t.ok((select count(*) filter (where kind = 'instructor') = 3 and count(*) filter (where kind = 'district') = 2
             from public.district_instructors(current_setting('t.dist')::uuid)),
  'the district sees its 3 instructors (not the cadet, not the other school) and its 2 people');
insert into public.plc_groups (network_id, name, leader_id)
values (current_setting('t.dist')::uuid, 'Group A', '00000000-0000-0000-0000-000000000011');
select set_config('t.ga', (select id::text from public.plc_groups where name = 'Group A'), false);
insert into public.plc_groups (network_id, name, leader_id)
values (current_setting('t.dist')::uuid, 'Group B', '00000000-0000-0000-0000-0000000000c2');
select set_config('t.gb', (select id::text from public.plc_groups where name = 'Group B'), false);
select t.ok(true, 'the Commander makes groups led by an instructor and by District Staff');
-- The app inserts with .select() (insert ... returning), which needs the new
-- row to pass the read policy in the same statement.
select t.ok(t.rows($$ with x as (insert into public.plc_groups (network_id, name) values (current_setting('t.dist')::uuid, 'Group Z') returning id)
                    select id from x $$) = 1, 'the Commander can create a group and read it back at once');
delete from public.plc_groups where name = 'Group Z';
select t.fails($$ insert into public.plc_groups (network_id, name, leader_id)
  values (current_setting('t.dist')::uuid, 'Group C', '00000000-0000-0000-0000-000000000031') $$,
  'an instructor from a school outside the district can''t lead');
select t.fails($$ insert into public.plc_groups (network_id, name, leader_id)
  values (current_setting('t.dist')::uuid, 'Group C', '00000000-0000-0000-0000-000000000019') $$,
  'a cadet can''t lead');
select t.fails($$ insert into public.plc_groups (network_id, name) values (current_setting('t.dist')::uuid, ' group a ') $$,
  'group names are unique in the district');
select public.plc_add_members(current_setting('t.ga')::uuid,
  array['00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000021']::uuid[]);
select t.ok((select count(*) = 2 from public.plc_members where group_id = current_setting('t.ga')::uuid),
  'instructors from two schools are in Group A');
select t.fails($$ select public.plc_add_members(current_setting('t.ga')::uuid, array['00000000-0000-0000-0000-000000000031']::uuid[]) $$,
  'an instructor from outside the district can''t join');
select t.ok(public.plc_add_members(current_setting('t.gb')::uuid, array['00000000-0000-0000-0000-000000000021']::uuid[]) = 1,
  'adding an instructor to Group B moves them out of Group A');
select t.ok((select count(*) = 1 from public.plc_members where user_id = '00000000-0000-0000-0000-000000000021'),
  'an instructor is in one group per district');
select t.ok((select members = 1 and leader_name is not null from public.plc_groups_overview(current_setting('t.dist')::uuid) where name = 'Group A'),
  'the overview counts members and names the leader');
-- The Commander changes Group A's leader and back.
update public.plc_groups set leader_id = '00000000-0000-0000-0000-000000000012' where id = current_setting('t.ga')::uuid;
select t.ok((select leader_id = '00000000-0000-0000-0000-000000000012' from public.plc_groups where id = current_setting('t.ga')::uuid),
  'the Commander can change the leader');
update public.plc_groups set leader_id = '00000000-0000-0000-0000-000000000011' where id = current_setting('t.ga')::uuid;

-- ── Staff sees everything but can't change groups ─────────────────────────
select t.as('00000000-0000-0000-0000-0000000000c2');
select t.ok((select count(*) = 2 from public.plc_groups_overview(current_setting('t.dist')::uuid)), 'District Staff sees every group');
select t.ok(t.rows($$ update public.plc_groups set name = 'Renamed' where id = current_setting('t.ga')::uuid $$) = 0,
  'District Staff can''t rename a group');
select t.fails($$ select public.plc_add_members(current_setting('t.ga')::uuid, array['00000000-0000-0000-0000-000000000021']::uuid[]) $$,
  'District Staff can''t move instructors');
-- ...but leads Group B.
insert into public.plc_meetings (group_id, met_on, topic) values (current_setting('t.gb')::uuid, '2027-01-12', 'Curriculum');
select t.ok(true, 'District Staff records a meeting for the group they lead');
select t.fails($$ insert into public.plc_meetings (group_id, topic) values (current_setting('t.ga')::uuid, 'Nope') $$,
  'but not for a group they don''t lead');

-- ── The leader records a meeting ───────────────────────────────────────────
select t.as('00000000-0000-0000-0000-000000000011');
select t.ok((select count(*) = 1 and bool_and(is_leader) from public.my_plcs()), 'the leader sees their PLC from the school portal');
insert into public.plc_meetings (group_id, met_on, topic, notes)
values (current_setting('t.ga')::uuid, '2027-01-10', 'Lesson planning', 'We shared lesson plans.');
select set_config('t.m', (select id::text from public.plc_meetings where group_id = current_setting('t.ga')::uuid), false);
insert into public.plc_attendance (meeting_id, user_id, status) values
  (current_setting('t.m')::uuid, '00000000-0000-0000-0000-000000000011', 'present'),
  (current_setting('t.m')::uuid, '00000000-0000-0000-0000-000000000012', 'absent');
update public.plc_attendance set status = 'excused'
 where meeting_id = current_setting('t.m')::uuid and user_id = '00000000-0000-0000-0000-000000000012';
select t.ok((select status = 'excused' from public.plc_attendance where user_id = '00000000-0000-0000-0000-000000000012'),
  'the leader takes and corrects attendance');
select t.fails($$ insert into public.plc_attendance (meeting_id, user_id, status)
  values (current_setting('t.m')::uuid, '00000000-0000-0000-0000-000000000021', 'present') $$,
  'attendance is only for the group''s people');
select t.ok(t.rows($$ update public.plc_groups set leader_id = '00000000-0000-0000-0000-000000000012' $$) = 0,
  'the leader can''t hand the group to someone else');
select t.ok((select count(*) = 2 from public.plc_group_people(current_setting('t.ga')::uuid)), 'the leader sees the group''s people');
select t.fails($$ select * from public.plc_groups_overview(current_setting('t.dist')::uuid) $$,
  'an instructor doesn''t see the whole district''s groups');

-- ── A member reads, doesn't write ─────────────────────────────────────────
select t.as('00000000-0000-0000-0000-000000000012');
select t.ok((select count(*) = 1 and not bool_or(is_leader) from public.my_plcs()), 'a member sees their PLC');
select t.ok((select notes = 'We shared lesson plans.' from public.plc_meetings where id = current_setting('t.m')::uuid),
  'a member reads the meeting notes');
select t.ok(t.rows($$ update public.plc_meetings set notes = 'x' where id = current_setting('t.m')::uuid $$) = 0,
  'a member can''t change the notes');
select t.fails($$ insert into public.plc_meetings (group_id, topic) values (current_setting('t.ga')::uuid, 'Nope') $$,
  'a member can''t record a meeting');

-- ── Others see nothing ────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-000000000031');
select t.ok((select count(*) = 0 from public.plc_groups), 'an instructor outside the district sees no groups');
select t.ok((select count(*) = 0 from public.plc_meetings), 'or meetings');
select t.fails($$ select * from public.plc_group_people(current_setting('t.ga')::uuid) $$, 'or people');
select t.as('00000000-0000-0000-0000-000000000021');
select t.ok((select count(*) = 1 from public.plc_groups), 'a Group B member sees only Group B');
select t.ok((select count(*) = 0 from public.plc_attendance), 'and not Group A''s attendance');
reset role;
