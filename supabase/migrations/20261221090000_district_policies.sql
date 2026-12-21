-- District staff portal, part 5: policy letters and DAI MOIs.
-- 2026-12-21, Arthuro.
--
-- The district's Commander (the DAI) uploads policy letters and MOIs as PDFs
-- (/admin/district/policies). Each document says who at the schools sees it:
--   everyone     every approved member of a school under the district
--                (cadets and instructors)
--   instructors  instructors only (SAI and AI, level 95+)
--   sai          the SAI only (level 100+)
-- The district's own people (Commander, MPC, Staff) see every document.
--
-- A new upload of a document becomes its current version; the earlier ones
-- are kept. Schools see only the current version; the district sees them all.
-- Files go through the private-file path (kind 'district_doc', PDF only).

-- A school whose JROTC unit is linked to the network or a level under it.
create function app.school_under_network(p_network uuid, p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_school is not null and exists (
    select 1 from public.network_links l
    join public.organizations o on o.id = l.organization_id and o.template = 'jrotc' and o.status = 'active'
    join public.schools s on s.id = l.school_id and s.status = 'active'
    where l.school_id = p_school and l.status = 'active'
      and l.network_id in (select id from app.network_and_below(p_network)))
$$;
revoke execute on function app.school_under_network(uuid, uuid) from public;
grant execute on function app.school_under_network(uuid, uuid) to authenticated;

-- ── Documents ──────────────────────────────────────────────────────────────

create table public.district_docs (
  id                 uuid primary key default gen_random_uuid(),
  network_id         uuid not null references public.networks (id) on delete cascade,
  kind               text not null check (kind in ('policy_letter', 'moi')),
  number             text check (number is null or length(number) <= 40),
  title              text not null check (length(trim(title)) between 1 and 200),
  visibility         text not null default 'everyone' check (visibility in ('everyone', 'instructors', 'sai')),
  current_version_id uuid,
  created_by         uuid default auth.uid() references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index on public.district_docs (network_id, kind);

create table public.district_doc_versions (
  id           uuid primary key default gen_random_uuid(),
  doc_id       uuid not null references public.district_docs (id) on delete cascade,
  network_id   uuid not null references public.networks (id) on delete cascade,
  version      int not null,
  file_key     text not null,
  file_name    text not null check (length(file_name) between 1 and 200),
  bytes        int check (bytes >= 0),
  note         text check (note is null or length(note) <= 300),
  uploaded_by  uuid default auth.uid() references auth.users (id) on delete set null,
  uploaded_at  timestamptz not null default now(),
  unique (doc_id, version)
);
alter table public.district_docs add constraint district_docs_current
  foreign key (current_version_id) references public.district_doc_versions (id) on delete set null;

-- Uploads and edits: the district's Commander.
create function app.district_doc_editor(p_network uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select app.network_admin(p_network)
$$;
revoke execute on function app.district_doc_editor(uuid) from public;
grant execute on function app.district_doc_editor(uuid) to authenticated;

-- The caller may see a document with this visibility: the district's people,
-- or someone at a school under it whose level fits.
create function app.district_doc_visible(p_network uuid, p_visibility text) returns boolean
language sql stable security definer set search_path = public, app as $$
  select app.in_network(p_network)
      or (app.my_role() is not null
          and app.school_under_network(p_network, app.my_school_id())
          and case p_visibility
                when 'everyone' then true
                when 'instructors' then coalesce(app.my_level(), 0) >= 95
                when 'sai' then coalesce(app.my_level(), 0) >= 100
                else false end)
$$;
revoke execute on function app.district_doc_visible(uuid, text) from public;
grant execute on function app.district_doc_visible(uuid, text) to authenticated;

create function app.district_docs_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.networks n where n.id = new.network_id and n.kind = 'jrotc_command') then
    raise exception 'documents belong to a JROTC district' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.network_id <> old.network_id then
    raise exception 'a document stays in its district' using errcode = 'P0001';
  end if;
  if new.current_version_id is not null and not exists (
      select 1 from public.district_doc_versions v where v.id = new.current_version_id and v.doc_id = new.id) then
    raise exception 'the current version must be one of the document''s own' using errcode = 'P0001';
  end if;
  new.title := trim(new.title);
  new.number := nullif(trim(coalesce(new.number, '')), '');
  new.updated_at := now();
  return new;
end $$;
create trigger district_docs_check before insert or update on public.district_docs
  for each row execute function app.district_docs_check();

-- A new version: numbered after the last one, owned by the uploader, pointing
-- at their own upload, and made the document's current version.
create function app.district_doc_versions_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare d public.district_docs;
begin
  select * into d from public.district_docs where id = new.doc_id;
  if d.id is null then
    raise exception 'no such document' using errcode = 'P0001';
  end if;
  new.network_id := d.network_id;
  new.uploaded_by := auth.uid();
  new.uploaded_at := now();
  new.note := nullif(trim(coalesce(new.note, '')), '');
  new.version := coalesce((select max(v.version) from public.district_doc_versions v where v.doc_id = new.doc_id), 0) + 1;
  if new.file_key not like 'private/' || auth.uid()::text || '/district_doc/%' then
    raise exception 'upload the file first' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger district_doc_versions_check before insert on public.district_doc_versions
  for each row execute function app.district_doc_versions_check();

create function app.district_doc_versions_current() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.district_docs set current_version_id = new.id where id = new.doc_id;
  return null;
end $$;
create trigger district_doc_versions_current after insert on public.district_doc_versions
  for each row execute function app.district_doc_versions_current();

-- Removing the current version falls back to the newest one left.
create function app.district_doc_versions_fallback() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.district_docs d
  set current_version_id = (select v.id from public.district_doc_versions v where v.doc_id = d.id order by v.version desc limit 1)
  where d.id = old.doc_id and d.current_version_id is null;
  return null;
end $$;
create trigger district_doc_versions_fallback after delete on public.district_doc_versions
  for each row execute function app.district_doc_versions_fallback();

alter table public.district_docs enable row level security;
alter table public.district_doc_versions enable row level security;
revoke all on public.district_docs, public.district_doc_versions from anon, authenticated;
grant select, insert, delete on public.district_docs to authenticated;
grant update (kind, number, title, visibility, current_version_id) on public.district_docs to authenticated;
grant select, insert, delete on public.district_doc_versions to authenticated;

create policy district_docs_read on public.district_docs for select to authenticated
  using (app.district_doc_visible(network_id, visibility));
create policy district_docs_insert on public.district_docs for insert to authenticated
  with check (app.district_doc_editor(network_id));
create policy district_docs_update on public.district_docs for update to authenticated
  using (app.district_doc_editor(network_id)) with check (app.district_doc_editor(network_id));
create policy district_docs_delete on public.district_docs for delete to authenticated
  using (app.district_doc_editor(network_id));

-- Schools see only a document's current version; the district sees all.
create policy district_doc_versions_read on public.district_doc_versions for select to authenticated using (
  app.in_network(network_id)
  or exists (select 1 from public.district_docs d
             where d.id = doc_id and d.current_version_id = district_doc_versions.id
               and app.district_doc_visible(d.network_id, d.visibility)));
create policy district_doc_versions_insert on public.district_doc_versions for insert to authenticated
  with check (app.district_doc_editor(network_id));
create policy district_doc_versions_delete on public.district_doc_versions for delete to authenticated
  using (app.district_doc_editor(network_id));

do $$
declare t text;
begin
  foreach t in array array['district_docs', 'district_doc_versions'] loop
    execute format('create policy require_two_step_select on public.%I as restrictive for select to authenticated using (app.two_step_ok())', t);
    execute format('create policy require_two_step_insert on public.%I as restrictive for insert to authenticated with check (app.two_step_ok())', t);
    execute format('create policy require_two_step_update on public.%I as restrictive for update to authenticated using (app.two_step_ok()) with check (app.two_step_ok())', t);
    execute format('create policy require_two_step_delete on public.%I as restrictive for delete to authenticated using (app.two_step_ok())', t);
  end loop;
end $$;

-- ── Reading ────────────────────────────────────────────────────────────────

-- The documents the caller can see, with their current version, newest
-- first. p_network limits it to one district (null = every district over the
-- caller's school, for the school portal).
create function public.district_doc_list(p_network uuid default null)
returns table (id uuid, network_id uuid, network_name text, kind text, number text, title text, visibility text,
               version_id uuid, version int, file_name text, uploaded_at timestamptz, versions int)
language sql stable security definer set search_path = public, app as $$
  select d.id, d.network_id, n.name, d.kind, d.number, d.title, d.visibility,
         v.id, v.version, v.file_name, v.uploaded_at,
         case when app.in_network(d.network_id)
              then (select count(*)::int from public.district_doc_versions x where x.doc_id = d.id) else 1 end
  from public.district_docs d
  join public.networks n on n.id = d.network_id
  left join public.district_doc_versions v on v.id = d.current_version_id
  where (p_network is null or d.network_id = p_network)
    and app.district_doc_visible(d.network_id, d.visibility)
    and app.two_step_ok()
  order by v.uploaded_at desc nulls last, d.created_at desc
$$;
revoke execute on function public.district_doc_list(uuid) from public, anon;
grant execute on function public.district_doc_list(uuid) to authenticated;

-- Whether the caller's school has any district documents to show (for the
-- school portal's sidebar).
create function public.my_district_doc_count() returns int
language sql stable security definer set search_path = public, app as $$
  select count(*)::int from public.district_docs d
  where d.current_version_id is not null
    and app.my_school_id() is not null
    and app.school_under_network(d.network_id, app.my_school_id())
    and app.district_doc_visible(d.network_id, d.visibility)
$$;
revoke execute on function public.my_district_doc_count() from public, anon;
grant execute on function public.my_district_doc_count() to authenticated;

-- ── Opening a file ─────────────────────────────────────────────────────────

-- Same as before, now with the 'district_doc' kind (p_id = a version's id).
-- SECURITY INVOKER on purpose: the caller's own row-level security decides.
create or replace function public.private_file_ticket(p_kind text, p_id uuid) returns text
language plpgsql as $$
declare k text; n text;
begin
  if p_kind = 'dd3200' then
    select f.file_key, f.file_name into k, n from public.dd3200_forms f where f.id = p_id;
  elsif p_kind = 'cert' then
    select f.file_key, f.file_name into k, n from public.instructor_certs f where f.id = p_id;
  elsif p_kind = 'district_doc' then
    select f.file_key, f.file_name into k, n from public.district_doc_versions f where f.id = p_id;
  else
    raise exception 'unknown file kind' using errcode = '22023';
  end if;
  if k is null then
    raise exception 'file not found' using errcode = '42501';
  end if;
  return app.issue_file_ticket(k, n);
end $$;

notify pgrst, 'reload config';
