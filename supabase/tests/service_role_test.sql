-- The Worker's role (service_role) must be able to reach the database.
--
-- Every /api/* endpoint uses it (worker/lib/supabase.js adminClient). It
-- bypasses row-level security on purpose: the Worker checks the caller
-- itself. These tests cover what the PostgREST pre-request hook does to it,
-- which once broke every API call with "permission denied for schema app".
\set ON_ERROR_STOP on
begin;

-- The pre-request hook PostgREST runs before every request.
set role service_role;
select app.check_request();
reset role;
do $$ begin raise notice 'ok: the pre-request hook lets the Worker through'; end $$;

-- ... even for an account that owes a second step: the hook must not look at
-- the request's claims when the Worker is calling.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","aal":"aal1"}';
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000001', 'worker-test@example.com');
insert into auth.mfa_factors (user_id, status) values ('00000000-0000-0000-0000-000000000001', 'verified');
set role service_role;
select app.check_request();
reset role;
do $$ begin raise notice 'ok: the hook ignores the session for Worker calls'; end $$;

-- A signed-in person who owes a second step is still refused.
set role authenticated;
do $$ begin
  begin
    perform app.check_request();
    raise exception 'the hook let an aal1 session through';
  exception when insufficient_privilege then
    raise notice 'ok: a session that owes a second step is still refused';
  end;
end $$;
reset role;

-- The Worker reads and writes the tables its endpoints use.
set role service_role;
select count(*) from public.profiles;
select count(*) from public.schools;
reset role;
do $$ begin raise notice 'ok: the Worker can read the tables its endpoints use'; end $$;

rollback;
