-- Two-step verification enforced by the database, not just the log in page.
--
-- Before this, the 6-digit code was only asked for by AdminLogin.jsx. A
-- session that had passed the password alone (aal1) could still read and
-- write everything through the API until "Limit duration of AAL1 sessions"
-- ended it 15 minutes later. Now:
--
-- 1. An account with two-step verification set up gets NOTHING from the
--    database until its session passes the second step (aal2). Enforced by a
--    PostgREST pre-request check (tables and every RPC, including SECURITY
--    DEFINER ones) and a restrictive policy on every public table (also
--    covers Realtime).
-- 2. Staff-level roles (70+, STAFF_LEVEL in src/constants.js) only get their
--    staff powers in an aal2 session. Until then app.my_level() treats them
--    as a basic member (level 1) and app.my_role() as no role, so an account
--    that never set up two-step can't use staff powers through the API.
--
-- worker/lib/auth.js applies the same two rules to the /api endpoints.
-- Every NEW table needs the same restrictive policy: see docs/SUPABASE_PORTING.md.

-- ── Helpers ─────────────────────────────────────────────────────────────────

-- The caller's session passed two-step verification.
create function app.session_aal2() returns boolean
language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', '') = 'aal2'
$$;

-- The caller has a verified two-step factor (authenticator app or other).
create function app.has_two_step() returns boolean
language sql stable security definer set search_path = auth, public as $$
  select auth.uid() is not null and exists (
    select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status::text = 'verified')
$$;

-- True unless the caller set up two-step verification and this session
-- hasn't passed it yet. Anonymous visitors and system work (no user) pass.
create function app.two_step_ok() returns boolean
language sql stable as $$
  select app.session_aal2() or not app.has_two_step()
$$;

grant execute on function app.session_aal2(), app.has_two_step(), app.two_step_ok() to anon, authenticated;

-- ── Staff powers need an aal2 session ───────────────────────────────────────

create or replace function app.my_level() returns int
language sql stable security definer set search_path = public as $$
  select case
    when not (p.approved and not p.suspended and s.status = 'active') then 0
    when app.role_level(p.role) >= 70 and not app.session_aal2() then 1
    else app.role_level(p.role) end
  from public.profiles p
  join public.schools s on s.id = p.school_id
  where p.user_id = auth.uid()
$$;

create or replace function app.my_role() returns text
language sql stable security definer set search_path = public as $$
  select case
    when not (p.approved and not p.suspended and s.status = 'active') then null
    when app.role_level(p.role) >= 70 and not app.session_aal2() then null
    else p.role end
  from public.profiles p
  join public.schools s on s.id = p.school_id
  where p.user_id = auth.uid()
$$;

-- ── Every request: no data before the second step ───────────────────────────

create function app.check_request() returns void
language plpgsql stable as $$
begin
  if not app.two_step_ok() then
    raise insufficient_privilege using
      message = 'Two-step verification required',
      hint = 'Finish signing in with your authenticator app.';
  end if;
end $$;
grant execute on function app.check_request() to anon, authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    alter role authenticator set pgrst.db_pre_request = 'app.check_request';
    notify pgrst, 'reload config';
  end if;
end $$;

-- Restrictive policies on every public table (Realtime reads through RLS,
-- not PostgREST, so this is what protects live updates). One per command:
-- a single FOR ALL policy trips Postgres's recursion check on tables whose
-- insert rules look at the same table (profiles_self_create).
do $$
declare t record; cmd text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    foreach cmd in array array['select', 'insert', 'update', 'delete'] loop
      execute format(
        'create policy %I on public.%I as restrictive for %s to authenticated %s',
        'require_two_step_' || cmd, t.tablename, cmd,
        -- No (select ...) wrapper: combined with a same-table subquery in
        -- another policy's WITH CHECK (profiles_self_create), that wrapper
        -- makes Postgres detect false recursion on insert.
        case cmd
          when 'insert' then 'with check (app.two_step_ok())'
          when 'update' then 'using (app.two_step_ok()) with check (app.two_step_ok())'
          else 'using (app.two_step_ok())' end);
    end loop;
  end loop;
end $$;
