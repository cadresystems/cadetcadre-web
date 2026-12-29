-- District staff visit a school and see its portal the way its SAI does.
--
-- 2026-12-22, Arthuro: the school shouldn't control what the district sees;
-- the district "should be able to see ALL records almost as if they were
-- logged in as an SAI", by clicking a school on the district dashboard.
--
-- How a visit works (docs/DISTRICT_PORTAL.md "Visiting a school"):
--   1. visit_school(district, school) checks the caller is one of the
--      district's own people (Commander, MPC or Staff) or a CadetCadre admin
--      and that the school's JROTC unit is linked to it, and records the visit.
--   2. The browser then sends `x-visit-school: <school id>` with each request.
--      app.check_request() (PostgREST's pre-request hook) re-checks everything
--      above, marks the transaction as a visit, and makes it READ ONLY.
--   3. The identity helpers every policy is built on (my_school_id, my_level,
--      my_role, ...) then answer as that school's SAI, so policies need no
--      changes and new tables work in a visit without extra work.
--   4. A restrictive policy on every table with a school_id keeps a visit to
--      that one school, and to its JROTC records (never clubs).
--
-- Two-step verification is required, a visit ends after 12 hours, and each
-- one shows in the school's network activity. Messages between other people
-- stay private: an SAI can't read those either.

-- ── The visits ──────────────────────────────────────────────────────────────

create table app.school_visits (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  network_id uuid not null references public.networks (id) on delete cascade,
  school_id  uuid not null references public.schools (id) on delete cascade,
  started_at timestamptz not null default now()
);
create index on app.school_visits (user_id, school_id, started_at desc);
create index on app.school_visits (school_id, started_at desc);
-- In the app schema, out of the API's reach: only the functions below touch it.
revoke all on app.school_visits from public, anon, authenticated;

alter table public.network_audit drop constraint network_audit_action_check;
alter table public.network_audit add constraint network_audit_action_check check (action in (
  'rollup', 'roster', 'link_approved', 'link_declined', 'link_ended', 'share_changed', 'link_requested',
  'property', 'visit'));

-- May this account visit this school from this district? The district's or
-- regiment's own people, not those of a level above it, or a CadetCadre admin.
create function app.can_visit_school(p_user uuid, p_network uuid, p_school uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select p_user is not null and app.session_aal2()
    and exists (select 1 from public.networks n
                where n.id = p_network and n.status = 'active'
                  and n.kind = 'jrotc_command' and n.level in ('district', 'regiment'))
    and (exists (select 1 from public.network_members m where m.network_id = p_network and m.user_id = p_user)
         or exists (select 1 from public.platform_admins a where a.user_id = p_user))
    and app.school_under_network(p_network, p_school)
$$;
revoke execute on function app.can_visit_school(uuid, uuid, uuid) from public;

-- The school this request is visiting, or null. Set only by
-- app.check_request(), for the length of one transaction.
create function app.visiting() returns uuid
language sql stable as $$
  select nullif(current_setting('app.visiting', true), '')::uuid
$$;
grant execute on function app.visiting() to anon, authenticated, service_role;

create function app.visit_allowed(p_school uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select exists (
    select 1 from app.school_visits v
    where v.user_id = auth.uid() and v.school_id = p_school and v.started_at > now() - interval '12 hours'
      and app.can_visit_school(v.user_id, v.network_id, v.school_id))
$$;
revoke execute on function app.visit_allowed(uuid) from public;
grant execute on function app.visit_allowed(uuid) to authenticated;

create or replace function app.check_request() returns void
language plpgsql volatile as $$
declare
  visit text;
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

  visit := nullif(current_setting('request.headers', true), '')::json ->> 'x-visit-school';
  if visit is not null and visit <> '' and current_user = 'authenticated' then
    -- Refused, never ignored: the browser must not show the caller's own
    -- records under another school's name.
    if visit !~ '^[0-9a-fA-F-]{36}$' or not app.visit_allowed(visit::uuid) then
      -- src/lib/visit.js looks for this message: keep it.
      raise insufficient_privilege using
        message = 'School visit not allowed',
        hint = 'Open the school again from your district dashboard.';
    end if;
    perform set_config('app.visiting', visit, true);
    -- Can't be turned back on within the transaction.
    perform set_config('transaction_read_only', 'on', true);
  end if;
end $$;

-- ── Who the caller is, during a visit: that school's SAI ────────────────────

create or replace function app.my_school_id() returns uuid
language sql stable security definer set search_path = public as $$
  select case when app.visiting() is not null then app.visiting()
         else (select school_id from public.profiles where user_id = auth.uid()) end
$$;

create or replace function app.my_level() returns int
language sql stable security definer set search_path = public as $$
  select case when app.visiting() is not null then app.role_level('senior_army_instructor') else (
    select case
      when not (p.approved and not p.suspended and s.status = 'active') then 0
      when app.role_level(p.role) >= 70 and not app.session_aal2() then 1
      else app.role_level(p.role) end
    from public.profiles p
    join public.schools s on s.id = p.school_id
    where p.user_id = auth.uid()) end
$$;

create or replace function app.my_role() returns text
language sql stable security definer set search_path = public as $$
  select case when app.visiting() is not null then 'senior_army_instructor' else (
    select case
      when not (p.approved and not p.suspended and s.status = 'active') then null
      when app.role_level(p.role) >= 70 and not app.session_aal2() then null
      else p.role end
    from public.profiles p
    join public.schools s on s.id = p.school_id
    where p.user_id = auth.uid()) end
$$;

-- The visitor's own company, position and name belong to their own school.
create or replace function app.my_company() returns text
language sql stable security definer set search_path = public as $$
  select company from public.profiles where user_id = auth.uid() and app.visiting() is null
$$;
create or replace function app.my_position() returns text
language sql stable security definer set search_path = public as $$
  select position from public.profiles where user_id = auth.uid() and app.visiting() is null
$$;
create or replace function app.my_full_name() returns text
language sql stable security definer set search_path = public as $$
  select full_name from public.profiles where user_id = auth.uid() and app.visiting() is null
$$;

-- A CadetCadre admin visiting sees what the SAI sees, not every school.
create or replace function app.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select app.visiting() is null
     and exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;

create or replace function app.my_org_level(oid uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when app.visiting() is not null then
    case when oid = app.jrotc_org_id(app.visiting()) then app.role_level('senior_army_instructor') else 0 end
  else coalesce((
    select orr.level
    from public.memberships m
    join public.organizations o on o.id = m.organization_id
    join public.organization_roles orr on orr.organization_id = m.organization_id and orr.role = m.role
    join public.schools s on s.id = o.school_id
    join public.profiles p on p.user_id = m.user_id and p.school_id = o.school_id
    where m.organization_id = oid and m.user_id = auth.uid()
      and m.status = 'active' and o.status = 'active' and s.status = 'active' and not p.suspended
  ), 0) end
$$;

create or replace function app.my_org_role(oid uuid) returns text
language sql stable security definer set search_path = public as $$
  select case
    when app.my_org_level(oid) <= 0 then null
    when app.visiting() is not null then 'senior_army_instructor'
    else (select role from public.memberships where organization_id = oid and user_id = auth.uid()) end
$$;

create or replace function public.my_permissions(p_org uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select case
    when app.visiting() is not null then
      case when p_org = app.jrotc_org_id(app.visiting()) then array['administrator'] else array[]::text[] end
    when app.is_platform_admin() then array['administrator']
    when auth.uid() is null or p_org is null then array[]::text[]
    when not app.session_aal2() and app.my_org_level(p_org) >= 70
         and exists (select 1 from public.organizations where id = p_org and template = 'jrotc')
      then array[]::text[]
    else app.permissions_of(auth.uid(), p_org)
  end
$$;

create or replace function public.my_organizations()
returns table (id uuid, school_id uuid, template text, name text, short_name text, slug text, role text,
               role_label text, level integer, membership_status text, title text, terminology jsonb,
               modules text[], settings jsonb, permissions text[])
language sql stable security definer set search_path = public as $$
  select o.id, o.school_id, o.template, o.name, o.short_name, o.slug,
         m.role, orr.label, app.my_org_level(o.id), m.status, m.title,
         t.terminology || o.terminology, coalesce(o.modules, t.modules), o.settings,
         public.my_permissions(o.id)
  from (
    select mm.organization_id, mm.role, mm.status, mm.title
    from public.memberships mm where mm.user_id = auth.uid() and app.visiting() is null
    union all
    select app.jrotc_org_id(app.visiting()), 'senior_army_instructor', 'active', null
    where app.visiting() is not null
  ) m
  join public.organizations o on o.id = m.organization_id
  join public.org_templates t on t.template = o.template
  left join public.organization_roles orr on orr.organization_id = o.id and orr.role = m.role
  where o.status = 'active'
  order by t.sort, o.name
$$;

-- ── One school, JROTC only ──────────────────────────────────────────────────
-- Restrictive: whatever else the visitor may read (their own school, their
-- own profile, other schools of a legacy district account) stays out.

create function app.visit_scope(sid uuid, oid uuid default null) returns boolean
language sql stable security definer set search_path = public, app as $$
  select app.visiting() is null
      or (sid = app.visiting() and (oid is null or oid = app.jrotc_org_id(app.visiting())))
$$;
grant execute on function app.visit_scope(uuid, uuid) to anon, authenticated;

do $$
declare t record;
begin
  for t in
    select c.table_name,
           exists (select 1 from information_schema.columns o
                   where o.table_schema = 'public' and o.table_name = c.table_name
                     and o.column_name = 'organization_id') as has_org
    from information_schema.columns c
    join pg_tables p on p.schemaname = 'public' and p.tablename = c.table_name
    where c.table_schema = 'public' and c.column_name = 'school_id'
      and c.table_name <> 'organizations'
  loop
    -- visiting() first: a cheap setting check that skips the rest for everyone else.
    execute format(
      'create policy visit_one_school on public.%I as restrictive for select to authenticated
         using (app.visiting() is null or app.visit_scope(school_id%s))',
      t.table_name, case when t.has_org then ', organization_id' else '' end);
  end loop;
end $$;
create policy visit_one_school on public.organizations as restrictive for select to authenticated
  using (app.visiting() is null or app.visit_scope(school_id, id));
create policy visit_one_school on public.org_attendance as restrictive for select to authenticated
  using (app.visiting() is null or organization_id = app.jrotc_org_id(app.visiting()));

-- ── Starting a visit, and the list to pick from ─────────────────────────────

create function public.visit_school(p_network uuid, p_school uuid)
returns table (school_id uuid, school_name text, network_id uuid, network_name text)
language plpgsql security definer set search_path = public, app as $$
#variable_conflict use_column
declare oid uuid;
begin
  if not app.can_visit_school(auth.uid(), p_network, p_school) then
    raise exception 'only the district''s own Commander, Military Property Custodian and Staff can visit its schools'
      using errcode = '42501';
  end if;
  insert into app.school_visits (user_id, network_id, school_id) values (auth.uid(), p_network, p_school);
  oid := app.jrotc_org_id(p_school);
  perform app.network_log(p_network, oid, 'visit');
  return query
  select s.id, s.name, n.id, n.name from public.schools s, public.networks n where s.id = p_school and n.id = p_network;
end $$;
revoke execute on function public.visit_school(uuid, uuid) from public, anon;
grant execute on function public.visit_school(uuid, uuid) to authenticated;

create function public.district_schools(p_network uuid)
returns table (school_id uuid, school_name text, city text, state text, branch text,
               cadets int, instructors int, last_visit timestamptz, can_visit boolean)
language plpgsql stable security definer set search_path = public, app as $$
#variable_conflict use_column
begin
  if not app.district_person(p_network) then
    raise exception 'only the district''s people see its schools' using errcode = '42501';
  end if;
  return query
  select s.id, s.name, s.city, s.state, s.branch,
         (select count(*)::int from public.roster r where r.school_id = s.id),
         (select count(*)::int from public.profiles p
           where p.school_id = s.id and p.approved and not p.suspended and app.role_level(p.role) >= 95),
         (select max(v.started_at) from app.school_visits v where v.school_id = s.id and v.network_id = p_network),
         app.can_visit_school(auth.uid(), p_network, s.id)
  from public.schools s
  where app.school_under_network(p_network, s.id)
    and (app.is_platform_admin() or app.network_sees_school(p_network, s.id))
  order by s.name;
end $$;
revoke execute on function public.district_schools(uuid) from public, anon;
grant execute on function public.district_schools(uuid) to authenticated;

-- ── The unit no longer decides what its JROTC network sees ──────────────────
-- Clubs still choose what a national organization sees, and either side can
-- still take back a request that hasn't been approved.

create or replace function public.set_network_share_level(p_link uuid, p_level text) returns void
language plpgsql security definer set search_path = public as $$
declare l public.network_links;
begin
  select * into l from public.network_links where id = p_link;
  if l.id is null or not (app.is_platform_admin() or (
       app.org_link_manager(l.organization_id)
       and exists (select 1 from public.organizations o where o.id = l.organization_id and o.template <> 'jrotc'))) then
    raise exception 'only CadetCadre can change what a JROTC network sees; a club''s leaders choose for the club'
      using errcode = '42501';
  end if;
  if p_level not in ('rollup', 'roster') then
    raise exception 'sharing is rollup or roster' using errcode = 'P0001';
  end if;
  update public.network_links set share_level = p_level, share_changed_by = auth.uid(), share_changed_at = now()
   where id = p_link;
  perform app.network_log(l.network_id, l.organization_id, 'share_changed', p_level);
end $$;

create or replace function public.end_network_link(p_link uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l public.network_links;
begin
  select * into l from public.network_links where id = p_link;
  if l.id is null or not (app.network_staff(l.network_id) or app.is_platform_admin() or (
       app.org_link_manager(l.organization_id) and (l.status = 'requested'
         or exists (select 1 from public.organizations o where o.id = l.organization_id and o.template <> 'jrotc')))) then
    raise exception 'only the network or CadetCadre can unlink a JROTC unit' using errcode = '42501';
  end if;
  update public.network_links set status = 'ended', share_level = 'rollup', ended_by = auth.uid(), ended_at = now()
   where id = p_link and status in ('requested', 'active');
  perform app.network_log(l.network_id, l.organization_id, 'link_ended');
end $$;

-- When the network last looked now counts visits.
create or replace function public.org_networks(p_org uuid)
returns table (link_id uuid, network_name text, kind text, status text, share_level text, requested_at timestamptz,
               decided_at timestamptz, ended_at timestamptz, roster_views_30d integer, last_viewed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, n.name, n.kind, l.status, l.share_level, l.requested_at, l.decided_at, l.ended_at,
         (select count(*)::int from public.network_audit a
           where a.network_id = l.network_id and a.organization_id = l.organization_id
             and a.action = 'roster' and a.at > now() - interval '30 days'),
         (select max(a.at) from public.network_audit a
           where a.network_id = l.network_id and a.organization_id = l.organization_id
             and a.action in ('rollup', 'roster', 'visit'))
  from public.network_links l join public.networks n on n.id = l.network_id
  where l.organization_id = p_org and (app.org_link_manager(p_org) or app.is_platform_admin())
  order by case l.status when 'active' then 1 when 'requested' then 2 else 3 end, n.name
$$;

notify pgrst, 'reload schema';
