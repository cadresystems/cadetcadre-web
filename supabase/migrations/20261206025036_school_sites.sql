-- School public site builder.
--
-- One row per school: the site being edited (draft) and the site visitors see
-- (published). A site is JSON: school info, theme, and an ordered list of
-- pages, each an ordered list of sections (see src/site/schema.js).
--
-- Who edits: instructors (95+), S5 Public Affairs, S6 Technology, plus anyone
-- the instructors add to `editors`. Visitors can read only the published copy
-- of an active school's site (column grants keep the draft private).

create table public.school_sites (
  school_id    uuid primary key default app.my_school_id()
               references public.schools (id) on delete cascade,
  draft        jsonb not null default '{}'::jsonb,
  published    jsonb,
  published_at timestamptz,
  published_by uuid references auth.users (id) on delete set null,
  editors      uuid[] not null default '{}',
  updated_at   timestamptz not null default now(),
  updated_by   uuid references auth.users (id) on delete set null
);

-- Can the caller edit this school's site?
create function app.can_edit_site(sid uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select app.in_school(sid, 95)
      or (app.in_school(sid) and app.my_role() in ('s5_public_affairs', 's6_technology'))
      or (app.in_school(sid) and exists (
            select 1 from public.school_sites s where s.school_id = sid and auth.uid() = any (s.editors)));
$$;

alter table public.school_sites enable row level security;
grant select (school_id, published, published_at) on public.school_sites to anon;
grant select on public.school_sites to authenticated;
grant insert (school_id, draft, updated_by) on public.school_sites to authenticated;
grant update (draft, updated_at, updated_by) on public.school_sites to authenticated;

-- Visitors: the published copy of an active school's site.
create policy school_sites_public_read on public.school_sites for select using (
  published is not null
  and exists (select 1 from public.schools s where s.id = school_id and s.status = 'active')
);
-- Members of the school, its district and platform admins see the whole row.
create policy school_sites_member_read on public.school_sites for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy school_sites_insert on public.school_sites for insert to authenticated
  with check (app.can_edit_site(school_id));
create policy school_sites_update on public.school_sites for update to authenticated
  using (app.can_edit_site(school_id)) with check (app.can_edit_site(school_id));

-- Publish: copy the draft to the live site. Editors only.
create function public.publish_school_site() returns timestamptz
language plpgsql security definer set search_path = public, app as $$
declare sid uuid := app.my_school_id(); at timestamptz := now();
begin
  if sid is null or not app.can_edit_site(sid) then
    raise exception 'Not allowed to publish this school''s site' using errcode = '42501';
  end if;
  update public.school_sites
     set published = draft, published_at = at, published_by = auth.uid()
   where school_id = sid;
  if not found then raise exception 'Save a draft first' using errcode = 'P0002'; end if;
  return at;
end $$;
revoke all on function public.publish_school_site() from public, anon;
grant execute on function public.publish_school_site() to authenticated;

-- Extra editors: only instructors (95+) choose them.
create function public.set_site_editors(user_ids uuid[]) returns void
language plpgsql security definer set search_path = public, app as $$
declare sid uuid := app.my_school_id();
begin
  if sid is null or not app.in_school(sid, 95) then
    raise exception 'Only instructors choose site editors' using errcode = '42501';
  end if;
  -- Editors must belong to the same school.
  if exists (select 1 from unnest(coalesce(user_ids, '{}')) u
             where not exists (select 1 from public.profiles p where p.user_id = u and p.school_id = sid)) then
    raise exception 'Editors must be members of this school' using errcode = '22023';
  end if;
  insert into public.school_sites (school_id, editors) values (sid, coalesce(user_ids, '{}'))
  on conflict (school_id) do update set editors = excluded.editors;
end $$;
revoke all on function public.set_site_editors(uuid[]) from public, anon;
grant execute on function public.set_site_editors(uuid[]) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.school_sites;
  end if;
end $$;
