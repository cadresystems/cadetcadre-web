-- JROTC as an organization: one per school, memberships follow profiles,
-- organization_id on JROTC tables. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, short_name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A High', 'SAHS', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', null, 'active');

select t.ok((select name = 'SAHS JROTC' and slug = 'jrotc' and join_policy = 'invite' from public.organizations
             where school_id = 'a0000000-0000-0000-0000-000000000000' and template = 'jrotc'),
            'A new school gets its JROTC organization');
select t.ok((select count(*) from public.organizations where template = 'jrotc') = 2, 'One per school');
select set_config('t.org_a', app.jrotc_org_id('a0000000-0000-0000-0000-000000000000')::text, false);

-- ── Memberships follow profiles ─────────────────────────────────────────────
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha', false);
select t.user('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 's1_adjutant');

select t.ok((select status = 'pending' and role = 'cadet' from public.memberships
             where user_id = '00000000-0000-0000-0000-0000000000a2'), 'New cadet sign-up: pending JROTC membership');
select t.ok((select status = 'active' and role = 'senior_army_instructor' and joined_at is not null from public.memberships
             where user_id = '00000000-0000-0000-0000-0000000000a1'), 'Approved SAI: active membership');

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a3');  -- S1 approves and promotes through the Users page
update public.profiles set approved = true, role = 'squad_leader' where user_id = '00000000-0000-0000-0000-0000000000a2';
select t.ok((select status = 'active' and role = 'squad_leader' from public.memberships
             where user_id = '00000000-0000-0000-0000-0000000000a2'), 'Approval and role change carry over');
select t.fails($$update public.profiles set suspended = true where user_id = '00000000-0000-0000-0000-0000000000a2'$$,
               'S1 without Remove or suspend members cannot suspend');
select t.as('00000000-0000-0000-0000-0000000000a1');  -- the SAI suspends
update public.profiles set suspended = true where user_id = '00000000-0000-0000-0000-0000000000a2';
select t.ok((select status from public.memberships where user_id = '00000000-0000-0000-0000-0000000000a2') = 'suspended',
            'Suspension carries over');
update public.profiles set suspended = false where user_id = '00000000-0000-0000-0000-0000000000a2';

-- Direct edits are refused, even for the SAI
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.fails($$update public.memberships set role = 'battalion_commander' where user_id = '00000000-0000-0000-0000-0000000000a2'$$,
               'SAI cannot edit a JROTC membership directly');
select t.fails($$delete from public.memberships where user_id = '00000000-0000-0000-0000-0000000000a2'$$,
               'SAI cannot delete a JROTC membership directly');
select t.fails($$update public.organizations set slug = 'army' where template = 'jrotc'$$, 'JROTC address is fixed');
select t.fails($$update public.organizations set status = 'archived' where template = 'jrotc'$$, 'JROTC cannot be archived');
update public.organizations set name = 'Sharks Battalion' where template = 'jrotc';
select t.ok((select name from public.organizations where template = 'jrotc') = 'Sharks Battalion', 'SAI can rename the JROTC program');

select t.as('00000000-0000-0000-0000-0000000000a2');
select t.fails($$update public.memberships set status = 'left' where user_id = auth.uid()$$,
               'A cadet cannot leave JROTC through memberships');
select t.fails($$insert into public.memberships (organization_id, user_id)
                 values (current_setting('t.org_a')::uuid, '00000000-0000-0000-0000-0000000000a2')$$,
               'No join requests to JROTC (invite only / follows profiles)');
select t.ok((select template = 'jrotc' and role = 'squad_leader' and level = 15 and terminology ->> 'member' = 'Cadet'
             from public.my_organizations()), 'my_organizations shows the JROTC program');
reset role;
select t.as('');

-- Club-only account flag and deletion
update public.profiles set extra = '{"jrotc": false}' where user_id = '00000000-0000-0000-0000-0000000000a2';
select t.ok(not exists (select 1 from public.memberships where user_id = '00000000-0000-0000-0000-0000000000a2'),
            'Club-only account has no JROTC membership');
update public.profiles set extra = '{}' where user_id = '00000000-0000-0000-0000-0000000000a2';
select t.ok(exists (select 1 from public.memberships where user_id = '00000000-0000-0000-0000-0000000000a2'), 'Flag removed: membership back');
delete from public.profiles where user_id = '00000000-0000-0000-0000-0000000000a2';
select t.ok(not exists (select 1 from public.memberships where user_id = '00000000-0000-0000-0000-0000000000a2'),
            'Deleting the profile removes the membership');

-- ── in_org(JROTC) equals in_school for every role ───────────────────────────
do $$
declare
  r record; i int := 0; uid uuid;
begin
  -- DAI isn't a school role (20261221060000_dai_not_a_school_role.sql).
  for r in select role from public.roles where role <> 'district_army_instructor' loop
    i := i + 1;
    uid := ('00000000-0000-0000-0000-1' || lpad(i::text, 11, '0'))::uuid;
    perform t.user(uid, 'a0000000-0000-0000-0000-000000000000', r.role);
    uid := ('00000000-0000-0000-0000-2' || lpad(i::text, 11, '0'))::uuid;
    perform t.user(uid, 'a0000000-0000-0000-0000-000000000000', r.role, null, false);
  end loop;
end $$;
set role authenticated;
do $$
declare
  p record; org uuid := app.jrotc_org_id('a0000000-0000-0000-0000-000000000000');
begin
  for p in select user_id from public.profiles loop
    perform t.as(p.user_id::text);
    if app.my_org_level(org) is distinct from coalesce(app.my_level(), 0) then
      raise exception 'FAIL: level mismatch for %', p.user_id;
    end if;
  end loop;
end $$;
select t.ok(true, 'JROTC organization level equals JROTC level for all 31 roles, approved and not');
reset role;
select t.as('');

update public.schools set status = 'suspended' where id = 'a0000000-0000-0000-0000-000000000000';
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok(app.my_org_level(current_setting('t.org_a')::uuid) = 0 and coalesce(app.my_level(), 0) = 0,
            'Suspended school: both levels 0');
reset role;
select t.as('');
update public.schools set status = 'active' where id = 'a0000000-0000-0000-0000-000000000000';

-- ── organization_id on JROTC tables ─────────────────────────────────────────
select t.ok(not exists (
  select 1 from information_schema.columns c
  join information_schema.tables tb using (table_schema, table_name)
  where c.table_schema = 'public' and c.column_name = 'school_id' and tb.table_type = 'BASE TABLE'
    and c.table_name not in ('organizations', 'memberships', 'school_admins', 'profiles', 'school_settings',
                             'school_requests', 'school_leads', 'page_content', 'push_subscriptions', 'school_sites',
                             'deletion_requests', 'plc_members', 'dd3200_forms', 'instructor_certs', 'compliance_checks')
    and not exists (select 1 from information_schema.columns c2
                    where c2.table_schema = 'public' and c2.table_name = c.table_name
                      and c2.column_name = 'organization_id' and c2.is_nullable = 'NO')),
  'Every JROTC table has a required organization_id');

reset role;
insert into public.organizations (school_id, template, name, slug)
values ('a0000000-0000-0000-0000-000000000000', 'club', 'NHS', 'nhs');

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a3');
insert into public.roster (full_name, organization_id)
values ('Doe, Jane', (select id from public.organizations where slug = 'nhs'));
select t.ok((select organization_id = current_setting('t.org_a')::uuid from public.roster where last_name = 'DOE'),
            'New JROTC rows always get the school''s JROTC organization, whatever was sent');
select t.fails($$update public.roster set organization_id = null$$, 'organization_id cannot be changed');
reset role;
