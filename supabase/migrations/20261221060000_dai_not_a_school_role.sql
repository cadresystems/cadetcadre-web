-- The District Army Instructor (DAI) is not a school role: DAIs work above the
-- schools, in the district portal (/admin/district, network roles). So a
-- school's JROTC program no longer gets a "District Army Instructor (DAI)"
-- role in its role list (setup wizard, Roles and permissions).
--
-- public.org_roles keeps the role so any existing account that still holds
-- it keeps working; such a school also keeps its row until that account's
-- role changes. Only unused rows are removed.

create or replace function app.seed_organization_roles(p_org uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.organization_roles (organization_id, school_id, role, label, level, permissions, builtin, sort)
  select o.id, o.school_id, r.role, r.label, r.level, app.default_role_permissions(o.template, r.role), true, r.sort
  from public.organizations o
  join public.org_roles r on r.template = o.template
  where o.id = p_org
    and r.role <> 'district_army_instructor'
  on conflict do nothing
$$;

delete from public.organization_roles r
where r.role = 'district_army_instructor'
  and not exists (
    select 1 from public.profiles p
    where p.school_id = r.school_id and p.role = 'district_army_instructor'
  );
