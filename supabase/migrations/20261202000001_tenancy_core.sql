-- CadetCadre core tenancy schema: districts, schools, accounts, settings, roster.
--
-- Every row of school data carries school_id. Row-level security (RLS) on each
-- table limits reads and writes to the signed-in user's own school, using the
-- same role levels as src/constants.js ROLE_HIERARCHY. District members get
-- read-only access to the schools in their district. Platform admins (Cadre
-- Systems) can see everything.
--
-- Ported from firestore.rules (PBHS). Where Firestore used diff().affectedKeys()
-- to lock individual fields, this uses BEFORE UPDATE triggers.

create extension if not exists pgcrypto;

create schema if not exists app;
grant usage on schema app to anon, authenticated;

-- ── Reference data ──────────────────────────────────────────────────────────

-- Mirrors ROLE_HIERARCHY in src/constants.js. Keep in sync.
create table public.roles (
  role  text primary key,
  level int  not null
);

insert into public.roles (role, level) values
  ('district_army_instructor', 105),
  ('senior_army_instructor', 100), ('army_instructor', 95),
  ('battalion_commander', 90), ('battalion_xo', 85), ('battalion_csm', 85), ('sergeant_major', 80),
  ('s1_adjutant', 70), ('s2_intelligence', 70), ('s3_operations', 70), ('s4_logistics', 70),
  ('s5_public_affairs', 70), ('s6_technology', 70), ('s7_special_projects', 70),
  ('company_commander', 55), ('company_xo', 50), ('company_1sg', 45), ('company_master_sergeant', 45),
  ('company_s1_assistant', 35), ('company_s2_assistant', 35), ('company_s3_assistant', 35),
  ('company_s4_assistant', 35), ('company_s5_assistant', 35), ('company_s6_assistant', 35),
  ('company_s7_assistant', 35),
  ('platoon_leader', 25), ('platoon_sergeant', 20),
  ('squad_leader', 15), ('squad_leader_assistant', 12),
  ('squad_member', 5), ('cadet', 1);

-- Mirrors BATTALION_POSITIONS in src/constants.js. Keep in sync.
create table public.battalion_positions (
  position text primary key
);

insert into public.battalion_positions (position) values
  ('Battalion Staff (S-1)'), ('Battalion Staff (S-2)'), ('Battalion Staff (S-3)'),
  ('Battalion Staff (S-4)'), ('Battalion Staff (S-5)'), ('Battalion Staff (S-6)'),
  ('Battalion Staff (S-7)'), ('Sergeant Major'), ('Battalion XO'),
  ('Battalion Deputy Commander'), ('Battalion CSM'), ('Battalion Commander');

-- ── Tenants ─────────────────────────────────────────────────────────────────

create table public.districts (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  state      text,
  created_at timestamptz not null default now()
);

create table public.schools (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  name        text not null,
  short_name  text,
  branch      text not null default 'army'
              check (branch in ('army', 'air_force', 'navy', 'marine_corps')),
  district_id uuid references public.districts (id) on delete set null,
  status      text not null default 'pending'
              check (status in ('pending', 'active', 'suspended')),
  branding    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index on public.schools (district_id);

-- Cadre Systems staff who run the platform.
create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- District-level accounts. Read-only across the district's schools in v1.
create table public.district_members (
  user_id     uuid not null references auth.users (id) on delete cascade,
  district_id uuid not null references public.districts (id) on delete cascade,
  role        text not null default 'district_viewer'
              check (role in ('district_admin', 'district_viewer')),
  primary key (user_id, district_id)
);

-- One profile per account; one school per account in v1. Replaces /users.
create table public.profiles (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  school_id          uuid not null references public.schools (id) on delete cascade,
  full_name          text not null default '',
  email              text,
  phone              text,
  role               text not null default 'cadet' references public.roles (role),
  approved           boolean not null default false,
  suspended          boolean not null default false,
  company            text,
  secondary_company  text,
  platoon            text,
  squad              text,
  rank               text,
  position           text,
  let_level          text,
  linked_user_id     uuid,
  portrait           text,
  portrait_assigned_by_staff boolean not null default false,
  portrait_pending   text,
  portrait_pending_at timestamptz,
  bio                text,
  extra              jsonb not null default '{}'::jsonb,  -- low-traffic fields (tosAccepted, officerTeams, …)
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index on public.profiles (school_id);

-- Replaces the /settings collection: one row per school per key.
create table public.school_settings (
  school_id  uuid not null references public.schools (id) on delete cascade,
  key        text not null,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (school_id, key)
);

-- Replaces /roster: every cadet, with or without a portal account.
create table public.roster (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null references public.schools (id) on delete cascade,
  full_name         text not null,
  company           text,
  secondary_company text,
  platoon           text,
  squad             text,
  rank              text,
  position          text,
  let_level         text,
  gender            text,
  notes             text,
  linked_user_id    uuid references auth.users (id) on delete set null,
  sync_master       boolean not null default false,
  created_by        uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index on public.roster (school_id);
create index on public.roster (school_id, company);

-- ── Helper functions (used inside policies) ─────────────────────────────────
-- SECURITY DEFINER so policies can read profiles without recursing into the
-- profiles policy. All are STABLE and only ever look at the caller's own row.

create function app.role_level(r text) returns int
language sql stable as $$
  select coalesce((select level from public.roles where role = r), 0)
$$;

create function app.me() returns public.profiles
language sql stable security definer set search_path = public as $$
  select * from public.profiles where user_id = auth.uid()
$$;

create function app.my_school_id() returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from public.profiles where user_id = auth.uid()
$$;

-- Unapproved or suspended accounts get level 0, matching myLevel() in firestore.rules.
create function app.my_level() returns int
language sql stable security definer set search_path = public as $$
  select case when p.approved and not p.suspended then app.role_level(p.role) else 0 end
  from public.profiles p where p.user_id = auth.uid()
$$;

create function app.my_role() returns text
language sql stable security definer set search_path = public as $$
  select case when p.approved and not p.suspended then p.role end
  from public.profiles p where p.user_id = auth.uid()
$$;

create function app.my_company() returns text
language sql stable security definer set search_path = public as $$
  select company from public.profiles where user_id = auth.uid()
$$;

create function app.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;

-- True when the caller is a member of the school (any level >= min_level).
create function app.in_school(sid uuid, min_level int default 1) returns boolean
language sql stable security definer set search_path = public as $$
  select sid is not null and sid = app.my_school_id() and coalesce(app.my_level(), 0) >= min_level
$$;

-- True when the caller is a district member for the district that owns the school.
create function app.district_can_read(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.schools s
    join public.district_members dm on dm.district_id = s.district_id
    where s.id = sid and dm.user_id = auth.uid()
  )
$$;

-- User managers: admins (80+) plus S1 adjutant and S6 technology (AdminUsers.jsx).
create function app.is_user_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app.my_level(), 0) >= 80
      or coalesce(app.my_role(), '') in ('s1_adjutant', 's6_technology')
$$;

-- Accounts that may edit authority fields on their own roster entry.
create function app.is_self_edit_exempt() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app.my_role(), '') in (
    'district_army_instructor', 'battalion_commander', 'battalion_xo', 'battalion_csm',
    'senior_army_instructor', 'army_instructor', 's1_adjutant')
$$;

create function app.is_battalion_position(pos text) returns boolean
language sql stable as $$
  select exists (select 1 from public.battalion_positions where position = pos)
$$;

-- ── Row-level security ──────────────────────────────────────────────────────

alter table public.roles               enable row level security;
alter table public.battalion_positions enable row level security;
alter table public.districts           enable row level security;
alter table public.schools             enable row level security;
alter table public.platform_admins     enable row level security;
alter table public.district_members    enable row level security;
alter table public.profiles            enable row level security;
alter table public.school_settings     enable row level security;
alter table public.roster              enable row level security;

-- Explicit grants: nothing is reachable unless granted here AND allowed by a policy.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.roles, public.battalion_positions to anon, authenticated;
grant select on public.schools, public.school_settings to anon;
grant select on public.districts, public.district_members, public.platform_admins to authenticated;
grant select, insert, delete on public.profiles, public.school_settings, public.roster to authenticated;
grant select on public.schools to authenticated;
-- UPDATE is granted per column so tenant identity (school_id, slug, status,
-- district_id, ids) can never be changed from the client.
grant update (name, short_name, branding) on public.schools to authenticated;
grant update (full_name, email, phone, role, approved, suspended, company, secondary_company,
              platoon, squad, rank, position, let_level, linked_user_id, portrait,
              portrait_assigned_by_staff, portrait_pending, portrait_pending_at, bio, extra, updated_at)
  on public.profiles to authenticated;
grant update (value, updated_at) on public.school_settings to authenticated;
grant update (full_name, company, secondary_company, platoon, squad, rank, position, let_level,
              gender, notes, linked_user_id, sync_master, updated_at)
  on public.roster to authenticated;

create policy roles_read on public.roles for select using (true);
create policy positions_read on public.battalion_positions for select using (true);

-- districts
create policy districts_read on public.districts for select to authenticated using (
  app.is_platform_admin()
  or exists (select 1 from public.district_members dm
             where dm.district_id = districts.id and dm.user_id = auth.uid())
);

create policy district_members_read on public.district_members for select to authenticated using (
  user_id = auth.uid() or app.is_platform_admin()
);

create policy platform_admins_read on public.platform_admins for select to authenticated using (
  user_id = auth.uid()
);

-- schools: active schools are public (name, slug, branding for their public site).
create policy schools_public_read on public.schools for select using (status = 'active');
create policy schools_member_read on public.schools for select to authenticated using (
  id = app.my_school_id() or app.district_can_read(id) or app.is_platform_admin()
);
-- SAI / AI (95+) edit their own school's name and branding.
create policy schools_update on public.schools for update to authenticated
  using (app.in_school(id, 95)) with check (app.in_school(id, 95));

-- school_settings: mirrors /settings — public except internal program details.
create policy settings_public_read on public.school_settings for select using (
  key not in ('honorCompany', 'fundraiserGoal', 'signupCode', 'roleOverrides')
  and exists (select 1 from public.schools s where s.id = school_id and s.status = 'active')
);
create policy settings_member_read on public.school_settings for select to authenticated using (
  app.in_school(school_id) or app.is_platform_admin()
);
create policy settings_write on public.school_settings for all to authenticated
  using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));

-- profiles (was /users)
create policy profiles_read on public.profiles for select to authenticated using (
  user_id = auth.uid()
  or app.in_school(school_id, 20)
  or app.district_can_read(school_id)
  or app.is_platform_admin()
);
-- Self-registration: only as an unapproved cadet, only into an active school.
create policy profiles_self_create on public.profiles for insert to authenticated with check (
  user_id = auth.uid()
  and role = 'cadet' and approved = false and suspended = false
  and exists (select 1 from public.schools s where s.id = school_id and s.status = 'active')
  and not exists (select 1 from public.profiles p where p.user_id = auth.uid())
);
-- User managers create accounts in their own school below their own level.
create policy profiles_manager_create on public.profiles for insert to authenticated with check (
  app.is_user_manager() and app.in_school(school_id)
  and app.role_level(role) < app.my_level()
);
create policy profiles_update on public.profiles for update to authenticated
  using (user_id = auth.uid() or (app.in_school(school_id) and (app.is_user_manager() or app.my_level() >= 70)))
  with check (app.my_school_id() = school_id);
create policy profiles_delete on public.profiles for delete to authenticated using (
  app.is_user_manager() and app.in_school(school_id)
);

-- Field-level rules for profile updates (ported from the /users update rule).
create function app.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  changed text[] := array(
    select n.key from jsonb_each(to_jsonb(new)) n
    join jsonb_each(to_jsonb(old)) o using (key)
    where n.value is distinct from o.value and n.key <> 'updated_at');
  portrait_cols constant text[] := array['portrait', 'portrait_assigned_by_staff', 'portrait_pending', 'portrait_pending_at'];
  locked_self   constant text[] := array['role', 'company', 'platoon', 'squad', 'rank', 'position',
                                         'let_level', 'email', 'suspended', 'approved'];
begin
  if auth.uid() is null or app.is_platform_admin() then
    new.updated_at := now();
    return new;  -- server-side (service role) or platform admin
  end if;

  if app.is_user_manager() and app.in_school(old.school_id) then
    if 'role' = any(changed) and app.role_level(new.role) >= app.my_level() then
      raise exception 'cannot set a role at or above your own level';
    end if;
    if new.approved and not old.approved and old.linked_user_id = auth.uid() then
      raise exception 'cannot approve an account linked to yourself';
    end if;
  elsif old.user_id = auth.uid() then
    if changed && locked_self then
      raise exception 'cannot change % on your own profile', array(select unnest(changed) intersect select unnest(locked_self));
    end if;
  elsif app.in_school(old.school_id, 70) then
    if not changed <@ portrait_cols then
      raise exception 'staff may only change portrait fields';
    end if;
  else
    raise exception 'not allowed';
  end if;

  new.updated_at := now();
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function app.profiles_guard();

-- roster
create policy roster_read on public.roster for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy roster_create on public.roster for insert to authenticated with check (
  app.in_school(school_id) and (
    app.my_level() >= 70
    or (app.my_level() between 45 and 69
        and company = app.my_company() and not app.is_battalion_position(position))
    or (app.my_role() in ('company_s1_assistant', 'company_s3_assistant')
        and company = app.my_company() and not app.is_battalion_position(position))
  )
);
create policy roster_update on public.roster for update to authenticated
  using (
    app.in_school(school_id) and (
      app.my_level() >= 70
      or (app.my_level() between 45 and 69 and company = app.my_company())
      or (app.my_role() in ('company_s1_assistant', 'company_s3_assistant') and company = app.my_company())
    )
  )
  with check (app.in_school(school_id));
create policy roster_delete on public.roster for delete to authenticated using (
  app.in_school(school_id, 70)
);

-- Field-level rules for roster updates (ported from the /roster update rule).
create function app.roster_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  lvl int := coalesce(app.my_level(), 0);
  r   text := app.my_role();
begin
  if auth.uid() is null or app.is_platform_admin() then
    new.updated_at := now();
    return new;
  end if;

  if lvl < 70 then
    if lvl between 45 and 69 then
      if new.company is distinct from old.company
         or new.linked_user_id is distinct from old.linked_user_id
         or new.secondary_company is distinct from old.secondary_company then
        raise exception 'company command cannot change company or account link';
      end if;
    elsif r in ('company_s1_assistant', 'company_s3_assistant') then
      if new.company is distinct from old.company
         or new.full_name is distinct from old.full_name
         or new.position is distinct from old.position
         or new.rank is distinct from old.rank
         or new.linked_user_id is distinct from old.linked_user_id
         or (r = 'company_s3_assistant' and new.let_level is distinct from old.let_level) then
        raise exception 'assistants cannot change name, company, position, rank or account link';
      end if;
    end if;
  end if;

  -- Self-edit gate: non-exempt accounts cannot change authority fields on their own entry.
  if old.linked_user_id = auth.uid() and not app.is_self_edit_exempt() and (
       new.position is distinct from old.position or new.rank is distinct from old.rank
       or new.let_level is distinct from old.let_level or new.company is distinct from old.company
       or new.linked_user_id is distinct from old.linked_user_id) then
    raise exception 'cannot change position, rank, LET level, company or link on your own roster entry';
  end if;

  new.updated_at := now();
  return new;
end $$;

create trigger roster_guard before update on public.roster
  for each row execute function app.roster_guard();
