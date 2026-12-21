-- District staff portal, part 2: DD 3200 uploads, and private files.
-- 2026-12-21, Arthuro.
--
-- An instructor uploads their own DD 3200 from their school portal
-- (/admin/dd3200). Only they can see their own forms; the people of the
-- district (Commander, MPC, Staff) over the instructor's school see all of
-- them (/admin/district/dd3200). Each upload is kept; the newest is the
-- current one.
--
-- Private files. School files (worker/lib/files.js) are opened through signed
-- links that work for whoever has the link. Personnel forms need more, so they
-- go through a new path:
--   * upload: PUT /api/private-file?kind=dd3200 stores the file in R2 under
--     private/<uploader's user id>/<kind>/<random>.<ext> and returns its key;
--     the page then saves the row here. A row may only point at the caller's
--     own private/<their id>/<kind>/ keys.
--   * open: the page asks private_file_ticket(kind, id), which reads the row
--     WITH THE CALLER'S OWN ROW-LEVEL SECURITY and returns a one-time ticket
--     good for 2 minutes; GET /api/private-file?t=<ticket> trades it for the
--     file (take_private_file_ticket, Worker only). /files/ never serves
--     private/ keys.
-- Certifications and policy letters (the next parts) use the same path.

-- ── Tickets ────────────────────────────────────────────────────────────────

create table app.private_file_tickets (
  token      text primary key,
  file_key   text not null,
  file_name  text,
  user_id    uuid,
  expires_at timestamptz not null default now() + interval '2 minutes'
);
revoke all on app.private_file_tickets from public, anon, authenticated;

create function app.issue_file_ticket(p_key text, p_name text) returns text
language plpgsql security definer set search_path = public, app as $$
-- Two random UUIDs (gen_random_uuid is built in; pgcrypto lives in another
-- schema on Supabase): 244 random bits.
declare tok text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from app.private_file_tickets where expires_at < now();
  insert into app.private_file_tickets (token, file_key, file_name, user_id) values (tok, p_key, p_name, auth.uid());
  return tok;
end $$;
revoke execute on function app.issue_file_ticket(text, text) from public;
grant execute on function app.issue_file_ticket(text, text) to authenticated;

-- For the Worker: the file behind a ticket, used up on the way.
create function public.take_private_file_ticket(p_token text)
returns table (file_key text, file_name text)
language sql security definer set search_path = public, app as $$
  delete from app.private_file_tickets t where t.token = p_token and t.expires_at > now()
  returning t.file_key, t.file_name
$$;
revoke execute on function public.take_private_file_ticket(text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.take_private_file_ticket(text) to service_role;
  end if;
end $$;

-- ── Who sees an instructor's personnel files ───────────────────────────────

-- The caller is on a JROTC level (or one above it) that an instructor's school
-- is linked under: the district's Commander, MPC or Staff.
create function app.district_sees_instructor(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from app.my_network_roles() r
    join public.networks n on n.id = r.network_id and n.kind = 'jrotc_command'
    where app.network_instructor_school(r.network_id, p_user) is not null)
$$;
revoke execute on function app.district_sees_instructor(uuid) from public;
grant execute on function app.district_sees_instructor(uuid) to authenticated;

-- ── DD 3200 ────────────────────────────────────────────────────────────────

create table public.dd3200_forms (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  school_id    uuid references public.schools (id) on delete set null,
  file_key     text not null,
  file_name    text not null check (length(file_name) between 1 and 200),
  bytes        int check (bytes >= 0),
  content_type text,
  note         text check (note is null or length(note) <= 300),
  uploaded_at  timestamptz not null default now()
);
create index on public.dd3200_forms (user_id, uploaded_at desc);

create function app.dd3200_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  new.uploaded_at := now();
  select p.school_id into new.school_id from public.profiles p where p.user_id = new.user_id;
  if new.file_key not like 'private/' || new.user_id::text || '/dd3200/%' then
    raise exception 'upload the file first' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger dd3200_check before insert on public.dd3200_forms
  for each row execute function app.dd3200_check();

alter table public.dd3200_forms enable row level security;
revoke all on public.dd3200_forms from anon, authenticated;
grant select, insert, delete on public.dd3200_forms to authenticated;

create policy dd3200_read on public.dd3200_forms for select to authenticated
  using (user_id = auth.uid() or app.district_sees_instructor(user_id));
-- Instructors (SAI, AI, DAI) upload their own.
create policy dd3200_insert on public.dd3200_forms for insert to authenticated
  with check (user_id = auth.uid() and coalesce(app.my_level(), 0) >= 95);
create policy dd3200_delete on public.dd3200_forms for delete to authenticated using (user_id = auth.uid());

create policy require_two_step_select on public.dd3200_forms as restrictive for select to authenticated using (app.two_step_ok());
create policy require_two_step_insert on public.dd3200_forms as restrictive for insert to authenticated with check (app.two_step_ok());
create policy require_two_step_update on public.dd3200_forms as restrictive for update to authenticated using (app.two_step_ok()) with check (app.two_step_ok());
create policy require_two_step_delete on public.dd3200_forms as restrictive for delete to authenticated using (app.two_step_ok());

-- The district's instructors with their newest DD 3200 (null when none).
create function public.district_dd3200(p_network uuid)
returns table (user_id uuid, full_name text, school_name text, role_label text,
               form_id uuid, file_name text, uploaded_at timestamptz, uploads int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (app.in_network(p_network)) then
    raise exception 'only the district''s people see its instructors'' forms' using errcode = '42501';
  end if;
  return query
  select i.user_id, i.full_name, i.school_name, i.role_label, f.id, f.file_name, f.uploaded_at,
         (select count(*)::int from public.dd3200_forms x where x.user_id = i.user_id)
  from public.district_instructors(p_network) i
  left join lateral (
    select x.id, x.file_name, x.uploaded_at from public.dd3200_forms x
    where x.user_id = i.user_id order by x.uploaded_at desc limit 1
  ) f on true
  where i.kind = 'instructor'
  order by i.school_name, i.full_name;
end $$;
revoke execute on function public.district_dd3200(uuid) from public, anon;
grant execute on function public.district_dd3200(uuid) to authenticated;

-- ── Opening a private file ─────────────────────────────────────────────────

-- SECURITY INVOKER on purpose: the row is read with the caller's own
-- row-level security, so a ticket is only issued for a file they may see.
create function public.private_file_ticket(p_kind text, p_id uuid) returns text
language plpgsql as $$
declare k text; n text;
begin
  if p_kind = 'dd3200' then
    select f.file_key, f.file_name into k, n from public.dd3200_forms f where f.id = p_id;
  else
    raise exception 'unknown file kind' using errcode = '22023';
  end if;
  if k is null then
    raise exception 'file not found' using errcode = '42501';
  end if;
  return app.issue_file_ticket(k, n);
end $$;
revoke execute on function public.private_file_ticket(text, uuid) from public, anon;
grant execute on function public.private_file_ticket(text, uuid) to authenticated;

notify pgrst, 'reload config';
