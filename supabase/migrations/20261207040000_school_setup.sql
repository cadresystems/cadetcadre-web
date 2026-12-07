-- School setup wizard and Discord-style role permissions.
--
-- 1. schools.setup_completed_at: a new school's leaders go through the setup
--    wizard (/admin/setup) before the rest of the portal opens. Schools that
--    exist today count as set up.
-- 2. schools.about: description, address, contact email, phone, website.
-- 3. organization_roles: every organization (the JROTC program and each club)
--    gets its own copy of its template's roles. A role has a name, a level,
--    a list of permissions and an on/off switch. Built-in roles can be turned
--    off and back on, never deleted; custom roles can be deleted.
-- 4. app.has_perm(org, permission) and public.my_permissions(org): what the
--    caller's role in an organization may do. "administrator" means all.
--
-- Built-in JROTC role levels never change here, so app.my_level() and every
-- existing JROTC policy keep working. See docs/SCHOOL_SETUP.md.

-- ── Schools ─────────────────────────────────────────────────────────────────

alter table public.schools
  add column setup_completed_at timestamptz,
  add column about jsonb not null default '{}'::jsonb;

update public.schools set setup_completed_at = now();

-- ── Permission catalog ──────────────────────────────────────────────────────
-- Keep in sync with PERMISSIONS in src/lib/permissions.js.

create function app.permission_keys() returns text[]
language sql immutable as $$
  select array[
    'administrator', 'manage_settings', 'manage_roles', 'manage_clubs',
    'approve_members', 'assign_roles', 'remove_members',
    'view_roster', 'edit_members', 'view_private_info',
    'post_announcements', 'send_messages', 'publish_newsletters',
    'manage_events', 'take_attendance', 'view_attendance',
    'manage_service_hours', 'manage_awards', 'run_boards', 'manage_teams', 'write_logs',
    'manage_supply', 'manage_fundraisers',
    'edit_website', 'manage_photos', 'manage_documents',
    'view_stats', 'view_activity_log']
$$;

-- Starting permissions of each built-in role. Schools change them in setup.
create function app.default_role_permissions(p_template text, p_role text) returns text[]
language sql immutable as $$
  select case p_template
  when 'jrotc' then case p_role
    when 'district_army_instructor' then array['administrator']
    when 'senior_army_instructor'   then array['administrator']
    when 'army_instructor'          then array['administrator']
    when 'battalion_commander'      then array['administrator']
    when 'battalion_xo' then array['approve_members', 'assign_roles', 'view_roster', 'edit_members',
      'post_announcements', 'send_messages', 'manage_events', 'take_attendance', 'view_attendance',
      'manage_service_hours', 'manage_awards', 'run_boards', 'manage_teams', 'write_logs',
      'manage_supply', 'manage_fundraisers', 'manage_documents', 'view_stats', 'view_activity_log']
    when 'battalion_csm' then array['approve_members', 'assign_roles', 'view_roster', 'edit_members',
      'post_announcements', 'send_messages', 'manage_events', 'take_attendance', 'view_attendance',
      'manage_service_hours', 'manage_awards', 'run_boards', 'manage_teams', 'write_logs',
      'manage_supply', 'manage_fundraisers', 'manage_documents', 'view_stats', 'view_activity_log']
    when 'sergeant_major' then array['approve_members', 'view_roster', 'edit_members',
      'post_announcements', 'manage_events', 'take_attendance', 'view_attendance',
      'manage_awards', 'run_boards', 'manage_teams', 'write_logs', 'view_stats']
    when 's1_adjutant' then array['approve_members', 'assign_roles', 'view_roster', 'edit_members',
      'view_private_info', 'post_announcements', 'view_attendance', 'manage_service_hours',
      'manage_awards', 'run_boards', 'view_stats']
    when 's2_intelligence' then array['view_roster', 'view_attendance', 'view_stats', 'view_activity_log']
    when 's3_operations' then array['view_roster', 'post_announcements', 'manage_events',
      'take_attendance', 'view_attendance', 'manage_teams', 'write_logs']
    when 's4_logistics' then array['view_roster', 'manage_supply', 'manage_fundraisers']
    when 's5_public_affairs' then array['post_announcements', 'publish_newsletters',
      'edit_website', 'manage_photos', 'manage_documents']
    when 's6_technology' then array['edit_website', 'manage_photos', 'manage_documents', 'view_activity_log']
    when 's7_special_projects' then array['view_roster', 'manage_events', 'write_logs']
    when 'company_commander' then array['view_roster', 'post_announcements', 'take_attendance',
      'view_attendance', 'write_logs']
    when 'company_xo' then array['view_roster', 'take_attendance', 'view_attendance']
    when 'company_1sg' then array['view_roster', 'post_announcements', 'take_attendance', 'view_attendance']
    when 'company_master_sergeant' then array['view_roster', 'take_attendance', 'view_attendance']
    when 'company_s1_assistant' then array['view_roster', 'view_attendance']
    when 'company_s3_assistant' then array['view_roster', 'take_attendance']
    when 'company_s4_assistant' then array['manage_supply']
    when 'company_s5_assistant' then array['manage_photos']
    when 'platoon_leader' then array['view_roster', 'take_attendance']
    when 'platoon_sergeant' then array['view_roster', 'take_attendance']
    when 'squad_leader' then array['take_attendance']
    else array[]::text[] end
  else case p_role
    when 'adviser'    then array['administrator']
    when 'co_adviser' then array['administrator']
    when 'president' then array['approve_members', 'assign_roles', 'remove_members', 'view_roster',
      'edit_members', 'post_announcements', 'send_messages', 'manage_events', 'take_attendance',
      'view_attendance', 'manage_service_hours', 'manage_documents', 'manage_photos', 'view_stats', 'write_logs']
    when 'vice_president' then array['approve_members', 'view_roster', 'edit_members',
      'post_announcements', 'send_messages', 'manage_events', 'take_attendance', 'view_attendance',
      'manage_service_hours', 'manage_documents', 'manage_photos', 'view_stats', 'write_logs']
    when 'secretary' then array['view_roster', 'post_announcements', 'send_messages', 'take_attendance',
      'view_attendance', 'write_logs', 'manage_documents']
    when 'treasurer' then array['view_roster', 'manage_fundraisers', 'view_stats']
    when 'officer' then array['view_roster', 'post_announcements', 'manage_events', 'take_attendance']
    when 'committee_chair' then array['view_roster', 'manage_events']
    else array[]::text[] end
  end
$$;

-- ── Roles of each organization ──────────────────────────────────────────────

create table public.organization_roles (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  school_id       uuid not null references public.schools (id) on delete cascade,
  role            text not null check (role ~ '^[a-z0-9_]{1,60}$'),
  label           text not null check (length(trim(label)) between 1 and 60),
  level           int  not null check (level between 1 and 105),
  permissions     text[] not null default '{}',
  enabled         boolean not null default true,
  builtin         boolean not null default false,
  sort            int not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (organization_id, role),
  check (permissions <@ app.permission_keys())
);
create index on public.organization_roles (school_id);

-- Built-in roles at 95+ (instructors, advisers) and the role every new member
-- gets (Cadet, Member) can't be turned off; 95+ always keep Administrator.
create function app.role_locked(p_org uuid, p_role text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select r.builtin and (r.level >= 95 or r.role = t.base_role)
    from public.organization_roles r
    join public.organizations o on o.id = r.organization_id
    join public.org_templates t on t.template = o.template
    where r.organization_id = p_org and r.role = p_role), false)
$$;

create function app.seed_organization_roles(p_org uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.organization_roles (organization_id, school_id, role, label, level, permissions, builtin, sort)
  select o.id, o.school_id, r.role, r.label, r.level, app.default_role_permissions(o.template, r.role), true, r.sort
  from public.organizations o
  join public.org_roles r on r.template = o.template
  where o.id = p_org
  on conflict do nothing
$$;

create function app.organizations_seed_roles() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform app.seed_organization_roles(new.id);
  return new;
end $$;

create trigger organizations_seed_roles after insert on public.organizations
  for each row execute function app.organizations_seed_roles();

select app.seed_organization_roles(id) from public.organizations;

-- ── Levels and permissions read from the organization's own roles ──────────

create or replace function app.org_role_level(oid uuid, r text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select level from public.organization_roles where organization_id = oid and role = r), 0)
$$;

create or replace function app.my_org_level(oid uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((
    select orr.level
    from public.memberships m
    join public.organizations o on o.id = m.organization_id
    join public.organization_roles orr on orr.organization_id = m.organization_id and orr.role = m.role
    join public.schools s on s.id = o.school_id
    join public.profiles p on p.user_id = m.user_id and p.school_id = o.school_id
    where m.organization_id = oid and m.user_id = auth.uid()
      and m.status = 'active' and o.status = 'active' and s.status = 'active' and not p.suspended
  ), 0)
$$;

-- The caller's permissions in an organization ('administrator' = all of them).
create function public.my_permissions(p_org uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select case
    when app.is_platform_admin() then array['administrator']
    when app.my_org_level(p_org) = 0 then array[]::text[]
    else coalesce((
      select r.permissions from public.memberships m
      join public.organization_roles r on r.organization_id = m.organization_id and r.role = m.role
      where m.organization_id = p_org and m.user_id = auth.uid() and r.enabled), array[]::text[])
  end
$$;
revoke execute on function public.my_permissions(uuid) from public, anon;
grant execute on function public.my_permissions(uuid) to authenticated;

create function app.has_perm(oid uuid, perm text) returns boolean
language sql stable as $$
  select oid is not null and (
    'administrator' = any(public.my_permissions(oid)) or perm = any(public.my_permissions(oid)))
$$;

-- People who can change an organization's roles without limits: platform
-- admins, the school's instructors (95+) for JROTC, school admins for clubs.
create function app.org_full_admin(oid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.is_platform_admin() or coalesce((
    select case when o.template = 'jrotc' then app.in_school(o.school_id, 95)
                else app.can_admin_org(o.id) end
    from public.organizations o where o.id = oid), false)
$$;

-- ── Row-level security ──────────────────────────────────────────────────────
-- Everyone at the school reads a club's roles (to see who's who); the JROTC
-- program's roles are read by its own members only, like every JROTC record
-- (school admins see nothing of JROTC). Changes go through the functions below.

create function app.can_read_org_roles(oid uuid, sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.is_platform_admin() or app.org_oversight(oid) or coalesce((
    select case when o.template = 'jrotc' then app.in_org(oid)
                else sid = app.my_school_id() end
    from public.organizations o where o.id = oid), false)
$$;

alter table public.organization_roles enable row level security;
grant select on public.organization_roles to authenticated;
create policy organization_roles_read on public.organization_roles for select to authenticated using (
  app.can_read_org_roles(organization_id, school_id)
);

-- Two-step rule on every public table (20261206030000_require_two_step.sql).
create policy require_two_step_select on public.organization_roles as restrictive for select to authenticated using (app.two_step_ok());
create policy require_two_step_insert on public.organization_roles as restrictive for insert to authenticated with check (app.two_step_ok());
create policy require_two_step_update on public.organization_roles as restrictive for update to authenticated using (app.two_step_ok()) with check (app.two_step_ok());
create policy require_two_step_delete on public.organization_roles as restrictive for delete to authenticated using (app.two_step_ok());

-- ── Changing roles ──────────────────────────────────────────────────────────

-- Checks that the caller may change role p_role (null for a new role at
-- p_level) in p_org and grant p_permissions. Others with "Manage roles" only
-- touch roles below their own level and only grant what they have themselves.
create function app.check_role_edit(p_org uuid, p_level int, p_permissions text[]) returns void
language plpgsql stable security definer set search_path = public as $$
declare
  mine int;
  have text[];
begin
  if app.org_full_admin(p_org) then
    return;
  end if;
  if not app.has_perm(p_org, 'manage_roles') then
    raise exception 'you don''t have permission to manage roles here' using errcode = '42501';
  end if;
  mine := app.my_org_level(p_org);
  if p_level >= mine then
    raise exception 'you can only change roles below your own' using errcode = '42501';
  end if;
  have := public.my_permissions(p_org);
  if not 'administrator' = any(have) and not coalesce(p_permissions, '{}') <@ have then
    raise exception 'you can only give permissions you have yourself' using errcode = '42501';
  end if;
end $$;

create function app.clean_permissions(p text[]) returns text[]
language plpgsql immutable as $$
declare
  bad text[];
begin
  select array_agg(x) into bad from unnest(coalesce(p, '{}')) x where not x = any(app.permission_keys());
  if bad is not null then
    raise exception 'unknown permission %', bad[1];
  end if;
  return coalesce((select array_agg(distinct x order by x) from unnest(p) x), '{}');
end $$;

-- Renames a role, sets its permissions and turns it on or off. p_level only
-- applies to custom roles (built-in levels match the rest of the system).
create function public.save_org_role(
  p_org uuid, p_role text, p_label text, p_permissions text[], p_enabled boolean, p_level int default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  r     public.organization_roles;
  perms text[] := app.clean_permissions(p_permissions);
  lvl   int;
begin
  select * into r from public.organization_roles where organization_id = p_org and role = p_role for update;
  if r.role is null then
    raise exception 'unknown role';
  end if;
  lvl := case when r.builtin or p_level is null then r.level else p_level end;
  if lvl not between 1 and 99 and not r.builtin then
    raise exception 'a custom role''s level must be between 1 and 99';
  end if;
  perform app.check_role_edit(p_org, greatest(r.level, lvl), perms);

  if app.role_locked(p_org, p_role) then
    if not p_enabled then
      raise exception '% can''t be turned off', r.label;
    end if;
    if r.level >= 95 and not 'administrator' = any(perms) then
      raise exception '% always keeps Administrator', r.label;
    end if;
  end if;
  if r.enabled and not p_enabled and exists (
    select 1 from public.memberships where organization_id = p_org and role = p_role and status in ('active', 'pending')) then
    raise exception 'people still hold the % role; give them another role first', r.label;
  end if;

  update public.organization_roles
     set label = trim(p_label), permissions = perms, enabled = p_enabled, level = lvl, updated_at = now()
   where organization_id = p_org and role = p_role;
end $$;
revoke execute on function public.save_org_role(uuid, text, text, text[], boolean, int) from public, anon;
grant execute on function public.save_org_role(uuid, text, text, text[], boolean, int) to authenticated;

-- Adds a custom role. Returns its key.
create function public.add_org_role(p_org uuid, p_label text, p_level int, p_permissions text[] default '{}')
returns text language plpgsql security definer set search_path = public as $$
declare
  perms text[] := app.clean_permissions(p_permissions);
  key   text := 'custom_' || substr(md5(gen_random_uuid()::text), 1, 10);
  sid   uuid;
begin
  if p_level is null or p_level not between 1 and 99 then
    raise exception 'a custom role''s level must be between 1 and 99';
  end if;
  if length(trim(coalesce(p_label, ''))) = 0 then
    raise exception 'give the role a name';
  end if;
  perform app.check_role_edit(p_org, p_level, perms);
  select school_id into sid from public.organizations where id = p_org;
  if (select count(*) from public.organization_roles where organization_id = p_org and not builtin) >= 50 then
    raise exception 'an organization can have up to 50 custom roles';
  end if;
  insert into public.organization_roles (organization_id, school_id, role, label, level, permissions, builtin, sort)
  values (p_org, sid, key, trim(p_label), p_level, perms, false,
          coalesce((select max(sort) from public.organization_roles where organization_id = p_org), 0) + 1);
  return key;
end $$;
revoke execute on function public.add_org_role(uuid, text, int, text[]) from public, anon;
grant execute on function public.add_org_role(uuid, text, int, text[]) to authenticated;

-- Deletes a custom role nobody holds. Built-in roles are only turned off.
create function public.delete_org_role(p_org uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare
  r public.organization_roles;
begin
  select * into r from public.organization_roles where organization_id = p_org and role = p_role;
  if r.role is null then
    raise exception 'unknown role';
  end if;
  if r.builtin then
    raise exception 'built-in roles can be turned off but not deleted';
  end if;
  perform app.check_role_edit(p_org, r.level, '{}');
  if exists (select 1 from public.memberships where organization_id = p_org and role = p_role and status <> 'left') then
    raise exception 'people still hold the % role; give them another role first', r.label;
  end if;
  delete from public.memberships where organization_id = p_org and role = p_role;
  delete from public.organization_roles where organization_id = p_org and role = p_role;
end $$;
revoke execute on function public.delete_org_role(uuid, text) from public, anon;
grant execute on function public.delete_org_role(uuid, text) to authenticated;

-- A JROTC role the school turned off can't be given on the Users page.
create function app.profiles_role_enabled() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or app.is_platform_admin() then
    return new;
  end if;
  if (tg_op = 'INSERT' or new.role is distinct from old.role) and exists (
    select 1 from public.organization_roles r
    where r.organization_id = app.jrotc_org_id(new.school_id) and r.role = new.role and not r.enabled) then
    raise exception 'the role % is turned off for this unit', new.role;
  end if;
  return new;
end $$;

create trigger profiles_role_enabled before insert or update of role on public.profiles
  for each row execute function app.profiles_role_enabled();

-- ── Labels from the organization's roles ────────────────────────────────────

create or replace function public.my_organizations()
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
  left join public.organization_roles orr on orr.organization_id = o.id and orr.role = m.role
  where m.user_id = auth.uid() and o.status = 'active'
  order by t.sort, o.name
$$;

create or replace function public.org_members(p_org uuid)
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
  left join public.organization_roles orr on orr.organization_id = o.id and orr.role = m.role
  where m.organization_id = p_org
    and (me.lead or (me.member and m.status = 'active'))
  order by orr.level desc nulls last, p.full_name
$$;

-- ── School setup ────────────────────────────────────────────────────────────

-- Who runs the setup wizard: the school's instructors (95+), its school
-- admins, and platform admins.
create function app.can_setup_school(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select sid is not null and (app.in_school(sid, 95) or app.is_school_admin(sid) or app.is_platform_admin())
$$;

create function public.school_setup_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'school_id', s.id,
    'complete', s.setup_completed_at is not null,
    'completed_at', s.setup_completed_at,
    'can_setup', app.can_setup_school(s.id),
    'jrotc_lead', app.in_school(s.id, 95),
    'school_admin', app.is_school_admin(s.id),
    'jrotc_org', app.jrotc_org_id(s.id))
  from public.schools s where s.id = app.my_school_id()
$$;
revoke execute on function public.school_setup_status() from public, anon;
grant execute on function public.school_setup_status() to authenticated;

-- Step 1 of the wizard: the school's name, look and contact details.
create function public.save_school_profile(
  p_name text, p_short_name text, p_about jsonb, p_branding jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  sid uuid := app.my_school_id();
  a   jsonb := coalesce(p_about, '{}'::jsonb);
  b   jsonb := coalesce(p_branding, '{}'::jsonb);
begin
  if not app.can_setup_school(sid) then
    raise exception 'only the school''s instructors or school admins can do this' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 120 then
    raise exception 'the school name must be 2 to 120 characters';
  end if;
  if length(coalesce(p_short_name, '')) > 40 then
    raise exception 'the short name can be up to 40 characters';
  end if;
  if b ? 'accent' and not (b ->> 'accent') ~ '^#[0-9a-fA-F]{6}$' then
    raise exception 'the accent color must look like #1B6CA8';
  end if;
  if b ? 'logo' and length(b ->> 'logo') > 500 then
    raise exception 'logo link too long';
  end if;
  if length(a::text) > 5000 then
    raise exception 'school details are too long';
  end if;
  if a ? 'contact_email' and (a ->> 'contact_email') <> ''
     and not (a ->> 'contact_email') ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'that contact email doesn''t look right';
  end if;
  update public.schools
     set name = trim(p_name), short_name = nullif(trim(coalesce(p_short_name, '')), ''),
         about = a, branding = branding || b
   where id = sid;
end $$;
revoke execute on function public.save_school_profile(text, text, jsonb, jsonb) from public, anon;
grant execute on function public.save_school_profile(text, text, jsonb, jsonb) to authenticated;

-- Last step: opens the portal for everyone at the school.
create function public.complete_school_setup() returns void
language plpgsql security definer set search_path = public as $$
declare
  sid uuid := app.my_school_id();
begin
  if not app.can_setup_school(sid) then
    raise exception 'only the school''s instructors or school admins can do this' using errcode = '42501';
  end if;
  update public.schools set setup_completed_at = coalesce(setup_completed_at, now()) where id = sid;
end $$;
revoke execute on function public.complete_school_setup() from public, anon;
grant execute on function public.complete_school_setup() to authenticated;

-- ── Memberships: roles come from the organization's own list ────────────────
-- Same guard as 20261204183813_jrotc_chain_of_command.sql, except the role
-- check reads organization_roles and refuses roles that are turned off.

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
  if not exists (select 1 from public.organization_roles where organization_id = o.id and role = new.role) then
    raise exception 'unknown role % for this organization', new.role;
  end if;
  -- A role the organization turned off can't be given out (JROTC roles are
  -- checked on profiles, see app.profiles_role_enabled).
  if not sync and auth.uid() is not null and (tg_op = 'INSERT' or new.role is distinct from old.role)
     and not exists (select 1 from public.organization_roles
                     where organization_id = o.id and role = new.role and enabled) then
    raise exception 'the role % is turned off for this organization', new.role;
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


-- ── Realtime ────────────────────────────────────────────────────────────────

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.organization_roles;
  end if;
end $$;
