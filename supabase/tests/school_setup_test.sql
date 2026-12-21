-- School setup wizard and per-organization roles and permissions.
-- Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');
select t.user('00000000-0000-0000-0000-00000000a001', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-00000000a002', 'a0000000-0000-0000-0000-000000000000', 'battalion_xo');
select t.user('00000000-0000-0000-0000-00000000a003', 'a0000000-0000-0000-0000-000000000000', 'cadet');
select t.user('00000000-0000-0000-0000-00000000a004', 'a0000000-0000-0000-0000-000000000000', 's5_public_affairs');
select t.user('00000000-0000-0000-0000-00000000b001', 'b0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
-- A school admin who runs clubs.
select t.user('00000000-0000-0000-0000-00000000a009', 'a0000000-0000-0000-0000-000000000000', 'cadet');
update public.profiles set extra = '{"jrotc": false}' where user_id = '00000000-0000-0000-0000-00000000a009';
insert into public.school_admins (school_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000a009');

select t.ok((select setup_completed_at is null from public.schools where slug = 'school-a'),
            'A new school starts with setup not done');
select t.ok((select count(*) from public.organization_roles r
             where r.organization_id = app.jrotc_org_id('a0000000-0000-0000-0000-000000000000')) = 30,
            'The JROTC program gets its own copy of the 30 JROTC school roles (no DAI)');

set role authenticated;

-- ── Setup status and school profile ─────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000a001');
select t.ok((public.school_setup_status() ->> 'can_setup')::boolean
            and not (public.school_setup_status() ->> 'complete')::boolean, 'The SAI runs setup');
select public.save_school_profile('School A High', 'SAHS',
  '{"description": "Home of the Eagles", "contact_email": "jrotc@a.test"}', '{"accent": "#123ABC"}');
select t.ok((select about ->> 'contact_email' = 'jrotc@a.test' and branding ->> 'accent' = '#123ABC' and name = 'School A High'
             from public.schools where slug = 'school-a'), 'School info is saved');
select t.fails($$select public.save_school_profile('School A', null, '{}', '{"accent": "red"}')$$, 'A bad color is refused');

select t.as('00000000-0000-0000-0000-00000000a003');
select t.ok(not (public.school_setup_status() ->> 'can_setup')::boolean, 'A cadet can''t run setup');
select t.fails($$select public.save_school_profile('Hacked', null, '{}', '{}')$$, 'or save school info');
select t.fails($$select public.complete_school_setup()$$, 'or finish setup');
select t.fails($$select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'cadet', 'Cadet', '{administrator}', true)$$,
               'or change roles');

-- ── Roles: Discord-style ────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000a001');
select t.ok('administrator' = any(public.my_permissions(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'))),
            'The SAI starts as Administrator');
select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'company_s7_assistant',
                            'Company Projects NCO', '{}', false);
select t.ok((select not enabled and label = 'Company Projects NCO' from public.organization_roles
             where organization_id = app.jrotc_org_id('a0000000-0000-0000-0000-000000000000') and role = 'company_s7_assistant'),
            'A built-in role can be renamed and turned off');
select t.fails($$update public.profiles set role = 'company_s7_assistant' where user_id = '00000000-0000-0000-0000-00000000a003'$$,
               'A turned-off role can''t be given out');
select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'company_s7_assistant',
                            'Company S7 Assistant', '{}', true);
select t.ok(t.rows($$update public.profiles set role = 'company_s7_assistant' where user_id = '00000000-0000-0000-0000-00000000a003'$$) = 1,
            'and once it''s back on it can');
select t.fails($$select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'company_s7_assistant', 'X', '{}', false)$$,
               'A role people hold can''t be turned off');
update public.profiles set role = 'cadet' where user_id = '00000000-0000-0000-0000-00000000a003';
select t.fails($$select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'senior_army_instructor', 'SAI', '{view_roster}', true)$$,
               'The SAI role always keeps Administrator');
select t.fails($$select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'cadet', 'Cadet', '{}', false)$$,
               'Cadet can''t be turned off');
select t.fails($$select public.delete_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'squad_leader')$$,
               'Built-in roles can''t be deleted');
select t.fails($$select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'cadet', 'Cadet', '{fly_planes}', true)$$,
               'Unknown permissions are refused');

select public.add_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'Color Guard Commander', 30, '{manage_teams}');
select t.ok((select count(*) from public.organization_roles
             where organization_id = app.jrotc_org_id('a0000000-0000-0000-0000-000000000000') and not builtin and label = 'Color Guard Commander') = 1,
            'A custom role can be added');
select public.delete_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'),
  (select role from public.organization_roles where label = 'Color Guard Commander'));
select t.ok(not exists (select 1 from public.organization_roles where label = 'Color Guard Commander'), 'and deleted');

-- Someone given "Manage roles" only manages roles below their own.
select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'battalion_xo', 'Battalion XO',
                            '{manage_roles,view_roster}', true);
select t.as('00000000-0000-0000-0000-00000000a002');
select t.ok(app.has_perm(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'manage_roles'), 'The XO now has Manage roles');
select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'squad_leader', 'Squad Leader', '{view_roster}', true);
select t.fails($$select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'squad_leader', 'Squad Leader', '{edit_website}', true)$$,
               'but can''t give permissions they don''t have');
select t.fails($$select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'battalion_commander', 'BC', '{}', true)$$,
               'or change a role above them');
select t.fails($$select public.add_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'Boss', 90, '{}')$$,
               'or add one at their own level or higher');

-- Other schools can't see or touch these roles.
select t.as('00000000-0000-0000-0000-00000000b001');
select t.ok((select count(*) from public.organization_roles where school_id = 'a0000000-0000-0000-0000-000000000000') = 0,
            'Another school sees none of these roles');
select t.fails($$select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'cadet', 'Cadet', '{}', true)$$,
               'and can''t change them');

-- ── Clubs ───────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000a009');
select t.ok((public.school_setup_status() ->> 'can_setup')::boolean, 'A school admin runs setup too');
select public.create_organization('Chess Club');
select t.ok((select count(*) from public.organization_roles r join public.organizations o on o.id = r.organization_id
             where o.name = 'Chess Club') = 9, 'A new club gets the 9 club roles');
select public.add_org_role((select id from public.organizations where name = 'Chess Club'), 'Club Historian', 40, '{manage_photos}');
insert into public.memberships (organization_id, user_id, role, status)
values ((select id from public.organizations where name = 'Chess Club'), '00000000-0000-0000-0000-00000000a003',
        (select role from public.organization_roles where label = 'Club Historian'), 'active');
select t.as('00000000-0000-0000-0000-00000000a003');
select t.ok(app.has_perm((select id from public.organizations where name = 'Chess Club'), 'manage_photos')
            and not app.has_perm((select id from public.organizations where name = 'Chess Club'), 'remove_members'),
            'A member holding a custom club role gets exactly its permissions');
select t.ok((select role_label from public.my_organizations() where name = 'Chess Club') = 'Club Historian',
            'and sees its name');
select t.as('00000000-0000-0000-0000-00000000a009');
select t.fails($$select public.delete_org_role((select id from public.organizations where name = 'Chess Club'),
                  (select role from public.organization_roles where label = 'Club Historian'))$$,
               'A custom role people hold can''t be deleted');
select t.fails($$select public.save_org_role(app.jrotc_org_id('a0000000-0000-0000-0000-000000000000'), 'cadet', 'Cadet', '{}', true)$$,
               'A school admin can''t change JROTC roles');

-- ── Finish ──────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000a001');
select public.complete_school_setup();
select t.ok((public.school_setup_status() ->> 'complete')::boolean, 'Finishing setup opens the portal');
