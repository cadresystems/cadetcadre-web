-- Tenancy and permission tests. Run with supabase/tests/run.sh.
-- Seeds two districts and three schools, then checks every account type can
-- only reach what it should. Any failed check raises and stops the run.

\set ON_ERROR_STOP 1

-- ── Test helpers (owned by the superuser, callable by test roles) ───────────
create schema t;
grant usage on schema t to anon, authenticated;

create function t.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;

-- Runs sql as the current role and passes only if it raises an error.
create function t.fails(sql text, msg text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    raise notice 'ok: % (%)', msg, sqlerrm;
    return;
  end;
  raise exception 'FAIL: % (expected an error, got none)', msg;
end $$;

-- Runs an UPDATE/DELETE and returns how many rows it touched.
create function t.rows(sql text) returns int language plpgsql as $$
declare n int;
begin
  execute sql; get diagnostics n = row_count; return n;
end $$;

grant execute on all functions in schema t to anon, authenticated;

-- ── Seed data (as superuser, RLS bypassed) ──────────────────────────────────
insert into public.districts (id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'District One'),
  ('d2000000-0000-0000-0000-000000000000', 'District Two');

insert into public.schools (id, slug, name, district_id, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'd1000000-0000-0000-0000-000000000000', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'd1000000-0000-0000-0000-000000000000', 'active'),
  ('c0000000-0000-0000-0000-000000000000', 'school-c', 'School C', 'd2000000-0000-0000-0000-000000000000', 'active'),
  ('e0000000-0000-0000-0000-000000000000', 'school-e', 'School E (pending)', null, 'pending');

insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000a1'),  -- A: senior army instructor
  ('00000000-0000-0000-0000-0000000000a2'),  -- A: cadet
  ('00000000-0000-0000-0000-0000000000a3'),  -- A: s1 adjutant
  ('00000000-0000-0000-0000-0000000000a4'),  -- A: pending (unapproved) squad leader
  ('00000000-0000-0000-0000-0000000000b1'),  -- B: cadet
  ('00000000-0000-0000-0000-0000000000b2'),  -- B: company commander, Alpha
  ('00000000-0000-0000-0000-0000000000d1'),  -- District One viewer
  ('00000000-0000-0000-0000-0000000000f1'),  -- new user, no profile yet
  ('00000000-0000-0000-0000-0000000000ff');  -- platform admin

insert into public.profiles (user_id, school_id, full_name, role, approved, company) values
  ('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'A SAI', 'senior_army_instructor', true, null),
  ('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 'A Cadet', 'cadet', true, 'Alpha'),
  ('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 'A S1', 's1_adjutant', true, null),
  ('00000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-000000000000', 'A Pending', 'squad_leader', false, 'Alpha'),
  ('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 'B Cadet', 'cadet', true, 'Alpha'),
  ('00000000-0000-0000-0000-0000000000b2', 'b0000000-0000-0000-0000-000000000000', 'B CO', 'company_commander', true, 'Alpha');

insert into public.district_members (user_id, district_id) values
  ('00000000-0000-0000-0000-0000000000d1', 'd1000000-0000-0000-0000-000000000000');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000ff');

insert into public.roster (school_id, full_name, company, linked_user_id, rank) values
  ('a0000000-0000-0000-0000-000000000000', 'A Cadet', 'Alpha', '00000000-0000-0000-0000-0000000000a2', 'CPV'),
  ('a0000000-0000-0000-0000-000000000000', 'A Two', 'Bravo', null, 'CPV'),
  ('a0000000-0000-0000-0000-000000000000', 'A Three', 'Alpha', null, 'CPV'),
  ('b0000000-0000-0000-0000-000000000000', 'B Alpha', 'Alpha', null, 'CPV'),
  ('b0000000-0000-0000-0000-000000000000', 'B Bravo', 'Bravo', null, 'CPV'),
  ('c0000000-0000-0000-0000-000000000000', 'C One', 'Alpha', null, 'CPV');

insert into public.school_settings (school_id, key, value) values
  ('a0000000-0000-0000-0000-000000000000', 'pageVisibility', '{"photos": true}'),
  ('a0000000-0000-0000-0000-000000000000', 'signupCode', '{"code": "SECRET"}'),
  ('b0000000-0000-0000-0000-000000000000', 'honorCompany', '{"x": 1}');

-- Switch to a test identity. Usage: select t.as('<uuid>') after `set role authenticated`.
create function t.as(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false)
$$;
grant execute on function t.as(text) to anon, authenticated;

-- ── School A cadet ──────────────────────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok((select count(*) from public.roster) = 3, 'A cadet sees only School A roster (3 rows)');
select t.ok((select count(*) from public.profiles) = 1, 'A cadet sees only their own profile');
select t.ok((select count(*) from public.school_settings where school_id <> 'a0000000-0000-0000-0000-000000000000'
             and key = 'honorCompany') = 0, 'A cadet cannot read School B internal settings');
select t.fails($$update public.profiles set role = 'battalion_commander' where user_id = auth.uid()$$,
               'A cadet cannot promote themselves');
select t.ok(t.rows($$update public.profiles set bio = 'hi' where user_id = auth.uid()$$) = 1,
            'A cadet can edit their own bio');
select t.ok(t.rows($$update public.roster set rank = 'C/COL'$$) = 0, 'A cadet cannot edit any roster entry');
select t.fails($$insert into public.roster (school_id, full_name) values ('a0000000-0000-0000-0000-000000000000', 'X')$$,
               'A cadet cannot add roster entries');

-- ── School A senior army instructor ─────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok((select count(*) from public.roster) = 3, 'A SAI sees School A roster only');
select t.ok((select count(*) from public.profiles) = 4, 'A SAI sees all School A profiles and none from B');
select t.fails($$insert into public.roster (school_id, full_name) values ('b0000000-0000-0000-0000-000000000000', 'Intruder')$$,
               'A SAI cannot add a cadet to School B');
select t.ok(t.rows($$update public.roster set notes = 'x' where school_id = 'b0000000-0000-0000-0000-000000000000'$$) = 0,
            'A SAI cannot edit School B roster');
select t.ok(t.rows($$delete from public.roster where school_id = 'b0000000-0000-0000-0000-000000000000'$$) = 0,
            'A SAI cannot delete School B roster');
select t.fails($$update public.profiles set school_id = 'b0000000-0000-0000-0000-000000000000' where user_id = auth.uid()$$,
               'Nobody can move their account to another school');
select t.fails($$update public.schools set status = 'active' where id = 'e0000000-0000-0000-0000-000000000000'$$,
               'A SAI cannot approve schools');
select t.ok(t.rows($$update public.schools set name = 'School A Renamed' where id = 'a0000000-0000-0000-0000-000000000000'$$) = 1,
            'A SAI can rename their own school');
select t.ok(t.rows($$update public.schools set name = 'Hacked' where id = 'b0000000-0000-0000-0000-000000000000'$$) = 0,
            'A SAI cannot rename School B');
select t.ok(t.rows($$insert into public.roster (school_id, full_name, company) values ('a0000000-0000-0000-0000-000000000000', 'New Cadet', 'Alpha')$$) = 1,
            'A SAI can add a cadet to School A');

-- ── School A S1 adjutant (user manager, level 70) ───────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a3');
select t.fails($$update public.profiles set role = 'battalion_commander' where user_id = '00000000-0000-0000-0000-0000000000a2'$$,
               'S1 cannot grant a role above their own level');
select t.ok(t.rows($$update public.profiles set role = 'squad_leader' where user_id = '00000000-0000-0000-0000-0000000000a2'$$) = 1,
            'S1 can grant a lower role in their school');
select t.ok(t.rows($$update public.profiles set approved = true where user_id = '00000000-0000-0000-0000-0000000000b1'$$) = 0,
            'S1 cannot touch School B accounts');

-- ── Unapproved account ──────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a4');
select t.ok((select count(*) from public.roster) = 0, 'Unapproved account sees no roster');

-- ── School B company commander (Alpha) ──────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000b2');
select t.ok((select count(*) from public.roster) = 2, 'B CO sees School B roster only');
select t.ok(t.rows($$update public.roster set notes = 'x' where full_name = 'B Bravo'$$) = 0,
            'B CO cannot edit another company');
select t.ok(t.rows($$update public.roster set notes = 'x' where full_name = 'B Alpha'$$) = 1,
            'B CO can edit their own company');
select t.fails($$update public.roster set company = 'Bravo' where full_name = 'B Alpha'$$,
               'B CO cannot move a cadet to another company');
select t.fails($$insert into public.roster (school_id, full_name, company, position) values ('b0000000-0000-0000-0000-000000000000', 'X', 'Alpha', 'Battalion Commander')$$,
               'B CO cannot assign a battalion position');

-- ── District One viewer ─────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000d1');
select t.ok((select count(*) from public.roster) = 6, 'District viewer sees Schools A and B (6 rows incl. new cadet), not C');
select t.ok((select count(*) from public.roster where school_id = 'c0000000-0000-0000-0000-000000000000') = 0,
            'District viewer cannot see a school in another district');
select t.ok((select count(*) from public.schools where district_id = 'd1000000-0000-0000-0000-000000000000') = 2,
            'District viewer sees both district schools');
select t.fails($$insert into public.roster (school_id, full_name) values ('a0000000-0000-0000-0000-000000000000', 'X')$$,
               'District viewer cannot write roster');
select t.ok(t.rows($$update public.roster set notes = 'x'$$) = 0, 'District viewer cannot edit roster');

-- ── New user signing up ─────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000f1');
select t.fails($$insert into public.profiles (user_id, school_id, role, approved) values (auth.uid(), 'a0000000-0000-0000-0000-000000000000', 'battalion_commander', false)$$,
               'Sign-up cannot pick an elevated role');
select t.fails($$insert into public.profiles (user_id, school_id) values (auth.uid(), 'e0000000-0000-0000-0000-000000000000')$$,
               'Sign-up into a pending school is refused');
select t.ok(t.rows($$insert into public.profiles (user_id, school_id) values (auth.uid(), 'a0000000-0000-0000-0000-000000000000')$$) = 1,
            'Sign-up as an unapproved cadet works');
select t.ok((select count(*) from public.roster) = 0, 'New unapproved cadet sees no roster yet');

-- ── Platform admin ──────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000ff');
select t.ok((select count(*) from public.roster) = 7, 'Platform admin sees every school');

-- ── Not signed in ───────────────────────────────────────────────────────────
reset role;
set role anon;
select set_config('request.jwt.claims', '', false);
select t.ok((select count(*) from public.schools) = 3, 'Public sees active schools only');
select t.ok((select count(*) from public.school_settings where key = 'pageVisibility') = 1, 'Public can read page visibility');
select t.ok((select count(*) from public.school_settings where key in ('signupCode', 'honorCompany')) = 0,
            'Public cannot read sign-up codes or internal settings');
select t.fails($$select count(*) from public.roster$$, 'Public cannot read any roster');
select t.fails($$select count(*) from public.profiles$$, 'Public cannot read any profile');
reset role;
