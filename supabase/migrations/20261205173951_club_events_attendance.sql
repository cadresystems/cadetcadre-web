-- Club calendar and attendance.
--
-- Every club gets its own calendar (org_events) and attendance (org_attendance,
-- one row per member per event). JROTC keeps its own events / attendance
-- tables and pages; these tables are for clubs only.
--
-- Who can do what (levels are the club's own, see docs/ORGANIZATIONS.md):
--   * Active members see their club's calendar and their own attendance.
--   * Leaders (settings.events.manage_level, default 70) add, edit, cancel and
--     delete events, take attendance for anyone in the club, open self check-in
--     and see everyone's attendance and totals.
--   * Members check themselves in with the code a leader shows during the
--     meeting (check_in_event), while check-in is open.
--   * Oversight (school admins, district admins/viewers, platform) read only.
--   * Nobody else, including JROTC staff and other clubs, sees anything.
-- Members keep seeing their own attendance after they leave the club.

-- Per-club rule with a default, like app.hours_level().
create function app.events_level(oid uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(
    case when (o.settings #>> '{events,manage_level}') ~ '^\d{1,3}$'
         then (o.settings #>> '{events,manage_level}')::int end, 70)
  from public.organizations o where o.id = oid
$$;

create function app.events_manager(oid uuid) returns boolean
language sql stable as $$
  select app.in_org(oid, app.events_level(oid))
$$;

-- ── Tables ──────────────────────────────────────────────────────────────────

create table public.org_events (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  school_id        uuid not null references public.schools (id) on delete cascade,  -- set from the organization
  title            text not null check (length(trim(title)) between 1 and 160),
  kind             text not null default 'meeting'
                   check (kind in ('meeting', 'event', 'service', 'social', 'fundraiser', 'other')),
  starts_at        timestamptz not null,
  ends_at          timestamptz,
  all_day          boolean not null default false,
  location         text check (location is null or length(location) <= 200),
  description      text check (description is null or length(description) <= 4000),
  take_attendance  boolean not null default true,
  cancelled        boolean not null default false,
  created_by       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index on public.org_events (organization_id, starts_at);
create index on public.org_events (school_id);

create table public.org_attendance (
  event_id         uuid not null references public.org_events (id) on delete cascade,
  user_id          uuid not null references auth.users (id) on delete cascade,
  organization_id  uuid not null references public.organizations (id) on delete cascade,  -- set from the event
  status           text not null check (status in ('present', 'late', 'excused', 'absent')),
  note             text check (note is null or length(note) <= 500),
  method           text not null default 'leader' check (method in ('leader', 'self')),
  marked_by        uuid references auth.users (id) on delete set null,
  marked_at        timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index on public.org_attendance (organization_id, user_id);
create index on public.org_attendance (user_id);

-- Self check-in codes. No grants: only the functions below read or write it.
create table public.org_event_checkins (
  event_id    uuid primary key references public.org_events (id) on delete cascade,
  code        text not null,
  open_until  timestamptz not null,
  opened_by   uuid references auth.users (id) on delete set null
);

-- ── Triggers ────────────────────────────────────────────────────────────────

create function app.org_events_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tmpl text;
begin
  if tg_op = 'INSERT' then
    select template, school_id into tmpl, new.school_id
    from public.organizations where id = new.organization_id;
    if tmpl is null then
      raise exception 'organization not found';
    end if;
    if tmpl = 'jrotc' then
      raise exception 'JROTC uses the unit calendar and attendance pages' using errcode = 'P0001';
    end if;
    new.created_by := auth.uid();
    new.created_at := now();
  else
    -- An event never moves to another club or school.
    new.organization_id := old.organization_id;
    new.school_id := old.school_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger org_events_fill before insert or update on public.org_events
  for each row execute function app.org_events_fill();

create function app.org_attendance_fill() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.event_id := old.event_id;
    new.user_id := old.user_id;
  end if;
  select organization_id into new.organization_id from public.org_events where id = new.event_id;
  if new.organization_id is null then
    raise exception 'event not found';
  end if;
  -- Only people who are (or were) members of the club can have attendance.
  if not exists (select 1 from public.memberships
                 where organization_id = new.organization_id and user_id = new.user_id
                   and status in ('active', 'suspended', 'left')) then
    raise exception 'that person is not a member of this club';
  end if;
  if auth.uid() is not null then
    new.marked_by := auth.uid();
  end if;
  new.marked_at := now();
  return new;
end $$;

create trigger org_attendance_fill before insert or update on public.org_attendance
  for each row execute function app.org_attendance_fill();

-- ── Row-level security ──────────────────────────────────────────────────────

alter table public.org_events         enable row level security;
alter table public.org_attendance     enable row level security;
alter table public.org_event_checkins enable row level security;

grant select, insert, delete on public.org_events to authenticated;
grant update (title, kind, starts_at, ends_at, all_day, location, description, take_attendance, cancelled)
  on public.org_events to authenticated;
grant select, insert, delete on public.org_attendance to authenticated;
grant update (status, note) on public.org_attendance to authenticated;

create policy org_events_read on public.org_events for select to authenticated using (
  app.in_org(organization_id) or app.org_oversight(organization_id)
);
create policy org_events_create on public.org_events for insert to authenticated with check (
  app.events_manager(organization_id)
);
create policy org_events_update on public.org_events for update to authenticated
  using (app.events_manager(organization_id)) with check (app.events_manager(organization_id));
create policy org_events_delete on public.org_events for delete to authenticated using (
  app.events_manager(organization_id)
);

-- Your own attendance (also after leaving), leaders, oversight.
create policy org_attendance_read on public.org_attendance for select to authenticated using (
  (user_id = auth.uid() and app.org_school_id(organization_id) = app.my_school_id())
  or app.events_manager(organization_id)
  or app.org_oversight(organization_id)
);
-- Leaders take attendance. organization_id comes from the event (the trigger
-- fills it), so the check looks the event up.
create policy org_attendance_create on public.org_attendance for insert to authenticated with check (
  app.events_manager((select e.organization_id from public.org_events e where e.id = event_id))
);
create policy org_attendance_update on public.org_attendance for update to authenticated
  using (app.events_manager(organization_id)) with check (app.events_manager(organization_id));
create policy org_attendance_delete on public.org_attendance for delete to authenticated using (
  app.events_manager(organization_id)
);

-- ── Self check-in ───────────────────────────────────────────────────────────

-- Leaders open check-in for p_minutes (default 15, at most 4 hours) and get a
-- 6-character code to show the room. Opening again makes a new code.
create function public.open_event_checkin(p_event uuid, p_minutes int default 15)
returns table (code text, open_until timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  e public.org_events;
  c text;
  u timestamptz := now() + make_interval(mins => least(greatest(coalesce(p_minutes, 15), 1), 240));
begin
  select * into e from public.org_events where id = p_event;
  if e.id is null or not app.events_manager(e.organization_id) then
    raise exception 'only club leaders can open check-in' using errcode = '42501';
  end if;
  if e.cancelled or not e.take_attendance then
    raise exception 'this event does not take attendance' using errcode = 'P0001';
  end if;
  -- No 0/O/1/I so it reads off a screen.
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
    into c from generate_series(1, 6);
  insert into public.org_event_checkins (event_id, code, open_until, opened_by)
  values (p_event, c, u, auth.uid())
  on conflict (event_id) do update set code = excluded.code, open_until = excluded.open_until,
                                       opened_by = excluded.opened_by;
  return query select c, u;
end $$;

create function public.close_event_checkin(p_event uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.events_manager((select organization_id from public.org_events where id = p_event)) then
    raise exception 'only club leaders can close check-in' using errcode = '42501';
  end if;
  delete from public.org_event_checkins where event_id = p_event;
end $$;

-- For leaders: the open code, if any. For members: only whether it is open.
create function public.event_checkin_status(p_event uuid)
returns table (is_open boolean, code text, open_until timestamptz)
language sql stable security definer set search_path = public as $$
  select c.open_until > now(),
         case when app.events_manager(e.organization_id) then c.code end,
         c.open_until
  from public.org_events e
  left join public.org_event_checkins c on c.event_id = e.id
  where e.id = p_event and (app.in_org(e.organization_id) or app.org_oversight(e.organization_id))
$$;

-- Members check themselves in. Marked 'late' after the first 10 minutes of the
-- event. A record a leader already set is left alone.
create function public.check_in_event(p_event uuid, p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare
  e public.org_events;
  c public.org_event_checkins;
  st text;
begin
  select * into e from public.org_events where id = p_event;
  if e.id is null or not app.in_org(e.organization_id) then
    raise exception 'you are not a member of this club' using errcode = '42501';
  end if;
  select * into c from public.org_event_checkins where event_id = p_event;
  if c.event_id is null or c.open_until <= now() then
    raise exception 'check-in is closed' using errcode = 'P0001';
  end if;
  if upper(trim(coalesce(p_code, ''))) <> c.code then
    raise exception 'that code is not right' using errcode = 'P0001';
  end if;
  st := case when not e.all_day and now() > e.starts_at + interval '10 minutes' then 'late' else 'present' end;
  insert into public.org_attendance (event_id, user_id, status, method)
  values (p_event, auth.uid(), st, 'self')
  on conflict (event_id, user_id) do nothing;
  return (select status from public.org_attendance where event_id = p_event and user_id = auth.uid());
end $$;

revoke execute on function public.open_event_checkin(uuid, int), public.close_event_checkin(uuid),
  public.event_checkin_status(uuid), public.check_in_event(uuid, text) from public, anon;
grant execute on function public.open_event_checkin(uuid, int), public.close_event_checkin(uuid),
  public.event_checkin_status(uuid), public.check_in_event(uuid, text) to authenticated;

-- ── Totals ──────────────────────────────────────────────────────────────────

-- Per member, this school year (from settings.service_hours.year_start):
-- events counted are past, not cancelled, take attendance and started after
-- the member joined. rate = (present + late) / (counted - excused).
-- Leaders and oversight see everyone; members get only their own row.
create function public.org_attendance_summary(p_org uuid)
returns table (user_id uuid, full_name text, present int, late int, excused int, absent int,
               unmarked int, events int, rate numeric)
language sql stable security definer set search_path = public as $$
  with ev as (
    select e.id, e.starts_at from public.org_events e
    where e.organization_id = p_org and not e.cancelled and e.take_attendance
      and e.starts_at <= now() and e.starts_at >= app.org_year_start(p_org)
  ), per as (
    select m.user_id, p.full_name,
           count(*) filter (where a.status = 'present')::int as present,
           count(*) filter (where a.status = 'late')::int as late,
           count(*) filter (where a.status = 'excused')::int as excused,
           count(*) filter (where a.status = 'absent')::int as absent,
           count(ev.id) filter (where a.status is null)::int as unmarked,
           count(ev.id)::int as events
    from public.memberships m
    join public.profiles p on p.user_id = m.user_id
    left join ev on ev.starts_at >= coalesce(m.joined_at, m.created_at) - interval '1 day'
    left join public.org_attendance a on a.event_id = ev.id and a.user_id = m.user_id
    where m.organization_id = p_org and m.status = 'active'
      and (app.events_manager(p_org) or app.org_oversight(p_org)
           or (m.user_id = auth.uid() and app.in_org(p_org)))
    group by m.user_id, p.full_name
  )
  select user_id, full_name, present, late, excused, absent, unmarked, events,
         case when events - excused > 0 then round(100.0 * (present + late) / (events - excused), 1) end
  from per
  order by full_name
$$;
revoke execute on function public.org_attendance_summary(uuid) from public, anon;
grant execute on function public.org_attendance_summary(uuid) to authenticated;

-- Network dashboards: clubs now report an attendance rate too.
create or replace function app.org_stats(oid uuid)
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
    select coalesce(sum(here), 0) as here, coalesce(sum(marked), 0) as marked from (
      select count(*) filter (where v.value in ('present', 'late'))::numeric as here, count(*)::numeric as marked
      from public.attendance a cross join o, jsonb_each_text(a.records) v
      where o.template = 'jrotc' and a.organization_id = oid and a.date >= o.ys
      union all
      select count(*) filter (where a.status in ('present', 'late'))::numeric,
             count(*) filter (where a.status <> 'excused')::numeric
      from public.org_attendance a
      join public.org_events e on e.id = a.event_id
      cross join o
      where o.template <> 'jrotc' and a.organization_id = oid and not e.cancelled and e.starts_at >= o.ys
    ) x
  )
  select m.active, m.pending, h.approved, h.pending, o.req,
         case when m.active >= 10 and o.req is not null
              then (select count(*)::int from per where hrs >= o.req) end,
         case when m.active >= 10 and att.marked > 0
              then round(100 * att.here / att.marked, 1) end,
         m.active < 10
  from o, m, h, att
$$;
revoke execute on function app.org_stats(uuid) from public;

-- ── Realtime ────────────────────────────────────────────────────────────────

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.org_events, public.org_attendance;
  end if;
end $$;
