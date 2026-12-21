-- Who can see what: JROTC records stay in the JROTC chain of command, clubs
-- stay walled off from each other, and people in several organizations get
-- each organization's rights only there. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.districts (id, name) values ('d0000000-0000-0000-0000-000000000000', 'District');
insert into public.schools (id, slug, name, district_id, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'd0000000-0000-0000-0000-000000000000', 'active');

-- JROTC: SAI, S1 (70), a cadet. Club-only: school admin, NHS adviser, Key Club officer.
select t.user('00000000-0000-0000-0000-00000000a001', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-00000000a002', 'a0000000-0000-0000-0000-000000000000', 's1_adjutant');
select t.user('00000000-0000-0000-0000-00000000a003', 'a0000000-0000-0000-0000-000000000000', 'cadet');
select t.user('00000000-0000-0000-0000-00000000c001', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000c002', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000c003', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
update public.profiles set extra = '{"jrotc": false}'
 where user_id in ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000c002', '00000000-0000-0000-0000-00000000c003');
insert into public.school_admins (school_id, user_id) values ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000c001');

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000d001'), ('00000000-0000-0000-0000-00000000d002'), ('00000000-0000-0000-0000-00000000f001');
insert into public.district_members (user_id, district_id, role) values
  ('00000000-0000-0000-0000-00000000d001', 'd0000000-0000-0000-0000-000000000000', 'district_admin'),
  ('00000000-0000-0000-0000-00000000d002', 'd0000000-0000-0000-0000-000000000000', 'jrotc_district');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-00000000f001');

insert into public.organizations (id, school_id, template, name, slug) values
  ('0a000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000000', 'club', 'NHS', 'nhs'),
  ('0a000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-000000000000', 'club', 'Key Club', 'key-club');
insert into public.memberships (organization_id, user_id, role, status) values
  ('0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000c002', 'adviser', 'active'),
  ('0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000a003', 'vice_president', 'active'),  -- JROTC cadet, NHS officer
  ('0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000a002', 'member', 'active'),     -- JROTC S1, NHS member
  ('0a000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000c003', 'officer', 'active');
select set_config('t.jrotc', app.jrotc_org_id('a0000000-0000-0000-0000-000000000000')::text, false);

-- Records: JROTC roster + hours, NHS hours, Key Club hours.
insert into public.roster (school_id, full_name) values ('a0000000-0000-0000-0000-000000000000', 'Doe, Jane');
insert into public.service_hours (school_id, organization_id, linked_user_id, activity_name, total_hours) values
  ('a0000000-0000-0000-0000-000000000000', current_setting('t.jrotc')::uuid, '00000000-0000-0000-0000-00000000a003', 'Color guard', 2),
  ('a0000000-0000-0000-0000-000000000000', '0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000a002', 'Tutoring', 3),
  ('a0000000-0000-0000-0000-000000000000', '0a000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000c003', 'Park cleanup', 4);

-- Counts every row of every JROTC table the caller can read.
create function t.jrotc_rows() returns int language plpgsql as $$
declare tbl text; n int; total int := 0;
begin
  for tbl in select c.table_name from information_schema.columns c
             join information_schema.tables tb using (table_schema, table_name)
             where c.table_schema = 'public' and c.column_name = 'organization_id'
               and tb.table_type = 'BASE TABLE' and c.table_name not in ('memberships', 'org_signup_codes', 'organization_roles',
                                                                  'instructors')  -- public: shown on the school's website
  loop
    begin
      execute format('select count(*) from public.%I where organization_id = %L', tbl, current_setting('t.jrotc')) into n;
    exception when insufficient_privilege then n := 0;
    end;
    total := total + n;
  end loop;
  return total;
end $$;
grant execute on function t.jrotc_rows() to authenticated;

set role authenticated;

-- ── School admin: runs clubs, sees nothing of JROTC ─────────────────────────
select t.as('00000000-0000-0000-0000-00000000c001');
select t.ok(t.jrotc_rows() = 0, 'School admin reads no row of any JROTC table');
select t.ok((select count(*) from public.organization_roles where organization_id = current_setting('t.jrotc')::uuid) = 0,
            'or the JROTC program''s roles');
select t.ok((select count(*) from public.profiles) = 1, 'School admin reads only their own profile');
select t.ok((select count(*) from public.memberships where organization_id = current_setting('t.jrotc')::uuid) = 0,
            'School admin cannot see JROTC memberships');
select t.ok((select count(*) from public.org_members(current_setting('t.jrotc')::uuid)) = 0, 'No JROTC member list');
select t.ok((select count(*) from public.org_hours_summary(current_setting('t.jrotc')::uuid)) = 0, 'No JROTC hours summary');
select t.ok(t.rows($$update public.organizations set name = 'x', settings = '{}' where template = 'jrotc'$$) = 0,
            'School admin cannot edit the JROTC program or its rules');
select t.ok(t.rows($$delete from public.organizations where template = 'jrotc'$$) = 0, 'or delete it');
select t.fails($$select public.set_org_signup_code(current_setting('t.jrotc')::uuid, 'JROTC-CODE')$$, 'or give it a sign-up code');
select t.fails($$insert into public.memberships (organization_id, user_id, role, status)
                 values (current_setting('t.jrotc')::uuid, auth.uid(), 'senior_army_instructor', 'active')$$,
               'School admin cannot make themselves a JROTC instructor');
select t.ok(not exists (select 1 from public.my_organizations() where template = 'jrotc'), 'School admin is not in JROTC');
-- … but runs the clubs
select t.ok((select count(*) from public.service_hours) = 2, 'School admin sees both clubs'' hours');
select t.ok((select count(*) from public.org_members('0a000000-0000-0000-0000-00000000000b')) = 1, 'and their members');
select t.ok(t.rows($$update public.memberships set role = 'president'
                     where organization_id = '0a000000-0000-0000-0000-00000000000b'$$) = 1, 'and manages club roles');

-- ── JROTC SAI: all of JROTC, none of the clubs ──────────────────────────────
select t.as('00000000-0000-0000-0000-00000000a001');
select t.ok(t.jrotc_rows() = 2, 'SAI reads JROTC records (roster + hours)');
select t.ok((select count(*) from public.service_hours where organization_id <> current_setting('t.jrotc')::uuid) = 0,
            'SAI cannot read club hours');
select t.ok((select count(*) from public.memberships where organization_id <> current_setting('t.jrotc')::uuid) = 0,
            'SAI cannot read club memberships');
select t.ok((select count(*) from public.org_members('0a000000-0000-0000-0000-00000000000a')) = 0, 'No NHS member list for the SAI');
select t.ok(not public.is_school_admin(), 'SAI is not a school admin by rank');
select t.fails($$select public.create_organization('Chess')$$, 'SAI cannot create clubs');
select t.ok(t.rows($$update public.organizations set name = 'x' where slug = 'nhs'$$) = 0, 'SAI cannot edit NHS');
select t.ok(not exists (select 1 from public.profiles where user_id = '00000000-0000-0000-0000-00000000c002'),
            'SAI cannot read club-only profiles');

-- ── Club vs club ────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000c002');  -- NHS adviser
select t.ok((select count(*) from public.service_hours) = 1
            and (select organization_id from public.service_hours) = '0a000000-0000-0000-0000-00000000000a',
            'NHS adviser sees NHS hours only');
select t.ok((select count(*) from public.memberships where organization_id = '0a000000-0000-0000-0000-00000000000b') = 0,
            'NHS adviser cannot read Key Club memberships');
select t.ok((select count(*) from public.org_hours_summary('0a000000-0000-0000-0000-00000000000b')) = 0, 'or its hours summary');
select t.ok(t.rows($$update public.organizations set name = 'x' where slug = 'key-club'$$) = 0, 'or edit Key Club');
select t.ok(t.rows($$update public.service_hours set status = 'approved' where activity_name = 'Park cleanup'$$) = 0,
            'or approve Key Club hours');
select t.ok(t.jrotc_rows() = 0, 'NHS adviser reads no JROTC record');
select t.as('00000000-0000-0000-0000-00000000c003');  -- Key Club officer
select t.ok((select count(*) from public.service_hours where organization_id = '0a000000-0000-0000-0000-00000000000a') = 0,
            'Key Club officer cannot read NHS hours');
select t.ok((select count(*) from public.org_members('0a000000-0000-0000-0000-00000000000a')) = 0, 'or NHS members');

-- ── Several memberships: each organization's rights stay in that organization ─
select t.as('00000000-0000-0000-0000-00000000a003');  -- JROTC cadet (1) + NHS vice president (75)
select t.ok(t.rows($$update public.service_hours set status = 'approved' where activity_name = 'Tutoring'$$) = 1,
            'As NHS vice president (Log and approve service hours): reviews NHS hours');
select t.ok((select count(*) from public.service_hours where organization_id = current_setting('t.jrotc')::uuid
             and linked_user_id <> auth.uid()) = 0, 'As a JROTC cadet: no one else''s JROTC hours');
select t.ok((select count(*) from public.profiles) = 1, 'NHS officer rank gives no JROTC profile access');
select t.fails($$insert into public.roster (full_name) values ('Roe, Sam')$$, 'NHS officer rank gives no JROTC roster writes');
select t.ok(app.my_org_level(current_setting('t.jrotc')::uuid) = 1 and app.my_org_level('0a000000-0000-0000-0000-00000000000a') = 75,
            'Levels are per organization');

select t.as('00000000-0000-0000-0000-00000000a002');  -- JROTC S1 (70) + NHS member (1)
select t.ok((select count(*) from public.service_hours where organization_id = current_setting('t.jrotc')::uuid) = 1,
            'As JROTC S1: reviews JROTC hours');
select t.ok(t.rows($$update public.service_hours set status = 'rejected'
                     where organization_id = '0a000000-0000-0000-0000-00000000000a'$$) = 0,
            'As an NHS member: cannot review NHS hours');
select t.ok((select count(*) from public.memberships where organization_id = '0a000000-0000-0000-0000-00000000000a'
             and status <> 'active') = 0, 'and sees no NHS join requests');
select t.fails($$update public.memberships set role = 'president'
                 where organization_id = '0a000000-0000-0000-0000-00000000000a' and user_id = auth.uid()$$,
               'JROTC staff rank does not carry into NHS');

-- ── District accounts ───────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000d001');  -- district admin
select t.ok(exists (select 1 from public.schools), 'District admin sees their schools');
select t.ok(t.jrotc_rows() = 0, 'District admin reads no JROTC record');
select t.ok((select count(*) from public.profiles) = 0, 'or profiles');
select t.ok((select count(*) from public.service_hours) = 2, 'but sees club hours (read only)');
select t.ok(t.rows($$update public.service_hours set status = 'approved'$$) = 0, 'and cannot change them');
select t.as('00000000-0000-0000-0000-00000000d002');  -- JROTC district (DAI)
select t.ok(t.jrotc_rows() = 2, 'JROTC district account reads JROTC records');
select t.ok((select count(*) from public.service_hours where organization_id <> current_setting('t.jrotc')::uuid) = 0,
            'but not club records');

-- ── Platform support ────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000f001');
select t.ok(t.jrotc_rows() = 2 and (select count(*) from public.service_hours) = 3, 'Platform admins can read everything');
reset role;
