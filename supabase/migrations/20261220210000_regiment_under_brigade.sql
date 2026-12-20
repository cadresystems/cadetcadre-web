-- A regiment or district goes under any brigade, and a brigade under any
-- national organization, whatever their branches (2026-12-20). An all-branch
-- regiment under an Army brigade is normal.
--
-- A level's branch now narrows what the people above see: an Army-only
-- brigade sees only the Army units under it, even through an all-branch
-- regiment that also holds Navy units. Its people only ever see the schools
-- of the branch it is for.

create or replace function app.network_parent_problem(p_kind text, p_level text, p_branch text, p_parent uuid) returns text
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
  end if;
  return '';
end $$;

-- Which branches the caller sees at each network they reach: the narrowest
-- branch on the way down from a network they belong to (null = all).
create function app.my_network_scopes()
returns table (network_id uuid, scope text)
language sql stable security definer set search_path = public as $$
  with recursive reach as (
    select m.network_id, n.branch as scope
    from public.network_members m
    join public.networks n on n.id = m.network_id and n.status = 'active'
    where m.user_id = auth.uid()
    union
    select c.id, coalesce(r.scope, c.branch)
    from reach r
    join public.networks c on c.parent_id = r.network_id and c.status = 'active'
  )
  select network_id, scope from reach
$$;
revoke execute on function app.my_network_scopes() from public;

-- May the caller see this school through this network?
create function app.network_sees_school(p_network uuid, p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.is_platform_admin() or exists (
    select 1 from app.my_network_scopes() r
    left join public.schools s on s.id = p_school
    where r.network_id = p_network and (r.scope is null or r.scope = s.branch))
$$;
revoke execute on function app.network_sees_school(uuid, uuid) from public;
grant execute on function app.network_sees_school(uuid, uuid) to authenticated;

drop policy network_links_read on public.network_links;
create policy network_links_read on public.network_links for select to authenticated using (
  (app.in_network(network_id) and app.network_sees_school(network_id, school_id))
  or app.org_link_manager(organization_id) or app.is_platform_admin()
);

create or replace function public.network_rollup(p_network uuid)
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
  where l.status = 'active' and app.network_sees_school(l.network_id, l.school_id);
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
  where l.status = 'active' and app.network_sees_school(l.network_id, l.school_id)
  order by s.name, o.name;
end $$;

create or replace function public.network_roster(p_link uuid)
returns table (full_name text, role_label text, hours_year numeric, hours_total numeric)
language plpgsql security definer set search_path = public as $$
declare l public.network_links;
begin
  select * into l from public.network_links where id = p_link;
  if l.id is null or not ((app.in_network(l.network_id) and app.network_sees_school(l.network_id, l.school_id))
                          or app.is_platform_admin()) then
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
