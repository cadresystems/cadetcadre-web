-- "Who can see this": everyone who can open a network's dashboard. That is
-- its own people plus the people of every level above it, since a level sees
-- everything under it (app.my_network_roles). scope is the branch a person
-- from above is limited to here (null = all), the same rule as
-- app.my_network_scopes(): the highest one-branch level on the way down wins.
create function public.network_viewers(p_network uuid)
returns table (full_name text, email text, role text, via_id uuid, via_name text, via_level text,
               via_kind text, steps int, scope text)
language sql stable security definer set search_path = public as $$
  with recursive up as (
    select n.id, n.parent_id, 0 as steps, n.branch as scope
    from public.networks n where n.id = p_network
    union all
    select p.id, p.parent_id, u.steps + 1, coalesce(p.branch, u.scope)
    from up u join public.networks p on p.id = u.parent_id and p.status = 'active'
    where u.steps < 20
  )
  select coalesce(nullif(pr.full_name, ''), u.raw_user_meta_data #>> '{profile,full_name}'), u.email::text,
         m.role, n.id, n.name, n.level, n.kind, up.steps, up.scope
  from up
  join public.networks n on n.id = up.id
  join public.network_members m on m.network_id = up.id
  join auth.users u on u.id = m.user_id
  left join public.profiles pr on pr.user_id = m.user_id
  where app.in_network(p_network) or app.is_platform_admin()
  order by up.steps desc, case m.role when 'network_admin' then 1 when 'network_staff' then 2 else 3 end, u.email
$$;
revoke execute on function public.network_viewers(uuid) from public, anon;
grant execute on function public.network_viewers(uuid) to authenticated;
