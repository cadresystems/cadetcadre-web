-- Networks: groups above the school that see across schools.
--
-- A network is a JROTC command (an Army JROTC brigade, an AFJROTC region, an
-- NJROTC area or an MCJROTC region) or a national organization (an honor
-- society's national or state office). Districts keep their own tables
-- (districts / district_members) and get the same dashboard through
-- district_rollup() below.
--
-- Rules (see docs/NETWORKS.md):
--   * A school always opts in. The unit's SAI/AI (JROTC 95+) or a club's
--     leaders (80+) / school admins enter the network's join code, and the
--     network approves the request. Either side can end the link at once.
--   * A network only reaches its own lane. A JROTC command links JROTC
--     organizations of its branch only; a national organization links clubs
--     only. Links are to organizations, never to a whole school.
--   * Totals by default. Network users never read student tables directly:
--     they get counts and rates from network_rollup(). Names and hours per
--     member come from network_roster(), only when the school set the link's
--     sharing to 'roster'. Rates for groups under 10 members are withheld.
--   * Every rollup and roster view is written to network_audit, and the
--     school can see who looked and when.
--   * A parent network (a state office under a national office, a brigade
--     under a higher command) reaches the links of the networks under it.

-- ── Tables ─────────────────────────────────────────────────────────────────

create table public.networks (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('jrotc_command', 'national_org')),
  name       text not null check (length(trim(name)) between 2 and 120),
  short_name text,
  branch     text check (branch in ('army', 'air_force', 'navy', 'marine_corps')),
  parent_id  uuid references public.networks (id) on delete set null,
  status     text not null default 'active' check (status in ('active', 'suspended')),
  settings   jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check ((kind = 'jrotc_command') = (branch is not null)),
  check (parent_id is distinct from id)
);

create table public.network_members (
  network_id uuid not null references public.networks (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null default 'network_viewer'
             check (role in ('network_admin', 'network_staff', 'network_viewer')),
  title      text,
  added_by   uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (network_id, user_id)
);
create index on public.network_members (user_id);

-- Join codes, hashed like club sign-up codes. Only the functions below read it.
create table public.network_join_codes (
  network_id uuid primary key references public.networks (id) on delete cascade,
  code_hash  text not null unique,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.network_links (
  id               uuid primary key default gen_random_uuid(),
  network_id       uuid not null references public.networks (id) on delete cascade,
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  school_id        uuid not null references public.schools (id) on delete cascade,
  status           text not null default 'requested'
                   check (status in ('requested', 'active', 'declined', 'ended')),
  share_level      text not null default 'rollup' check (share_level in ('rollup', 'roster')),
  requested_by     uuid references auth.users (id) on delete set null,
  requested_at     timestamptz not null default now(),
  decided_by       uuid references auth.users (id) on delete set null,
  decided_at       timestamptz,
  ended_by         uuid references auth.users (id) on delete set null,
  ended_at         timestamptz,
  share_changed_by uuid references auth.users (id) on delete set null,
  share_changed_at timestamptz,
  unique (network_id, organization_id)
);
create index on public.network_links (organization_id);

create table public.network_audit (
  id              bigint generated always as identity primary key,
  network_id      uuid not null references public.networks (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete cascade,
  user_id         uuid references auth.users (id) on delete set null,
  action          text not null check (action in ('rollup', 'roster', 'link_approved', 'link_declined',
                                                  'link_ended', 'share_changed', 'link_requested')),
  detail          text,
  at              timestamptz not null default now()
);
create index on public.network_audit (organization_id, at desc);
create index on public.network_audit (network_id, at desc);

alter table public.networks           enable row level security;
alter table public.network_members    enable row level security;
alter table public.network_join_codes enable row level security;
alter table public.network_links      enable row level security;
alter table public.network_audit      enable row level security;

-- Reads only; every change goes through the functions below.
grant select on public.networks, public.network_members, public.network_links to authenticated;

-- ── Helpers ────────────────────────────────────────────────────────────────

-- Networks the caller reaches, with their role: the networks they belong to
-- and every network under those. The strongest role wins.
create function app.my_network_roles()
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
         (array_agg(role order by case role when 'network_admin' then 1 when 'network_staff' then 2 else 3 end))[1]
  from reach group by network_id
$$;

create function app.network_role(nid uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from app.my_network_roles() where network_id = nid
$$;

create function app.in_network(nid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.network_role(nid) is not null
$$;

-- Approves link requests: network admins and staff.
create function app.network_staff(nid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app.network_role(nid) in ('network_admin', 'network_staff'), false) or app.is_platform_admin()
$$;

-- Manages the network's people and join code.
create function app.network_admin(nid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app.network_role(nid) = 'network_admin', false) or app.is_platform_admin()
$$;

-- School side: who may link an organization to networks and set its sharing.
-- JROTC: the unit's SAI/AI (95+). Clubs: leaders 80+ and school admins.
create function app.org_link_manager(oid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when o.template = 'jrotc' then app.in_org(o.id, 95)
                else app.in_org(o.id, 80) or app.can_admin_org(o.id) end
    from public.organizations o where o.id = oid), false)
$$;

-- First day of the organization's current service-hours year.
create function app.org_year_start(oid uuid) returns date
language sql stable security definer set search_path = public as $$
  with o as (
    select coalesce(nullif(settings #>> '{service_hours,year_start}', ''), '08-01') as ys
    from public.organizations where id = oid
  ), d as (
    select to_date(extract(year from current_date)::int || '-' || o.ys, 'YYYY-MM-DD') as this_year from o
  )
  select case when this_year <= current_date then this_year else (this_year - interval '1 year')::date end from d
$$;

-- Totals for one organization. Rates are withheld (null, small = true) when
-- the organization has fewer than 10 active members, so no one student can
-- be picked out. Callers check access; this is not granted to anyone.
create function app.org_stats(oid uuid)
returns table (active_members int, pending_members int, hours_year numeric, hours_pending numeric,
               required numeric, meeting_required int, attendance_rate numeric, small boolean)
language sql stable security definer set search_path = public as $$
  with o as (
    select id, template,
           case when (settings #>> '{service_hours,required}') ~ '^\d{1,4}(\.\d+)?$'
                then (settings #>> '{service_hours,required}')::numeric end as req,
           app.org_year_start(id) as ys
    from public.organizations where id = oid
  ), m as (
    select count(*) filter (where status = 'active')::int as active,
           count(*) filter (where status = 'pending')::int as pending
    from public.memberships where organization_id = oid
  ), h as (
    select coalesce(sum(total_hours) filter (where status = 'approved'), 0) as approved,
           coalesce(sum(total_hours) filter (where status = 'pending'), 0) as pending
    from public.service_hours, o where organization_id = oid and date >= o.ys
  ), per as (
    select mm.user_id, coalesce(sum(sh.total_hours), 0) as hrs
    from public.memberships mm
    cross join o
    left join public.service_hours sh on sh.organization_id = oid and sh.linked_user_id = mm.user_id
                                     and sh.status = 'approved' and sh.date >= o.ys
    where mm.organization_id = oid and mm.status = 'active'
    group by mm.user_id
  ), att as (
    select count(*) filter (where v.value in ('present', 'late'))::numeric as here, count(*)::numeric as marked
    from public.attendance a cross join o, jsonb_each_text(a.records) v
    where o.template = 'jrotc' and a.organization_id = oid and a.date >= o.ys
  )
  select m.active, m.pending, h.approved, h.pending, o.req,
         case when m.active >= 10 and o.req is not null
              then (select count(*)::int from per where hrs >= o.req) end,
         case when m.active >= 10 and o.template = 'jrotc' and att.marked > 0
              then round(100 * att.here / att.marked, 1) end,
         m.active < 10
  from o, m, h, att
$$;
revoke execute on function app.org_stats(uuid) from public;

-- ── Row-level security (reads) ─────────────────────────────────────────────

create policy networks_read on public.networks for select to authenticated using (
  app.in_network(id) or app.is_platform_admin()
);
create policy network_members_read on public.network_members for select to authenticated using (
  app.in_network(network_id) or app.is_platform_admin()
);
create policy network_links_read on public.network_links for select to authenticated using (
  app.in_network(network_id) or app.org_link_manager(organization_id) or app.is_platform_admin()
);
-- network_join_codes and network_audit: no policies, functions only.

-- Keeps school_id in step with the organization; ids never move.
create function app.network_links_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.network_id <> old.network_id or new.organization_id <> old.organization_id) then
    raise exception 'a link cannot move to another network or organization';
  end if;
  select school_id into new.school_id from public.organizations where id = new.organization_id;
  return new;
end $$;
create trigger network_links_guard before insert or update on public.network_links
  for each row execute function app.network_links_guard();

create function app.network_log(nid uuid, oid uuid, act text, det text default null) returns void
language sql security definer set search_path = public as $$
  insert into public.network_audit (network_id, organization_id, user_id, action, detail)
  values (nid, oid, auth.uid(), act, det)
$$;

-- ── Platform: create networks ──────────────────────────────────────────────

create function public.create_network(p_kind text, p_name text, p_branch text default null, p_parent uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  if not app.is_platform_admin() then
    raise exception 'only Cadet Cadre admins can create networks' using errcode = '42501';
  end if;
  insert into public.networks (kind, name, branch, parent_id)
  values (p_kind, trim(p_name), case when p_kind = 'jrotc_command' then coalesce(p_branch, 'army') end, p_parent)
  returning id into nid;
  return nid;
end $$;
revoke execute on function public.create_network(text, text, text, uuid) from public, anon;
grant execute on function public.create_network(text, text, text, uuid) to authenticated;

-- ── Network people ─────────────────────────────────────────────────────────

-- My networks for the dashboard, plus districts I belong to (kind 'district').
create function public.my_networks()
returns table (id uuid, kind text, name text, branch text, role text, parent_name text)
language sql stable security definer set search_path = public as $$
  select n.id, n.kind, n.name, n.branch, r.role, p.name
  from app.my_network_roles() r
  join public.networks n on n.id = r.network_id
  left join public.networks p on p.id = n.parent_id
  union all
  -- Platform admins (support) reach every network.
  select n.id, n.kind, n.name, n.branch, 'network_admin', p.name
  from public.networks n
  left join public.networks p on p.id = n.parent_id
  where app.is_platform_admin() and n.id not in (select network_id from app.my_network_roles())
  union all
  select d.id, 'district', d.name, null, dm.role, null
  from public.district_members dm join public.districts d on d.id = dm.district_id
  where dm.user_id = auth.uid()
  order by 3
$$;
grant execute on function public.my_networks() to authenticated;

create function public.network_people(p_network uuid)
returns table (user_id uuid, email text, full_name text, role text, title text, added_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.user_id, u.email, coalesce(nullif(p.full_name, ''), u.raw_user_meta_data #>> '{profile,full_name}'),
         m.role, m.title, m.created_at
  from public.network_members m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.user_id = m.user_id
  where m.network_id = p_network and (app.in_network(p_network) or app.is_platform_admin())
  order by case m.role when 'network_admin' then 1 when 'network_staff' then 2 else 3 end, u.email
$$;
grant execute on function public.network_people(uuid) to authenticated;

-- Network admins add people who already have an account (any school or none).
create function public.network_add_member(p_network uuid, p_email text, p_role text default 'network_viewer',
                                          p_title text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not app.network_admin(p_network) then
    raise exception 'only network admins can add people' using errcode = '42501';
  end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if uid is null then
    raise exception 'no Cadet Cadre account uses that email yet; ask Cadet Cadre support to invite them' using errcode = 'P0001';
  end if;
  insert into public.network_members (network_id, user_id, role, title, added_by)
  values (p_network, uid, p_role, nullif(trim(coalesce(p_title, '')), ''), auth.uid())
  on conflict (network_id, user_id) do update set role = excluded.role, title = excluded.title;
end $$;
revoke execute on function public.network_add_member(uuid, text, text, text) from public, anon;
grant execute on function public.network_add_member(uuid, text, text, text) to authenticated;

create function public.network_remove_member(p_network uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.network_admin(p_network) then
    raise exception 'only network admins can remove people' using errcode = '42501';
  end if;
  if p_user = auth.uid() and not app.is_platform_admin()
     and (select count(*) from public.network_members where network_id = p_network and role = 'network_admin') <= 1
     and (select role from public.network_members where network_id = p_network and user_id = p_user) = 'network_admin' then
    raise exception 'add another network admin before removing yourself' using errcode = 'P0001';
  end if;
  delete from public.network_members where network_id = p_network and user_id = p_user;
end $$;
revoke execute on function public.network_remove_member(uuid, uuid) from public, anon;
grant execute on function public.network_remove_member(uuid, uuid) to authenticated;

-- ── Join codes ─────────────────────────────────────────────────────────────

create function public.set_network_join_code(p_network uuid, p_code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.network_admin(p_network) then
    raise exception 'only network admins can set the join code' using errcode = '42501';
  end if;
  if trim(coalesce(p_code, '')) = '' then
    delete from public.network_join_codes where network_id = p_network;
    return;
  end if;
  if length(trim(p_code)) < 8 or length(trim(p_code)) > 40 then
    raise exception 'use a code of 8 to 40 characters' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.network_join_codes
             where code_hash = app.club_code_hash(p_code) and network_id <> p_network) then
    raise exception 'that code is taken; choose another' using errcode = 'P0001';
  end if;
  insert into public.network_join_codes (network_id, code_hash, updated_by)
  values (p_network, app.club_code_hash(p_code), auth.uid())
  on conflict (network_id) do update
    set code_hash = excluded.code_hash, updated_by = excluded.updated_by, updated_at = now();
end $$;
revoke execute on function public.set_network_join_code(uuid, text) from public, anon;
grant execute on function public.set_network_join_code(uuid, text) to authenticated;

create function public.network_has_join_code(p_network uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.network_admin(p_network)
     and exists (select 1 from public.network_join_codes where network_id = p_network)
$$;
grant execute on function public.network_has_join_code(uuid) to authenticated;

-- The active network a code belongs to, checked against the organization.
create function app.match_network_code(p_org uuid, p_code text) returns public.networks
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
    if br is distinct from n.branch then
      raise exception 'that command is for a different JROTC branch' using errcode = 'P0001';
    end if;
  elsif o.template = 'jrotc' then
    raise exception 'JROTC records stay in the JROTC chain of command; only clubs can join this network' using errcode = 'P0001';
  end if;
  return n;
end $$;

-- Preview before linking: the network's name and kind.
create function public.check_network_code(p_org uuid, p_code text)
returns table (name text, kind text)
language sql stable security definer set search_path = public as $$
  select n.name, n.kind from app.match_network_code(p_org, p_code) n
$$;
revoke execute on function public.check_network_code(uuid, text) from public, anon;
grant execute on function public.check_network_code(uuid, text) to authenticated;

-- ── Links: school side ─────────────────────────────────────────────────────

create function public.request_network_link(p_org uuid, p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  n   public.networks;
  lid uuid;
  cur public.network_links;
begin
  n := app.match_network_code(p_org, p_code);
  select * into cur from public.network_links where network_id = n.id and organization_id = p_org;
  if cur.status in ('requested', 'active') then
    return cur.id;
  end if;
  insert into public.network_links (network_id, organization_id, school_id, status, share_level, requested_by, requested_at)
  values (n.id, p_org, app.org_school_id(p_org), 'requested', 'rollup', auth.uid(), now())
  on conflict (network_id, organization_id) do update
    set status = 'requested', share_level = 'rollup', requested_by = auth.uid(), requested_at = now(),
        decided_by = null, decided_at = null, ended_by = null, ended_at = null
  returning id into lid;
  perform app.network_log(n.id, p_org, 'link_requested');
  return lid;
end $$;
revoke execute on function public.request_network_link(uuid, text) from public, anon;
grant execute on function public.request_network_link(uuid, text) to authenticated;

-- Totals only, or totals and names. Only the school side changes this.
create function public.set_network_share_level(p_link uuid, p_level text) returns void
language plpgsql security definer set search_path = public as $$
declare l public.network_links;
begin
  select * into l from public.network_links where id = p_link;
  if l.id is null or not (app.org_link_manager(l.organization_id) or app.is_platform_admin()) then
    raise exception 'only the unit''s instructors or the club''s leaders can change sharing' using errcode = '42501';
  end if;
  if p_level not in ('rollup', 'roster') then
    raise exception 'sharing is rollup or roster' using errcode = 'P0001';
  end if;
  update public.network_links set share_level = p_level, share_changed_by = auth.uid(), share_changed_at = now()
   where id = p_link;
  perform app.network_log(l.network_id, l.organization_id, 'share_changed', p_level);
end $$;
revoke execute on function public.set_network_share_level(uuid, text) from public, anon;
grant execute on function public.set_network_share_level(uuid, text) to authenticated;

-- Either side ends a link (or withdraws a request). Access stops at once.
create function public.end_network_link(p_link uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l public.network_links;
begin
  select * into l from public.network_links where id = p_link;
  if l.id is null or not (app.org_link_manager(l.organization_id) or app.network_staff(l.network_id)) then
    raise exception 'not allowed to end this link' using errcode = '42501';
  end if;
  update public.network_links set status = 'ended', share_level = 'rollup', ended_by = auth.uid(), ended_at = now()
   where id = p_link and status in ('requested', 'active');
  perform app.network_log(l.network_id, l.organization_id, 'link_ended');
end $$;
revoke execute on function public.end_network_link(uuid) from public, anon;
grant execute on function public.end_network_link(uuid) to authenticated;

-- The organization's links, with how often each network looked at names.
create function public.org_networks(p_org uuid)
returns table (link_id uuid, network_name text, kind text, status text, share_level text,
               requested_at timestamptz, decided_at timestamptz, ended_at timestamptz,
               roster_views_30d int, last_viewed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select l.id, n.name, n.kind, l.status, l.share_level, l.requested_at, l.decided_at, l.ended_at,
         (select count(*)::int from public.network_audit a
           where a.network_id = l.network_id and a.organization_id = l.organization_id
             and a.action = 'roster' and a.at > now() - interval '30 days'),
         (select max(a.at) from public.network_audit a
           where a.network_id = l.network_id and a.organization_id = l.organization_id
             and a.action in ('rollup', 'roster'))
  from public.network_links l join public.networks n on n.id = l.network_id
  where l.organization_id = p_org and (app.org_link_manager(p_org) or app.is_platform_admin())
  order by case l.status when 'active' then 1 when 'requested' then 2 else 3 end, n.name
$$;
grant execute on function public.org_networks(uuid) to authenticated;

-- Who in a network looked at this organization's data.
create function public.org_network_audit(p_org uuid)
returns table (at timestamptz, network_name text, viewer_email text, action text, detail text)
language sql stable security definer set search_path = public as $$
  select a.at, n.name, u.email, a.action, a.detail
  from public.network_audit a
  join public.networks n on n.id = a.network_id
  left join auth.users u on u.id = a.user_id
  where a.organization_id = p_org and (app.org_link_manager(p_org) or app.is_platform_admin())
  order by a.at desc limit 200
$$;
grant execute on function public.org_network_audit(uuid) to authenticated;

-- ── Links: network side ────────────────────────────────────────────────────

create function public.decide_network_link(p_link uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare l public.network_links;
begin
  select * into l from public.network_links where id = p_link;
  if l.id is null or not app.network_staff(l.network_id) then
    raise exception 'only network admins and staff can approve links' using errcode = '42501';
  end if;
  if l.status <> 'requested' then
    raise exception 'this request was already handled' using errcode = 'P0001';
  end if;
  update public.network_links
     set status = case when p_approve then 'active' else 'declined' end, decided_by = auth.uid(), decided_at = now()
   where id = p_link;
  perform app.network_log(l.network_id, l.organization_id, case when p_approve then 'link_approved' else 'link_declined' end);
end $$;
revoke execute on function public.decide_network_link(uuid, boolean) from public, anon;
grant execute on function public.decide_network_link(uuid, boolean) to authenticated;

-- Requests waiting for the network (school and organization names only).
create function public.network_requests(p_network uuid)
returns table (link_id uuid, network_name text, school_name text, city text, state text,
               org_name text, requested_at timestamptz, requested_by_name text)
language sql stable security definer set search_path = public as $$
  select l.id, n.name, s.name, s.city, s.state, o.name, l.requested_at, p.full_name
  from public.network_links l
  join public.networks n on n.id = l.network_id
  join public.organizations o on o.id = l.organization_id
  join public.schools s on s.id = l.school_id
  left join public.profiles p on p.user_id = l.requested_by
  where l.status = 'requested' and app.network_staff(l.network_id)
    and l.network_id in (with recursive under as (
                           select p_network as id
                           union
                           select c.id from public.networks c join under u on c.parent_id = u.id)
                         select id from under)
  order by l.requested_at
$$;
grant execute on function public.network_requests(uuid) to authenticated;

-- One row per active link in the network and the networks under it.
create function public.network_rollup(p_network uuid)
returns table (link_id uuid, network_name text, school_name text, city text, state text,
               org_name text, template text, share_level text, linked_at timestamptz,
               active_members int, pending_members int, hours_year numeric, hours_pending numeric,
               required numeric, meeting_required int, attendance_rate numeric, small boolean)
language plpgsql security definer set search_path = public as $$
begin
  if not (app.in_network(p_network) or app.is_platform_admin()) then
    raise exception 'not a member of this network' using errcode = '42501';
  end if;
  -- One audit row per organization whose totals were shown.
  insert into public.network_audit (network_id, organization_id, user_id, action)
  with recursive under as (
    select p_network as id
    union
    select c.id from public.networks c join under u on c.parent_id = u.id where c.status = 'active'
  )
  select l.network_id, l.organization_id, auth.uid(), 'rollup'
  from public.network_links l join under on under.id = l.network_id
  where l.status = 'active';
  return query
  with recursive under as (
    select p_network as id
    union
    select c.id from public.networks c join under u on c.parent_id = u.id where c.status = 'active'
  )
  select l.id, n.name, s.name, s.city, s.state, o.name, o.template, l.share_level, l.decided_at,
         st.active_members, st.pending_members, st.hours_year, st.hours_pending,
         st.required, st.meeting_required, st.attendance_rate, st.small
  from public.network_links l
  join under on under.id = l.network_id
  join public.networks n on n.id = l.network_id
  join public.organizations o on o.id = l.organization_id and o.status = 'active'
  join public.schools s on s.id = l.school_id and s.status = 'active'
  cross join lateral app.org_stats(o.id) st
  where l.status = 'active'
  order by s.name, o.name;
end $$;
revoke execute on function public.network_rollup(uuid) from public, anon;
grant execute on function public.network_rollup(uuid) to authenticated;

-- Names and hours, only for links the school set to 'roster'. Logged.
create function public.network_roster(p_link uuid)
returns table (full_name text, role_label text, hours_year numeric, hours_total numeric)
language plpgsql security definer set search_path = public as $$
declare l public.network_links;
begin
  select * into l from public.network_links where id = p_link;
  if l.id is null or not (app.in_network(l.network_id) or app.is_platform_admin()) then
    raise exception 'not a member of this network' using errcode = '42501';
  end if;
  if l.status <> 'active' or l.share_level <> 'roster' then
    raise exception 'this school shares totals only' using errcode = '42501';
  end if;
  perform app.network_log(l.network_id, l.organization_id, 'roster');
  return query
  select p.full_name, r.label,
         coalesce(sum(h.total_hours) filter (where h.date >= app.org_year_start(l.organization_id)), 0),
         coalesce(sum(h.total_hours), 0)
  from public.memberships m
  join public.organizations o on o.id = m.organization_id
  join public.profiles p on p.user_id = m.user_id
  left join public.org_roles r on r.template = o.template and r.role = m.role
  left join public.service_hours h on h.organization_id = m.organization_id and h.linked_user_id = m.user_id
                                   and h.status = 'approved'
  where m.organization_id = l.organization_id and m.status = 'active'
  group by m.user_id, p.full_name, r.label, r.level
  order by r.level desc nulls last, p.full_name;
end $$;
revoke execute on function public.network_roster(uuid) from public, anon;
grant execute on function public.network_roster(uuid) to authenticated;

-- ── Districts: the same totals, by lane ────────────────────────────────────

-- District admins/viewers get their schools' clubs; JROTC district accounts
-- get their schools' JROTC units. Never both from one role.
create function public.district_rollup(p_district uuid)
returns table (link_id uuid, network_name text, school_name text, city text, state text,
               org_name text, template text, share_level text, linked_at timestamptz,
               active_members int, pending_members int, hours_year numeric, hours_pending numeric,
               required numeric, meeting_required int, attendance_rate numeric, small boolean)
language plpgsql stable security definer set search_path = public as $$
declare r text;
begin
  select role into r from public.district_members where district_id = p_district and user_id = auth.uid();
  if r is null then
    raise exception 'not a member of this district' using errcode = '42501';
  end if;
  return query
  select o.id, d.name, s.name, s.city, s.state, o.name, o.template, 'rollup'::text, o.created_at,
         st.active_members, st.pending_members, st.hours_year, st.hours_pending,
         st.required, st.meeting_required, st.attendance_rate, st.small
  from public.schools s
  join public.districts d on d.id = s.district_id
  join public.organizations o on o.school_id = s.id and o.status = 'active'
  cross join lateral app.org_stats(o.id) st
  where s.district_id = p_district and s.status = 'active'
    and (case when r = 'jrotc_district' then o.template = 'jrotc' else o.template <> 'jrotc' end)
  order by s.name, o.name;
end $$;
revoke execute on function public.district_rollup(uuid) from public, anon;
grant execute on function public.district_rollup(uuid) to authenticated;
