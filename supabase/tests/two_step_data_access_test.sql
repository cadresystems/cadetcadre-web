-- Two-step verification for everyone who can see other people's information
-- (20261221030000_two_step_for_data_access). Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.districts (id, name) values ('d0000000-0000-0000-0000-000000000000', 'District');
insert into public.schools (id, slug, name, district_id, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'd0000000-0000-0000-0000-000000000000', 'active');

-- JROTC: a cadet, a squad leader (take_attendance), a Company S6 assistant
-- (level 35, no permissions ticked), a Company S1 assistant (35, view_roster).
select t.user('00000000-0000-0000-0000-00000000a001', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
select t.user('00000000-0000-0000-0000-00000000a002', 'a0000000-0000-0000-0000-000000000000', 'squad_leader', 'Alpha');
select t.user('00000000-0000-0000-0000-00000000a003', 'a0000000-0000-0000-0000-000000000000', 'company_s6_assistant', 'Alpha');
select t.user('00000000-0000-0000-0000-00000000a004', 'a0000000-0000-0000-0000-000000000000', 'squad_member', 'Alpha');
-- Unapproved staff sign-up: not yet.
select t.user('00000000-0000-0000-0000-00000000a005', 'a0000000-0000-0000-0000-000000000000', 's1_adjutant', null, false);

-- Club-only: a member, an officer, a school admin.
select t.user('00000000-0000-0000-0000-00000000c001', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000c002', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
select t.user('00000000-0000-0000-0000-00000000c003', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false);
update public.profiles set extra = '{"jrotc": false}' where user_id::text like '00000000-0000-0000-0000-00000000c%';
insert into public.organizations (id, school_id, template, name, slug) values
  ('0a000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-000000000000', 'club', 'NHS', 'nhs');
insert into public.memberships (organization_id, user_id, role, status) values
  ('0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000c001', 'member', 'active'),
  ('0a000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000c002', 'officer', 'active');
insert into public.school_admins (school_id, user_id) values
  ('a0000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-00000000c003');

-- Above the school: platform admin, legacy district account, brigade staff.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000f001', 'owner@cadetcadre.example'),
  ('00000000-0000-0000-0000-00000000d001', 'district@cadetcadre.example'),
  ('00000000-0000-0000-0000-00000000b001', 'brigade@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-00000000f001');
insert into public.district_members (user_id, district_id, role) values
  ('00000000-0000-0000-0000-00000000d001', 'd0000000-0000-0000-0000-000000000000', 'district_admin');
insert into public.networks (id, kind, name, status) values
  ('ee000000-0000-0000-0000-000000000001', 'jrotc_command', '6th Brigade', 'active');
insert into public.network_members (network_id, user_id, role) values
  ('ee000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000b001', 'network_staff');

insert into public.roster (school_id, full_name, company, linked_user_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Cadet, One', 'Alpha', '00000000-0000-0000-0000-00000000a001'),
  ('a0000000-0000-0000-0000-000000000000', 'Cadet, Two', 'Alpha', null);

-- ── Who needs it ────────────────────────────────────────────────────────────
create function t.req(uid text) returns boolean language sql as $$
  select app.two_step_required_of(uid::uuid)
$$;

select t.ok(not t.req('00000000-0000-0000-0000-00000000a001'), 'a plain cadet does not need two-step');
select t.ok(not t.req('00000000-0000-0000-0000-00000000a004'), 'a squad member (no permissions) does not need it');
select t.ok(t.req('00000000-0000-0000-0000-00000000a002'), 'a squad leader (takes attendance) needs it');
select t.ok(t.req('00000000-0000-0000-0000-00000000a003'), 'a Company Staff Assistant (35) needs it, even with nothing ticked');
select t.ok(not t.req('00000000-0000-0000-0000-00000000a005'), 'an unapproved staff sign-up does not need it yet');
select t.ok(not t.req('00000000-0000-0000-0000-00000000c001'), 'a club member does not need it');
select t.ok(t.req('00000000-0000-0000-0000-00000000c002'), 'a club officer (view roster) needs it');
select t.ok(t.req('00000000-0000-0000-0000-00000000c003'), 'a school admin needs it');
select t.ok(t.req('00000000-0000-0000-0000-00000000f001'), 'a platform admin needs it');
select t.ok(t.req('00000000-0000-0000-0000-00000000d001'), 'a district account needs it');
select t.ok(t.req('00000000-0000-0000-0000-00000000b001'), 'brigade staff need it');
select t.ok(not t.req(null), 'no user: no');

-- Ticking a permission on a role makes it required; unticking undoes it.
select t.grant('a0000000-0000-0000-0000-000000000000', 'squad_member', 'view_roster');
select t.ok(t.req('00000000-0000-0000-0000-00000000a004'), 'ticking view roster on Squad Member makes it required');
select t.revoke('a0000000-0000-0000-0000-000000000000', 'squad_member', 'view_roster');
select t.ok(not t.req('00000000-0000-0000-0000-00000000a004'), 'unticking it takes that back');
-- A disabled role grants nothing, so it needs nothing.
update public.organization_roles set enabled = false
 where organization_id = '0a000000-0000-0000-0000-00000000000a' and role = 'officer';
select t.ok(not t.req('00000000-0000-0000-0000-00000000c002'), 'a disabled club role does not need it');
update public.organization_roles set enabled = true
 where organization_id = '0a000000-0000-0000-0000-00000000000a' and role = 'officer';
-- A suspended network doesn't count.
update public.networks set status = 'suspended' where id = 'ee000000-0000-0000-0000-000000000001';
select t.ok(not t.req('00000000-0000-0000-0000-00000000b001'), 'staff of a suspended network do not need it');
update public.networks set status = 'active' where id = 'ee000000-0000-0000-0000-000000000001';

-- ── The lock: nothing until it's set up ─────────────────────────────────────
create function t.locked(uid text, label text) returns void language plpgsql as $$
begin
  perform t.as_aal1(uid);
  perform t.ok(not app.two_step_ok(), label || ' without two-step is locked');
  perform t.ok((select count(*) from public.profiles) = 0, label || ' cannot read profiles');
  perform t.ok((select count(*) from public.roster) = 0, label || ' cannot read the roster');
  perform t.ok((select count(*) from public.memberships) = 0, label || ' cannot read memberships');
  perform t.ok((select count(*) from public.networks) = 0, label || ' cannot read networks');
  begin
    perform app.check_request();
    raise exception 'FAIL: % got past the pre-request check', label;
  exception when insufficient_privilege then
    if sqlerrm <> 'Two-step verification setup required' then
      raise exception 'FAIL: % got the wrong message: %', label, sqlerrm;
    end if;
  end;
end $$;
grant execute on function t.locked(text, text), t.req(text) to authenticated;

set role authenticated;
select t.locked('00000000-0000-0000-0000-00000000a002', 'squad leader');
select t.locked('00000000-0000-0000-0000-00000000a003', 'Company Staff Assistant');
select t.locked('00000000-0000-0000-0000-00000000c002', 'club officer');
select t.locked('00000000-0000-0000-0000-00000000c003', 'school admin');
select t.locked('00000000-0000-0000-0000-00000000f001', 'platform admin');
select t.locked('00000000-0000-0000-0000-00000000d001', 'district account');
select t.locked('00000000-0000-0000-0000-00000000b001', 'brigade staff');

-- People who don't need it carry on as before.
select t.as_aal1('00000000-0000-0000-0000-00000000a001');
select t.ok(app.two_step_ok(), 'a plain cadet is not locked');
select t.ok((select count(*) from public.profiles where user_id = auth.uid()) = 1, 'a plain cadet reads their profile');
select t.ok((select count(*) from public.roster) > 0, 'a plain cadet reads the roster as before');
select app.check_request();
select t.ok(not public.my_two_step_required(), 'the app is told a plain cadet does not need it');

select t.as_aal1('00000000-0000-0000-0000-00000000c001');
select t.ok(app.two_step_ok(), 'a club member is not locked');
select app.check_request();

-- ── After setting it up (aal2): everything back ─────────────────────────────
reset role;
insert into auth.mfa_factors (user_id) values
  ('00000000-0000-0000-0000-00000000a002'), ('00000000-0000-0000-0000-00000000f001');
set role authenticated;

select t.as_aal1('00000000-0000-0000-0000-00000000a002');
do $$ begin
  perform app.check_request();
  raise exception 'expected an error';
exception when insufficient_privilege then
  if sqlerrm <> 'Two-step verification required' then
    raise exception 'FAIL: set up but not passed should ask for the code, got: %', sqlerrm;
  end if;
end $$;

select t.as('00000000-0000-0000-0000-00000000a002');
select t.ok(app.two_step_ok(), 'squad leader at aal2 passes');
select app.check_request();
select t.ok((select count(*) from public.roster) = 2, 'squad leader at aal2 reads the roster');
select t.ok(public.my_two_step_required(), 'the app is told the squad leader needs it (keep the last method)');

select t.as('00000000-0000-0000-0000-00000000f001');
select app.check_request();
select t.ok(app.is_platform_admin(), 'platform admin at aal2 is an admin');
select t.ok((select count(*) from public.networks) = 1, 'platform admin at aal2 reads networks');

-- ── The Worker's check ──────────────────────────────────────────────────────
reset role;
grant usage on schema t to service_role;
grant execute on all functions in schema t to service_role;
set role service_role;
select t.ok(public.two_step_required_of('00000000-0000-0000-0000-00000000c002'), 'the Worker can ask about an account');
reset role;
set role authenticated;
select t.fails($$ select public.two_step_required_of('00000000-0000-0000-0000-00000000c002') $$,
  'signed-in users cannot ask about other accounts');
