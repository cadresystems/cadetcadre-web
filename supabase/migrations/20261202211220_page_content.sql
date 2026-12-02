-- Replaces /pageContent: editable text and images for the public pages.
-- Read: anyone, for an active school. Write: S5 Public Affairs, S6 Technology,
-- or admins (80+), same as the PBHS rules.

create table public.page_content (
  school_id  uuid not null default app.my_school_id()
             references public.schools (id) on delete cascade,
  key        text not null,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (school_id, key)
);

alter table public.page_content enable row level security;
grant select on public.page_content to anon;
grant select, insert, delete on public.page_content to authenticated;
grant update (value, updated_at) on public.page_content to authenticated;

create policy page_content_public_read on public.page_content for select using (
  exists (select 1 from public.schools s where s.id = school_id and s.status = 'active')
);
create policy page_content_member_read on public.page_content for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy page_content_write on public.page_content for all to authenticated
  using (app.in_school(school_id, 80)
         or (app.in_school(school_id) and app.my_role() in ('s5_public_affairs', 's6_technology')))
  with check (app.in_school(school_id, 80)
         or (app.in_school(school_id) and app.my_role() in ('s5_public_affairs', 's6_technology')));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.page_content, public.school_settings;
  end if;
end $$;
