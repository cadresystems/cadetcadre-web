-- Two-step verification is required for everyone who can see other people's
-- information, and nothing works until it's set up (2026-12-21, Arthuro:
-- "Anyone who can access someone else's data must have it ... they cannot
-- skip it, ban access to any CadetCadre features until they do it").
--
-- Before this, only staff-level JROTC roles (70+) were asked for it, and
-- without it they were simply treated as a basic cadet. Now an account that
-- needs two-step and hasn't passed it in this session gets NOTHING from the
-- database (the same lock 20261206030000_require_two_step.sql already puts
-- on an account that set it up but only typed its password).
--
-- Who needs it (app.two_step_required_of):
--   * CadetCadre platform admins
--   * people on a brigade / regiment / district / national level (networks)
--     and legacy district accounts
--   * school admins (they oversee every club)
--   * JROTC roles from Company Staff Assistants (level 35) up
--   * anyone whose role in any organization (JROTC or a club) has at least
--     one permission ticked at /admin/roles (view roster, take attendance,
--     approve members, ...). A plain cadet or club member has none.
--
-- The app sees the "setup required" error and shows only the two-step setup
-- page (src/pages/TwoStepRequired.jsx). worker/lib/auth.js applies the same
-- rule to /api endpoints. Keep the three in step.

-- ── Who needs two-step ──────────────────────────────────────────────────────

create function app.two_step_required_of(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user is not null and (
    exists (select 1 from public.platform_admins where user_id = p_user)
    or exists (select 1 from public.network_members m
               join public.networks n on n.id = m.network_id
               where m.user_id = p_user and n.status = 'active')
    or exists (select 1 from public.district_members where user_id = p_user)
    or exists (select 1 from public.school_admins sa
               join public.schools s on s.id = sa.school_id
               where sa.user_id = p_user and s.status = 'active')
    -- Company Staff Assistants (35) and up see their company's records.
    or exists (select 1 from public.profiles p
               join public.schools s on s.id = p.school_id
               where p.user_id = p_user and p.approved and not p.suspended
                 and s.status = 'active' and app.role_level(p.role) >= 35)
    -- Any role with a permission ticked, in any organization.
    or exists (select 1 from public.memberships m
               join public.organizations o on o.id = m.organization_id
               join public.schools s on s.id = o.school_id
               join public.profiles p on p.user_id = m.user_id and p.school_id = o.school_id
               join public.organization_roles r on r.organization_id = m.organization_id and r.role = m.role
               where m.user_id = p_user and m.status = 'active' and o.status = 'active'
                 and s.status = 'active' and not p.suspended and r.enabled
                 and cardinality(r.permissions) > 0
                 and (o.template <> 'jrotc' or p.approved))
  )
$$;
revoke execute on function app.two_step_required_of(uuid) from public;
-- The app schema is not exposed through the API, so this can't be used to ask
-- about other accounts; the grant is for the policies and checks below.
grant execute on function app.two_step_required_of(uuid) to anon, authenticated, service_role;

create function app.two_step_required() returns boolean
language sql stable as $$
  select app.two_step_required_of(auth.uid())
$$;
grant execute on function app.two_step_required() to anon, authenticated, service_role;

-- For the Worker (service role): does this account need two-step?
create function public.two_step_required_of(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.two_step_required_of(p_user)
$$;
revoke execute on function public.two_step_required_of(uuid) from public, anon, authenticated;
grant execute on function public.two_step_required_of(uuid) to service_role;

-- For the app once signed in (aal2): may this account remove its last
-- two-step method? (Before aal2 every request is refused, so the app learns
-- it from the error instead.)
create function public.my_two_step_required() returns boolean
language sql stable as $$
  select app.two_step_required()
$$;
revoke execute on function public.my_two_step_required() from public, anon;
grant execute on function public.my_two_step_required() to authenticated;

-- ── The lock ────────────────────────────────────────────────────────────────

-- True when the session may use the database: it passed two-step, or the
-- account neither set it up nor needs it. Used by every table's restrictive
-- require_two_step_* policies and by the pre-request check below.
create or replace function app.two_step_ok() returns boolean
language sql stable as $$
  select app.session_aal2() or not (app.has_two_step() or app.two_step_required())
$$;

create or replace function app.check_request() returns void
language plpgsql stable as $$
begin
  -- The Worker's own key. It never carries an end user's session, and
  -- worker/lib/auth.js checks the caller's two-step state itself.
  if current_user = 'service_role' then return; end if;
  if not app.two_step_ok() then
    if app.has_two_step() then
      raise insufficient_privilege using
        message = 'Two-step verification required',
        hint = 'Finish signing in with your authenticator app.';
    else
      -- src/lib/twoStepLock.js looks for this message: keep it.
      raise insufficient_privilege using
        message = 'Two-step verification setup required',
        hint = 'Your role can see other people''s information. Set up two-step verification to continue.';
    end if;
  end if;
end $$;

notify pgrst, 'reload config';
