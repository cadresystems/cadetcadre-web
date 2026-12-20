-- Districts, regiments and brigades: create them, and place a school under
-- them while setting it up.
--
-- Creating (Networks tab of /admin/platform, or inline in the setup form):
--   * a school district: public.districts (create_district());
--   * a JROTC level above the school: public.networks of kind jrotc_command,
--     now with a level ('brigade', 'regiment', 'battalion', 'region', 'area'
--     or 'other') so the pages can say "6th Brigade" vs "Broward Regiment".
--     A regiment can sit under a brigade (parent_id), and the brigade then
--     reaches every school placed under the regiment.
--
-- Placing:
-- On /admin/platform the school setup form ("New school", "Accept and set
-- up") now has a "Part of" section: the school's district (public.districts,
-- or a new one named from what the school typed) and a JROTC command above
-- it (public.networks, kind jrotc_command, same branch), such as a brigade.
-- The choice is kept on the request (so "Let them set it up" keeps it), and
-- the Worker applies it right after the school is created:
--   * district: schools.district_id;
--   * command: an ACTIVE network_links row for the school's JROTC
--     organization, totals only ('rollup'), logged in network_audit. Normally
--     a school asks to join with a join code and the network approves; here
--     a CadetCadre admin places it during setup, as agreed with the school.
--     The school can still switch to names or end the link from its own
--     settings, and networks above the command reach it as usual.

alter table public.networks
  add column level text check (level in ('brigade', 'regiment', 'battalion', 'region', 'area', 'other'));
update public.networks set level = 'brigade' where kind = 'jrotc_command' and level is null and name ilike '%brigade%';

-- Same as before (20261205230000_brand_spelling.sql), plus the level.
drop function public.create_network(text, text, text, uuid);
create function public.create_network(p_kind text, p_name text, p_branch text default null, p_parent uuid default null,
                                      p_level text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  nid uuid;
  par public.networks;
begin
  if not app.is_platform_admin() then
    raise exception 'only CadetCadre admins can create networks' using errcode = '42501';
  end if;
  if p_parent is not null then
    select * into par from public.networks where id = p_parent;
    if not found or par.kind <> p_kind
       or (p_kind = 'jrotc_command' and par.branch is distinct from coalesce(p_branch, 'army')) then
      raise exception 'a network can only go under one of the same kind and branch' using errcode = 'P0001';
    end if;
  end if;
  insert into public.networks (kind, name, branch, parent_id, level)
  values (p_kind, trim(p_name), case when p_kind = 'jrotc_command' then coalesce(p_branch, 'army') end, p_parent,
          case when p_kind = 'jrotc_command' then coalesce(p_level, 'other') end)
  returning id into nid;
  return nid;
end $$;
revoke execute on function public.create_network(text, text, text, uuid, text) from public, anon;
grant execute on function public.create_network(text, text, text, uuid, text) to authenticated;

create function public.create_district(p_name text, p_state text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare did uuid;
begin
  if not app.is_platform_admin() then
    raise exception 'only CadetCadre admins can create districts' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_name, ''))) < 3 then
    raise exception 'enter the district''s full name' using errcode = 'P0001';
  end if;
  insert into public.districts (name, state) values (left(trim(p_name), 120), nullif(left(trim(coalesce(p_state, '')), 40), ''))
  returning id into did;
  return did;
end $$;
revoke execute on function public.create_district(text, text) from public, anon;
grant execute on function public.create_district(text, text) to authenticated;

alter table public.school_leads
  add column district_id uuid references public.districts (id) on delete set null,
  add column network_id  uuid references public.networks (id) on delete set null;

grant select (district_id, network_id) on public.school_leads to authenticated;

-- Worker only (service role). p_admin is the platform admin doing the setup.
create function public.place_school(p_school uuid, p_admin uuid, p_district uuid default null,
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
    if n.kind <> 'jrotc_command' or n.branch is distinct from s.branch then
      raise exception 'a school''s JROTC unit can only go under a command of its own branch' using errcode = 'P0001';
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
revoke all on function public.place_school(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.place_school(uuid, uuid, uuid, uuid) to service_role;
