-- Organizations, memberships and school admins. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');

-- School A: SAI (JROTC 100), an activities director (school admin, no JROTC role),
-- a teacher, three students. School B: one student.
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-0000000000a5', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-0000000000a6', 'a0000000-0000-0000-0000-000000000000', 'battalion_commander');
select t.user('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 'cadet', null, false);
insert into public.school_admins (school_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a2');
-- The students and the director are club-only accounts (no JROTC membership).
update public.profiles set extra = '{"jrotc": false}'
 where user_id not in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a6');

-- Templates
select t.ok((select count(*) from public.org_roles where template = 'jrotc') = (select count(*) from public.roles),
            'JROTC template has every JROTC role');
select t.ok(not exists (select 1 from public.roles r left join public.org_roles o
                          on o.template = 'jrotc' and o.role = r.role
                        where o.level is distinct from r.level),
            'JROTC template levels match public.roles exactly');
select t.ok((select level from public.org_roles where template = 'club' and role = 'adviser') = 100
            and (select level from public.org_roles where template = 'club' and role = 'member') = 1,
            'Club template: Adviser 100, Member 1');

-- ── Creating organizations ──────────────────────────────────────────────────
set role authenticated;

select t.as('00000000-0000-0000-0000-0000000000a3');
select t.fails($$select public.create_organization('Chess Club')$$, 'A student cannot create an organization');
select t.fails($$insert into public.organizations (template, name, slug) values ('club', 'Chess', 'chess')$$,
               'A student cannot insert an organization directly');

select t.as('00000000-0000-0000-0000-0000000000a6');
select t.fails($$select public.create_organization('Chess Club')$$,
               'Battalion commander (90) is not a school admin');

-- a2 is an activities director (school_admins row, no JROTC role). a4 becomes NHS adviser.
select t.as('00000000-0000-0000-0000-0000000000a2');
select public.create_organization('National Honor Society', 'club', 'nhs', '00000000-0000-0000-0000-0000000000a4');
select t.ok((select school_id = 'a0000000-0000-0000-0000-000000000000' and template = 'club'
             from public.organizations where slug = 'nhs'), 'School admin creates NHS in their school');
select t.ok((select role = 'adviser' and status = 'active' and joined_at is not null from public.memberships
             where user_id = '00000000-0000-0000-0000-0000000000a4'), 'Named adviser becomes active Adviser');
select t.fails($$select public.create_organization('Second NHS', 'club', 'nhs')$$, 'Slugs are unique within a school');
select t.fails($$select public.create_organization('JROTC', 'jrotc')$$, 'School admin cannot create a JROTC program');

select public.create_organization('Key Club', 'club', null, null);
select t.ok(exists (select 1 from public.organizations where slug = 'key-club'), 'Slug made from the name');
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.fails($$select public.create_organization('Chess Club')$$, 'The JROTC SAI is not a school admin by rank');
select t.as('00000000-0000-0000-0000-0000000000a2');
select set_config('t.nhs', id::text, false) from public.organizations where slug = 'nhs';
reset role;
insert into public.organizations (id, school_id, template, name, slug, join_policy) values
  ('0b000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000000', 'club', 'B Club', 'b-club', 'open'),
  ('0a000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-000000000000', 'club', 'Robotics', 'robotics', 'invite');
set role authenticated;

-- ── Seeing organizations ────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.ok((select count(*) from public.organizations) = 4, 'A student sees their own school''s organizations only');
select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok((select count(*) from public.organizations) = 2, 'School B sees only its own (club + JROTC)');
select t.ok((select count(*) from public.memberships) = 0, 'School B sees no school A memberships');
select t.fails($$insert into public.memberships (organization_id, user_id)
                 values (current_setting('t.nhs')::uuid, '00000000-0000-0000-0000-0000000000b1')$$,
               'Cannot join another school''s organization');
select t.fails($$insert into public.memberships (organization_id, user_id)
                 values ((select id from public.organizations where slug = 'b-club'), '00000000-0000-0000-0000-0000000000a5')$$,
               'Cannot add someone from another school');

-- ── Joining ─────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000b1');
insert into public.memberships (organization_id, user_id) values ('0b000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1');
select t.ok((select status = 'active' and role = 'member' from public.memberships
             where user_id = '00000000-0000-0000-0000-0000000000b1'), 'Open organization: joining is immediate');

select t.as('00000000-0000-0000-0000-0000000000a5');
insert into public.memberships (organization_id, user_id, role, status)
  select id, '00000000-0000-0000-0000-0000000000a5', 'president', 'active' from public.organizations where slug = 'nhs';
select t.ok((select m.status = 'pending' and m.role = 'member' and m.joined_at is null from public.memberships m
             join public.organizations o on o.id = m.organization_id
             where o.slug = 'nhs' and m.user_id = '00000000-0000-0000-0000-0000000000a5'),
            'Join request is forced to pending Member, whatever was sent');
select t.ok(not app.in_org((select id from public.organizations where slug = 'nhs')), 'Pending member has no access');
select t.fails($$insert into public.memberships (organization_id, user_id)
                 values ('0a000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000a5')$$,
               'Invite-only organization refuses join requests');
select t.fails($$insert into public.memberships (organization_id, user_id)
                 select id, '00000000-0000-0000-0000-0000000000a3' from public.organizations where slug = 'nhs'$$,
               'A student cannot sign someone else up');
select t.fails($$update public.memberships set status = 'active' where user_id = auth.uid()$$,
               'A student cannot approve their own request');
select t.ok((select count(*) from public.org_members((select id from public.organizations where slug = 'nhs'))) = 0,
            'Pending member cannot list members');

-- ── Leaders ─────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a4');  -- NHS adviser (100)
select t.ok(app.in_org((select id from public.organizations where slug = 'nhs'), 100), 'Adviser is level 100 in NHS');
select t.ok(not app.in_org((select id from public.organizations where slug = 'key-club')), 'Adviser of NHS has no Key Club access');
select t.ok((select count(*) from public.org_members((select id from public.organizations where slug = 'nhs'))) = 2,
            'Adviser sees members and pending requests');
update public.memberships set status = 'active', role = 'treasurer'
  where user_id = '00000000-0000-0000-0000-0000000000a5';
select t.ok((select status = 'active' and joined_at is not null from public.memberships
             where user_id = '00000000-0000-0000-0000-0000000000a5'), 'Adviser approves a request and names a Treasurer');
select t.ok((select email is null from public.org_members((select id from public.organizations where slug = 'nhs')) limit 1),
            'org_members runs for the adviser');
update public.organizations set name = 'NHS Chapter', settings = '{"service_hours":{"required":20}}' where slug = 'nhs';
select t.ok((select name from public.organizations where slug = 'nhs') = 'NHS Chapter', 'Adviser (80+) edits the organization');
select t.fails($$update public.organizations set status = 'archived' where slug = 'nhs'$$, 'Adviser cannot archive (school admin only)');
select t.fails($$update public.organizations set school_id = 'b0000000-0000-0000-0000-000000000000' where slug = 'nhs'$$,
               'Nobody can move an organization to another school');
select t.ok(t.rows($$delete from public.organizations where slug = 'nhs'$$) = 0, 'Adviser deletes nothing');

-- Treasurer (70) a5 runs membership below their level once Approve new
-- members is ticked for Treasurer.
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.fails($$insert into public.memberships (organization_id, user_id)
                 select id, '00000000-0000-0000-0000-0000000000a3' from public.organizations where slug = 'nhs'$$,
               'Treasurer without Approve new members cannot add members');
select t.grant_org((select id from public.organizations where slug = 'nhs'), 'treasurer', 'approve_members');
insert into public.memberships (organization_id, user_id, school_id)
  select id, '00000000-0000-0000-0000-0000000000a3', 'b0000000-0000-0000-0000-000000000000' from public.organizations where slug = 'nhs';
select t.ok((select status = 'pending' and school_id = 'a0000000-0000-0000-0000-000000000000' from public.memberships m
             where m.user_id = '00000000-0000-0000-0000-0000000000a3'), 'Officer adds a member; school_id comes from the organization');
update public.memberships set status = 'active', title = 'Tutoring Chair' where user_id = '00000000-0000-0000-0000-0000000000a3';
select t.ok((select status from public.memberships where user_id = '00000000-0000-0000-0000-0000000000a3') = 'active',
            'Officer (70) approves a member');
select t.fails($$update public.memberships set role = 'secretary' where user_id = '00000000-0000-0000-0000-0000000000a3'$$,
               'Officer cannot give a role at their own level');
select t.fails($$update public.memberships set role = 'president' where user_id = auth.uid()$$,
               'Officer cannot promote themselves');
select t.fails($$update public.memberships set status = 'suspended' where user_id = '00000000-0000-0000-0000-0000000000a4'$$,
               'Officer cannot change the adviser');
select t.ok(t.rows($$update public.organizations set name = 'x' where slug = 'nhs'$$) = 0,
            'Officer without Manage settings cannot edit the organization');
select t.fails($$insert into public.memberships (organization_id, user_id, role)
                 select id, '00000000-0000-0000-0000-0000000000a6', 'nonsense' from public.organizations where slug = 'nhs'$$,
               'Unknown roles are refused');

-- Member a3: may only leave, then ask to rejoin.
select t.as('00000000-0000-0000-0000-0000000000a3');
select t.ok(app.in_org((select id from public.organizations where slug = 'nhs')), 'Active member is in the organization');
select t.ok((select count(*) from public.org_members((select id from public.organizations where slug = 'nhs'))) = 3,
            'Members see the active member list');
select t.ok((select count(*) from public.memberships) = 3, 'Members see active memberships');
select t.fails($$update public.memberships set title = 'President' where user_id = auth.uid()$$, 'Member cannot change own title');
select t.ok(t.rows($$update public.memberships set role = 'member' where user_id = '00000000-0000-0000-0000-0000000000a5'$$) = 0,
            'Member cannot change others');
select t.fails($$delete from public.memberships where user_id = auth.uid()$$, 'Active member leaves by status, not delete');
update public.memberships set status = 'left' where user_id = auth.uid();
select t.ok(not app.in_org((select id from public.organizations where slug = 'nhs')), 'After leaving: no access');
update public.memberships set status = 'active' where user_id = auth.uid();
select t.ok((select status = 'pending' and title is null and role = 'member' from public.memberships where user_id = auth.uid()),
            'Rejoining goes back to a pending request');
delete from public.memberships where user_id = auth.uid();
select t.ok(not exists (select 1 from public.memberships where user_id = auth.uid()), 'Member can cancel a pending request');

-- my_organizations()
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.ok((select role_label = 'Treasurer' and level = 70 and terminology ->> 'member' = 'Member'
                    and 'service_hours' = any(modules) and (settings #>> '{service_hours,required}') = '20'
             from public.my_organizations() where slug = 'nhs'), 'my_organizations lists role, level, words and modules');

-- Suspended account or inactive school: no access
reset role;
select t.as('');
update public.profiles set suspended = true where user_id = '00000000-0000-0000-0000-0000000000a5';
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.ok(not app.in_org((select id from public.organizations where slug = 'nhs')), 'Suspended account loses organization access');
reset role;
select t.as('');
update public.profiles set suspended = false where user_id = '00000000-0000-0000-0000-0000000000a5';
update public.schools set status = 'suspended' where slug = 'school-a';
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.ok(not app.in_org((select id from public.organizations where slug = 'nhs')), 'Suspended school: no access');
reset role;
select t.as('');
update public.schools set status = 'active' where slug = 'school-a';
set role authenticated;

-- School admin powers
select t.as('00000000-0000-0000-0000-0000000000a2');
update public.organizations set status = 'archived' where slug = 'key-club';
select t.ok((select status from public.organizations where slug = 'key-club') = 'archived', 'School admin archives a club');
select t.ok(t.rows($$delete from public.organizations where slug = 'key-club'$$) = 1, 'School admin deletes a club');
select t.fails($$update public.memberships set role = 'nonsense' where user_id = '00000000-0000-0000-0000-0000000000a4'$$,
               'Unknown roles are refused for admins too');
select t.ok(t.rows($$update public.memberships set role = 'co_adviser' where user_id = '00000000-0000-0000-0000-0000000000a5'$$) = 1,
            'School admin can change any club role');
insert into public.school_admins (school_id, user_id) values ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a3');
select t.ok(exists (select 1 from public.school_admins where user_id = '00000000-0000-0000-0000-0000000000a3'),
            'A school admin appoints another school admin');
select t.fails($$insert into public.school_admins (school_id, user_id)
                 values ('b0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a5')$$,
               'Cannot appoint admins for another school');

select t.as('00000000-0000-0000-0000-0000000000a1');
select t.fails($$insert into public.school_admins (school_id, user_id)
                 values ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a6')$$,
               'The JROTC SAI cannot appoint school admins');
reset role;
select t.as('');

-- JROTC program cannot be deleted or created by school admins
select t.fails($$insert into public.organizations (school_id, template, name, slug)
                 values ('a0000000-0000-0000-0000-000000000000', 'jrotc', 'JROTC 2', 'jrotc-2')$$,
               'Only one JROTC program per school');
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok(t.rows($$delete from public.organizations where template = 'jrotc'$$) = 0, 'School admin cannot delete the JROTC program');
reset role;
select t.as('');

-- District and platform read; outsiders don't
insert into public.districts (id, name) values ('d0000000-0000-0000-0000-000000000000', 'District');
update public.schools set district_id = 'd0000000-0000-0000-0000-000000000000' where slug = 'school-a';
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000d1'), ('00000000-0000-0000-0000-0000000000f1');
insert into public.district_members (user_id, district_id) values ('00000000-0000-0000-0000-0000000000d1', 'd0000000-0000-0000-0000-000000000000');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000f1');
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000d1');
select t.ok((select count(*) from public.memberships) > 0 and (select count(*) from public.organizations) = 3,
            'District reads its schools'' organizations and memberships');
select t.ok(t.rows($$update public.organizations set name = 'x'$$) = 0, 'District cannot edit');
select t.as('00000000-0000-0000-0000-0000000000f1');
select t.ok((select count(*) from public.organizations) = 5, 'Platform admin reads all organizations');
reset role;

set role anon;
select t.fails($$select * from public.organizations$$, 'Public cannot read organizations');
select t.fails($$select * from public.memberships$$, 'Public cannot read memberships');
reset role;
