-- ClubCadre: announcements for a club.
--
-- JROTC keeps its own announcements tables and pages. This one is for clubs
-- only (NHS, Key Club…), and is read by the ClubCadre portal (src/clubcadre).
--
-- Who can do what:
--   * Active members read their club's announcements.
--   * Roles with "Post announcements" ticked (Roles & Permissions) post, edit,
--     pin and delete them; so do the school's admins.
--   * Oversight (school admins, district admins/viewers, platform) read.
--   * Nobody else, including JROTC staff and other clubs, sees anything.

create table public.org_announcements (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  school_id        uuid not null references public.schools (id) on delete cascade,  -- set from the organization
  title            text not null check (length(trim(title)) between 1 and 160),
  body             text not null default '' check (length(body) <= 8000),
  pinned           boolean not null default false,
  created_by       uuid references auth.users (id) on delete set null,
  author_name      text,  -- set from the poster's profile, since members can't read profiles
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index on public.org_announcements (organization_id, pinned desc, created_at desc);
create index on public.org_announcements (school_id);

create function app.org_announcements_fill() returns trigger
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
      raise exception 'JROTC uses the unit announcements page' using errcode = 'P0001';
    end if;
    new.created_by := auth.uid();
    new.author_name := (select full_name from public.profiles where user_id = auth.uid());
    new.created_at := now();
  else
    -- An announcement never moves to another club, and keeps its author.
    new.organization_id := old.organization_id;
    new.school_id := old.school_id;
    new.created_by := old.created_by;
    new.author_name := old.author_name;
    new.created_at := old.created_at;
  end if;
  new.pinned := coalesce(new.pinned, false);
  new.body := coalesce(new.body, '');
  new.updated_at := now();
  return new;
end $$;

create trigger org_announcements_fill before insert or update on public.org_announcements
  for each row execute function app.org_announcements_fill();

create function app.club_poster(oid uuid) returns boolean
language sql stable as $$
  select app.has_perm(oid, 'post_announcements') or app.can_admin_org(oid)
$$;
grant execute on function app.club_poster(uuid) to authenticated;

alter table public.org_announcements enable row level security;
grant select, insert, delete on public.org_announcements to authenticated;
grant update (title, body, pinned) on public.org_announcements to authenticated;

create policy org_announcements_read on public.org_announcements for select to authenticated using (
  app.in_org(organization_id) or app.org_oversight(organization_id)
);
create policy org_announcements_create on public.org_announcements for insert to authenticated with check (
  app.club_poster(organization_id)
);
create policy org_announcements_update on public.org_announcements for update to authenticated
  using (app.club_poster(organization_id)) with check (app.club_poster(organization_id));
create policy org_announcements_delete on public.org_announcements for delete to authenticated using (
  app.club_poster(organization_id)
);

-- Two-step rule on every public table (20261206030000_require_two_step.sql).
create policy require_two_step_select on public.org_announcements as restrictive for select to authenticated using (app.two_step_ok());
create policy require_two_step_insert on public.org_announcements as restrictive for insert to authenticated with check (app.two_step_ok());
create policy require_two_step_update on public.org_announcements as restrictive for update to authenticated using (app.two_step_ok()) with check (app.two_step_ok());
create policy require_two_step_delete on public.org_announcements as restrictive for delete to authenticated using (app.two_step_ok());

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.org_announcements;
  end if;
end $$;
