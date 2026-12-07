-- The Worker (service role) could not reach the database at all.
--
-- 20261206030000_require_two_step.sql set PostgREST's pre-request hook to
-- app.check_request() for every request. The app schema is granted to anon
-- and authenticated only, so a service-role request (the Worker's
-- adminClient) failed before it ran, with "permission denied for schema app".
-- Every /api/* endpoint that touches the database returned 500: saving an
-- account, uploading a file, everything.
--
-- The service role bypasses row-level security by design and the Worker
-- checks the caller itself (worker/lib/auth.js applies the same two-step
-- rules from the JWT), so the hook has nothing to add there: let the request
-- through instead of failing it.

-- Supabase's own grants to the service role don't reach a schema a migration
-- made, and a table it made only inherits them through default privileges, so
-- spell both out: this role is meant to see everything.
grant usage on schema app to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
grant execute on function app.session_aal2(), app.has_two_step(), app.two_step_ok(),
  app.check_request() to service_role;

create or replace function app.check_request() returns void
language plpgsql stable as $$
begin
  -- The Worker's own key. It never carries an end user's session, and
  -- worker/lib/auth.js checks the caller's two-step state from their JWT.
  if current_user = 'service_role' then return; end if;
  if not app.two_step_ok() then
    raise insufficient_privilege using
      message = 'Two-step verification required',
      hint = 'Finish signing in with your authenticator app.';
  end if;
end $$;

notify pgrst, 'reload config';
