-- Role permissions decide what people can do
-- (20261207160000_enforce_permissions.sql). Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');

select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 's3_operations');
select t.user('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 's2_intelligence');
select t.user('00000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-000000000000', 'company_commander', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a5', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a6', 'a0000000-0000-0000-0000-000000000000', 's5_public_affairs');
select t.user('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 's3_operations');

select set_config('t.org_a', app.jrotc_org_id('a0000000-0000-0000-0000-000000000000')::text, false);

set role authenticated;

-- ── Who has what ────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok(public.my_permissions(current_setting('t.org_a')::uuid) = '{administrator}', 'SAI starts with Administrator');
select t.ok(app.can('a0000000-0000-0000-0000-000000000000', 'manage_supply'), 'Administrator means every permission');
select t.ok(not app.can('b0000000-0000-0000-0000-000000000000', 'manage_supply'), 'but only in your own school');

select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok(app.can('a0000000-0000-0000-0000-000000000000', 'manage_events'), 'S3 starts with Create and edit events');
select t.ok(not app.can('a0000000-0000-0000-0000-000000000000', 'manage_awards'), 'S3 does not start with Manage awards');
select t.ok((select 'manage_events' = any(permissions) from public.my_organizations() where template = 'jrotc'),
            'my_organizations lists the permissions');

select t.as_aal1('00000000-0000-0000-0000-0000000000a2');
select t.ok(public.my_permissions(current_setting('t.org_a')::uuid) = '{}', 'Staff (70+) have no permissions before two-step');
select t.ok(not app.can('a0000000-0000-0000-0000-000000000000', 'manage_events'), 'so app.can says no');

select t.as_aal1('00000000-0000-0000-0000-0000000000a4');
select t.ok(app.can('a0000000-0000-0000-0000-000000000000', 'take_attendance'),
            'Company command (below 70) keeps its permissions without two-step, like its level');

-- ── Ticking and unticking changes what the database allows ──────────────────
select t.as('00000000-0000-0000-0000-0000000000a2');  -- S3
insert into public.events (title, date, created_by_uid) values ('Drill meet', '2026-12-10', auth.uid());
select t.ok((select count(*) from public.events) = 1, 'S3 (Create and edit events) adds an event');

select t.as('00000000-0000-0000-0000-0000000000a3');  -- S2, also 70
select t.fails($$insert into public.events (title, date, created_by_uid) values ('S2 event', '2026-12-11', auth.uid())$$,
               'S2 (same level, no Create and edit events) cannot add events');
select t.ok(t.rows($$update public.events set title = 'x'$$) = 0, 'or edit S3''s event');

-- The SAI ticks it for S2 in the role editor.
select t.as('00000000-0000-0000-0000-0000000000a1');
select public.save_org_role(current_setting('t.org_a')::uuid, 's2_intelligence', 'S2 - Intelligence',
  (select permissions || '{manage_events}' from public.organization_roles
   where organization_id = current_setting('t.org_a')::uuid and role = 's2_intelligence'), true);
select t.as('00000000-0000-0000-0000-0000000000a3');
insert into public.events (title, date, created_by_uid) values ('S2 event', '2026-12-11', auth.uid());
select t.ok((select count(*) from public.events) = 2, 'After ticking Create and edit events, S2 adds events');

-- And unticks it for S3.
select t.as('00000000-0000-0000-0000-0000000000a1');
select public.save_org_role(current_setting('t.org_a')::uuid, 's3_operations', 'S3 - Operations',
  (select array_remove(permissions, 'manage_events') from public.organization_roles
   where organization_id = current_setting('t.org_a')::uuid and role = 's3_operations'), true);
select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok(t.rows($$update public.events set title = 'y' where title = 'S2 event'$$) = 0,
            'After unticking, S3 can no longer edit others'' events');

-- A turned-off role has no permissions (nobody may hold it, but if a
-- profile still did, it gets nothing).
reset role;
update public.organization_roles set enabled = false
 where organization_id = current_setting('t.org_a')::uuid and role = 's2_intelligence';
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a3');
select t.ok(public.my_permissions(current_setting('t.org_a')::uuid) = '{}', 'A turned-off role grants nothing');
reset role;
update public.organization_roles set enabled = true
 where organization_id = current_setting('t.org_a')::uuid and role = 's2_intelligence';
set role authenticated;

-- ── Scope: company roles act in their own company ───────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a4');  -- Alpha commander (Post announcements)
insert into public.company_announcements (company, title, issuer_uid, issuer_level)
values ('Alpha', 'Alpha news', auth.uid(), 55);
select t.fails($$insert into public.company_announcements (company, title, issuer_uid, issuer_level)
                 values ('Bravo', 'Bravo news', auth.uid(), 55)$$,
               'Company commander posts to their own company only');
select t.fails($$insert into public.announcements (title, issuer_uid, issuer_level) values ('All', auth.uid(), 55)$$,
               'School-wide announcements need battalion level');

select t.as('00000000-0000-0000-0000-0000000000a5');  -- cadet
select t.fails($$insert into public.company_announcements (company, title, issuer_uid, issuer_level)
                 values ('Alpha', 'x', auth.uid(), 1)$$, 'Cadet cannot post announcements');

-- ── Settings follow their own permission ────────────────────────────────────
select t.ok(app.setting_perm('companies') = 'manage_clubs' and app.setting_perm('fundraiserGoal') = 'manage_fundraisers'
            and app.setting_perm('orgDay_2026') = 'manage_events' and app.setting_perm('anything') = 'manage_settings',
            'Each settings key maps to a permission');
select t.as('00000000-0000-0000-0000-0000000000a6');  -- S5: Manage shared documents, no Manage companies
insert into public.school_settings (school_id, key, value) values ('a0000000-0000-0000-0000-000000000000', 'documentCategories', '{"categories": ["Forms"]}');
select t.fails($$insert into public.school_settings (school_id, key, value) values ('a0000000-0000-0000-0000-000000000000', 'companies', '{"names": ["X"]}')$$,
               'S5 cannot change the company list');

-- ── Accounts ────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a2');  -- S3: no account permissions
select t.ok(not app.is_user_manager(), 'S3 is not an account manager');
select t.fails($$update public.profiles set rank = 'C/PVT' where user_id = '00000000-0000-0000-0000-0000000000a5'$$,
               'S3 cannot edit member records');

-- ── Instructors can't be locked out ─────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.fails($$select public.save_org_role(current_setting('t.org_a')::uuid, 'senior_army_instructor', 'SAI', '{view_roster}', true)$$,
               'SAI always keeps Administrator');

-- ── The Worker reads anyone's permissions; signed-in users can't ────────────
select t.fails($$select public.permissions_of('00000000-0000-0000-0000-0000000000a1', current_setting('t.org_a')::uuid)$$,
               'permissions_of is for the server only');
reset role;
select t.ok(public.permissions_of('00000000-0000-0000-0000-0000000000a4', current_setting('t.org_a')::uuid)
            @> '{post_announcements}', 'Server reads a member''s permissions');
