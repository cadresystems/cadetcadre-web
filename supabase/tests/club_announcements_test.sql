-- ClubCadre club announcements. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.districts (id, name) values ('d0000000-0000-0000-0000-000000000000', 'District');
insert into public.schools (id, slug, name, district_id, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'd0000000-0000-0000-0000-000000000000', 'active');

-- c001 school admin, c002 NHS adviser, c003 NHS member, c004 Key Club officer,
-- a001 JROTC SAI (not in any club).
select t.user('00000000-0000-0000-0000-00000000c001', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000c002', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000c003', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000c004', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000a001', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
update public.profiles set extra = '{"jrotc": false}' where user_id::text like '%c00_';
update public.profiles set full_name = 'Ada Adviser' where user_id = '00000000-0000-0000-0000-00000000c002';
insert into public.school_admins (school_id, user_id) values ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000c001');

insert into public.organizations (id, school_id, template, name, slug) values
  ('0a000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000000', 'club', 'NHS', 'nhs'),
  ('0a000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-000000000000', 'club', 'Key Club', 'key-club');
insert into public.memberships (organization_id, user_id, role, status) values
  ('0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000c002', 'adviser', 'active'),
  ('0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000c003', 'member', 'active'),
  ('0a000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000c004', 'officer', 'active');

set role authenticated;

select t.as('00000000-0000-0000-0000-00000000c002');  -- NHS adviser
insert into public.org_announcements (id, organization_id, school_id, title, body, created_by) values
  ('a1000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-00000000000a',
   'a0000000-0000-0000-0000-000000000000', 'Induction Jan 15', 'Wear white.', '00000000-0000-0000-0000-00000000c003');
select t.ok((select created_by = auth.uid() and author_name = 'Ada Adviser'
             from public.org_announcements where id = 'a1000000-0000-0000-0000-000000000001'),
            'Adviser posts; author comes from the caller, not the row');
select t.fails($$insert into public.org_announcements (organization_id, title)
                 values ('0a000000-0000-0000-0000-00000000000b', 'x')$$,
               'NHS adviser cannot post to Key Club');
select t.fails($$insert into public.org_announcements (organization_id, title)
                 values (app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'x')$$,
               'No club announcements on the JROTC organization');
insert into public.org_announcements (id, organization_id, title, body, pinned) values
  ('a1000000-0000-0000-0000-000000000002', '0a000000-0000-0000-0000-00000000000a', 'Bulk', null, null);
select t.ok((select not pinned and body = '' from public.org_announcements where id = 'a1000000-0000-0000-0000-000000000002'),
            'Missing pinned/body (bulk inserts) become false/empty');
delete from public.org_announcements where id = 'a1000000-0000-0000-0000-000000000002';
select t.ok(t.rows($$update public.org_announcements set pinned = true$$) = 1, 'Adviser pins');

select t.as('00000000-0000-0000-0000-00000000c003');  -- NHS member
select t.ok((select count(*) from public.org_announcements) = 1, 'Member reads the club''s announcements');
select t.fails($$insert into public.org_announcements (organization_id, title)
                 values ('0a000000-0000-0000-0000-00000000000a', 'x')$$,
               'Members cannot post');
select t.ok(t.rows($$update public.org_announcements set title = 'hacked'$$) = 0, 'Members cannot edit');
select t.ok(t.rows($$delete from public.org_announcements$$) = 0, 'Members cannot delete');

select t.as('00000000-0000-0000-0000-00000000c004');  -- Key Club officer
select t.ok((select count(*) from public.org_announcements) = 0, 'Another club sees nothing');
insert into public.org_announcements (organization_id, title) values ('0a000000-0000-0000-0000-00000000000b', 'Car wash');

select t.as('00000000-0000-0000-0000-00000000a001');  -- JROTC SAI
select t.ok((select count(*) from public.org_announcements) = 0, 'JROTC SAI sees no club announcements');

select t.as('00000000-0000-0000-0000-00000000c001');  -- school admin
select t.ok((select count(*) from public.org_announcements) = 2, 'School admin reads every club');
select t.ok(t.rows($$delete from public.org_announcements where title = 'Car wash'$$) = 1, 'School admin can delete');

select t.as_aal1('00000000-0000-0000-0000-00000000c002');  -- adviser, password only
select t.ok((select count(*) from public.org_announcements) = 0, 'Adviser sees nothing before two-step');
