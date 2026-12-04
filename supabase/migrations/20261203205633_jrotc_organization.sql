-- JROTC becomes an organization.
--
-- Every school gets one organization with the `jrotc` template, and every
-- profile gets a matching membership in it (same role, active when approved,
-- suspended when suspended, pending otherwise). Profiles stay the source of
-- truth: a trigger keeps the membership in step whenever the Users page
-- changes a role, approval or suspension, and nobody can edit JROTC
-- memberships directly. So app.in_org(<jrotc org>, N) always equals
-- app.in_school(school_id, N).
--
-- Every JROTC table also gains organization_id, filled in automatically with
-- the school's JROTC organization. Existing screens and policies don't change;
-- this prepares the move from in_school() to in_org() and lets clubs reuse
-- shared features later.

-- ── One JROTC organization per school ──────────────────────────────────────

create function app.jrotc_org_id(sid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.organizations where school_id = sid and template = 'jrotc'
$$;

create function app.create_jrotc_org() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.organizations (school_id, template, name, slug, join_policy)
  values (new.id, 'jrotc', left(coalesce(nullif(trim(new.short_name), ''), new.name), 110) || ' JROTC', 'jrotc', 'invite')
  on conflict do nothing;
  return new;
end $$;

create trigger create_jrotc_org after insert on public.schools
  for each row execute function app.create_jrotc_org();

-- Existing schools (a club with the slug 'jrotc' would block this; none exist yet).
insert into public.organizations (school_id, template, name, slug, join_policy)
select s.id, 'jrotc', left(coalesce(nullif(trim(s.short_name), ''), s.name), 110) || ' JROTC', 'jrotc', 'invite'
from public.schools s
where not exists (select 1 from public.organizations o where o.school_id = s.id and o.template = 'jrotc');

-- ── Memberships follow profiles ─────────────────────────────────────────────

-- Profiles marked {"jrotc": false} in extra (club-only accounts, coming later)
-- get no JROTC membership.
create function app.sync_jrotc_membership() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  oid uuid;
begin
  perform set_config('app.jrotc_sync', 'on', true);
  if tg_op = 'DELETE' or coalesce(new.extra ->> 'jrotc', 'true') = 'false' then
    delete from public.memberships m using public.organizations o
     where o.id = m.organization_id and o.template = 'jrotc'
       and m.user_id = (case when tg_op = 'DELETE' then old.user_id else new.user_id end);
  else
    oid := app.jrotc_org_id(new.school_id);
    if oid is not null then
      insert into public.memberships (organization_id, user_id, role, status)
      values (oid, new.user_id, new.role,
              case when new.suspended then 'suspended' when new.approved then 'active' else 'pending' end)
      on conflict (organization_id, user_id) do update
        set role = excluded.role, status = excluded.status
        where (memberships.role, memberships.status) is distinct from (excluded.role, excluded.status);
    end if;
  end if;
  perform set_config('app.jrotc_sync', 'off', true);
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger sync_jrotc_membership
  after insert or delete or update of role, approved, suspended, extra on public.profiles
  for each row execute function app.sync_jrotc_membership();

-- Current accounts
do $$ begin
  perform set_config('app.jrotc_sync', 'on', true);
  insert into public.memberships (organization_id, user_id, role, status)
  select app.jrotc_org_id(p.school_id), p.user_id, p.role,
         case when p.suspended then 'suspended' when p.approved then 'active' else 'pending' end
  from public.profiles p
  where app.jrotc_org_id(p.school_id) is not null and coalesce(p.extra ->> 'jrotc', 'true') <> 'false'
  on conflict (organization_id, user_id) do nothing;
  perform set_config('app.jrotc_sync', 'off', true);
end $$;

-- Same guard as before, plus: JROTC memberships only change through profiles.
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
    if app.is_school_admin(old.school_id) then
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

  if auth.uid() is null or sync or app.is_platform_admin() or app.is_school_admin(o.school_id) then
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

-- The JROTC program's address and template are fixed.
create or replace function app.organizations_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if old.template = 'jrotc' and auth.uid() is not null
     and (new.slug is distinct from old.slug or new.status is distinct from old.status) then
    raise exception 'the JROTC program''s address and status are fixed';
  end if;
  if auth.uid() is null or app.is_platform_admin() or app.is_school_admin(old.school_id) then
    return new;
  end if;
  if new.status is distinct from old.status or new.slug is distinct from old.slug then
    raise exception 'only a school admin can archive or rename the address of an organization';
  end if;
  return new;
end $$;

-- ── organization_id on every JROTC table ────────────────────────────────────

-- Always the school's JROTC organization, whatever the client sent.
create function app.set_jrotc_org() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.organization_id := app.jrotc_org_id(new.school_id);
  if new.organization_id is null then
    raise exception 'this school has no JROTC program';
  end if;
  return new;
end $$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'aar_logs', 'achievement_wall', 'admin_log', 'afi_sessions', 'announcements', 'arc_awards',
    'arc_types', 'attendance', 'cadet_challenge_cycles', 'cadet_challenge_records',
    'cadet_yearly_history', 'camps', 'company_announcements', 'conversations', 'cord_awards',
    'cord_types', 'documents', 'events', 'fallen_heroes', 'feedback', 'form_events',
    'form_responses', 'form_submissions', 'fundraiser_entries', 'honor_company_entries',
    'instructors', 'leadership', 'leadership_calendar', 'leadership_tasks', 'medal_awards',
    'medal_types', 'meeting_logs', 'messages', 'newsletters', 'orders', 'participation_entries',
    'participation_events', 'poll_votes', 'promotion_boards', 'promotion_scores', 'ribbon_awards',
    'ribbon_recommendations', 'ribbon_types', 'roster', 'roster_changelog', 'roster_counters',
    'roster_pending_actions', 's2_inspections', 's2_items', 's5_shop', 's6_carts',
    's6_checklists', 's6_tasks', 'scholarship_board', 'service_hours', 'special_team_results',
    'special_teams', 'supply_requests', 'tasks', 'uniform_form_requests', 'uniform_requests',
    'uniform_size_status', 'uniform_sizes']
  loop
    execute format('alter table public.%I add column organization_id uuid
                      references public.organizations (id) on delete cascade', tbl);
    execute format('alter table public.%I disable trigger user', tbl);
    execute format('update public.%I set organization_id = app.jrotc_org_id(school_id)', tbl);
    execute format('alter table public.%I enable trigger user', tbl);
    execute format('alter table public.%I alter column organization_id set not null', tbl);
    execute format('create index on public.%I (organization_id)', tbl);
    execute format('create trigger set_jrotc_org before insert on public.%I
                      for each row execute function app.set_jrotc_org()', tbl);
  end loop;
end $$;
