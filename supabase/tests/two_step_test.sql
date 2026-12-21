-- Two-step verification enforced in the database (20261206030000_require_two_step).
-- Run with supabase/tests/run.sh.

\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active');

select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 's1_adjutant');
select t.user('00000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Bravo');

insert into public.roster (school_id, full_name, company, linked_user_id, rank) values
  ('a0000000-0000-0000-0000-000000000000', 'A Cadet', 'Alpha', '00000000-0000-0000-0000-0000000000a2', 'CPV'),
  ('a0000000-0000-0000-0000-000000000000', 'A Two', 'Bravo', null, 'CPV');

-- SAI and the cadet a4 have an authenticator app; S1 (a3) never set one up.
insert into auth.mfa_factors (user_id) values
  ('00000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000a4');
-- An unfinished setup doesn't count.
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0000-0000000000a2', 'unverified');

set role authenticated;

-- ── Enrolled account, password only (aal1): nothing ─────────────────────────
select t.as_aal1('00000000-0000-0000-0000-0000000000a4');
select t.ok(not app.two_step_ok(), 'enrolled cadet at aal1 has not passed two-step');
select t.ok((select count(*) from public.profiles) = 0, 'enrolled cadet at aal1 cannot read even their own profile');
select t.ok((select count(*) from public.roster) = 0, 'enrolled cadet at aal1 cannot read the roster');
select t.fails($$select app.check_request()$$, 'pre-request check rejects an enrolled aal1 session');

-- Same account after the code (aal2): normal access.
select t.as('00000000-0000-0000-0000-0000000000a4');
select t.ok(app.two_step_ok(), 'enrolled cadet at aal2 passes');
select t.ok((select count(*) from public.profiles) = 1, 'enrolled cadet at aal2 reads their profile');
select t.ok((select count(*) from public.roster) = 2, 'enrolled cadet at aal2 reads the roster');
select app.check_request();

-- ── Cadet without two-step: unchanged at aal1 ───────────────────────────────
select t.as_aal1('00000000-0000-0000-0000-0000000000a2');
select t.ok(app.two_step_ok(), 'cadet with only an unfinished setup is not blocked');
select t.ok((select count(*) from public.roster) = 2, 'cadet without two-step reads the roster at aal1');
select t.ok(app.my_level() = 1 and app.my_role() = 'cadet', 'cadet keeps their level and role');

-- ── Staff without two-step: locked out until it's set up ────────────────────
-- (20261221030000_two_step_for_data_access: anyone who can see other people's
-- information needs two-step, and gets nothing until it's set up.)
select t.as_aal1('00000000-0000-0000-0000-0000000000a3');
select t.ok(app.two_step_required(), 'S1 needs two-step');
select t.ok(not app.two_step_ok(), 'S1 without two-step has not passed');
select t.ok(app.my_level() = 1, 'S1 without two-step is level 1 at aal1');
select t.ok(app.my_role() is null, 'S1 without two-step has no role at aal1');
select t.ok(not app.is_user_manager(), 'S1 without two-step cannot manage users');
select t.ok((select count(*) from public.profiles) = 0, 'S1 without two-step cannot read even their own profile');
select t.ok((select count(*) from public.roster) = 0, 'S1 without two-step cannot read the roster');
select t.fails($$select app.check_request()$$, 'pre-request check rejects S1 without two-step');
do $$ begin
  perform app.check_request();
  raise exception 'expected the setup error';
exception when insufficient_privilege then
  if sqlerrm <> 'Two-step verification setup required' then
    raise exception 'FAIL: wrong message for a missing setup: %', sqlerrm;
  end if;
end $$;

-- ── Staff with two-step ─────────────────────────────────────────────────────
select t.as_aal1('00000000-0000-0000-0000-0000000000a1');
select t.ok((select count(*) from public.profiles) = 0, 'SAI at aal1 gets nothing');
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok(app.my_level() >= 70, 'SAI at aal2 has full staff level');
select t.ok(app.my_role() = 'senior_army_instructor', 'SAI at aal2 has their role');
select t.ok((select count(*) from public.profiles) = 4, 'SAI at aal2 reads every profile in the school');

-- ── Visitors and system work ────────────────────────────────────────────────
reset role;
select set_config('request.jwt.claims', '', false);
select t.ok(app.two_step_ok(), 'no user (anon / system) passes');
select app.check_request();

-- Every public table has the restrictive policy.
select t.ok(not exists (
  select 1 from pg_tables pt where pt.schemaname = 'public'
    and not exists (select 1 from pg_policies pp
                    where pp.schemaname = 'public' and pp.tablename = pt.tablename
                      and pp.policyname = 'require_two_step_select' and pp.permissive = 'RESTRICTIVE')),
  'every public table has the require_two_step policies');
select t.ok((select count(*) from pg_policies where policyname like 'require_two_step_%')
            = 4 * (select count(*) from pg_tables where schemaname = 'public'),
  'four restrictive policies per table');
