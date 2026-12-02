-- Communication & calendar group: announcements, company posts, polls, forms,
-- the public and leadership calendars, tasks, meeting and AAR logs,
-- newsletters, documents, camps and feedback.
--
-- Ported from the matching match blocks in firestore.rules (PBHS). Column names
-- are the Firestore field names in snake_case (see docs/SUPABASE_PORTING.md),
-- so src/lib/db.js fromRow/toRow map them back to what the pages use.
--
-- Small tightenings over the Firestore rules, all matching what the UI already
-- does: issuer/creator ids must be the caller, an announcement's issuer_level
-- can't exceed the caller's level, company command can only file AARs for
-- their own company, assignees can only tick their own company on a
-- leadership task, and newsletter drafts are not public.

-- ── Helpers ─────────────────────────────────────────────────────────────────

create function app.my_position() returns text
language sql stable security definer set search_path = public as $$
  select position from public.profiles where user_id = auth.uid()
$$;

-- True for S5 Public Affairs, S6 Technology and admins (80+) in the school:
-- the writers of documents and newsletters.
create function app.is_publisher(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.in_school(sid, 80)
      or (app.in_school(sid) and app.my_role() in ('s5_public_affairs', 's6_technology'))
$$;

-- Columns that changed between two versions of a row (ignores updated_at).
create function app.changed_cols(o jsonb, n jsonb) returns text[]
language sql immutable as $$
  select coalesce(array_agg(k.key), '{}')
  from jsonb_each(n) k
  where k.value is distinct from o -> k.key and k.key <> 'updated_at'
$$;

-- ── announcements (public battalion broadcasts) ─────────────────────────────

create table public.announcements (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null default app.my_school_id()
                  references public.schools (id) on delete cascade,
  created_at      timestamptz not null default now(),
  "timestamp"     timestamptz not null default now(),
  title           text,
  content         text not null default '',
  target          text not null default 'All',
  active          boolean not null default true,
  expires_at      timestamptz,
  issuer_uid      uuid,
  issuer_level    int not null default 0,
  pdf_url         text,
  pdf_file_name   text,
  attachment_type text,
  poll            jsonb,
  form            jsonb
);
create index on public.announcements (school_id, "timestamp" desc);

-- ── company_announcements (company command posts) ──────────────────────────

create table public.company_announcements (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null default app.my_school_id()
                  references public.schools (id) on delete cascade,
  created_at      timestamptz not null default now(),
  "timestamp"     timestamptz not null default now(),
  company         text not null,
  title           text,
  content         text not null default '',
  issuer          text,
  issuer_uid      uuid,
  issuer_level    int not null default 0,
  active          boolean not null default true,
  expires_at      timestamptz,
  pdf_url         text,
  pdf_file_name   text,
  attachment_type text,
  poll            jsonb,
  form            jsonb
);
create index on public.company_announcements (school_id, company, "timestamp" desc);

-- ── form_responses / poll_votes (one per announcement per user) ─────────────
-- announcement_id / poll_id point at announcements or company_announcements,
-- named by collection_name, so they are plain uuids.

create table public.form_responses (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null default app.my_school_id()
                  references public.schools (id) on delete cascade,
  created_at      timestamptz not null default now(),
  key             text generated always as (announcement_id::text || '_' || user_id::text) stored,
  announcement_id uuid not null,
  collection_name text not null default 'announcements',
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  display_name    text,
  answers         jsonb not null default '{}'::jsonb,
  "timestamp"     timestamptz not null default now(),
  unique (school_id, key)
);
create index on public.form_responses (school_id, announcement_id);

create table public.poll_votes (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null default app.my_school_id()
                  references public.schools (id) on delete cascade,
  created_at      timestamptz not null default now(),
  key             text generated always as (poll_id::text || '_' || user_id::text) stored,
  poll_id         uuid not null,
  collection_name text not null default 'announcements',
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  voter_name      text,
  option_ids      text[] not null default '{}',
  "timestamp"     timestamptz not null default now(),
  unique (school_id, key)
);
create index on public.poll_votes (school_id, poll_id);

-- ── events (public calendar) / leadership_calendar (private) ────────────────

create table public.events (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null default app.my_school_id()
                 references public.schools (id) on delete cascade,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  title          text not null,
  date           date not null,
  end_date       date,
  type           text not null default '',
  location       text not null default '',
  time           text not null default '',
  description    text not null default '',
  is_private     boolean not null default false,
  created_by     text,
  created_by_uid uuid
);
create index on public.events (school_id, date);

create table public.leadership_calendar (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null default app.my_school_id()
                 references public.schools (id) on delete cascade,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  title          text not null,
  date           date not null,
  end_date       date,
  type           text not null default '',
  location       text not null default '',
  time           text not null default '',
  description    text not null default '',
  scope          text not null default 'all' check (scope in ('all', 'company')),
  company        text not null default '',
  created_by     text,
  created_by_uid uuid
);
create index on public.leadership_calendar (school_id, date);

-- ── leadership_tasks (personal and assigned to-dos for L45+) ────────────────

create table public.leadership_tasks (
  id                   uuid primary key default gen_random_uuid(),
  school_id            uuid not null default app.my_school_id()
                       references public.schools (id) on delete cascade,
  created_at           timestamptz not null default now(),
  title                text not null,
  due_date             date,
  description          text not null default '',
  priority             text not null default 'medium',
  completed            boolean not null default false,
  completed_at         timestamptz,
  is_assigned          boolean not null default false,
  assigned_scope       text,            -- old schema: personal | all | company | position
  assigned_company     text,            -- old schema
  assigned_companies   text[],          -- new schema; empty = every company
  assigned_positions   text[],          -- empty = every position
  completed_by_company jsonb not null default '{}'::jsonb,  -- { "<company>": true }
  created_by           text,
  created_by_uid       uuid
);
create index on public.leadership_tasks (school_id, due_date);

-- ── tasks (position-scoped orders from command) ─────────────────────────────

create table public.tasks (
  id                   uuid primary key default gen_random_uuid(),
  school_id            uuid not null default app.my_school_id()
                       references public.schools (id) on delete cascade,
  created_at           timestamptz not null default now(),
  "timestamp"          timestamptz not null default now(),
  task_content         text not null default '',
  assigned_by          text,
  assigned_by_pos      text,
  assigned_to_position text,
  status               text not null default 'pending',
  issued_by_uid        uuid
);
create index on public.tasks (school_id, "timestamp" desc);

-- ── meeting_logs / aar_logs ─────────────────────────────────────────────────

create table public.meeting_logs (
  id                      uuid primary key default gen_random_uuid(),
  school_id               uuid not null default app.my_school_id()
                          references public.schools (id) on delete cascade,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz,
  meeting_number          int,
  meeting_date            timestamptz,
  meeting_name            text not null default '',
  attendance              text not null default '',
  agenda_items            jsonb not null default '[]'::jsonb,
  note_items              jsonb not null default '[]'::jsonb,
  access_groups           text[] not null default '{}',
  company_access          boolean not null default false,
  log_company             text,
  attachment_url          text,
  attachment_name         text,
  attachment_storage_path text,
  created_by              uuid not null default auth.uid(),
  created_by_name         text,
  updated_by_name         text
);
create index on public.meeting_logs (school_id, meeting_number);

create table public.aar_logs (
  id                 uuid primary key default gen_random_uuid(),
  school_id          uuid not null default app.my_school_id()
                     references public.schools (id) on delete cascade,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz,
  event_name         text not null default '',
  event_date         timestamptz,
  company            text,              -- null = battalion-wide
  attendee_count     int not null default 0,
  facilitators       text[] not null default '{}',
  good_items         jsonb not null default '[]'::jsonb,
  improve_items      jsonb not null default '[]'::jsonb,
  created_by         uuid not null default auth.uid(),
  created_by_name    text,
  created_by_company text,
  updated_by_name    text
);
create index on public.aar_logs (school_id, created_at desc);

-- ── newsletters / documents (public library, S5/S6/admin publish) ───────────

create table public.newsletters (
  id           uuid primary key default gen_random_uuid(),
  school_id    uuid not null default app.my_school_id()
               references public.schools (id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  published_at timestamptz not null default now(),
  title        text not null default '',
  issue        text not null default '',
  date         text not null default '',   -- display date chosen by the editor
  summary      text not null default '',
  body         text not null default '',
  file_url     text not null default '',
  file_name    text not null default '',
  status       text not null default 'published' check (status in ('published', 'draft'))
);
create index on public.newsletters (school_id, published_at desc);

create table public.documents (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.my_school_id()
              references public.schools (id) on delete cascade,
  created_at  timestamptz not null default now(),
  uploaded_at timestamptz not null default now(),
  title       text not null default '',
  description text not null default '',
  category    text not null default '',
  file_url    text not null default '',
  file_name   text,
  file_size   bigint,
  uploaded_by text,
  sort_order  int
);
create index on public.documents (school_id, sort_order);

-- ── camps (camp attendance records) ─────────────────────────────────────────

create table public.camps (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null default app.my_school_id()
                 references public.schools (id) on delete cascade,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  name           text not null default '',
  date           date,
  location       text not null default '',
  notes          text not null default '',
  attendee_count int not null default 0,
  attendee_notes text not null default '',
  created_by     uuid default auth.uid()
);
create index on public.camps (school_id, date desc);

-- ── feedback (bug reports and requests from the portal) ─────────────────────

create table public.feedback (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null default app.my_school_id()
                    references public.schools (id) on delete cascade,
  created_at        timestamptz not null default now(),
  submitted_at      timestamptz not null default now(),
  type              text not null default 'Feedback',
  title             text not null default '',
  description       text not null default '',
  priority          text not null default 'Medium',
  status            text not null default 'Open',
  submitted_by      uuid not null default auth.uid(),
  submitted_by_name text,
  resolved_at       timestamptz,
  resolved_by_name  text
);
create index on public.feedback (school_id, submitted_at desc);

-- ── Grants ──────────────────────────────────────────────────────────────────
-- UPDATE is granted per column: never id, school_id, created_at or the
-- creator/issuer columns.

alter table public.announcements         enable row level security;
alter table public.company_announcements enable row level security;
alter table public.form_responses        enable row level security;
alter table public.poll_votes            enable row level security;
alter table public.events                enable row level security;
alter table public.leadership_calendar   enable row level security;
alter table public.leadership_tasks      enable row level security;
alter table public.tasks                 enable row level security;
alter table public.meeting_logs          enable row level security;
alter table public.aar_logs              enable row level security;
alter table public.newsletters           enable row level security;
alter table public.documents             enable row level security;
alter table public.camps                 enable row level security;
alter table public.feedback              enable row level security;

grant select on public.announcements, public.events, public.newsletters, public.documents to anon;

grant select, insert, delete on
  public.announcements, public.company_announcements, public.events, public.leadership_calendar,
  public.leadership_tasks, public.tasks, public.meeting_logs, public.aar_logs, public.newsletters,
  public.documents, public.camps, public.feedback
  to authenticated;
-- Responses and votes can't be changed or withdrawn, as in Firestore.
grant select, insert on public.form_responses, public.poll_votes to authenticated;

grant update (title, date, end_date, type, location, time, description, is_private, updated_at)
  on public.events to authenticated;
grant update (title, date, end_date, type, location, time, description, scope, company, updated_at)
  on public.leadership_calendar to authenticated;
grant update (title, due_date, description, priority, completed, completed_at, is_assigned,
              assigned_scope, assigned_company, assigned_companies, assigned_positions,
              completed_by_company)
  on public.leadership_tasks to authenticated;
grant update (task_content, assigned_to_position, status) on public.tasks to authenticated;
grant update (meeting_number, meeting_date, meeting_name, attendance, agenda_items, note_items,
              access_groups, company_access, log_company, attachment_url, attachment_name,
              attachment_storage_path, updated_at, updated_by_name)
  on public.meeting_logs to authenticated;
grant update (event_name, event_date, company, attendee_count, facilitators, good_items,
              improve_items, updated_at, updated_by_name)
  on public.aar_logs to authenticated;
grant update (title, issue, date, summary, body, file_url, file_name, status, published_at, updated_at)
  on public.newsletters to authenticated;
grant update (title, description, category, sort_order) on public.documents to authenticated;
grant update (name, date, location, notes, attendee_count, attendee_notes, updated_at)
  on public.camps to authenticated;
grant update (status, resolved_at, resolved_by_name) on public.feedback to authenticated;

-- ── Policies ────────────────────────────────────────────────────────────────

-- announcements: public read (Announcements.jsx filters target/expiry);
-- staff (70+) post; delete needs a level at or above the issuer's.
create policy announcements_public_read on public.announcements for select using (
  exists (select 1 from public.schools s where s.id = school_id and s.status = 'active')
);
create policy announcements_member_read on public.announcements for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy announcements_create on public.announcements for insert to authenticated with check (
  app.in_school(school_id, 70) and issuer_uid = auth.uid() and issuer_level <= app.my_level()
);
create policy announcements_delete on public.announcements for delete to authenticated using (
  app.in_school(school_id) and app.my_level() >= issuer_level
);

-- company_announcements: any member reads (pages filter by company);
-- staff post anywhere, company command (45+) to their own company;
-- the author or staff delete.
create policy company_announcements_read on public.company_announcements for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy company_announcements_create on public.company_announcements for insert to authenticated with check (
  issuer_uid = auth.uid() and issuer_level <= app.my_level() and (
    app.in_school(school_id, 70)
    or (app.in_school(school_id, 45) and company = app.my_company())
  )
);
create policy company_announcements_delete on public.company_announcements for delete to authenticated using (
  app.in_school(school_id, 70) or (app.in_school(school_id) and issuer_uid = auth.uid())
);

-- form_responses: your own, or command (45+) reads all; one per user, immutable.
create policy form_responses_read on public.form_responses for select to authenticated using (
  (user_id = auth.uid() and school_id = app.my_school_id())
  or app.in_school(school_id, 45)
  or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy form_responses_create on public.form_responses for insert to authenticated with check (
  app.in_school(school_id) and user_id = auth.uid()
);

-- poll_votes: any member reads (results); one vote per user, immutable.
create policy poll_votes_read on public.poll_votes for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy poll_votes_create on public.poll_votes for insert to authenticated with check (
  app.in_school(school_id) and user_id = auth.uid()
);

-- events: public read; staff (70+) create; staff or the creator edit/delete.
create policy events_public_read on public.events for select using (
  exists (select 1 from public.schools s where s.id = school_id and s.status = 'active')
);
create policy events_member_read on public.events for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy events_create on public.events for insert to authenticated with check (
  app.in_school(school_id, 70) and created_by_uid = auth.uid()
);
create policy events_update on public.events for update to authenticated
  using (app.in_school(school_id, 70) or (app.in_school(school_id) and created_by_uid = auth.uid()))
  with check (app.in_school(school_id));
create policy events_delete on public.events for delete to authenticated using (
  app.in_school(school_id, 70) or (app.in_school(school_id) and created_by_uid = auth.uid())
);

-- leadership_calendar: command (45+) reads (pages filter by scope); staff write.
create policy leadership_calendar_read on public.leadership_calendar for select to authenticated using (
  app.in_school(school_id, 45) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy leadership_calendar_create on public.leadership_calendar for insert to authenticated with check (
  app.in_school(school_id, 70) and created_by_uid = auth.uid()
);
create policy leadership_calendar_update on public.leadership_calendar for update to authenticated
  using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));
create policy leadership_calendar_delete on public.leadership_calendar for delete to authenticated using (
  app.in_school(school_id, 70)
);

-- leadership_tasks: command (45+) reads; personal tasks from 45+, assigned
-- tasks from staff (70+). Field rules for updates are in the trigger below.
create policy leadership_tasks_read on public.leadership_tasks for select to authenticated using (
  app.in_school(school_id, 45) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy leadership_tasks_create on public.leadership_tasks for insert to authenticated with check (
  created_by_uid = auth.uid() and (
    (not is_assigned and app.in_school(school_id, 45))
    or (is_assigned and app.in_school(school_id, 70))
  )
);
create policy leadership_tasks_update on public.leadership_tasks for update to authenticated
  using (app.in_school(school_id, 45)) with check (app.in_school(school_id, 45));
create policy leadership_tasks_delete on public.leadership_tasks for delete to authenticated using (
  app.in_school(school_id, 70)
);

create function app.leadership_tasks_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  changed text[] := app.changed_cols(to_jsonb(old), to_jsonb(new));
  co      text := coalesce(app.my_company(), '');
  pos     text := coalesce(app.my_position(), '');
begin
  if auth.uid() is null or app.is_platform_admin() or app.in_school(old.school_id, 70) then
    return new;
  end if;

  -- The creator may edit content and completion, not who it is assigned to.
  if old.created_by_uid = auth.uid()
     and changed <@ array['completed', 'completed_at', 'title', 'due_date', 'description', 'priority'] then
    return new;
  end if;

  -- An assignee may tick only their own company on an assigned task.
  if old.is_assigned and changed <@ array['completed_by_company']
     and (new.completed_by_company - co) = (old.completed_by_company - co)
     and (
       (old.assigned_companies is not null
        and (cardinality(old.assigned_companies) = 0 or co = any(old.assigned_companies))
        and (coalesce(cardinality(old.assigned_positions), 0) = 0 or pos = any(old.assigned_positions)))
       or old.assigned_scope = 'all'
       or (old.assigned_scope = 'company' and old.assigned_company = co)
       or (old.assigned_scope = 'position' and pos = any(old.assigned_positions))
     ) then
    return new;
  end if;

  raise exception 'not allowed to change % on this task', changed;
end $$;

create trigger leadership_tasks_guard before update on public.leadership_tasks
  for each row execute function app.leadership_tasks_guard();

-- Marks a company done (or not) on a task without overwriting other
-- companies' ticks. Runs as the caller, so RLS and the guard still apply.
create function public.set_leadership_task_company_done(task_id uuid, company text, done boolean)
returns void language sql security invoker as $$
  update public.leadership_tasks
     set completed_by_company = completed_by_company || jsonb_build_object(company, done)
   where id = task_id
$$;
revoke execute on function public.set_leadership_task_company_done(uuid, text, boolean) from public, anon;
grant execute on function public.set_leadership_task_company_done(uuid, text, boolean) to authenticated;

-- tasks: command (45+) or the assigned position reads and updates; command
-- creates; admins (80+) delete.
create policy tasks_read on public.tasks for select to authenticated using (
  app.in_school(school_id, 45)
  or (app.in_school(school_id) and assigned_to_position = app.my_position())
  or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy tasks_create on public.tasks for insert to authenticated with check (
  app.in_school(school_id, 45)
);
create policy tasks_update on public.tasks for update to authenticated
  using (app.in_school(school_id, 45)
         or (app.in_school(school_id) and assigned_to_position = app.my_position()))
  with check (app.in_school(school_id));
create policy tasks_delete on public.tasks for delete to authenticated using (
  app.in_school(school_id, 80)
);

-- meeting_logs: staff read all; L5-69 read logs shared with company
-- leadership. Staff create; XO/CSM/BC (85+), S1 or the creator edit; 85+ or S1 delete.
create policy meeting_logs_read on public.meeting_logs for select to authenticated using (
  app.in_school(school_id, 70)
  or (app.in_school(school_id, 5) and company_access)
  or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy meeting_logs_create on public.meeting_logs for insert to authenticated with check (
  app.in_school(school_id, 70) and created_by = auth.uid()
);
create policy meeting_logs_update on public.meeting_logs for update to authenticated
  using (
    app.in_school(school_id, 85)
    or (app.in_school(school_id) and app.my_role() in ('s1_adjutant', 'battalion_xo'))
    or (app.in_school(school_id, 70) and created_by = auth.uid())
  )
  with check (app.in_school(school_id));
create policy meeting_logs_delete on public.meeting_logs for delete to authenticated using (
  app.in_school(school_id, 85) or (app.in_school(school_id) and app.my_role() = 's1_adjutant')
);

-- aar_logs: staff read all; L20-69 read their own company's. Command (45+)
-- create (for their own company below staff); creators edit content only;
-- 85+, XO or S1 edit anything; 85+ or S1 delete.
create policy aar_logs_read on public.aar_logs for select to authenticated using (
  app.in_school(school_id, 70)
  or (app.in_school(school_id, 20) and company is not null and lower(company) = lower(app.my_company()))
  or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy aar_logs_create on public.aar_logs for insert to authenticated with check (
  created_by = auth.uid() and (
    app.in_school(school_id, 70)
    or (app.in_school(school_id, 45) and lower(company) = lower(app.my_company()))
  )
);
create policy aar_logs_update on public.aar_logs for update to authenticated
  using (
    app.in_school(school_id, 85)
    or (app.in_school(school_id) and app.my_role() in ('s1_adjutant', 'battalion_xo'))
    or (app.in_school(school_id, 45) and created_by = auth.uid())
  )
  with check (app.in_school(school_id));
create policy aar_logs_delete on public.aar_logs for delete to authenticated using (
  app.in_school(school_id, 85) or (app.in_school(school_id) and app.my_role() = 's1_adjutant')
);

create function app.aar_logs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  changed text[] := app.changed_cols(to_jsonb(old), to_jsonb(new));
begin
  if auth.uid() is null or app.is_platform_admin()
     or app.in_school(old.school_id, 85)
     or (app.in_school(old.school_id) and app.my_role() in ('s1_adjutant', 'battalion_xo')) then
    return new;
  end if;
  -- Creators can't move an AAR to another company.
  if not changed <@ array['event_name', 'event_date', 'attendee_count', 'facilitators',
                          'good_items', 'improve_items', 'updated_by_name'] then
    raise exception 'creators may only change the AAR''s content, not %', changed;
  end if;
  return new;
end $$;

create trigger aar_logs_guard before update on public.aar_logs
  for each row execute function app.aar_logs_guard();

-- newsletters: published issues are public; drafts are for staff (70+).
-- S5, S6 and admins write.
create policy newsletters_public_read on public.newsletters for select using (
  status = 'published'
  and exists (select 1 from public.schools s where s.id = school_id and s.status = 'active')
);
create policy newsletters_member_read on public.newsletters for select to authenticated using (
  (app.in_school(school_id) and status = 'published')
  or app.in_school(school_id, 70) or app.is_publisher(school_id)
  or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy newsletters_write on public.newsletters for all to authenticated
  using (app.is_publisher(school_id)) with check (app.is_publisher(school_id));

-- documents: public read; S5, S6 and admins write.
create policy documents_public_read on public.documents for select using (
  exists (select 1 from public.schools s where s.id = school_id and s.status = 'active')
);
create policy documents_member_read on public.documents for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy documents_write on public.documents for all to authenticated
  using (app.is_publisher(school_id)) with check (app.is_publisher(school_id));

-- camps: members read; staff (70+) write.
create policy camps_read on public.camps for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy camps_write on public.camps for all to authenticated
  using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));

-- feedback: any member submits; S5, S6, XO, CSM, BC or instructors (95+)
-- read and triage; instructors delete.
create function app.is_feedback_reviewer(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.in_school(sid, 95)
      or (app.in_school(sid) and app.my_role() in
          ('s5_public_affairs', 's6_technology', 'battalion_xo', 'battalion_csm', 'battalion_commander'))
$$;

create policy feedback_create on public.feedback for insert to authenticated with check (
  app.in_school(school_id) and submitted_by = auth.uid()
);
create policy feedback_read on public.feedback for select to authenticated using (
  app.is_feedback_reviewer(school_id) or app.is_platform_admin()
);
create policy feedback_update on public.feedback for update to authenticated
  using (app.is_feedback_reviewer(school_id)) with check (app.is_feedback_reviewer(school_id));
create policy feedback_delete on public.feedback for delete to authenticated using (
  app.in_school(school_id, 95)
);

-- ── Realtime ────────────────────────────────────────────────────────────────

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.announcements, public.company_announcements, public.form_responses, public.poll_votes,
      public.events, public.leadership_calendar, public.leadership_tasks, public.tasks,
      public.meeting_logs, public.aar_logs, public.newsletters, public.documents,
      public.camps, public.feedback;
  end if;
end $$;
