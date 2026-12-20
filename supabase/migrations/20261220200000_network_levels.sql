-- JROTC levels that match how units are actually organized (Arthuro,
-- 2026-12-20, after trying 20261220190000_setup_placement.sql). Lowest to
-- highest:
--
--   school (its own unit, a "battalion": not a level)
--   Regiment / District   (the same tier; the admin picks the word)
--   Brigade               (also what AFJROTC calls a region, NJROTC an area)
--   National Organization
--   Other                 (a catch-all: top level, can hold any level below
--                          national; listed last, not ranked highest)
--
--   * A level goes only under a HIGHER one: a regiment or district under a
--     brigade (or an Other), a brigade under a national organization (or an
--     Other). National organizations and Others have no parent.
--   * Branch is optional everywhere: no branch = all branches. A level for
--     one branch can go under one for that branch or for all branches; a
--     level for all branches only under another for all.
--   * All of these are networks of kind 'jrotc_command'. kind 'national_org'
--     (club chapters, coming with ClubCadre) is no longer made from the admin
--     page; ones made by hand today that nothing joined become JROTC national
--     organizations.
--   * A platform admin can delete a level made by mistake, as long as nothing
--     sits under it, and move a level under another.
--
-- public.districts (school districts with district staff accounts) is not
-- changed; the setup form now places schools by level only.

-- ── Branch optional for JROTC levels ──────────────────────────────────────
do $$
declare c text;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.networks'::regclass and contype = 'c'
              and (pg_get_constraintdef(oid) ilike '%branch IS NOT NULL%'
                   or pg_get_constraintdef(oid) ilike '%level%')
  loop
    execute format('alter table public.networks drop constraint %I', c);
  end loop;
end $$;
alter table public.networks add constraint networks_club_no_branch check (kind <> 'national_org' or branch is null);

-- Club organizations made by hand that nothing joined or sits under were
-- meant as the JROTC national level.
update public.networks n set kind = 'jrotc_command'
 where kind = 'national_org'
   and not exists (select 1 from public.network_links l where l.network_id = n.id)
   and not exists (select 1 from public.networks c where c.parent_id = n.id);

-- ── Levels ────────────────────────────────────────────────────────────────
update public.networks set level = 'regiment' where level = 'battalion';
update public.networks set level = 'brigade' where level in ('region', 'area');
-- The converted club organizations above.
update public.networks set level = 'national' where kind = 'jrotc_command' and level is null;
update public.networks set level = null where kind = 'national_org';
alter table public.networks add constraint networks_level check (
  (kind = 'jrotc_command' and level in ('regiment', 'district', 'brigade', 'national', 'other'))
  or (kind = 'national_org' and level is null));

-- Higher number = higher level. 'other' is handled on its own.
create function app.network_rank(lvl text) returns int
language sql immutable as $$
  select case lvl when 'national' then 3 when 'brigade' then 2 when 'regiment' then 1 when 'district' then 1 else 0 end
$$;

-- Can a network with this kind/level/branch go under p_parent? '' when it
-- can, otherwise the reason.
create function app.network_parent_problem(p_kind text, p_level text, p_branch text, p_parent uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare par public.networks;
begin
  if p_parent is null then return ''; end if;
  select * into par from public.networks where id = p_parent;
  if not found then return 'that parent no longer exists'; end if;
  if par.kind <> p_kind then
    return case when p_kind = 'jrotc_command'
      then 'a JROTC level can only go under another JROTC level (a club organization is separate)'
      else 'a club organization can only go under another club organization' end;
  end if;
  if p_kind = 'jrotc_command' then
    if p_level in ('national', 'other') then
      return 'a national organization or an Other is a top level and goes under nothing';
    end if;
    if par.level <> 'other' and app.network_rank(par.level) <= app.network_rank(p_level) then
      return 'it has to go under a higher level: a regiment or district under a brigade, a brigade under a national organization';
    end if;
    if par.branch is not null and par.branch is distinct from p_branch then
      return 'a level for all branches can only go under another level for all branches, and a branch''s level under its own branch or all branches';
    end if;
  end if;
  return '';
end $$;

drop function public.create_network(text, text, text, uuid, text);
create function public.create_network(p_kind text, p_name text, p_branch text default null, p_parent uuid default null,
                                      p_level text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  nid  uuid;
  lvl  text := case when p_kind = 'jrotc_command' then coalesce(nullif(p_level, ''), 'brigade') end;
  br   text := case when p_kind = 'jrotc_command' then nullif(p_branch, '') end;
  why  text;
begin
  if not app.is_platform_admin() then
    raise exception 'only CadetCadre admins can create networks' using errcode = '42501';
  end if;
  why := app.network_parent_problem(p_kind, lvl, br, p_parent);
  if why <> '' then
    raise exception '%', why using errcode = 'P0001';
  end if;
  insert into public.networks (kind, name, branch, parent_id, level)
  values (p_kind, trim(p_name), br, p_parent, lvl)
  returning id into nid;
  return nid;
end $$;
revoke execute on function public.create_network(text, text, text, uuid, text) from public, anon;
grant execute on function public.create_network(text, text, text, uuid, text) to authenticated;

-- Fix where one sits (or take it out from under its parent with null).
create function public.set_network_parent(p_network uuid, p_parent uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  n   public.networks;
  why text;
begin
  if not app.is_platform_admin() then
    raise exception 'only CadetCadre admins can move networks' using errcode = '42501';
  end if;
  select * into n from public.networks where id = p_network;
  if not found then raise exception 'network not found' using errcode = 'P0002'; end if;
  if p_parent = p_network then raise exception 'a network cannot go under itself' using errcode = 'P0001'; end if;
  why := app.network_parent_problem(n.kind, n.level, n.branch, p_parent);
  if why <> '' then
    raise exception '%', why using errcode = 'P0001';
  end if;
  update public.networks set parent_id = p_parent where id = p_network;
end $$;
revoke execute on function public.set_network_parent(uuid, uuid) from public, anon;
grant execute on function public.set_network_parent(uuid, uuid) to authenticated;

-- Delete one made by mistake: only while nothing sits under it.
create function public.delete_network(p_network uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.is_platform_admin() then
    raise exception 'only CadetCadre admins can delete networks' using errcode = '42501';
  end if;
  if exists (select 1 from public.networks where parent_id = p_network) then
    raise exception 'move or delete the levels under it first' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.network_links where network_id = p_network and status in ('requested', 'active')) then
    raise exception 'schools are linked to it; they have to leave it first' using errcode = 'P0001';
  end if;
  delete from public.networks where id = p_network;
end $$;
revoke execute on function public.delete_network(uuid) from public, anon;
grant execute on function public.delete_network(uuid) to authenticated;

create function public.delete_district(p_district uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.is_platform_admin() then
    raise exception 'only CadetCadre admins can delete districts' using errcode = '42501';
  end if;
  if exists (select 1 from public.schools where district_id = p_district)
     or exists (select 1 from public.district_members where district_id = p_district) then
    raise exception 'schools or district staff are in it; move them first' using errcode = 'P0001';
  end if;
  delete from public.districts where id = p_district;
end $$;
revoke execute on function public.delete_district(uuid) from public, anon;
grant execute on function public.delete_district(uuid) to authenticated;

-- ── A level for all branches takes units of any branch ─────────────────────
create or replace function app.match_network_code(p_org uuid, p_code text) returns public.networks
language plpgsql stable security definer set search_path = public as $$
declare
  n public.networks;
  o public.organizations;
  br text;
begin
  select * into o from public.organizations where id = p_org and status = 'active';
  if o.id is null or not (app.org_link_manager(p_org) or app.is_platform_admin()) then
    raise exception 'only the unit''s instructors or the club''s leaders can link it to a network' using errcode = '42501';
  end if;
  select nw.* into n from public.network_join_codes c join public.networks nw on nw.id = c.network_id
   where c.code_hash = app.club_code_hash(p_code) and nw.status = 'active' and length(trim(coalesce(p_code, ''))) >= 8;
  if n.id is null then
    raise exception 'that code doesn''t match a network; check it with whoever sent it' using errcode = 'P0001';
  end if;
  if n.kind = 'jrotc_command' then
    select branch into br from public.schools where id = o.school_id;
    if o.template <> 'jrotc' then
      raise exception 'only the JROTC unit can join a JROTC command; clubs stay with the school' using errcode = 'P0001';
    end if;
    if n.branch is not null and br is distinct from n.branch then
      raise exception 'that command is for a different JROTC branch' using errcode = 'P0001';
    end if;
  elsif o.template = 'jrotc' then
    raise exception 'JROTC records stay in the JROTC chain of command; only clubs can join this network' using errcode = 'P0001';
  end if;
  return n;
end $$;

create or replace function public.place_school(p_school uuid, p_admin uuid, p_district uuid default null,
                                               p_network uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  s   public.schools;
  n   public.networks;
  oid uuid;
begin
  if not exists (select 1 from public.platform_admins where user_id = p_admin) then
    raise exception 'only CadetCadre admins can place schools' using errcode = '42501';
  end if;
  select * into s from public.schools where id = p_school;
  if not found then
    raise exception 'school not found' using errcode = 'P0002';
  end if;

  if p_district is not null then
    if not exists (select 1 from public.districts where id = p_district) then
      raise exception 'that district no longer exists' using errcode = 'P0001';
    end if;
    update public.schools set district_id = p_district where id = p_school;
  end if;

  if p_network is not null then
    select * into n from public.networks where id = p_network;
    if not found or n.status <> 'active' then
      raise exception 'that command is not active' using errcode = 'P0001';
    end if;
    if n.kind <> 'jrotc_command' or (n.branch is not null and n.branch is distinct from s.branch) then
      raise exception 'a school''s JROTC unit can only go under a JROTC level for its branch or for all branches' using errcode = 'P0001';
    end if;
    oid := app.jrotc_org_id(p_school);
    if oid is null then
      raise exception 'the school has no JROTC unit yet' using errcode = 'P0001';
    end if;
    insert into public.network_links (network_id, organization_id, school_id, status, share_level,
                                      requested_by, requested_at, decided_by, decided_at)
    values (n.id, oid, p_school, 'active', 'rollup', p_admin, now(), p_admin, now())
    on conflict (network_id, organization_id) do update
      set status = 'active', decided_by = p_admin, decided_at = now(), ended_by = null, ended_at = null;
    insert into public.network_audit (network_id, organization_id, user_id, action, detail)
    values (n.id, oid, p_admin, 'link_approved', 'placed by CadetCadre during school setup');
  end if;
end $$;

-- The dashboard names the level ("Broward County Regiment, all branches").
drop function public.my_networks();
create function public.my_networks()
returns table (id uuid, kind text, name text, branch text, role text, parent_name text, level text)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.name, n.branch, r.role, p.name, n.level
  from app.my_network_roles() r
  join public.networks n on n.id = r.network_id
  left join public.networks p on p.id = n.parent_id
  union all
  select n.id, n.kind, n.name, n.branch, 'network_admin', p.name, n.level
  from public.networks n
  left join public.networks p on p.id = n.parent_id
  where app.is_platform_admin() and n.id not in (select network_id from app.my_network_roles())
  union all
  select d.id, 'district', d.name, null, dm.role, null, null
  from public.district_members dm join public.districts d on d.id = dm.district_id
  where dm.user_id = auth.uid()
  order by 3
$$;
grant execute on function public.my_networks() to authenticated;
