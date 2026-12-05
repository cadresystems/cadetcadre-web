-- Naming school admins: platform admins name the first one, school admins
-- name the rest, and a school admin never gains JROTC access.
-- Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');
select t.user('00000000-0000-0000-0000-00000000a001', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-00000000b001', 'b0000000-0000-0000-0000-000000000000', 'cadet');
update auth.users set email = 'sai@a.test' where id = '00000000-0000-0000-0000-00000000a001';
update auth.users set email = 'kid@b.test' where id = '00000000-0000-0000-0000-00000000b001';
-- Activities director and assistant principal: accounts with no profile yet.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000e001', 'Director@A.test', '{"profile": {"full_name": "Pat Lee"}}'),
  ('00000000-0000-0000-0000-00000000e002', 'ap@a.test', null),
  ('00000000-0000-0000-0000-00000000f001', 'ops@cadetcadre.test', null);
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-00000000f001');
insert into public.roster (school_id, full_name) values ('a0000000-0000-0000-0000-000000000000', 'Doe, Jane');

set role authenticated;

-- ── Before any school admin exists ──────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000a001');
select t.fails($$select public.add_school_admin('a0000000-0000-0000-0000-000000000000', 'director@a.test')$$,
               'The SAI cannot name school admins');
select t.ok((select count(*) from public.school_admin_list('a0000000-0000-0000-0000-000000000000')) = 0
            and (select count(*) from public.school_admin_overview()) = 0, 'or list them');

-- ── Platform admin names the first one ──────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000f001');
select t.ok((select admins from public.school_admin_overview() where slug = 'school-a') = 0, 'Overview shows School A with no admin');
select t.fails($$select public.add_school_admin('a0000000-0000-0000-0000-000000000000', 'nobody@a.test')$$,
               'An email with no account is refused');
select t.fails($$select public.add_school_admin('a0000000-0000-0000-0000-000000000000', 'kid@b.test')$$,
               'An account at another school is refused');
select t.ok(public.add_school_admin('a0000000-0000-0000-0000-000000000000', ' director@a.test ', 'Activities Director')
            = '00000000-0000-0000-0000-00000000e001', 'Platform admin names the activities director');
reset role; select t.as('');
select t.ok((select school_id = 'a0000000-0000-0000-0000-000000000000' and full_name = 'PAT LEE'
                    and extra ->> 'jrotc' = 'false' and extra ->> 'accountType' = 'school_admin'
             from public.profiles where user_id = '00000000-0000-0000-0000-00000000e001'),
            'They get a club-only staff profile at the school');
select t.ok(not exists (select 1 from public.memberships m join public.organizations o on o.id = m.organization_id
                        where m.user_id = '00000000-0000-0000-0000-00000000e001' and o.template = 'jrotc'),
            'and no JROTC membership');
select t.ok((select title from public.school_admins where user_id = '00000000-0000-0000-0000-00000000e001') = 'Activities Director'
            and (select added_by from public.school_admins where user_id = '00000000-0000-0000-0000-00000000e001')
                = '00000000-0000-0000-0000-00000000f001', 'Title and who added them are kept');
set role authenticated;

-- ── The school admin runs it from there ─────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000e001');
select t.ok(public.is_school_admin(), 'The director is now a school admin');
select t.ok((select count(*) from public.roster) = 0, 'and still reads no JROTC record');
select t.ok(public.create_organization('Chess Club') is not null, 'They can create a club');
select t.ok((select count(*) from public.school_admin_list('a0000000-0000-0000-0000-000000000000')) = 1
            and (select is_me from public.school_admin_list('a0000000-0000-0000-0000-000000000000')), 'They see the admin list');
select t.ok((select count(*) from public.school_admin_list('b0000000-0000-0000-0000-000000000000')) = 0, 'but not another school''s');
select t.fails($$select public.add_school_admin('b0000000-0000-0000-0000-000000000000', 'kid@b.test')$$,
               'and cannot name admins at another school');
select t.fails($$select public.remove_school_admin('a0000000-0000-0000-0000-000000000000', auth.uid())$$,
               'The last school admin cannot remove themselves');
select public.add_school_admin('a0000000-0000-0000-0000-000000000000', 'ap@a.test', 'Assistant Principal');
select public.add_school_admin('a0000000-0000-0000-0000-000000000000', 'sai@a.test');
select t.ok((select count(*) from public.school_admin_list('a0000000-0000-0000-0000-000000000000')) = 3,
            'They name the AP and (explicitly) the SAI');
select public.add_school_admin('a0000000-0000-0000-0000-000000000000', 'ap@a.test');
select t.ok((select title from public.school_admin_list('a0000000-0000-0000-0000-000000000000')
             where email = 'ap@a.test') = 'Assistant Principal', 'Adding again without a title keeps the title');

-- The SAI, now named explicitly, keeps their JROTC profile and rank.
select t.as('00000000-0000-0000-0000-00000000a001');
select t.ok(public.is_school_admin(), 'A named SAI is a school admin');
reset role; select t.as('');
select t.ok((select role from public.profiles where user_id = '00000000-0000-0000-0000-00000000a001') = 'senior_army_instructor'
            and (select coalesce(extra ->> 'jrotc', 'true') from public.profiles where user_id = '00000000-0000-0000-0000-00000000a001') = 'true',
            'and is still the SAI with a JROTC profile');
set role authenticated;

-- ── Removing ────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-00000000e002');
select public.remove_school_admin('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000a001');
select public.remove_school_admin('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000e001');
select t.ok((select count(*) from public.school_admin_list('a0000000-0000-0000-0000-000000000000')) = 1, 'The AP removes the others');
select t.fails($$select public.remove_school_admin('a0000000-0000-0000-0000-000000000000', auth.uid())$$,
               'but not the last one');
select t.as('00000000-0000-0000-0000-00000000e001');
select t.ok(not public.is_school_admin(), 'A removed school admin loses access');
select t.fails($$select public.add_school_admin('a0000000-0000-0000-0000-000000000000', 'director@a.test')$$,
               'and cannot add themselves back');
select t.as('00000000-0000-0000-0000-00000000f001');
select public.remove_school_admin('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000e002');
select t.ok((select admins from public.school_admin_overview() where slug = 'school-a') = 0,
            'A platform admin can remove the last one');

-- ── Nobody else ─────────────────────────────────────────────────────────────
select t.as('');
select t.fails($$select public.add_school_admin('a0000000-0000-0000-0000-000000000000', 'ap@a.test')$$, 'Signed-out callers cannot add');
reset role;
set role anon;
select t.fails($$select public.school_admin_overview()$$, 'Anon cannot call the overview');
