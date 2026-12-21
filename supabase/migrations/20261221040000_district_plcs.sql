-- District staff portal (/admin/district), part 1: JROTC PLCs (Professional
-- Learning Communities). 2026-12-21, Arthuro.
--
-- A PLC is a district-wide group that mixes instructors from different
-- schools. The district's Commander creates the groups (Group A, B, C...),
-- puts instructors in them and picks each group's leader: an instructor or
-- one of the district's own people (Commander, MPC, Staff). The leader takes
-- attendance at each meeting and writes the meeting notes. The Commander can
-- change the leader at any time.
--
-- Who sees what:
--   * the district's Commander, MPC and Staff (and anyone on a level above
--     it, through app.network_role) see every group, meeting and note;
--   * the Commander (and CadetCadre platform admins) create, rename and
--     delete groups, move instructors and change leaders;
--   * a group's leader records meetings, attendance and notes for that group;
--   * an instructor in a group sees the group, its members, its meetings and
--     notes from their own school portal (/admin/plc).
--
-- "Instructor" = an approved account with an instructor role (level 95+:
-- SAI, AI, DAI) at a school whose JROTC unit is linked (active) to the
-- district or to a level under it.
--
-- An instructor is in at most one group per district: adding them to another
-- group moves them.

-- ── Tables ─────────────────────────────────────────────────────────────────

create table public.plc_groups (
  id          uuid primary key default gen_random_uuid(),
  network_id  uuid not null references public.networks (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 80),
  description text check (description is null or length(description) <= 500),
  leader_id   uuid references auth.users (id) on delete set null,
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index plc_groups_name_unique on public.plc_groups (network_id, lower(trim(name)));
create index on public.plc_groups (leader_id);

create table public.plc_members (
  group_id   uuid not null references public.plc_groups (id) on delete cascade,
  network_id uuid not null references public.networks (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  school_id  uuid references public.schools (id) on delete cascade,
  added_by   uuid references auth.users (id) on delete set null default auth.uid(),
  added_at   timestamptz not null default now(),
  primary key (group_id, user_id),
  unique (network_id, user_id)
);
create index on public.plc_members (user_id);

create table public.plc_meetings (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.plc_groups (id) on delete cascade,
  met_on     date not null default current_date,
  topic      text check (topic is null or length(topic) <= 200),
  notes      text check (notes is null or length(notes) <= 20000),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  updated_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.plc_meetings (group_id, met_on desc);

create table public.plc_attendance (
  meeting_id uuid not null references public.plc_meetings (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  status     text not null check (status in ('present', 'absent', 'excused')),
  marked_by  uuid references auth.users (id) on delete set null default auth.uid(),
  marked_at  timestamptz not null default now(),
  primary key (meeting_id, user_id)
);

-- ── Helpers ────────────────────────────────────────────────────────────────

-- The district and every level under it.
create function app.network_and_below(p_network uuid)
returns table (id uuid)
language sql stable security definer set search_path = public as $$
  with recursive under as (
    select p_network as id
    union
    select c.id from public.networks c join under u on c.parent_id = u.id where c.status = 'active'
  )
  select id from under
$$;
revoke execute on function app.network_and_below(uuid) from public;

-- The school of an instructor (level 95+, approved) whose JROTC unit is linked
-- to the network or a level under it; null when they aren't one. Doesn't
-- depend on who is asking.
create function app.network_instructor_school(p_network uuid, p_user uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select p.school_id
  from public.profiles p
  join public.schools s on s.id = p.school_id and s.status = 'active'
  join public.network_links l on l.school_id = p.school_id and l.status = 'active'
  join public.organizations o on o.id = l.organization_id and o.template = 'jrotc' and o.status = 'active'
  where p.user_id = p_user and p.approved and not p.suspended and app.role_level(p.role) >= 95
    and l.network_id in (select id from app.network_and_below(p_network))
  limit 1
$$;
revoke execute on function app.network_instructor_school(uuid, uuid) from public;
grant execute on function app.network_instructor_school(uuid, uuid) to authenticated;

-- One of the network's own people (Commander, MPC or Staff), on it or above it.
create function app.network_person(p_network uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with recursive up as (
    select n.id, n.parent_id from public.networks n where n.id = p_network
    union
    select p.id, p.parent_id from public.networks p join up on p.id = up.parent_id
  )
  select exists (select 1 from public.network_members m join up on up.id = m.network_id where m.user_id = p_user)
$$;
revoke execute on function app.network_person(uuid, uuid) from public;
grant execute on function app.network_person(uuid, uuid) to authenticated;

create function app.plc_network(p_group uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select network_id from public.plc_groups where id = p_group
$$;
revoke execute on function app.plc_network(uuid) from public;
grant execute on function app.plc_network(uuid) to authenticated;

-- Creates groups, moves instructors and changes leaders: the Commander.
create function app.plc_manager(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app.network_admin(app.plc_network(p_group)), false)
$$;

-- Records meetings, attendance and notes: the group's leader or the Commander.
create function app.plc_leader(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.plc_groups g where g.id = p_group and g.leader_id = auth.uid())
         or app.plc_manager(p_group)
$$;

-- Sees the group: the district's people, the leader and the group's members.
create function app.plc_reader(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.in_network(app.plc_network(p_group)) or app.is_platform_admin() or app.plc_leader(p_group)
         or exists (select 1 from public.plc_members m where m.group_id = p_group and m.user_id = auth.uid())
$$;
revoke execute on function app.plc_manager(uuid), app.plc_leader(uuid), app.plc_reader(uuid) from public;
grant execute on function app.plc_manager(uuid), app.plc_leader(uuid), app.plc_reader(uuid) to authenticated;

-- ── Rules on writes ────────────────────────────────────────────────────────

-- A leader is an instructor under the district or one of its people. Groups
-- belong to JROTC levels.
create function app.plc_groups_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.networks n where n.id = new.network_id and n.kind = 'jrotc_command') then
    raise exception 'PLCs belong to a JROTC district, regiment or brigade' using errcode = 'P0001';
  end if;
  if new.leader_id is not null
     and app.network_instructor_school(new.network_id, new.leader_id) is null
     and not app.network_person(new.network_id, new.leader_id) then
    raise exception 'the leader must be an instructor at a school in the district or one of the district''s staff'
      using errcode = 'P0001';
  end if;
  new.name := trim(new.name);
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.network_id <> old.network_id then
    raise exception 'a group can''t move to another district' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger plc_groups_check before insert or update on public.plc_groups
  for each row execute function app.plc_groups_check();

-- Members are instructors at schools under the district; network_id and
-- school_id are filled in here.
create function app.plc_members_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.network_id := app.plc_network(new.group_id);
  new.school_id := app.network_instructor_school(new.network_id, new.user_id);
  if new.school_id is null then
    raise exception 'only instructors at schools in the district can join a PLC' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger plc_members_check before insert or update on public.plc_members
  for each row execute function app.plc_members_check();

create function app.plc_meetings_touch() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.group_id <> old.group_id then
    raise exception 'a meeting can''t move to another group' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger plc_meetings_touch before insert or update on public.plc_meetings
  for each row execute function app.plc_meetings_touch();

-- Attendance is for the group's members and its leader.
create function app.plc_attendance_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  select group_id into g from public.plc_meetings where id = new.meeting_id;
  if not exists (select 1 from public.plc_members m where m.group_id = g and m.user_id = new.user_id)
     and not exists (select 1 from public.plc_groups x where x.id = g and x.leader_id = new.user_id) then
    raise exception 'that person isn''t in this PLC' using errcode = 'P0001';
  end if;
  new.marked_by := auth.uid();
  new.marked_at := now();
  return new;
end $$;
create trigger plc_attendance_check before insert or update on public.plc_attendance
  for each row execute function app.plc_attendance_check();

-- ── Row level security ─────────────────────────────────────────────────────

alter table public.plc_groups     enable row level security;
alter table public.plc_members    enable row level security;
alter table public.plc_meetings   enable row level security;
alter table public.plc_attendance enable row level security;

revoke all on public.plc_groups, public.plc_members, public.plc_meetings, public.plc_attendance from anon, authenticated;
grant select, insert, delete on public.plc_groups to authenticated;
grant update (name, description, leader_id) on public.plc_groups to authenticated;
grant select, insert, delete on public.plc_members to authenticated;
grant select, insert, delete on public.plc_meetings to authenticated;
grant update (met_on, topic, notes) on public.plc_meetings to authenticated;
grant select, insert, delete on public.plc_attendance to authenticated;
-- meeting_id and user_id too, so the app can upsert a mark (the policies and
-- the trigger check the new row).
grant update (meeting_id, user_id, status) on public.plc_attendance to authenticated;

-- Uses the row's own columns, not app.plc_reader(id): during an insert ...
-- returning, a lookup of the new row by id doesn't see it yet.
create policy plc_groups_read on public.plc_groups for select to authenticated using (
  app.in_network(network_id) or app.is_platform_admin() or leader_id = auth.uid()
  or exists (select 1 from public.plc_members m where m.group_id = id and m.user_id = auth.uid()));
create policy plc_groups_insert on public.plc_groups for insert to authenticated
  with check (app.network_admin(network_id));
create policy plc_groups_update on public.plc_groups for update to authenticated
  using (app.network_admin(network_id)) with check (app.network_admin(network_id));
create policy plc_groups_delete on public.plc_groups for delete to authenticated using (app.network_admin(network_id));

create policy plc_members_read on public.plc_members for select to authenticated using (app.plc_reader(group_id));
create policy plc_members_insert on public.plc_members for insert to authenticated with check (app.plc_manager(group_id));
create policy plc_members_delete on public.plc_members for delete to authenticated using (app.plc_manager(group_id));

create policy plc_meetings_read on public.plc_meetings for select to authenticated using (app.plc_reader(group_id));
create policy plc_meetings_insert on public.plc_meetings for insert to authenticated with check (app.plc_leader(group_id));
create policy plc_meetings_update on public.plc_meetings for update to authenticated
  using (app.plc_leader(group_id)) with check (app.plc_leader(group_id));
create policy plc_meetings_delete on public.plc_meetings for delete to authenticated using (app.plc_leader(group_id));

create policy plc_attendance_read on public.plc_attendance for select to authenticated using (
  app.plc_reader((select group_id from public.plc_meetings m where m.id = meeting_id)));
create policy plc_attendance_insert on public.plc_attendance for insert to authenticated with check (
  app.plc_leader((select group_id from public.plc_meetings m where m.id = meeting_id)));
create policy plc_attendance_update on public.plc_attendance for update to authenticated
  using (app.plc_leader((select group_id from public.plc_meetings m where m.id = meeting_id)))
  with check (app.plc_leader((select group_id from public.plc_meetings m where m.id = meeting_id)));
create policy plc_attendance_delete on public.plc_attendance for delete to authenticated using (
  app.plc_leader((select group_id from public.plc_meetings m where m.id = meeting_id)));

-- Two-step rule on every public table (20261206030000_require_two_step.sql).
do $$
declare t text;
begin
  foreach t in array array['plc_groups', 'plc_members', 'plc_meetings', 'plc_attendance'] loop
    execute format('create policy require_two_step_select on public.%I as restrictive for select to authenticated using (app.two_step_ok())', t);
    execute format('create policy require_two_step_insert on public.%I as restrictive for insert to authenticated with check (app.two_step_ok())', t);
    execute format('create policy require_two_step_update on public.%I as restrictive for update to authenticated using (app.two_step_ok()) with check (app.two_step_ok())', t);
    execute format('create policy require_two_step_delete on public.%I as restrictive for delete to authenticated using (app.two_step_ok())', t);
  end loop;
end $$;

-- ── Reads with names ───────────────────────────────────────────────────────
-- Instructors at other schools can't read each other's profiles, so the
-- pages get names through these functions.

-- Who can lead or join a PLC in the district: its instructors (with their
-- school and the PLC they're in) and its own people. District people only.
create function public.district_instructors(p_network uuid)
returns table (user_id uuid, full_name text, email text, kind text, school_id uuid, school_name text,
               role_label text, group_id uuid)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (app.in_network(p_network) or app.is_platform_admin()) then
    raise exception 'only the district''s people see its instructors' using errcode = '42501';
  end if;
  return query
  select distinct on (p.user_id) p.user_id, coalesce(nullif(p.full_name, ''), u.email)::text, u.email::text, 'instructor'::text,
         s.id, s.name, coalesce(r.label, p.role), pm.group_id
  from public.network_links l
  join public.organizations o on o.id = l.organization_id and o.template = 'jrotc' and o.status = 'active'
  join public.schools s on s.id = l.school_id and s.status = 'active'
  join public.profiles p on p.school_id = s.id and p.approved and not p.suspended and app.role_level(p.role) >= 95
  join auth.users u on u.id = p.user_id
  left join public.org_roles r on r.template = 'jrotc' and r.role = p.role
  left join public.plc_members pm on pm.network_id = p_network and pm.user_id = p.user_id
  where l.status = 'active' and l.network_id in (select id from app.network_and_below(p_network))
    and app.network_sees_school(l.network_id, l.school_id)
  union all
  select m.user_id, coalesce(nullif(p.full_name, ''), u.raw_user_meta_data #>> '{profile,full_name}', u.email)::text, u.email::text,
         'district'::text, null::uuid, null::text,
         case m.role when 'network_admin' then 'Commander' when 'network_mpc' then 'Military Property Custodian'
                     else 'District Staff' end,
         null::uuid
  from public.network_members m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.user_id = m.user_id
  where m.network_id = p_network;
end $$;
revoke execute on function public.district_instructors(uuid) from public, anon;
grant execute on function public.district_instructors(uuid) to authenticated;

-- The district's groups with their leader, member count and last meeting.
create function public.plc_groups_overview(p_network uuid)
returns table (id uuid, name text, description text, leader_id uuid, leader_name text, leader_school text,
               members int, meetings int, last_met_on date)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (app.in_network(p_network) or app.is_platform_admin()) then
    raise exception 'only the district''s people see all of its PLCs' using errcode = '42501';
  end if;
  return query
  select g.id, g.name, g.description, g.leader_id,
         coalesce(nullif(lp.full_name, ''), lu.raw_user_meta_data #>> '{profile,full_name}', lu.email),
         ls.name,
         (select count(*)::int from public.plc_members m where m.group_id = g.id),
         (select count(*)::int from public.plc_meetings x where x.group_id = g.id),
         (select max(x.met_on) from public.plc_meetings x where x.group_id = g.id)
  from public.plc_groups g
  left join auth.users lu on lu.id = g.leader_id
  left join public.profiles lp on lp.user_id = g.leader_id
  left join public.schools ls on ls.id = lp.school_id
  where g.network_id = p_network
  order by lower(g.name);
end $$;
revoke execute on function public.plc_groups_overview(uuid) from public, anon;
grant execute on function public.plc_groups_overview(uuid) to authenticated;

-- One group: its people (leader first) and what the caller may do.
create function public.plc_group_people(p_group uuid)
returns table (user_id uuid, full_name text, school_name text, role_label text, is_leader boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not app.plc_reader(p_group) then
    raise exception 'you aren''t part of this PLC' using errcode = '42501';
  end if;
  return query
  select x.user_id, x.full_name, x.school_name, x.role_label, x.is_leader from (
    select g.leader_id as user_id,
           coalesce(nullif(p.full_name, ''), u.raw_user_meta_data #>> '{profile,full_name}', u.email) as full_name,
           s.name as school_name,
           case when p.user_id is not null and app.role_level(p.role) >= 95 then coalesce(r.label, p.role)
                else 'District Staff' end as role_label,
           true as is_leader
    from public.plc_groups g
    join auth.users u on u.id = g.leader_id
    left join public.profiles p on p.user_id = g.leader_id
    left join public.schools s on s.id = p.school_id
    left join public.org_roles r on r.template = 'jrotc' and r.role = p.role
    where g.id = p_group
    union all
    select m.user_id, coalesce(nullif(p.full_name, ''), u.email), s.name, coalesce(r.label, p.role), false
    from public.plc_members m
    join public.plc_groups g on g.id = m.group_id
    join auth.users u on u.id = m.user_id
    left join public.profiles p on p.user_id = m.user_id
    left join public.schools s on s.id = m.school_id
    left join public.org_roles r on r.template = 'jrotc' and r.role = p.role
    where m.group_id = p_group and m.user_id is distinct from g.leader_id
  ) x
  order by x.is_leader desc, lower(x.full_name);
end $$;
revoke execute on function public.plc_group_people(uuid) from public, anon;
grant execute on function public.plc_group_people(uuid) to authenticated;

-- The PLCs the caller leads or is in (for the school portal), with what they
-- may do in each.
create function public.my_plcs()
returns table (id uuid, name text, network_id uuid, network_name text, is_leader boolean, can_manage boolean)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, g.network_id, n.name, g.leader_id = auth.uid(), app.network_admin(g.network_id)
  from public.plc_groups g
  join public.networks n on n.id = g.network_id and n.status = 'active'
  where g.leader_id = auth.uid()
     or exists (select 1 from public.plc_members m where m.group_id = g.id and m.user_id = auth.uid())
  order by n.name, lower(g.name)
$$;
revoke execute on function public.my_plcs() from public, anon;
grant execute on function public.my_plcs() to authenticated;

-- Adds instructors to a group, moving them out of another group of the same
-- district. Commander only. Returns how many moved.
create function public.plc_add_members(p_group uuid, p_users uuid[])
returns int
language plpgsql security definer set search_path = public as $$
declare nid uuid := app.plc_network(p_group); moved int;
begin
  if nid is null or not app.network_admin(nid) then
    raise exception 'only the district''s commander can change PLC groups' using errcode = '42501';
  end if;
  delete from public.plc_members where network_id = nid and user_id = any(p_users) and group_id <> p_group;
  get diagnostics moved = row_count;
  insert into public.plc_members (group_id, network_id, user_id, added_by)
  select p_group, nid, u, auth.uid() from unnest(p_users) u
  on conflict (group_id, user_id) do nothing;
  return moved;
end $$;
revoke execute on function public.plc_add_members(uuid, uuid[]) from public, anon;
grant execute on function public.plc_add_members(uuid, uuid[]) to authenticated;

notify pgrst, 'reload config';
