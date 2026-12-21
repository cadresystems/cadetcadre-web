-- District staff portal, part 4: the Army annual compliance checklist.
-- 2026-12-21, Arthuro.
--
-- One checklist per Army unit (school) per school year. The district sets up
-- the year's items (/admin/district/compliance); every Army unit under the
-- district starts that year blank. Items can be added at any time.
--
-- Each item says who checks it off:
--   unit      the unit: its SAI and AI, and cadets whose role has the new
--             "Work on the compliance checklist" permission (Battalion
--             Commander has it through Administrator; instructors can give
--             it to others in Roles & Permissions)
--   district  the district's Commander, MPC or Staff only
--   either    both
-- The district sees every unit's progress all along.
--
-- school_year is the year the school year starts (2026 = SY 2026-27).

-- ── New role permission ────────────────────────────────────────────────────
-- Keep in sync with PERMISSIONS in src/lib/permissions.js.
create or replace function app.permission_keys() returns text[]
language sql immutable as $$
  select array[
    'administrator', 'manage_settings', 'manage_roles', 'manage_clubs',
    'approve_members', 'assign_roles', 'remove_members',
    'view_roster', 'edit_members', 'view_private_info',
    'post_announcements', 'send_messages', 'publish_newsletters',
    'manage_events', 'take_attendance', 'view_attendance',
    'manage_service_hours', 'manage_awards', 'run_boards', 'manage_teams', 'write_logs',
    'work_compliance',
    'manage_supply', 'manage_fundraisers',
    'edit_website', 'manage_photos', 'manage_documents',
    'view_stats', 'view_activity_log']
$$;

-- ── Who is who ─────────────────────────────────────────────────────────────

-- An active Army school whose JROTC unit is linked to the network or a level
-- under it.
create function app.army_unit_under(p_network uuid, p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.network_links l
    join public.organizations o on o.id = l.organization_id and o.template = 'jrotc' and o.status = 'active'
    join public.schools s on s.id = l.school_id and s.status = 'active' and s.branch = 'army'
    where l.school_id = p_school and l.status = 'active'
      and l.network_id in (select id from app.network_and_below(p_network)))
$$;
revoke execute on function app.army_unit_under(uuid, uuid) from public;
grant execute on function app.army_unit_under(uuid, uuid) to authenticated;

-- The caller works on their own unit's checklist: an instructor (95+) or a
-- role with work_compliance, at school p_school.
create function app.compliance_unit_worker(p_school uuid) returns boolean
language sql stable as $$
  select p_school is not null and p_school = app.my_school_id()
     and (coalesce(app.my_level(), 0) >= 95 or app.can(p_school, 'work_compliance'))
$$;
grant execute on function app.compliance_unit_worker(uuid) to authenticated;

-- The caller can see the network's checklist items: its own people, or a
-- unit worker at an Army school under it.
create function app.compliance_reader(p_network uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select app.in_network(p_network)
      or (app.compliance_unit_worker(app.my_school_id()) and app.army_unit_under(p_network, app.my_school_id()))
$$;
revoke execute on function app.compliance_reader(uuid) from public;
grant execute on function app.compliance_reader(uuid) to authenticated;

-- ── Items ──────────────────────────────────────────────────────────────────

create table public.compliance_items (
  id          uuid primary key default gen_random_uuid(),
  network_id  uuid not null references public.networks (id) on delete cascade,
  school_year int not null check (school_year between 2020 and 2100),
  section     text check (section is null or length(section) <= 80),
  title       text not null check (length(trim(title)) between 1 and 200),
  details     text check (details is null or length(details) <= 1000),
  checked_by  text not null default 'unit' check (checked_by in ('unit', 'district', 'either')),
  sort        int not null default 0,
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create unique index compliance_items_title on public.compliance_items (network_id, school_year, lower(trim(title)));
create index on public.compliance_items (network_id, school_year, sort);

create function app.compliance_items_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.networks n where n.id = new.network_id and n.kind = 'jrotc_command') then
    raise exception 'checklists belong to a JROTC district' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and (new.network_id <> old.network_id or new.school_year <> old.school_year) then
    raise exception 'an item stays in its district and year' using errcode = 'P0001';
  end if;
  new.title := trim(new.title);
  new.section := nullif(trim(coalesce(new.section, '')), '');
  new.details := nullif(trim(coalesce(new.details, '')), '');
  return new;
end $$;
create trigger compliance_items_check before insert or update on public.compliance_items
  for each row execute function app.compliance_items_check();

alter table public.compliance_items enable row level security;
revoke all on public.compliance_items from anon, authenticated;
grant select, insert, update, delete on public.compliance_items to authenticated;

create policy compliance_items_read on public.compliance_items for select to authenticated
  using (app.compliance_reader(network_id));
create policy compliance_items_insert on public.compliance_items for insert to authenticated
  with check (app.in_network(network_id));
create policy compliance_items_update on public.compliance_items for update to authenticated
  using (app.in_network(network_id)) with check (app.in_network(network_id));
create policy compliance_items_delete on public.compliance_items for delete to authenticated
  using (app.in_network(network_id));

create policy require_two_step_select on public.compliance_items as restrictive for select to authenticated using (app.two_step_ok());
create policy require_two_step_insert on public.compliance_items as restrictive for insert to authenticated with check (app.two_step_ok());
create policy require_two_step_update on public.compliance_items as restrictive for update to authenticated using (app.two_step_ok()) with check (app.two_step_ok());
create policy require_two_step_delete on public.compliance_items as restrictive for delete to authenticated using (app.two_step_ok());

-- ── Checks (a unit's answers) ──────────────────────────────────────────────

create table public.compliance_checks (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.compliance_items (id) on delete cascade,
  school_id   uuid not null references public.schools (id) on delete cascade,
  network_id  uuid not null references public.networks (id) on delete cascade,
  checked_by  text not null default 'unit',
  done        boolean not null default false,
  note        text check (note is null or length(note) <= 500),
  updated_by  uuid references auth.users (id) on delete set null,
  updated_at  timestamptz not null default now(),
  done_by     uuid references auth.users (id) on delete set null,
  done_at     timestamptz,
  unique (item_id, school_id)
);
create index on public.compliance_checks (network_id, school_id);

-- Copies the item's district and who-checks onto the row (so the policies
-- can use the row's own columns) and stamps who changed it.
create function app.compliance_checks_stamp() returns trigger
language plpgsql security definer set search_path = public, app as $$
declare it public.compliance_items;
begin
  select * into it from public.compliance_items where id = new.item_id;
  if it.id is null then
    raise exception 'no such checklist item' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and (new.item_id <> old.item_id or new.school_id <> old.school_id) then
    raise exception 'a check stays on its item and unit' using errcode = 'P0001';
  end if;
  if not app.army_unit_under(it.network_id, new.school_id) then
    raise exception 'the checklist is for the district''s Army units' using errcode = 'P0001';
  end if;
  new.network_id := it.network_id;
  new.checked_by := it.checked_by;
  new.note := nullif(trim(coalesce(new.note, '')), '');
  new.updated_by := auth.uid();
  new.updated_at := now();
  if new.done and (tg_op = 'INSERT' or not old.done) then
    new.done_by := auth.uid();
    new.done_at := now();
  elsif not new.done then
    new.done_by := null;
    new.done_at := null;
  end if;
  return new;
end $$;
create trigger compliance_checks_stamp before insert or update on public.compliance_checks
  for each row execute function app.compliance_checks_stamp();

-- The district's people for any unit under them; the unit's own workers.
-- Who may tick an item depends on its checked_by.
create function app.compliance_can_check(p_network uuid, p_school uuid, p_by text) returns boolean
language sql stable security definer set search_path = public, app as $$
  select (p_by in ('district', 'either') and app.in_network(p_network) and app.army_unit_under(p_network, p_school))
      or (p_by in ('unit', 'either') and app.compliance_unit_worker(p_school) and app.army_unit_under(p_network, p_school))
$$;
revoke execute on function app.compliance_can_check(uuid, uuid, text) from public;
grant execute on function app.compliance_can_check(uuid, uuid, text) to authenticated;

alter table public.compliance_checks enable row level security;
revoke all on public.compliance_checks from anon, authenticated;
grant select, insert, update, delete on public.compliance_checks to authenticated;

create policy compliance_checks_read on public.compliance_checks for select to authenticated using (
  (app.in_network(network_id) and app.army_unit_under(network_id, school_id))
  or app.compliance_unit_worker(school_id));
-- The trigger fills network_id and checked_by before these run.
create policy compliance_checks_insert on public.compliance_checks for insert to authenticated
  with check (app.compliance_can_check(network_id, school_id, checked_by));
create policy compliance_checks_update on public.compliance_checks for update to authenticated
  using (app.compliance_can_check(network_id, school_id, checked_by))
  with check (app.compliance_can_check(network_id, school_id, checked_by));
create policy compliance_checks_delete on public.compliance_checks for delete to authenticated
  using (app.compliance_can_check(network_id, school_id, checked_by));

create policy require_two_step_select on public.compliance_checks as restrictive for select to authenticated using (app.two_step_ok());
create policy require_two_step_insert on public.compliance_checks as restrictive for insert to authenticated with check (app.two_step_ok());
create policy require_two_step_update on public.compliance_checks as restrictive for update to authenticated using (app.two_step_ok()) with check (app.two_step_ok());
create policy require_two_step_delete on public.compliance_checks as restrictive for delete to authenticated using (app.two_step_ok());

-- When an item's who-checks changes, its checks follow.
create function app.compliance_items_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.compliance_checks set checked_by = new.checked_by where item_id = new.id;
  return null;
end $$;
create trigger compliance_items_sync after update of checked_by on public.compliance_items
  for each row execute function app.compliance_items_sync();

-- ── Reading ────────────────────────────────────────────────────────────────

-- The district's Army units and their progress for a year.
create function public.district_compliance(p_network uuid, p_year int)
returns table (school_id uuid, school_name text, items int, done int, last_update timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not app.in_network(p_network) then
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
revoke execute on function public.district_compliance(uuid, int) from public, anon;
grant execute on function public.district_compliance(uuid, int) to authenticated;

-- The districts (and regiments) over the caller's own Army unit whose
-- checklist they work on.
create function public.my_compliance_districts()
returns table (network_id uuid, name text, level text)
language sql stable security definer set search_path = public, app as $$
  select n.id, n.name, n.level from public.networks n
  where n.kind = 'jrotc_command' and n.status = 'active' and n.level in ('district', 'regiment')
    and app.compliance_unit_worker(app.my_school_id())
    and app.army_unit_under(n.id, app.my_school_id())
  order by n.name
$$;
revoke execute on function public.my_compliance_districts() from public, anon;
grant execute on function public.my_compliance_districts() to authenticated;

-- Names of the people who ticked or changed checks the caller can see.
create function public.compliance_people(p_ids uuid[])
returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = public as $$
  select u.id, coalesce(nullif(p.full_name, ''), u.raw_user_meta_data #>> '{profile,full_name}', 'Someone')::text
  from auth.users u left join public.profiles p on p.user_id = u.id
  where u.id = any(p_ids)
    and exists (select 1 from public.compliance_checks c
                where (c.done_by = u.id or c.updated_by = u.id)
                  and ((app.in_network(c.network_id) and app.army_unit_under(c.network_id, c.school_id))
                       or app.compliance_unit_worker(c.school_id)))
$$;
revoke execute on function public.compliance_people(uuid[]) from public, anon;
grant execute on function public.compliance_people(uuid[]) to authenticated;

notify pgrst, 'reload config';
