-- Messages from the public Contact page (cadetcadre.com/contact).
-- Written only by the Worker (/api/contact, service role) after a Turnstile
-- check and a rate limit; read and marked handled by platform admins.

create table public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 120),
  email       text not null check (length(email) between 3 and 254),
  school      text check (length(school) <= 160),
  role        text check (length(role) <= 80),
  topic       text not null default 'general'
              check (topic in ('general', 'school', 'district', 'pricing', 'support', 'other')),
  message     text not null check (length(message) between 1 and 5000),
  created_at  timestamptz not null default now(),
  handled_at  timestamptz,
  handled_by  uuid references auth.users (id) on delete set null
);
create index on public.contact_messages (created_at desc);

alter table public.contact_messages enable row level security;
grant select on public.contact_messages to authenticated;
grant update (handled_at, handled_by) on public.contact_messages to authenticated;

create policy contact_messages_read on public.contact_messages for select to authenticated
  using (app.is_platform_admin());
create policy contact_messages_handle on public.contact_messages for update to authenticated
  using (app.is_platform_admin()) with check (app.is_platform_admin());
