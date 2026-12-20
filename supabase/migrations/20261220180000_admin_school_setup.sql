-- Admin-side school setup.
--
-- Until now a school only reached CadetCadre through the "Request your school"
-- form, and the admin could only approve or decline. Now a platform admin can
-- also (all through the Worker, /api/school-request):
--
--   * set up a school directly, with no request: the admin fills in the same
--     answers, and the Worker saves them as a lead (source = 'admin') and
--     approves it in one step (login + school + "set up your account" email);
--   * edit a request's answers while approving it (the Accept form is filled
--     in from the request);
--   * send the school the request form to check instead ("Let them set it
--     up"): the lead goes back to draft and the school gets a link,
--     /request?lead=<id>&t=<token>, that opens the form with every answer
--     already filled in. Only the SHA-256 of that token is kept (setup_hash);
--   * email the requester from the admin page. Each message is kept in
--     public.school_lead_messages and shown as a conversation on the request.
--     Replies land in the admin's inbox (Reply-To); the admin can paste one
--     in as an 'inbound' message to keep the conversation in one place.

alter table public.school_leads
  add column source        text not null default 'form' check (source in ('form', 'admin')),
  add column created_by    uuid references auth.users (id) on delete set null,
  add column setup_hash    text,
  add column setup_sent_at timestamptz;

-- The browser (platform admins only) may read the new columns, never the hash.
grant select (source, created_by, setup_sent_at) on public.school_leads to authenticated;

create table public.school_lead_messages (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references public.school_leads (id) on delete cascade,
  direction   text not null check (direction in ('outbound', 'inbound')),
  subject     text check (length(subject) <= 200),
  body        text not null check (length(body) between 1 and 10000),
  sent_by     uuid references auth.users (id) on delete set null,
  sent_at     timestamptz not null default now(),
  -- Outbound only: whether Resend took it, and why not.
  emailed     boolean,
  email_error text check (length(email_error) <= 500)
);
create index on public.school_lead_messages (lead_id, sent_at);

alter table public.school_lead_messages enable row level security;
grant select on public.school_lead_messages to authenticated;
create policy school_lead_messages_read on public.school_lead_messages for select to authenticated
  using (app.is_platform_admin());

-- Two-step rule on every public table (20261206030000_require_two_step.sql).
create policy require_two_step_select on public.school_lead_messages as restrictive for select to authenticated using (app.two_step_ok());
create policy require_two_step_insert on public.school_lead_messages as restrictive for insert to authenticated with check (app.two_step_ok());
create policy require_two_step_update on public.school_lead_messages as restrictive for update to authenticated using (app.two_step_ok()) with check (app.two_step_ok());
create policy require_two_step_delete on public.school_lead_messages as restrictive for delete to authenticated using (app.two_step_ok());

grant all on public.school_lead_messages to service_role;
