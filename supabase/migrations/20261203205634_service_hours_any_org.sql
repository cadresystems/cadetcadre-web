-- Service hours for any organization.
--
-- service_hours rows now belong to an organization (JROTC, NHS, Key Club…).
-- Each organization sets its own rules in organizations.settings:
--   {"service_hours": {"required": 20, "year_start": "08-01",
--                      "submit_level": 1, "approve_level": 70}}
-- Defaults keep today's JROTC behavior (command 45+ submit their own, staff
-- 70+ review); clubs default to every member submitting and officers (70+)
-- reviewing. Nobody approves their own hours.

alter table public.service_hours
  add column description  text check (description is null or length(description) <= 2000),
  add column contact_email text check (contact_email is null or length(contact_email) <= 200),
  add column review_note  text check (review_note is null or length(review_note) <= 1000);

-- Per-organization rule with a template default.
create function app.hours_level(oid uuid, kind text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(
    case when (o.settings #>> array['service_hours', kind]) ~ '^\d{1,3}$'
         then (o.settings #>> array['service_hours', kind])::int end,
    case kind
      when 'submit_level'  then case when o.template = 'jrotc' then 45 else 1 end
      when 'approve_level' then 70
    end)
  from public.organizations o where o.id = oid
$$;

-- organization_id: the one sent (an organization at the caller's school), or the school's JROTC program.
drop trigger set_jrotc_org on public.service_hours;

create function app.service_hours_fill() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.organization_id := coalesce(new.organization_id, app.jrotc_org_id(new.school_id));
    if app.org_school_id(new.organization_id) is distinct from new.school_id then
      raise exception 'that organization is not at this school';
    end if;
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.review_note := null;
    return new;
  end if;

  -- Reviews: stamp who and when; nobody reviews their own hours.
  if new.status is distinct from old.status then
    if auth.uid() is not null and old.linked_user_id = auth.uid() and not app.is_platform_admin() then
      raise exception 'you cannot review your own service hours';
    end if;
    new.reviewed_by := case when new.status = 'pending' then null else auth.uid() end;
    new.reviewed_at := case when new.status = 'pending' then null else now() end;
  else
    new.reviewed_by := old.reviewed_by;
    new.reviewed_at := old.reviewed_at;
  end if;
  return new;
end $$;

create trigger service_hours_fill before insert or update on public.service_hours
  for each row execute function app.service_hours_fill();

grant update (review_note) on public.service_hours to authenticated;

drop policy service_hours_read   on public.service_hours;
drop policy service_hours_create on public.service_hours;
drop policy service_hours_update on public.service_hours;
drop policy service_hours_delete on public.service_hours;

-- Your own hours (even after you leave), reviewers, school admins, district, platform.
create policy service_hours_read on public.service_hours for select to authenticated using (
  (linked_user_id = auth.uid() and school_id = app.my_school_id())
  or app.in_org(organization_id, app.hours_level(organization_id, 'approve_level'))
  or app.org_oversight(organization_id)
);
create policy service_hours_create on public.service_hours for insert to authenticated with check (
  status = 'pending'
  and app.in_org(coalesce(organization_id, app.jrotc_org_id(school_id)),
                 app.hours_level(coalesce(organization_id, app.jrotc_org_id(school_id)), 'submit_level'))
  and (linked_user_id = auth.uid()
       or app.in_org(coalesce(organization_id, app.jrotc_org_id(school_id)),
                     app.hours_level(coalesce(organization_id, app.jrotc_org_id(school_id)), 'approve_level')))
);
create policy service_hours_update on public.service_hours for update to authenticated
  using (app.in_org(organization_id, app.hours_level(organization_id, 'approve_level')))
  with check (app.in_org(organization_id, app.hours_level(organization_id, 'approve_level')));
-- Reviewers delete any entry; members withdraw their own while it is pending.
create policy service_hours_delete on public.service_hours for delete to authenticated using (
  app.in_org(organization_id, app.hours_level(organization_id, 'approve_level'))
  or (linked_user_id = auth.uid() and status = 'pending' and school_id = app.my_school_id())
);

-- Totals per member for reviewers: approved and pending hours this school
-- year (from settings year_start, default Aug 1) and overall.
create function public.org_hours_summary(p_org uuid)
returns table (user_id uuid, full_name text, approved_year numeric, pending_year numeric,
               approved_total numeric, required numeric, entries int)
language sql stable security definer set search_path = public as $$
  with o as (
    select id, settings,
           coalesce(nullif(settings #>> '{service_hours,year_start}', ''), '08-01') as ys,
           case when (settings #>> '{service_hours,required}') ~ '^\d{1,4}(\.\d+)?$'
                then (settings #>> '{service_hours,required}')::numeric end as req
    from public.organizations where id = p_org
  ), start as (
    select case when to_date(extract(year from current_date)::int || '-' || o.ys, 'YYYY-MM-DD') <= current_date
                then to_date(extract(year from current_date)::int || '-' || o.ys, 'YYYY-MM-DD')
                else to_date((extract(year from current_date)::int - 1) || '-' || o.ys, 'YYYY-MM-DD') end as d
    from o
  )
  select m.user_id, p.full_name,
         coalesce(sum(h.total_hours) filter (where h.status = 'approved' and h.date >= start.d), 0),
         coalesce(sum(h.total_hours) filter (where h.status = 'pending' and h.date >= start.d), 0),
         coalesce(sum(h.total_hours) filter (where h.status = 'approved'), 0),
         o.req,
         count(h.id)::int
  from o, start, public.memberships m
  join public.profiles p on p.user_id = m.user_id
  left join public.service_hours h on h.organization_id = m.organization_id and h.linked_user_id = m.user_id
  where m.organization_id = p_org and m.status = 'active'
    and (app.in_org(p_org, app.hours_level(p_org, 'approve_level')) or app.org_oversight(p_org))
  group by m.user_id, p.full_name, o.req
  order by p.full_name
$$;
grant execute on function public.org_hours_summary(uuid) to authenticated;

-- Lets the app know whether to show school-admin tools.
create function public.is_school_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select app.is_school_admin(app.my_school_id())
$$;
grant execute on function public.is_school_admin() to authenticated;
