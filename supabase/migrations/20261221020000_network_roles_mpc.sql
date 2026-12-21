-- Roles above the school (2026-12-21, Arthuro): Commander and Staff. Staff is
-- either the Military Property Custodian (MPC) or the level's staff
-- ("Brigade Staff", "District Staff", "Command Staff"). Viewer is gone.
--   network_admin = Commander: people, join code, approvals, property.
--   network_mpc   = MPC: what Staff does, plus the property records of the
--                   units under the level (read-only).
--   network_staff = Staff: approves units, sees totals.
-- No limit on how many of each.

update public.network_members set role = 'network_staff' where role = 'network_viewer';
alter table public.network_members drop constraint network_members_role_check;
alter table public.network_members add constraint network_members_role_check
  check (role in ('network_admin', 'network_mpc', 'network_staff'));
alter table public.network_members alter column role set default 'network_staff';

alter table public.network_audit drop constraint network_audit_action_check;
alter table public.network_audit add constraint network_audit_action_check
  check (action in ('rollup', 'roster', 'link_approved', 'link_declined', 'link_ended', 'share_changed',
                    'link_requested', 'property'));

create or replace function app.my_network_roles()
returns table (network_id uuid, role text)
language sql stable security definer set search_path = public as $$
  with recursive reach as (
    select m.network_id, m.role
    from public.network_members m
    join public.networks n on n.id = m.network_id and n.status = 'active'
    where m.user_id = auth.uid()
    union
    select c.id, r.role
    from reach r
    join public.networks c on c.parent_id = r.network_id and c.status = 'active'
  )
  select network_id,
         (array_agg(role order by case role when 'network_admin' then 1 when 'network_mpc' then 2 else 3 end))[1]
  from reach group by network_id
$$;

create or replace function app.network_staff(nid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app.network_role(nid) in ('network_admin', 'network_mpc', 'network_staff'), false)
         or app.is_platform_admin()
$$;

-- Sees the property records of the units under the level: Commander and MPC.
create function app.network_property(nid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app.network_role(nid) in ('network_admin', 'network_mpc'), false) or app.is_platform_admin()
$$;
revoke execute on function app.network_property(uuid) from public;
grant execute on function app.network_property(uuid) to authenticated;

create or replace function public.network_add_member(p_network uuid, p_email text, p_role text default 'network_staff',
                                          p_title text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not app.network_admin(p_network) then
    raise exception 'only the commander can add people' using errcode = '42501';
  end if;
  if coalesce(p_role, '') not in ('network_admin', 'network_mpc', 'network_staff') then
    raise exception 'pick Commander, Military Property Custodian or Staff' using errcode = 'P0001';
  end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if uid is null then
    raise exception 'no CadetCadre account uses that email yet; ask CadetCadre support to invite them' using errcode = 'P0001';
  end if;
  insert into public.network_members (network_id, user_id, role, title, added_by)
  values (p_network, uid, p_role, nullif(trim(coalesce(p_title, '')), ''), auth.uid())
  on conflict (network_id, user_id) do update set role = excluded.role, title = excluded.title;
end $$;

create or replace function public.network_people(p_network uuid)
returns table (user_id uuid, email text, full_name text, role text, title text, added_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.user_id, u.email, coalesce(nullif(p.full_name, ''), u.raw_user_meta_data #>> '{profile,full_name}'),
         m.role, m.title, m.created_at
  from public.network_members m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.user_id = m.user_id
  where m.network_id = p_network and (app.in_network(p_network) or app.is_platform_admin())
  order by case m.role when 'network_admin' then 1 when 'network_mpc' then 2 else 3 end, u.email
$$;

-- ── Property: the JROTC units under a level ────────────────────────────────

-- The active JROTC unit links under a level that the caller may see.
create function app.network_jrotc_links(p_network uuid)
returns table (id uuid, network_id uuid, organization_id uuid, school_id uuid)
language sql stable security definer set search_path = public as $$
  with recursive under as (
    select p_network as id
    union
    select c.id from public.networks c join under u on c.parent_id = u.id where c.status = 'active'
  )
  select l.id, l.network_id, l.organization_id, l.school_id
  from public.network_links l
  join under on under.id = l.network_id
  join public.organizations o on o.id = l.organization_id and o.status = 'active' and o.template = 'jrotc'
  join public.schools s on s.id = l.school_id and s.status = 'active'
  where l.status = 'active' and app.network_sees_school(l.network_id, l.school_id)
$$;
revoke execute on function app.network_jrotc_links(uuid) from public;

-- One row per JROTC unit under the level: counts of its property items, its
-- last inspection and its open uniform / supply requests. No cadet names.
-- Logged per unit, like the rollup.
create function public.network_property_units(p_network uuid)
returns table (link_id uuid, network_name text, school_name text, city text, state text, org_name text,
               items int, items_retired int, last_inspection_at timestamptz, last_inspection_status text,
               uniform_pending int, uniform_approved int, uniform_issued_year int,
               supply_pending int, supply_approved int)
language plpgsql security definer set search_path = public as $$
begin
  if not app.network_property(p_network) then
    raise exception 'only the commander and the military property custodian see property records' using errcode = '42501';
  end if;
  insert into public.network_audit (network_id, organization_id, user_id, action)
  select pl.network_id, pl.organization_id, auth.uid(), 'property' from app.network_jrotc_links(p_network) pl;

  return query
  select pl.id, n.name, s.name, s.city, s.state, o.name,
         (select count(*)::int from public.s2_items i where i.school_id = pl.school_id and i.is_active),
         (select count(*)::int from public.s2_items i where i.school_id = pl.school_id and not i.is_active),
         li.at, li.status,
         (select count(*)::int from public.uniform_requests r where r.school_id = pl.school_id and r.status = 'Pending'),
         (select count(*)::int from public.uniform_requests r where r.school_id = pl.school_id and r.status = 'Approved'),
         (select count(*)::int from public.uniform_requests r where r.school_id = pl.school_id and r.status = 'Issued'
            and r.timestamp >= app.org_year_start(pl.organization_id)),
         (select count(*)::int from public.supply_requests r where r.school_id = pl.school_id and r.status = 'Pending'),
         (select count(*)::int from public.supply_requests r where r.school_id = pl.school_id and r.status = 'Approved')
  from app.network_jrotc_links(p_network) pl
  join public.networks n on n.id = pl.network_id
  join public.organizations o on o.id = pl.organization_id
  join public.schools s on s.id = pl.school_id
  left join lateral (
    select coalesce(x.approved_at, x.submitted_at, x.assigned_at) as at, x.status
    from public.s2_inspections x where x.school_id = pl.school_id
    order by coalesce(x.approved_at, x.submitted_at, x.assigned_at) desc limit 1
  ) li on true
  order by s.name;
end $$;
revoke execute on function public.network_property_units(uuid) from public, anon;
grant execute on function public.network_property_units(uuid) to authenticated;

-- One unit's property records: its property items, and its uniform and supply
-- requests by item (no cadet names). Logged.
create function public.network_property_detail(p_link uuid)
returns table (section text, name text, area text, serial_number text, status text, quantity numeric,
               requests int, last_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare l public.network_links;
begin
  select * into l from public.network_links where id = p_link;
  if l.id is null or l.status <> 'active'
     or not (app.network_property(l.network_id) and app.network_sees_school(l.network_id, l.school_id))
     or not exists (select 1 from public.organizations o where o.id = l.organization_id and o.template = 'jrotc') then
    raise exception 'only the commander and the military property custodian see property records' using errcode = '42501';
  end if;
  perform app.network_log(l.network_id, l.organization_id, 'property', 'detail');
  return query
  select 'item'::text, i.name, i.area, i.serial_number, case when i.is_active then 'In use' else 'Retired' end,
         null::numeric, null::int, i.updated_at
  from public.s2_items i where i.school_id = l.school_id
  union all
  select 'uniform', coalesce(nullif(r.item, ''), 'Other'), null, null, r.status, null, count(*)::int, max(r.timestamp)
  from public.uniform_requests r where r.school_id = l.school_id
  group by coalesce(nullif(r.item, ''), 'Other'), r.status
  union all
  select 'supply', coalesce(nullif(r.custom_item, ''), nullif(r.item, ''), 'Other'), r.category, null, r.status,
         sum(r.quantity), count(*)::int, max(r.requested_at)
  from public.supply_requests r where r.school_id = l.school_id
  group by coalesce(nullif(r.custom_item, ''), nullif(r.item, ''), 'Other'), r.category, r.status
  order by 1, 2, 5;
end $$;
revoke execute on function public.network_property_detail(uuid) from public, anon;
grant execute on function public.network_property_detail(uuid) to authenticated;
