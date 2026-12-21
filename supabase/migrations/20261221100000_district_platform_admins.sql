-- District staff portal: CadetCadre platform admins.
-- 2026-12-21, Arthuro.
--
-- The district portal lists every district for a platform admin (my_networks
-- shows them as its Commander), but the compliance checklist and the policy
-- letters only let the district's own people in, so those pages failed with
-- 403 for an admin who isn't on the district. Platform admins now act as the
-- district there.
--
-- Personnel files stay private: DD 3200s and certificates are still only for
-- the district's own Commander, MPC and Staff. The portal tells an admin to
-- add themselves to the district to see those (district_is_member below).

-- The district's people, or a CadetCadre platform admin.
create function app.district_person(p_network uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select app.in_network(p_network) or app.is_platform_admin()
$$;
revoke execute on function app.district_person(uuid) from public;
grant execute on function app.district_person(uuid) to authenticated;

-- Whether the caller is one of the district's own people (Commander, MPC,
-- Staff, on it or above it), for the portal's personnel pages.
create function public.district_is_member(p_network uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select app.in_network(p_network)
$$;
revoke execute on function public.district_is_member(uuid) from public, anon;
grant execute on function public.district_is_member(uuid) to authenticated;

-- ── Compliance checklist ──────────────────────────────────────────────────

create or replace function app.compliance_reader(p_network uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select app.district_person(p_network)
      or (app.compliance_unit_worker(app.my_school_id()) and app.army_unit_under(p_network, app.my_school_id()))
$$;

create or replace function app.compliance_can_check(p_network uuid, p_school uuid, p_by text) returns boolean
language sql stable security definer set search_path = public, app as $$
  select (p_by in ('district', 'either') and app.district_person(p_network) and app.army_unit_under(p_network, p_school))
      or (p_by in ('unit', 'either') and app.compliance_unit_worker(p_school) and app.army_unit_under(p_network, p_school))
$$;

drop policy compliance_items_insert on public.compliance_items;
drop policy compliance_items_update on public.compliance_items;
drop policy compliance_items_delete on public.compliance_items;
create policy compliance_items_insert on public.compliance_items for insert to authenticated
  with check (app.district_person(network_id));
create policy compliance_items_update on public.compliance_items for update to authenticated
  using (app.district_person(network_id)) with check (app.district_person(network_id));
create policy compliance_items_delete on public.compliance_items for delete to authenticated
  using (app.district_person(network_id));

drop policy compliance_checks_read on public.compliance_checks;
create policy compliance_checks_read on public.compliance_checks for select to authenticated using (
  (app.district_person(network_id) and app.army_unit_under(network_id, school_id))
  or app.compliance_unit_worker(school_id));

create or replace function public.district_compliance(p_network uuid, p_year int)
returns table (school_id uuid, school_name text, items int, done int, last_update timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not app.district_person(p_network) then
    raise exception 'only the district''s people see every unit''s checklist' using errcode = '42501';
  end if;
  return query
  select s.id, s.name,
         (select count(*)::int from public.compliance_items i where i.network_id = p_network and i.school_year = p_year),
         (select count(*)::int from public.compliance_checks c join public.compliance_items i on i.id = c.item_id
           where c.school_id = s.id and c.done and i.network_id = p_network and i.school_year = p_year),
         (select max(c.updated_at) from public.compliance_checks c join public.compliance_items i on i.id = c.item_id
           where c.school_id = s.id and i.network_id = p_network and i.school_year = p_year)
  from public.schools s
  where app.army_unit_under(p_network, s.id) and app.network_sees_school(p_network, s.id)
  order by s.name;
end $$;

create or replace function public.compliance_people(p_ids uuid[])
returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = public as $$
  select u.id, coalesce(nullif(p.full_name, ''), u.raw_user_meta_data #>> '{profile,full_name}', 'Someone')::text
  from auth.users u left join public.profiles p on p.user_id = u.id
  where u.id = any(p_ids)
    and exists (select 1 from public.compliance_checks c
                where (c.done_by = u.id or c.updated_by = u.id)
                  and ((app.district_person(c.network_id) and app.army_unit_under(c.network_id, c.school_id))
                       or app.compliance_unit_worker(c.school_id)))
$$;

-- ── Policy letters and MOIs ───────────────────────────────────────────────
-- (Uploading already allowed platform admins through app.network_admin.)

create or replace function app.district_doc_visible(p_network uuid, p_visibility text) returns boolean
language sql stable security definer set search_path = public, app as $$
  select app.district_person(p_network)
      or (app.my_role() is not null
          and app.school_under_network(p_network, app.my_school_id())
          and case p_visibility
                when 'everyone' then true
                when 'instructors' then coalesce(app.my_level(), 0) >= 95
                when 'sai' then coalesce(app.my_level(), 0) >= 100
                else false end)
$$;

drop policy district_doc_versions_read on public.district_doc_versions;
create policy district_doc_versions_read on public.district_doc_versions for select to authenticated using (
  app.district_person(network_id)
  or exists (select 1 from public.district_docs d
             where d.id = doc_id and d.current_version_id = district_doc_versions.id
               and app.district_doc_visible(d.network_id, d.visibility)));

create or replace function public.district_doc_list(p_network uuid default null)
returns table (id uuid, network_id uuid, network_name text, kind text, number text, title text, visibility text,
               version_id uuid, version int, file_name text, uploaded_at timestamptz, versions int)
language sql stable security definer set search_path = public, app as $$
  select d.id, d.network_id, n.name, d.kind, d.number, d.title, d.visibility,
         v.id, v.version, v.file_name, v.uploaded_at,
         case when app.district_person(d.network_id)
              then (select count(*)::int from public.district_doc_versions x where x.doc_id = d.id) else 1 end
  from public.district_docs d
  join public.networks n on n.id = d.network_id
  left join public.district_doc_versions v on v.id = d.current_version_id
  -- No district given (the school portal): only districts over the caller's school.
  where (d.network_id = p_network or (p_network is null and app.school_under_network(d.network_id, app.my_school_id())))
    and app.district_doc_visible(d.network_id, d.visibility)
    and app.two_step_ok()
  order by v.uploaded_at desc nulls last, d.created_at desc
$$;

notify pgrst, 'reload config';
