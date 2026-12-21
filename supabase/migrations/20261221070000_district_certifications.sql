-- District staff portal, part 3: instructor certifications with reminder emails.
-- 2026-12-21, Arthuro.
--
-- An instructor uploads their certificates with an expiration date from their
-- school portal (/admin/certifications):
--   * first_aid    First Aid / CPR / AED (every branch)
--   * good_teacher Good Teacher Certificate (Army units only)
-- Only they and their district's Commander, MPC and Staff can see them
-- (/admin/district/certifications), the same as the DD 3200. Files go through
-- the private-file path from part 2 (kind 'cert').
--
-- Each upload is kept. The CURRENT certificate of a type is the one that
-- expires last, so uploading a renewal quietly replaces the old one, and the
-- old one gets no more reminders.
--
-- Reminders: the Worker's daily cron asks cert_reminders_due() for current
-- certificates expiring within 90 days (then 30 days) that haven't had that
-- reminder yet, emails the instructor AND the staff of each district or
-- regiment over their school, then calls mark_cert_reminded(). A certificate
-- uploaded with less than 30 days left gets only the 30-day email.

create table public.instructor_certs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  school_id    uuid references public.schools (id) on delete set null,
  cert_type    text not null check (cert_type in ('first_aid', 'good_teacher')),
  issued_on    date,
  expires_on   date not null,
  file_key     text not null,
  file_name    text not null check (length(file_name) between 1 and 200),
  bytes        int check (bytes >= 0),
  content_type text,
  uploaded_at  timestamptz not null default now(),
  reminded_90_at timestamptz,
  reminded_30_at timestamptz,
  check (issued_on is null or issued_on <= expires_on),
  check (expires_on between date '2000-01-01' and date '2100-01-01')
);
create index on public.instructor_certs (user_id, cert_type, expires_on desc);
create index on public.instructor_certs (expires_on);

create function app.instructor_certs_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare br text;
begin
  new.user_id := auth.uid();
  new.uploaded_at := now();
  new.reminded_90_at := null;
  new.reminded_30_at := null;
  select p.school_id, s.branch into new.school_id, br
  from public.profiles p left join public.schools s on s.id = p.school_id
  where p.user_id = new.user_id;
  if new.file_key not like 'private/' || new.user_id::text || '/cert/%' then
    raise exception 'upload the file first' using errcode = 'P0001';
  end if;
  if new.cert_type = 'good_teacher' and br is distinct from 'army' then
    raise exception 'the Good Teacher Certificate is for Army units only' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger instructor_certs_check before insert on public.instructor_certs
  for each row execute function app.instructor_certs_check();

alter table public.instructor_certs enable row level security;
revoke all on public.instructor_certs from anon, authenticated;
grant select, insert, delete on public.instructor_certs to authenticated;

create policy instructor_certs_read on public.instructor_certs for select to authenticated
  using (user_id = auth.uid() or app.district_sees_instructor(user_id));
create policy instructor_certs_insert on public.instructor_certs for insert to authenticated
  with check (user_id = auth.uid() and coalesce(app.my_level(), 0) >= 95);
create policy instructor_certs_delete on public.instructor_certs for delete to authenticated using (user_id = auth.uid());

create policy require_two_step_select on public.instructor_certs as restrictive for select to authenticated using (app.two_step_ok());
create policy require_two_step_insert on public.instructor_certs as restrictive for insert to authenticated with check (app.two_step_ok());
create policy require_two_step_update on public.instructor_certs as restrictive for update to authenticated using (app.two_step_ok()) with check (app.two_step_ok());
create policy require_two_step_delete on public.instructor_certs as restrictive for delete to authenticated using (app.two_step_ok());

-- The current certificate of each type for each person: the one that expires
-- last (the newest upload when two expire the same day).
create view app.current_certs as
  select distinct on (c.user_id, c.cert_type) c.*
  from public.instructor_certs c
  order by c.user_id, c.cert_type, c.expires_on desc, c.uploaded_at desc;
revoke all on app.current_certs from public, anon, authenticated;

-- The district's instructors with their current certificates (nulls when
-- missing). needs_good_teacher is true for instructors at Army schools.
create function public.district_certs(p_network uuid)
returns table (user_id uuid, full_name text, school_name text, role_label text, needs_good_teacher boolean,
               first_aid_id uuid, first_aid_expires_on date, good_teacher_id uuid, good_teacher_expires_on date)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (app.in_network(p_network)) then
    raise exception 'only the district''s people see its instructors'' certifications' using errcode = '42501';
  end if;
  return query
  select i.user_id, i.full_name, i.school_name, i.role_label, coalesce(s.branch = 'army', false),
         fa.id, fa.expires_on, gt.id, gt.expires_on
  from public.district_instructors(p_network) i
  left join public.schools s on s.id = i.school_id
  left join app.current_certs fa on fa.user_id = i.user_id and fa.cert_type = 'first_aid'
  left join app.current_certs gt on gt.user_id = i.user_id and gt.cert_type = 'good_teacher'
  where i.kind = 'instructor'
  order by i.school_name, i.full_name;
end $$;
revoke execute on function public.district_certs(uuid) from public, anon;
grant execute on function public.district_certs(uuid) to authenticated;

-- ── Reminder emails (Worker only) ──────────────────────────────────────────

-- The staff (Commander, MPC, Staff) of each active district or regiment that
-- the instructor's school is under.
create function app.instructor_district_emails(p_user uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct lower(u.email::text)), '{}')
  from public.network_members m
  join public.networks n on n.id = m.network_id and n.kind = 'jrotc_command' and n.status = 'active'
                        and n.level in ('district', 'regiment')
  join auth.users u on u.id = m.user_id and u.email is not null
  where m.user_id <> p_user and app.network_instructor_school(n.id, p_user) is not null
$$;
revoke execute on function app.instructor_district_emails(uuid) from public;

-- Current certificates owed a reminder today. stage is 90 or 30.
create function public.cert_reminders_due(p_today date default current_date)
returns table (cert_id uuid, stage int, cert_type text, expires_on date, user_id uuid, full_name text,
               email text, school_id uuid, school_name text, district_emails text[])
language sql stable security definer set search_path = public, app as $$
  select c.id,
         case when c.expires_on - p_today <= 30 then 30 else 90 end,
         c.cert_type, c.expires_on, c.user_id,
         coalesce(nullif(p.full_name, ''), u.email)::text, u.email::text,
         p.school_id, s.name,
         app.instructor_district_emails(c.user_id)
  from app.current_certs c
  join auth.users u on u.id = c.user_id
  left join public.profiles p on p.user_id = c.user_id
  left join public.schools s on s.id = p.school_id
  where c.expires_on >= p_today
    and ((c.expires_on - p_today <= 30 and c.reminded_30_at is null)
      or (c.expires_on - p_today between 31 and 90 and c.reminded_90_at is null))
    -- Only people who are still instructors (approved, level 95+).
    and p.approved and not p.suspended and app.role_level(p.role) >= 95
  order by c.expires_on
$$;
revoke execute on function public.cert_reminders_due(date) from public, anon, authenticated;

-- Records a sent reminder. The 30-day one also covers a 90-day one never sent.
create function public.mark_cert_reminded(p_id uuid, p_stage int) returns void
language sql security definer set search_path = public as $$
  update public.instructor_certs
  set reminded_30_at = case when p_stage = 30 then now() else reminded_30_at end,
      reminded_90_at = coalesce(reminded_90_at, now())
  where id = p_id and p_stage in (30, 90)
$$;
revoke execute on function public.mark_cert_reminded(uuid, int) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.cert_reminders_due(date) to service_role;
    grant execute on function public.mark_cert_reminded(uuid, int) to service_role;
  end if;
end $$;

-- ── Opening a certificate ─────────────────────────────────────────────────

-- Same as part 2, now with the 'cert' kind. SECURITY INVOKER on purpose.
create or replace function public.private_file_ticket(p_kind text, p_id uuid) returns text
language plpgsql as $$
declare k text; n text;
begin
  if p_kind = 'dd3200' then
    select f.file_key, f.file_name into k, n from public.dd3200_forms f where f.id = p_id;
  elsif p_kind = 'cert' then
    select f.file_key, f.file_name into k, n from public.instructor_certs f where f.id = p_id;
  else
    raise exception 'unknown file kind' using errcode = '22023';
  end if;
  if k is null then
    raise exception 'file not found' using errcode = '42501';
  end if;
  return app.issue_file_ticket(k, n);
end $$;

notify pgrst, 'reload config';
