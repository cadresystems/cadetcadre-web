-- JROTC records stay inside the JROTC chain of command.
--
-- Buying the platform (school admins, district accounts) is not the same as
-- the right to see a JROTC unit's records. After this migration:
--   * JROTC data (every JROTC table, profiles, the JROTC organization's
--     memberships and service hours) is visible only through JROTC roles at
--     the school (app.in_school / in_org levels, unchanged), a JROTC district
--     account (district_members.role = 'jrotc_district', e.g. a DAI) or Cadet
--     Cadre platform support.
--   * School admins are only the people in school_admins. They run ordinary
--     clubs (create, archive, appoint advisers, oversee members and hours) and
--     have no access to JROTC records. A JROTC SAI/AI is no longer a school
--     admin automatically; JROTC roles have no access to clubs they aren't in.
--   * District admins/viewers see their schools and their clubs, not JROTC;
--     JROTC district accounts see JROTC, not clubs.
--   * Each club sees only its own records (unchanged, now tested).
-- New school admins are appointed by platform admins or existing school admins.

alter table public.district_members drop constraint district_members_role_check;
alter table public.district_members add constraint district_members_role_check
  check (role in ('district_admin', 'district_viewer', 'jrotc_district'));

-- JROTC data: only JROTC district accounts. Used by every JROTC policy.
create or replace function app.district_can_read(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.schools s
    join public.district_members dm on dm.district_id = s.district_id
    where s.id = sid and dm.user_id = auth.uid() and dm.role = 'jrotc_district'
  )
$$;

-- Any district account for the school's district (schools, club oversight).
create function app.district_member_of(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.schools s
    join public.district_members dm on dm.district_id = s.district_id
    where s.id = sid and dm.user_id = auth.uid()
  )
$$;

-- District admins/viewers (not JROTC district accounts): club oversight.
create function app.district_clubs_read(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.schools s
    join public.district_members dm on dm.district_id = s.district_id
    where s.id = sid and dm.user_id = auth.uid() and dm.role in ('district_admin', 'district_viewer')
  )
$$;

-- School admins: an explicit school_admins row only (no JROTC role implies it).
create or replace function app.is_school_admin(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select sid is not null and exists (
    select 1 from public.school_admins sa
    join public.profiles p on p.user_id = sa.user_id and p.school_id = sa.school_id
    join public.schools s on s.id = sa.school_id
    where sa.school_id = sid and sa.user_id = auth.uid() and not p.suspended and s.status = 'active')
$$;

-- School admins administer ordinary clubs, never the JROTC organization.
create function app.can_admin_org(oid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organizations o
    where o.id = oid and o.template <> 'jrotc' and app.is_school_admin(o.school_id))
$$;

-- Read-only oversight of an organization's records.
create or replace function app.org_oversight(oid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when o.template = 'jrotc'
                then app.district_can_read(o.school_id)
                else app.is_school_admin(o.school_id) or app.district_clubs_read(o.school_id) end
    from public.organizations o where o.id = oid), false)
    or app.is_platform_admin()
$$;

-- ── Policies that named school or district admins ──────────────────────────

drop policy schools_member_read on public.schools;
create policy schools_member_read on public.schools for select to authenticated using (
  id = app.my_school_id() or app.district_member_of(id) or app.is_platform_admin()
);

drop policy organizations_read on public.organizations;
create policy organizations_read on public.organizations for select to authenticated using (
  school_id = app.my_school_id() or app.district_member_of(school_id) or app.is_platform_admin()
);
drop policy organizations_update on public.organizations;
create policy organizations_update on public.organizations for update to authenticated
  using (app.in_org(id, 80) or app.can_admin_org(id) or app.is_platform_admin())
  with check (app.in_org(id, 80) or app.can_admin_org(id) or app.is_platform_admin());
drop policy organizations_delete on public.organizations;
create policy organizations_delete on public.organizations for delete to authenticated using (
  app.can_admin_org(id) or app.is_platform_admin()
);

drop policy school_admins_read on public.school_admins;
create policy school_admins_read on public.school_admins for select to authenticated using (
  user_id = auth.uid() or school_id = app.my_school_id()
  or app.district_member_of(school_id) or app.is_platform_admin()
);
drop policy school_admins_write on public.school_admins;
create policy school_admins_write on public.school_admins for insert to authenticated with check (
  app.is_school_admin(school_id) or app.is_platform_admin()
);
drop policy school_admins_delete on public.school_admins;
create policy school_admins_delete on public.school_admins for delete to authenticated using (
  app.is_school_admin(school_id) or app.is_platform_admin()
);

drop policy memberships_create on public.memberships;
create policy memberships_create on public.memberships for insert to authenticated with check (
  (user_id = auth.uid() and app.org_school_id(organization_id) = app.my_school_id())
  or app.in_org(organization_id, 70)
  or app.can_admin_org(organization_id)
  or app.is_platform_admin()
);
drop policy memberships_update on public.memberships;
create policy memberships_update on public.memberships for update to authenticated
  using (user_id = auth.uid() or app.in_org(organization_id, 70)
         or app.can_admin_org(organization_id) or app.is_platform_admin())
  with check (user_id = auth.uid() or app.in_org(organization_id, 70)
              or app.can_admin_org(organization_id) or app.is_platform_admin());
drop policy memberships_delete on public.memberships;
create policy memberships_delete on public.memberships for delete to authenticated using (
  user_id = auth.uid() or app.in_org(organization_id, 70)
  or app.can_admin_org(organization_id) or app.is_platform_admin()
);

-- ── Triggers and functions (same as before, school admin -> can_admin_org) ──

create or replace function app.memberships_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o     public.organizations;
  base  text;
  mine  int;
  sync  boolean := coalesce(current_setting('app.jrotc_sync', true), '') = 'on';
begin
  select * into o from public.organizations
   where id = (case when tg_op = 'DELETE' then old.organization_id else new.organization_id end);

  if tg_op = 'DELETE' then
    if auth.uid() is null or sync or app.is_platform_admin() then
      return old;
    end if;
    if o.template = 'jrotc' then
      raise exception 'JROTC membership follows the account''s JROTC role; change it on the Users page';
    end if;
    if app.can_admin_org(old.organization_id) then
      return old;
    end if;
    if old.user_id = auth.uid() and old.status in ('pending', 'left') then
      return old;  -- cancel your own request
    end if;
    mine := app.my_org_level(old.organization_id);
    if mine >= 70 and app.org_role_level(old.organization_id, old.role) < mine then
      return old;
    end if;
    raise exception 'not allowed to remove this membership';
  end if;

  if tg_op = 'UPDATE' and (new.organization_id is distinct from old.organization_id
                           or new.user_id is distinct from old.user_id) then
    raise exception 'a membership cannot move to another organization or person';
  end if;
  if o.id is null then
    raise exception 'unknown organization';
  end if;
  if o.template = 'jrotc' and not sync and auth.uid() is not null then
    raise exception 'JROTC membership follows the account''s JROTC role; change it on the Users page';
  end if;
  select t.base_role into base from public.org_templates t where t.template = o.template;

  new.school_id  := o.school_id;
  new.role       := coalesce(new.role, base);
  new.updated_at := now();

  if not exists (select 1 from public.profiles where user_id = new.user_id and school_id = o.school_id) then
    raise exception 'that person does not have an account at this school';
  end if;
  if not exists (select 1 from public.org_roles where template = o.template and role = new.role) then
    raise exception 'unknown role % for this organization', new.role;
  end if;

  if auth.uid() is null or sync or app.is_platform_admin() or app.can_admin_org(o.id) then
    null;  -- server, JROTC sync, platform or school admin: any role
  else
    mine := app.my_org_level(o.id);
    if mine >= 70 then
      if app.org_role_level(o.id, new.role) >= mine then
        raise exception 'cannot give a role at or above your own level';
      end if;
      if tg_op = 'UPDATE' and old.user_id <> auth.uid()
         and app.org_role_level(o.id, old.role) >= mine then
        raise exception 'cannot change a member at or above your own level';
      end if;
    elsif new.user_id <> auth.uid() then
      raise exception 'only leaders can add or change other members';
    elsif tg_op = 'INSERT' or old.status = 'left' then
      if o.status <> 'active' or o.join_policy = 'invite' then
        raise exception 'this organization is invite only';
      end if;
      if tg_op = 'UPDATE' and (new.role is distinct from old.role or new.title is distinct from old.title) then
        raise exception 'you can only ask to rejoin';
      end if;
      new.role      := base;
      new.title     := null;
      new.status    := case when o.join_policy = 'open' then 'active' else 'pending' end;
      new.joined_at := null;
      new.added_by  := auth.uid();
    else
      if new.role is distinct from old.role or new.title is distinct from old.title
         or new.status <> 'left' then
        raise exception 'you can only leave this organization';
      end if;
    end if;
  end if;

  if tg_op = 'INSERT' and new.added_by is null then
    new.added_by := auth.uid();
  end if;
  if new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then
    new.joined_at := now();
  end if;
  return new;
end $$;

create or replace function app.organizations_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if old.template = 'jrotc' and auth.uid() is not null
     and (new.slug is distinct from old.slug or new.status is distinct from old.status) then
    raise exception 'the JROTC program''s address and status are fixed';
  end if;
  if auth.uid() is null or app.is_platform_admin() or app.can_admin_org(old.id) then
    return new;
  end if;
  if new.status is distinct from old.status or new.slug is distinct from old.slug then
    raise exception 'only a school admin can archive or rename the address of an organization';
  end if;
  return new;
end $$;


-- Leaders (80+) and school admins set or clear (empty code) their club's code.
create or replace function public.set_org_signup_code(p_org uuid, p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare
  o public.organizations;
begin
  select * into o from public.organizations where id = p_org;
  if o.id is null or not (app.in_org(p_org, 80) or app.can_admin_org(o.id) or app.is_platform_admin()) then
    raise exception 'only club leaders can set the sign-up code' using errcode = '42501';
  end if;
  if o.template = 'jrotc' then
    raise exception 'JROTC uses the unit access code in settings' using errcode = 'P0001';
  end if;
  if trim(coalesce(p_code, '')) = '' then
    delete from public.org_signup_codes where organization_id = p_org;
    return;
  end if;
  if length(trim(p_code)) < 6 or length(trim(p_code)) > 40 then
    raise exception 'use a code of 6 to 40 characters' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.org_signup_codes c join public.organizations x on x.id = c.organization_id
             where x.school_id = o.school_id and x.id <> p_org and c.code_hash = app.club_code_hash(p_code)) then
    raise exception 'another club at your school uses that code' using errcode = 'P0001';
  end if;
  insert into public.org_signup_codes (organization_id, code_hash, updated_by)
  values (p_org, app.club_code_hash(p_code), auth.uid())
  on conflict (organization_id) do update
    set code_hash = excluded.code_hash, updated_by = excluded.updated_by, updated_at = now();
end $$;

-- For the Clubs page: whether a code is set (never the code itself).
create or replace function public.org_has_signup_code(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.org_signup_codes where organization_id = p_org)
     and (app.in_org(p_org, 80) or app.can_admin_org(p_org) or app.is_platform_admin())
$$;

