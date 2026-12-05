-- Club calendar and attendance. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.districts (id, name) values ('d0000000-0000-0000-0000-000000000000', 'District');
insert into public.schools (id, slug, name, district_id, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'd0000000-0000-0000-0000-000000000000', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', null, 'active');

-- c001 school admin, c002 NHS adviser, c003 NHS member, c004 Key Club officer,
-- a001 JROTC SAI (not in any club), a002 JROTC cadet + NHS secretary, b001 other school.
select t.user('00000000-0000-0000-0000-00000000c001', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000c002', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000c003', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000c004', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000a001', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-00000000a002', 'a0000000-0000-0000-0000-000000000000', 'cadet');
select t.user('00000000-0000-0000-0000-00000000b001', 'b0000000-0000-0000-0000-000000000000', 'cadet', null, false);
update public.profiles set extra = '{"jrotc": false}' where user_id::text like '%c00_' or user_id::text like '%b001';
insert into public.school_admins (school_id, user_id) values ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000c001');

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000d001'), ('00000000-0000-0000-0000-00000000d002'), ('00000000-0000-0000-0000-00000000f001');
insert into public.district_members (user_id, district_id, role) values
  ('00000000-0000-0000-0000-00000000d001', 'd0000000-0000-0000-0000-000000000000', 'district_viewer'),
  ('00000000-0000-0000-0000-00000000d002', 'd0000000-0000-0000-0000-000000000000', 'jrotc_district');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-00000000f001');

insert into public.organizations (id, school_id, template, name, slug) values
  ('0a000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000000', 'club', 'NHS', 'nhs'),
  ('0a000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-000000000000', 'club', 'Key Club', 'key-club'),
  ('0b000000-0000-0000-0000-00000000000a', 'b0000000-0000-0000-0000-000000000000', 'club', 'B NHS', 'nhs');
insert into public.memberships (organization_id, user_id, role, status) values
  ('0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000c002', 'adviser', 'active'),
  ('0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000c003', 'member', 'active'),
  ('0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000a002', 'secretary', 'active'),
  ('0a000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000c004', 'officer', 'active'),
  ('0b000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000b001', 'adviser', 'active');
-- Joined a week ago, so last week's events count.
update public.memberships set joined_at = now() - interval '7 days';

set role authenticated;

-- ── Events ─────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000c002');  -- NHS adviser
insert into public.org_events (id, organization_id, school_id, title, starts_at, created_by) values
  ('e0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-00000000000a',
   'b0000000-0000-0000-0000-000000000000', 'Past meeting', now() - interval '2 days',
   '00000000-0000-0000-0000-00000000c003');
select t.ok((select school_id = 'a0000000-0000-0000-0000-000000000000' and created_by = auth.uid()
             from public.org_events where id = 'e0000000-0000-0000-0000-000000000001'),
            'Leader adds an event; school and creator come from the club and caller');
insert into public.org_events (id, organization_id, title, starts_at) values
  ('e0000000-0000-0000-0000-000000000002', '0a000000-0000-0000-0000-00000000000a', 'Meeting now', now() - interval '1 minute'),
  ('e0000000-0000-0000-0000-000000000003', '0a000000-0000-0000-0000-00000000000a', 'Next week', now() + interval '7 days');
select t.fails($$insert into public.org_events (organization_id, title, starts_at)
                 values ('0a000000-0000-0000-0000-00000000000b', 'x', now())$$,
               'Leader of NHS cannot add events to Key Club');
select t.fails($$insert into public.org_events (organization_id, title, starts_at)
                 values (app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'x', now())$$,
               'No club events on the JROTC organization');
select t.fails($$insert into public.org_events (organization_id, title, starts_at, ends_at)
                 values ('0a000000-0000-0000-0000-00000000000a', 'x', now(), now() - interval '1 hour')$$,
               'An event cannot end before it starts');

select t.as('00000000-0000-0000-0000-00000000c003');  -- NHS member
select t.ok((select count(*) from public.org_events) = 3, 'Member sees the club calendar');
select t.fails($$insert into public.org_events (organization_id, title, starts_at)
                 values ('0a000000-0000-0000-0000-00000000000a', 'x', now())$$,
               'Members cannot add events');
select t.ok(t.rows($$update public.org_events set title = 'hacked'$$) = 0, 'Members cannot edit events');
select t.ok(t.rows($$delete from public.org_events$$) = 0, 'Members cannot delete events');

select t.as('00000000-0000-0000-0000-00000000c004');  -- Key Club officer
select t.ok((select count(*) from public.org_events) = 0, 'Another club sees none of NHS''s events');
insert into public.org_events (organization_id, title, starts_at)
values ('0a000000-0000-0000-0000-00000000000b', 'Key Club meeting', now() - interval '1 day');

select t.as('00000000-0000-0000-0000-00000000a001');  -- JROTC SAI
select t.ok((select count(*) from public.org_events) = 0, 'JROTC SAI sees no club events');
select t.as('00000000-0000-0000-0000-00000000d002');  -- JROTC district
select t.ok((select count(*) from public.org_events) = 0, 'JROTC district account sees no club events');
select t.as('00000000-0000-0000-0000-00000000b001');  -- other school
select t.ok((select count(*) from public.org_events) = 0, 'Another school sees no events');
select t.fails($$insert into public.org_events (organization_id, title, starts_at)
                 values ('0a000000-0000-0000-0000-00000000000a', 'x', now())$$,
               'Another school cannot add events');

select t.as('00000000-0000-0000-0000-00000000c001');  -- school admin
select t.ok((select count(*) from public.org_events) = 4, 'School admin reads every club''s calendar');
select t.ok(t.rows($$update public.org_events set title = 'x'$$) = 0, 'School admin oversight is read-only');
select t.as('00000000-0000-0000-0000-00000000d001');  -- district viewer
select t.ok((select count(*) from public.org_events) = 4, 'District viewer reads club calendars');
select t.as('00000000-0000-0000-0000-00000000f001');  -- platform
select t.ok((select count(*) from public.org_events) = 4, 'Platform admin reads club calendars');

-- An event's club never changes.
select t.as('00000000-0000-0000-0000-00000000c002');
select t.fails($$update public.org_events set organization_id = '0a000000-0000-0000-0000-00000000000b'
                 where id = 'e0000000-0000-0000-0000-000000000001'$$,
               'An event cannot move to another club');

-- ── Attendance by leaders ───────────────────────────────────────────────────
insert into public.org_attendance (event_id, user_id, status, organization_id, marked_by) values
  ('e0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000c003', 'present',
   '0a000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000c003'),
  ('e0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a002', 'excused', null, null);
select t.ok((select organization_id = '0a000000-0000-0000-0000-00000000000a' and marked_by = auth.uid()
             from public.org_attendance where user_id = '00000000-0000-0000-0000-00000000c003'),
            'Leader takes attendance; club and marker are filled in');
select t.fails($$insert into public.org_attendance (event_id, user_id, status)
                 values ('e0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000c004', 'present')$$,
               'Cannot mark someone who is not in the club');
select t.fails($$insert into public.org_attendance (event_id, user_id, status)
                 values ('e0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000c002', 'here')$$,
               'Status must be present, late, excused or absent');

select t.as('00000000-0000-0000-0000-00000000a002');  -- NHS secretary (70) takes attendance too
select t.ok(t.rows($$update public.org_attendance set status = 'late'
                     where user_id = '00000000-0000-0000-0000-00000000c003'$$) = 1, 'Secretary corrects a record');
update public.org_attendance set status = 'present' where user_id = '00000000-0000-0000-0000-00000000c003';

select t.as('00000000-0000-0000-0000-00000000c003');  -- member
select t.ok((select count(*) from public.org_attendance) = 1, 'Members see only their own attendance');
select t.fails($$insert into public.org_attendance (event_id, user_id, status)
                 values ('e0000000-0000-0000-0000-000000000002', auth.uid(), 'present')$$,
               'Members cannot mark themselves directly');
select t.ok(t.rows($$update public.org_attendance set status = 'absent'$$) = 0, 'Members cannot change records');

select t.as('00000000-0000-0000-0000-00000000c004');
select t.ok((select count(*) from public.org_attendance) = 0, 'Another club sees no NHS attendance');
select t.fails($$insert into public.org_attendance (event_id, user_id, status)
                 values ('e0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000c003', 'absent')$$,
               'Another club''s officer cannot mark NHS attendance');
select t.as('00000000-0000-0000-0000-00000000a001');
select t.ok((select count(*) from public.org_attendance) = 0, 'JROTC SAI sees no club attendance');
select t.as('00000000-0000-0000-0000-00000000c001');
select t.ok((select count(*) from public.org_attendance) = 2, 'School admin reads club attendance');
select t.ok(t.rows($$delete from public.org_attendance$$) = 0, 'School admin cannot delete attendance');

-- ── Self check-in ───────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000c003');
select t.fails($$select public.open_event_checkin('e0000000-0000-0000-0000-000000000002')$$,
               'Members cannot open check-in');
select t.fails($$select public.check_in_event('e0000000-0000-0000-0000-000000000002', 'ABCDEF')$$,
               'Check-in is closed until a leader opens it');

select t.as('00000000-0000-0000-0000-00000000c002');
select set_config('t.code', (select code from public.open_event_checkin('e0000000-0000-0000-0000-000000000002', 20)), false);
select t.ok(current_setting('t.code') ~ '^[A-Z2-9]{6}$', 'Leader opens check-in and gets a 6-character code');
select t.ok((select is_open and code = current_setting('t.code') from public.event_checkin_status('e0000000-0000-0000-0000-000000000002')),
            'Leader sees the open code');

select t.as('00000000-0000-0000-0000-00000000c003');
select t.ok((select is_open and code is null from public.event_checkin_status('e0000000-0000-0000-0000-000000000002')),
            'Members see check-in is open but not the code');
select t.fails($$select public.check_in_event('e0000000-0000-0000-0000-000000000002', 'WRONG1')$$,
               'A wrong code is refused');
select t.ok(public.check_in_event('e0000000-0000-0000-0000-000000000002', lower(current_setting('t.code'))) = 'present',
            'Member checks in with the code (any case)');
select t.ok((select method = 'self' and status = 'present' from public.org_attendance
             where event_id = 'e0000000-0000-0000-0000-000000000002'), 'Self check-in is recorded');

select t.as('00000000-0000-0000-0000-00000000c004');
select t.fails(format($$select public.check_in_event('e0000000-0000-0000-0000-000000000002', %L)$$, current_setting('t.code')),
               'Someone from another club cannot check in, even with the code');
select t.ok((select count(*) from public.event_checkin_status('e0000000-0000-0000-0000-000000000002')) = 0,
            'Another club cannot see check-in status');

select t.as('00000000-0000-0000-0000-00000000c002');
select public.close_event_checkin('e0000000-0000-0000-0000-000000000002');
select t.as('00000000-0000-0000-0000-00000000a002');
select t.fails(format($$select public.check_in_event('e0000000-0000-0000-0000-000000000002', %L)$$, current_setting('t.code')),
               'Check-in closes when a leader closes it');

-- ── Totals ──────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000c002');
select t.ok((select present = 2 and events = 2 and rate = 100 from public.org_attendance_summary('0a000000-0000-0000-0000-00000000000a')
             where user_id = '00000000-0000-0000-0000-00000000c003'), 'Summary: member at both past meetings');
select t.ok((select excused = 1 and unmarked = 1 and rate = 0 from public.org_attendance_summary('0a000000-0000-0000-0000-00000000000a')
             where user_id = '00000000-0000-0000-0000-00000000a002'), 'Summary: excused events are left out of the rate');
select t.ok((select count(*) from public.org_attendance_summary('0a000000-0000-0000-0000-00000000000a')) = 3,
            'Leaders get every member''s totals');

select t.as('00000000-0000-0000-0000-00000000c003');
select t.ok((select count(*) from public.org_attendance_summary('0a000000-0000-0000-0000-00000000000a')) = 1,
            'Members get only their own totals');
select t.as('00000000-0000-0000-0000-00000000c004');
select t.ok((select count(*) from public.org_attendance_summary('0a000000-0000-0000-0000-00000000000a')) = 0,
            'Another club gets no totals');
select t.as('00000000-0000-0000-0000-00000000a001');
select t.ok((select count(*) from public.org_attendance_summary('0a000000-0000-0000-0000-00000000000a')) = 0,
            'JROTC SAI gets no club totals');
select t.as('00000000-0000-0000-0000-00000000c001');
select t.ok((select count(*) from public.org_attendance_summary('0a000000-0000-0000-0000-00000000000a')) = 3,
            'School admin gets club totals');

-- ── Leaving and deleting ───────────────────────────────────────────────────
reset role;
update public.memberships set status = 'left' where user_id = '00000000-0000-0000-0000-00000000c003'
  and organization_id = '0a000000-0000-0000-0000-00000000000a';
set role authenticated;
select t.as('00000000-0000-0000-0000-00000000c003');
select t.ok((select count(*) from public.org_events) = 0, 'After leaving, the calendar is hidden');
select t.ok((select count(*) from public.org_attendance) = 2, 'After leaving, a member still sees their own attendance');

select t.as('00000000-0000-0000-0000-00000000c002');
delete from public.org_events where id = 'e0000000-0000-0000-0000-000000000002';
select t.ok((select count(*) from public.org_attendance where event_id = 'e0000000-0000-0000-0000-000000000002') = 0,
            'Deleting an event removes its attendance');

-- A club can let any officer-level setting manage events.
reset role;
update public.organizations set settings = '{"events": {"manage_level": 100}}' where id = '0a000000-0000-0000-0000-00000000000a';
set role authenticated;
select t.as('00000000-0000-0000-0000-00000000a002');
select t.fails($$insert into public.org_events (organization_id, title, starts_at)
                 values ('0a000000-0000-0000-0000-00000000000a', 'x', now())$$,
               'settings.events.manage_level raises who can manage events');
