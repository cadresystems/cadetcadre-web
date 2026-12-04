-- Organizations: one school runs many student organizations.
--
-- Until now the school WAS the JROTC unit: every account had one JROTC role on
-- its profile. This adds a layer between the school and its members so a
-- school can run JROTC, NHS, Key Club, Robotics and so on, and one student
-- can belong to several (a cadet in JROTC and Treasurer in NHS).
--
--   schools ─┬─ organizations (template: jrotc | club)
--            │     └─ memberships (user, role, status)  ← role levels per template
--            └─ profiles (one account per person, one school)
--
-- Each template seeds its own roles with numeric levels. The JROTC template
-- copies public.roles exactly, so later the JROTC policies can move from
-- app.in_school(school_id, N) to app.in_org(organization_id, N) with the same
-- numbers. The club template uses the same scale: Adviser 100, President 80,
-- officers 70, Member 1.
--
-- This migration only adds tables and helpers. No existing table, policy or
-- page changes; JROTC keeps running on profiles.role.

-- ── Templates and their roles ───────────────────────────────────────────────

create table public.org_templates (
  template    text primary key,
  name        text not null,
  description text,
  -- Words the UI shows instead of hard-coded ones (member, group, leader, …).
  terminology jsonb not null default '{}'::jsonb,
  -- Features turned on for a new organization of this template.
  modules     text[] not null default '{}',
  -- Role given to someone who joins on their own.
  base_role   text not null,
  sort        int not null default 0
);

create table public.org_roles (
  template text not null references public.org_templates (template) on delete cascade,
  role     text not null,
  level    int  not null check (level between 1 and 105),
  label    text not null,
  sort     int  not null default 0,
  primary key (template, role)
);

insert into public.org_templates (template, name, description, terminology, modules, base_role, sort) values
  ('jrotc', 'JROTC program', 'A JROTC unit with battalion, company, platoon and squad structure.',
   '{"organization":"Battalion","member":"Cadet","members":"Cadets","group":"Company","groups":"Companies","leader":"Instructor","leaders":"Instructors"}',
   array['announcements','events','attendance','messages','documents','service_hours','roster',
         'awards','uniforms','logistics','teams','boards'],
   'cadet', 1),
  ('club', 'Club or organization', 'Any school club or honor society: officers, members, events, attendance and service hours.',
   '{"organization":"Club","member":"Member","members":"Members","group":"Committee","groups":"Committees","leader":"Adviser","leaders":"Advisers"}',
   array['announcements','events','attendance','messages','documents','service_hours'],
   'member', 2);

-- JROTC roles: same names and levels as public.roles (ROLE_HIERARCHY), labels from ROLE_LABELS.
insert into public.org_roles (template, role, level, label, sort)
select 'jrotc', r.role, r.level, v.label, v.sort
from (values
  ('district_army_instructor', 'District Army Instructor (DAI)', 1),
  ('senior_army_instructor', 'Senior Army Instructor (SAI)', 2),
  ('army_instructor', 'Army Instructor (AI)', 3),
  ('battalion_commander', 'Battalion Commander', 4),
  ('battalion_xo', 'Battalion XO', 5),
  ('battalion_csm', 'Battalion CSM', 6),
  ('sergeant_major', 'Sergeant Major', 7),
  ('s1_adjutant', 'S1 - Adjutant', 8),
  ('s2_intelligence', 'S2 - Intelligence', 9),
  ('s3_operations', 'S3 - Operations', 10),
  ('s4_logistics', 'S4 - Logistics', 11),
  ('s5_public_affairs', 'S5 - Public Affairs', 12),
  ('s6_technology', 'S6 - Technology', 13),
  ('s7_special_projects', 'S7 - Special Projects', 14),
  ('company_commander', 'Company Commander', 15),
  ('company_xo', 'Company XO', 16),
  ('company_1sg', 'Company First Sergeant', 17),
  ('company_master_sergeant', 'Company Master Sergeant', 18),
  ('company_s1_assistant', 'Company S1 Assistant', 19),
  ('company_s2_assistant', 'Company S2 Assistant', 20),
  ('company_s3_assistant', 'Company S3 Assistant', 21),
  ('company_s4_assistant', 'Company S4 Assistant', 22),
  ('company_s5_assistant', 'Company S5 Assistant', 23),
  ('company_s6_assistant', 'Company S6 Assistant', 24),
  ('company_s7_assistant', 'Company S7 Assistant', 25),
  ('platoon_leader', 'Platoon Leader', 26),
  ('platoon_sergeant', 'Platoon Sergeant', 27),
  ('squad_leader', 'Squad Leader', 28),
  ('squad_leader_assistant', 'Squad Leader Assistant', 29),
  ('squad_member', 'Squad Member', 30),
  ('cadet', 'Cadet', 31)
) v (role, label, sort)
join public.roles r using (role);

insert into public.org_roles (template, role, level, label, sort) values
  ('club', 'adviser',        100, 'Adviser', 1),
  ('club', 'co_adviser',      95, 'Co-Adviser', 2),
  ('club', 'president',       80, 'President', 3),
  ('club', 'vice_president',  75, 'Vice President', 4),
  ('club', 'secretary',       70, 'Secretary', 5),
  ('club', 'treasurer',       70, 'Treasurer', 6),
  ('club', 'officer',         70, 'Officer', 7),
  ('club', 'committee_chair', 45, 'Committee Chair', 8),
  ('club', 'member',           1, 'Member', 9);

-- ── Organizations ───────────────────────────────────────────────────────────

create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.my_school_id()
              references public.schools (id) on delete cascade,
  template    text not null references public.org_templates (template),
  name        text not null check (length(trim(name)) between 2 and 120),
  short_name  text check (short_name is null or length(short_name) <= 40),
  slug        text not null check (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
  description text check (description is null or length(description) <= 2000),
  status      text not null default 'active' check (status in ('active', 'archived')),
  -- open: anyone at the school joins at once; request: leaders approve; invite: leaders add people.
  join_policy text not null default 'request' check (join_policy in ('open', 'request', 'invite')),
  terminology jsonb not null default '{}'::jsonb,  -- overrides of the template's words
  modules     text[],                              -- null = the template's modules
  settings    jsonb not null default '{}'::jsonb,  -- e.g. {"service_hours": {"required": 20, "approve_level": 70}}
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (school_id, slug)
);
create index on public.organizations (school_id);
-- One JROTC program per school.
create unique index organizations_one_jrotc on public.organizations (school_id) where template = 'jrotc';

-- People who run a school's organizations without a JROTC instructor role
-- (an activities director, an assistant principal). JROTC SAI/AI (95+) count
-- as school admins too, see app.is_school_admin().
create table public.school_admins (
  school_id  uuid not null references public.schools (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (school_id, user_id)
);
create index on public.school_admins (user_id);

create table public.memberships (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  school_id       uuid not null references public.schools (id) on delete cascade,  -- set from the organization
  user_id         uuid not null references auth.users (id) on delete cascade,
  role            text not null,
  title           text check (title is null or length(title) <= 80),  -- free text, e.g. "Tutoring Chair"
  status          text not null default 'pending'
                  check (status in ('pending', 'active', 'suspended', 'left')),
  joined_at       timestamptz,
  added_by        uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index on public.memberships (user_id);
create index on public.memberships (school_id);

-- ── Helper functions ────────────────────────────────────────────────────────

create function app.org_school_id(oid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from public.organizations where id = oid
$$;

create function app.org_role_level(oid uuid, r text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((
    select orr.level from public.organizations o
    join public.org_roles orr on orr.template = o.template and orr.role = r
    where o.id = oid), 0)
$$;

-- The caller's level in an organization: 0 unless the membership is active,
-- the organization and school are active and the account is not suspended.
create function app.my_org_level(oid uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((
    select orr.level
    from public.memberships m
    join public.organizations o on o.id = m.organization_id
    join public.org_roles orr on orr.template = o.template and orr.role = m.role
    join public.schools s on s.id = o.school_id
    join public.profiles p on p.user_id = m.user_id and p.school_id = o.school_id
    where m.organization_id = oid and m.user_id = auth.uid()
      and m.status = 'active' and o.status = 'active' and s.status = 'active' and not p.suspended
  ), 0)
$$;

create function app.my_org_role(oid uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when app.my_org_level(oid) > 0 then
    (select role from public.memberships where organization_id = oid and user_id = auth.uid()) end
$$;

-- Same shape as app.in_school(): true when the caller is an active member at min_level or above.
create function app.in_org(oid uuid, min_level int default 1) returns boolean
language sql stable as $$
  select oid is not null and app.my_org_level(oid) >= greatest(min_level, 1)
$$;

-- School admins create and archive organizations and appoint advisers.
create function app.is_school_admin(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select sid is not null and (
    app.in_school(sid, 95)
    or exists (
      select 1 from public.school_admins sa
      join public.profiles p on p.user_id = sa.user_id and p.school_id = sa.school_id
      join public.schools s on s.id = sa.school_id
      where sa.school_id = sid and sa.user_id = auth.uid() and not p.suspended and s.status = 'active')
  )
$$;

-- Read-only oversight of an organization: its school's admins, the district, the platform.
create function app.org_oversight(oid uuid) returns boolean
language sql stable as $$
  select app.is_school_admin(app.org_school_id(oid))
      or app.district_can_read(app.org_school_id(oid))
      or app.is_platform_admin()
$$;

-- ── Row-level security ──────────────────────────────────────────────────────

alter table public.org_templates  enable row level security;
alter table public.org_roles      enable row level security;
alter table public.organizations  enable row level security;
alter table public.school_admins  enable row level security;
alter table public.memberships    enable row level security;

grant select on public.org_templates, public.org_roles to anon, authenticated;
grant select, insert, delete on public.organizations, public.memberships, public.school_admins to authenticated;
grant update (name, short_name, slug, description, status, join_policy, terminology, modules, settings)
  on public.organizations to authenticated;
grant update (role, title, status) on public.memberships to authenticated;

create policy org_templates_read on public.org_templates for select using (true);
create policy org_roles_read on public.org_roles for select using (true);

-- organizations: everyone with an account at the school sees the list (to find
-- clubs to join); district and platform read; school admins create and archive.
create policy organizations_read on public.organizations for select to authenticated using (
  school_id = app.my_school_id() or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy organizations_create on public.organizations for insert to authenticated with check (
  (app.is_school_admin(school_id) and template <> 'jrotc') or app.is_platform_admin()
);
-- Leaders at 80+ (club President, Adviser; JROTC Sergeant Major and up) edit their organization.
create policy organizations_update on public.organizations for update to authenticated
  using (app.in_org(id, 80) or app.is_school_admin(school_id) or app.is_platform_admin())
  with check (app.in_org(id, 80) or app.is_school_admin(school_id) or app.is_platform_admin());
create policy organizations_delete on public.organizations for delete to authenticated using (
  (app.is_school_admin(school_id) and template <> 'jrotc') or app.is_platform_admin()
);

create function app.organizations_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null or app.is_platform_admin() or app.is_school_admin(old.school_id) then
    return new;
  end if;
  if new.status is distinct from old.status or new.slug is distinct from old.slug then
    raise exception 'only a school admin can archive or rename the address of an organization';
  end if;
  return new;
end $$;
create trigger organizations_guard before update on public.organizations
  for each row execute function app.organizations_guard();

-- school_admins: SAI/AI (95+) and platform admins appoint them.
create policy school_admins_read on public.school_admins for select to authenticated using (
  user_id = auth.uid() or app.in_school(school_id) or app.is_school_admin(school_id)
  or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy school_admins_write on public.school_admins for insert to authenticated with check (
  app.in_school(school_id, 95) or app.is_platform_admin()
);
create policy school_admins_delete on public.school_admins for delete to authenticated using (
  app.in_school(school_id, 95) or app.is_platform_admin()
);

-- memberships: you see your own; active members see the active roster; leaders
-- (70+) see requests too; school admins, district and platform read all.
create policy memberships_read on public.memberships for select to authenticated using (
  user_id = auth.uid()
  or app.in_org(organization_id, 70)
  or (app.in_org(organization_id) and status = 'active')
  or app.org_oversight(organization_id)
);
-- Join requests (your own row) or leaders adding people; the guard checks the details.
create policy memberships_create on public.memberships for insert to authenticated with check (
  (user_id = auth.uid() and app.org_school_id(organization_id) = app.my_school_id())
  or app.in_org(organization_id, 70)
  or app.is_school_admin(app.org_school_id(organization_id))
  or app.is_platform_admin()
);
create policy memberships_update on public.memberships for update to authenticated
  using (user_id = auth.uid() or app.in_org(organization_id, 70)
         or app.is_school_admin(school_id) or app.is_platform_admin())
  with check (user_id = auth.uid() or app.in_org(organization_id, 70)
              or app.is_school_admin(school_id) or app.is_platform_admin());
create policy memberships_delete on public.memberships for delete to authenticated using (
  user_id = auth.uid() or app.in_org(organization_id, 70)
  or app.is_school_admin(school_id) or app.is_platform_admin()
);

-- Fills school_id and defaults, then applies the per-field rules (ported in
-- spirit from app.profiles_guard): nobody hands out a role at or above their
-- own level, and members can only ask to join, or leave.
create function app.memberships_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o     public.organizations;
  base  text;
  mine  int;
begin
  if tg_op = 'DELETE' then
    if auth.uid() is null or app.is_platform_admin() or app.is_school_admin(old.school_id) then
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

  select * into o from public.organizations where id = new.organization_id;
  if o.id is null then
    raise exception 'unknown organization';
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

  if auth.uid() is null or app.is_platform_admin() or app.is_school_admin(o.school_id) then
    -- server, platform or school admin: any role
    null;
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
      -- Asking to join (or rejoin)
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
      -- Your own membership: you may only leave.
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

create trigger memberships_guard before insert or update or delete on public.memberships
  for each row execute function app.memberships_guard();

-- ── Functions the app calls ─────────────────────────────────────────────────

-- The organizations the signed-in user belongs to (any status), with their
-- role, level and the template's words merged with the organization's own.
create function public.my_organizations()
returns table (
  id uuid, school_id uuid, template text, name text, short_name text, slug text,
  role text, role_label text, level int, membership_status text, title text,
  terminology jsonb, modules text[], settings jsonb)
language sql stable security definer set search_path = public as $$
  select o.id, o.school_id, o.template, o.name, o.short_name, o.slug,
         m.role, orr.label, app.my_org_level(o.id), m.status, m.title,
         t.terminology || o.terminology, coalesce(o.modules, t.modules), o.settings
  from public.memberships m
  join public.organizations o on o.id = m.organization_id
  join public.org_templates t on t.template = o.template
  left join public.org_roles orr on orr.template = o.template and orr.role = m.role
  where m.user_id = auth.uid() and o.status = 'active'
  order by t.sort, o.name
$$;
grant execute on function public.my_organizations() to authenticated;

-- Member list with names. Profiles are only readable by JROTC staff, so a club
-- needs this to show its own members. Leaders (70+) and school admins also see
-- emails and pending requests.
create function public.org_members(p_org uuid)
returns table (
  membership_id uuid, user_id uuid, full_name text, email text, role text, role_label text,
  level int, title text, status text, joined_at timestamptz)
language sql stable security definer set search_path = public as $$
  with me as (
    select app.my_org_level(p_org) >= 70 or app.org_oversight(p_org) as lead,
           app.in_org(p_org) as member
  )
  select m.id, m.user_id, p.full_name,
         case when me.lead then p.email end,
         m.role, orr.label, orr.level, m.title, m.status, m.joined_at
  from me, public.memberships m
  join public.organizations o on o.id = m.organization_id
  join public.profiles p on p.user_id = m.user_id
  left join public.org_roles orr on orr.template = o.template and orr.role = m.role
  where m.organization_id = p_org
    and (me.lead or (me.member and m.status = 'active'))
  order by orr.level desc nulls last, p.full_name
$$;
grant execute on function public.org_members(uuid) to authenticated;

-- Creates a club (or other organization) and, optionally, makes someone its
-- adviser. School admins only; the JROTC program is made by the system.
create function public.create_organization(
  p_name text, p_template text default 'club', p_slug text default null,
  p_adviser uuid default null, p_school uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  sid  uuid := coalesce(p_school, app.my_school_id());
  slug text := lower(regexp_replace(regexp_replace(coalesce(nullif(trim(p_slug), ''), p_name), '[^a-zA-Z0-9]+', '-', 'g'), '(^-+|-+$)', '', 'g'));
  oid  uuid;
  top  text;
begin
  if not (app.is_school_admin(sid) or app.is_platform_admin()) then
    raise exception 'only a school admin can create an organization' using errcode = '42501';
  end if;
  if p_template = 'jrotc' and not app.is_platform_admin() then
    raise exception 'the JROTC program is set up with the school' using errcode = '42501';
  end if;
  insert into public.organizations (school_id, template, name, slug, created_by)
  values (sid, p_template, trim(p_name), left(slug, 63), auth.uid())
  returning id into oid;

  if p_adviser is not null then
    select role into top from public.org_roles where template = p_template order by level desc, sort limit 1;
    insert into public.memberships (organization_id, user_id, role, status)
    values (oid, p_adviser, top, 'active');
  end if;
  return oid;
end $$;
revoke execute on function public.create_organization(text, text, text, uuid, uuid) from public, anon;
grant execute on function public.create_organization(text, text, text, uuid, uuid) to authenticated;

-- ── Realtime ────────────────────────────────────────────────────────────────

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.organizations, public.memberships;
  end if;
end $$;
