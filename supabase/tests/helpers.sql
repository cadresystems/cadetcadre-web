-- Shared test helpers, loaded by run.sh before each *_test.sql file.
-- Helpers are owned by the superuser and callable by the test roles.

create schema t;
grant usage on schema t to anon, authenticated;

-- Passes if cond is true, else stops the run.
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

-- Runs sql and returns how many rows it touched (0 when RLS hides them).
create function t.rows(sql text) returns int language plpgsql as $$
declare n int;
begin
  execute sql; get diagnostics n = row_count; return n;
end $$;

-- Switch to a test identity: `set role authenticated; select t.as('<uuid>');`
-- The session counts as having passed two-step verification (aal2), like a
-- normal signed-in staff member. t.as_aal1() is a password-only session.
create function t.as(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal2')::text, false)
$$;
create function t.as_aal1(uid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated', 'aal', 'aal1')::text, false)
$$;

-- Seed an approved account (as superuser): select t.user('<uuid>', '<school uuid>', 'cadet', 'Alpha');
create function t.user(uid uuid, sid uuid, role text, company text default null, approved boolean default true)
returns void language sql as $$
  insert into auth.users (id) values (uid);
  insert into public.profiles (user_id, school_id, full_name, role, approved, company)
  values (uid, sid, upper(role) || ' ' || left(uid::text, 4), role, approved, company);
$$;

-- Tick permissions on a built-in JROTC role of a school (as superuser), as
-- the role editor would: select t.grant('<school uuid>', 'company_xo', 'manage_awards', 'run_boards');
create function t.grant(sid uuid, r text, variadic perms text[]) returns void language sql security definer as $$
  update public.organization_roles
     set permissions = (select array_agg(distinct x order by x) from unnest(permissions || perms) x)
   where school_id = sid and role = r
     and organization_id = (select id from public.organizations where school_id = sid and template = 'jrotc');
$$;
-- Same for a club's role, by the club's id.
create function t.grant_org(oid uuid, r text, variadic perms text[]) returns void language sql security definer as $$
  update public.organization_roles
     set permissions = (select array_agg(distinct x order by x) from unnest(permissions || perms) x)
   where organization_id = oid and role = r;
$$;
-- Untick them.
create function t.revoke(sid uuid, r text, variadic perms text[]) returns void language sql security definer as $$
  update public.organization_roles
     set permissions = array(select x from unnest(permissions) x where not x = any(perms) order by x)
   where school_id = sid and role = r
     and organization_id = (select id from public.organizations where school_id = sid and template = 'jrotc');
$$;

grant execute on all functions in schema t to anon, authenticated;
