-- Logistics & teams: uniforms, supplies, orders, fundraiser, S2/S5/S6 shops,
-- special teams, participation and service hours.
--
-- Ported from the PBHS firestore.rules match blocks for:
--   specialTeams (+results), orders, uniform_requests, uniformFormRequests,
--   uniformSizes, uniformSizeStatus, supplyRequests, fundraiserEntries,
--   s2Items, s2Inspections, s5Shop, s6Carts, s6Tasks, s6Checklists,
--   participationEvents, participationEntries, serviceHours.
--
-- Every table carries school_id (filled from the caller's profile), and every
-- policy is limited to the caller's own school, plus read access for the
-- school's district and the platform owner. Columns are the Firestore field
-- names in snake_case (linkedUid -> linked_user_id). Where a Firestore document
-- id meant something (a team slug, '<company>_<cadet>', a company name), the
-- table keeps it in `key`, unique per school.

-- ── Helpers ─────────────────────────────────────────────────────────────────

-- The caller's full name (uniform requests are matched to cadets by name).
create function app.my_full_name() returns text
language sql stable security definer set search_path = public as $$
  select full_name from public.profiles where user_id = auth.uid()
$$;

-- True when the caller has one of the given roles (approved, not suspended).
create function app.has_role(variadic roles text[]) returns boolean
language sql stable as $$
  select coalesce(app.my_role() = any(roles), false)
$$;

-- Columns whose values differ between two versions of a row.
create function app.changed_columns(a jsonb, b jsonb) returns text[]
language sql immutable as $$
  select coalesce(array_agg(n.key), '{}')
  from jsonb_each(b) n join jsonb_each(a) o using (key)
  where n.value is distinct from o.value
$$;

-- Read access every table shares: district members and platform admins.
create function app.oversight_can_read(sid uuid) returns boolean
language sql stable as $$
  select app.district_can_read(sid) or app.is_platform_admin()
$$;

-- ── Special teams (was specialTeams, public) ────────────────────────────────

create table public.special_teams (
  id               uuid primary key default gen_random_uuid(),
  school_id        uuid not null default app.my_school_id()
                   references public.schools (id) on delete cascade,
  key              text not null,               -- old doc id, a slug such as 'drill-team'
  name             text not null default '',
  status           text,
  status_color     text,
  color            text,
  season_text      text,
  icon_name        text,
  description      text,
  practice         text,
  location         text,
  requirements     text[] not null default '{}',
  disciplines      text[] not null default '{}',
  highlights       jsonb not null default '[]'::jsonb,
  leadership       jsonb not null default '[]'::jsonb,  -- [{ name, email, uid, rank, teamRole }]
  photo            text,
  commander_emails text[] not null default '{}',
  commander_uids   uuid[] not null default '{}',
  member_emails    text[] not null default '{}',
  internal_notes   text,
  last_updated_by  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (school_id, key)
);

create table public.special_team_results (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null default app.my_school_id()
             references public.schools (id) on delete cascade,
  team_id    uuid not null references public.special_teams (id) on delete cascade,
  event      text not null,
  date       date,
  placement  text,
  notes      text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index on public.special_team_results (team_id);

-- ── Battalion orders (was orders) ───────────────────────────────────────────

create table public.orders (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null default app.my_school_id()
                references public.schools (id) on delete cascade,
  content       text not null default '',
  targets       text[] not null default '{}',
  issuer        text,
  issuer_role   text not null,
  issued_by_uid uuid,
  company       text,
  active        boolean not null default true,
  timestamp     timestamptz not null default now(),
  created_at    timestamptz not null default now()
);
create index on public.orders (school_id, timestamp desc);

-- ── Uniforms ────────────────────────────────────────────────────────────────

create table public.uniform_requests (
  id                 uuid primary key default gen_random_uuid(),
  school_id          uuid not null default app.my_school_id()
                     references public.schools (id) on delete cascade,
  key                text,              -- set for auto-submitted ribbon requests (ribbon_<cadet>_<cycle>)
  issued_by          text,
  cadet_name         text not null default '',
  roster_doc_id      uuid,
  linked_user_id     uuid,
  company            text,
  rank               text,
  item               text not null default '',
  detail             text,
  notes              text,
  status             text not null default 'Pending' check (status in ('Pending', 'Approved', 'Issued')),
  requested_by_uid   uuid,
  requested_by_email text,
  auto_submitted     boolean not null default false,
  timestamp          timestamptz not null default now(),
  created_at         timestamptz not null default now(),
  unique (school_id, key)
);
create index on public.uniform_requests (school_id, company);

-- Google Form submissions, written by the server (service role) only.
create table public.uniform_form_requests (
  id               uuid primary key default gen_random_uuid(),
  school_id        uuid not null default app.my_school_id()
                   references public.schools (id) on delete cascade,
  responses        jsonb not null default '{}'::jsonb,
  submitted_at     timestamptz,
  status           text not null default 'new',
  source           text,
  roster_id        uuid,
  linked_user_id   uuid,
  roster_name      text,
  roster_company   text,
  roster_rank      text,
  match_confidence text,
  created_at       timestamptz not null default now()
);

create table public.uniform_sizes (
  id                  uuid primary key default gen_random_uuid(),
  school_id           uuid not null default app.my_school_id()
                      references public.schools (id) on delete cascade,
  key                 text not null,      -- '<company>_<cadet_id>'
  company             text not null,
  cadet_id            uuid,               -- roster id
  cadet_name          text not null default '',
  gender              text,
  linked_user_id      uuid,
  class_b_shirt_size  text,
  class_b_pants_size  text,
  pt_shirt_size       text,
  class_b_shoe_size   text,
  company_shirt_size  text,
  has_class_a         boolean not null default false,
  class_a_jacket_size text,
  updated_by_uid      uuid,
  updated_by_name     text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (school_id, key)
);
create index on public.uniform_sizes (school_id, company);
create index on public.uniform_sizes (cadet_id);

-- One row per company: the draft / submitted / pending workflow.
create table public.uniform_size_status (
  id                   uuid primary key default gen_random_uuid(),
  school_id            uuid not null default app.my_school_id()
                       references public.schools (id) on delete cascade,
  key                  text not null,     -- the company name
  company              text not null,
  status               text not null default 'draft',
  required_columns     text[],
  submitted_columns    text[],
  submitted_at         timestamptz,
  submitted_by_uid     uuid,
  submitted_by_name    text,
  pending_at           timestamptz,
  pending_note         text,
  acknowledged_at      timestamptz,
  acknowledged_by_uid  uuid,
  acknowledged_by_name text,
  reopened_at          timestamptz,
  reopened_by_uid      uuid,
  reopened_by_name     text,
  created_at           timestamptz not null default now(),
  unique (school_id, key),
  check (company = key)
);

-- ── Supply requests ─────────────────────────────────────────────────────────

create table public.supply_requests (
  id                   uuid primary key default gen_random_uuid(),
  school_id            uuid not null default app.my_school_id()
                       references public.schools (id) on delete cascade,
  requested_by_uid     uuid not null,
  requested_by_name    text,
  requested_by_company text,
  requested_at         timestamptz not null default now(),
  category             text,
  item                 text,
  custom_item          text,
  quantity             numeric,
  unit                 text,
  reason               text,
  priority             text,
  status               text not null default 'Pending',
  admin_notes          text,
  approved_by_name     text,
  approved_at          timestamptz,
  denial_reason        text,
  fulfilled_by_name    text,
  fulfilled_at         timestamptz,
  created_at           timestamptz not null default now()
);
create index on public.supply_requests (school_id, status);

-- ── Fundraiser (Fallen Heroes flags) ────────────────────────────────────────

create table public.fundraiser_entries (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null default app.my_school_id()
                    references public.schools (id) on delete cascade,
  company           text not null,
  cadet_id          text not null default 'manual',  -- roster id, or 'manual' for a name typed in
  cadet_name        text not null default '',
  linked_user_id    uuid,
  payment_type      text,
  amount            numeric not null default 0,
  flags             numeric,
  notes             text,
  order_number      text,
  order_date        text,
  split_count       int,
  submitted_by_uid  uuid,
  submitted_by_name text,
  submitted_at      timestamptz not null default now(),
  voided            boolean not null default false,
  voided_at         timestamptz,
  voided_by_uid     uuid,
  voided_by_name    text,
  created_at        timestamptz not null default now()
);
create index on public.fundraiser_entries (school_id, company);
create index on public.fundraiser_entries (linked_user_id);
create index on public.fundraiser_entries (school_id, order_number);

-- ── S2 (weapons and equipment inspections) ──────────────────────────────────

create table public.s2_items (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null default app.my_school_id()
                 references public.schools (id) on delete cascade,
  name           text not null,
  area           text,
  serial_number  text,
  is_active      boolean not null default true,
  created_by_uid uuid,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.s2_inspections (
  id                 uuid primary key default gen_random_uuid(),
  school_id          uuid not null default app.my_school_id()
                     references public.schools (id) on delete cascade,
  assigned_to_uid    uuid,
  assigned_to_name   text,
  assigned_by_uid    uuid,
  assigned_by_name   text,
  assigned_at        timestamptz not null default now(),
  status             text not null default 'pending',
  item_snapshots     jsonb not null default '[]'::jsonb,
  notes              text,
  photo_url          text,
  photo_storage_path text,
  photo_delete_at    timestamptz,
  submitted_at       timestamptz,
  approved_at        timestamptz,
  approved_by_name   text,
  rejected_at        timestamptz,
  rejected_by_name   text,
  created_at         timestamptz not null default now()
);
create index on public.s2_inspections (assigned_to_uid);

-- ── S5 shop (assignments, posts, special projects) ──────────────────────────

create table public.s5_shop (
  id                  uuid primary key default gen_random_uuid(),
  school_id           uuid not null default app.my_school_id()
                      references public.schools (id) on delete cascade,
  type                text not null,
  title               text not null default '',
  description         text,
  start_date          date,
  due_date            date,
  published           boolean not null default false,
  pdf_url             text,
  pdf_name            text,
  created_by          uuid,
  created_by_name     text,
  completions         jsonb not null default '{}'::jsonb,  -- { <rosterId>: { completed, completedAt, name, company } }
  tasks               jsonb not null default '[]'::jsonb,
  task_completions    jsonb not null default '{}'::jsonb,  -- { <taskId>: { <rosterId>: {...} } }
  subtask_completions jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now()
);

-- ── S6 (technology carts) ───────────────────────────────────────────────────

create table public.s6_carts (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null default app.my_school_id()
                references public.schools (id) on delete cascade,
  key           text,               -- slug for the seeded default carts
  name          text not null,
  serial_number text,
  is_default    boolean not null default false,
  is_active     boolean not null default true,
  sort_order    int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (school_id, key)
);

create table public.s6_tasks (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null default app.my_school_id()
                 references public.schools (id) on delete cascade,
  cart_id        uuid not null references public.s6_carts (id) on delete cascade,
  cart_name      text,
  name           text not null,
  is_default     boolean not null default false,
  is_active      boolean not null default true,
  sort_order     int not null default 0,
  created_by_uid uuid,
  created_at     timestamptz not null default now()
);

create table public.s6_checklists (
  id                 uuid primary key default gen_random_uuid(),
  school_id          uuid not null default app.my_school_id()
                     references public.schools (id) on delete cascade,
  key                text not null,     -- '<date>_<cart id>'
  date               date not null,
  cart_id            uuid references public.s6_carts (id) on delete set null,
  cart_name          text,
  status             text not null default 'pending',
  items              jsonb not null default '[]'::jsonb,
  completed_by_uid   uuid,
  completed_by_name  text,
  completed_by_email text,
  submitted_at       timestamptz,
  photo_url          text,
  photo_storage_path text,
  reviewed_at        timestamptz,
  reviewed_by_name   text,
  created_at         timestamptz not null default now(),
  unique (school_id, key)
);
create index on public.s6_checklists (school_id, date);

-- ── Participation and service hours ─────────────────────────────────────────

create table public.participation_events (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null default app.my_school_id()
                  references public.schools (id) on delete cascade,
  name            text not null,
  event_type      text,
  date            date,
  notes           text,
  quarter         text,
  created_by      uuid,
  created_by_name text,
  created_at      timestamptz not null default now()
);

create table public.participation_entries (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null default app.my_school_id()
                 references public.schools (id) on delete cascade,
  event_id       uuid not null references public.participation_events (id) on delete cascade,
  cadet_id       uuid,
  cadet_name     text,
  company        text,
  logged_by      uuid,
  logged_by_name text,
  logged_at      timestamptz not null default now(),
  created_at     timestamptz not null default now()
);
create index on public.participation_entries (event_id);

create table public.service_hours (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null default app.my_school_id()
                 references public.schools (id) on delete cascade,
  submitted_by   uuid,
  linked_user_id uuid,
  cadet_name     text,
  company        text,
  activity_name  text not null,
  date           date,
  time_in        text,
  time_out       text,
  total_hours    numeric not null check (total_hours > 0),
  contact_name   text,
  contact_phone  text,
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  submitted_at   timestamptz not null default now(),
  reviewed_by    uuid,
  reviewed_at    timestamptz,
  created_at     timestamptz not null default now()
);
create index on public.service_hours (linked_user_id);

-- ── Grants ──────────────────────────────────────────────────────────────────
-- UPDATE is granted per column so id, school_id and created_at never change.

alter table public.special_teams         enable row level security;
alter table public.special_team_results  enable row level security;
alter table public.orders                enable row level security;
alter table public.uniform_requests      enable row level security;
alter table public.uniform_form_requests enable row level security;
alter table public.uniform_sizes         enable row level security;
alter table public.uniform_size_status   enable row level security;
alter table public.supply_requests       enable row level security;
alter table public.fundraiser_entries    enable row level security;
alter table public.s2_items              enable row level security;
alter table public.s2_inspections        enable row level security;
alter table public.s5_shop               enable row level security;
alter table public.s6_carts              enable row level security;
alter table public.s6_tasks              enable row level security;
alter table public.s6_checklists         enable row level security;
alter table public.participation_events  enable row level security;
alter table public.participation_entries enable row level security;
alter table public.service_hours         enable row level security;

-- Visitors see each team's public card, not internal notes or commander emails.
grant select (id, school_id, key, name, status, status_color, color, season_text, icon_name,
              description, practice, location, requirements, disciplines, highlights,
              leadership, photo, commander_uids)
  on public.special_teams to anon;

grant select, insert, delete on
  public.special_teams, public.special_team_results, public.orders, public.uniform_requests,
  public.uniform_sizes, public.uniform_size_status, public.supply_requests,
  public.fundraiser_entries, public.s2_items, public.s2_inspections, public.s5_shop,
  public.s6_carts, public.s6_tasks, public.s6_checklists, public.participation_events,
  public.participation_entries, public.service_hours
  to authenticated;
grant select on public.uniform_form_requests to authenticated;

grant update (name, status, status_color, color, season_text, icon_name, description, practice,
              location, requirements, disciplines, highlights, leadership, photo,
              commander_emails, commander_uids, member_emails, internal_notes, last_updated_by,
              updated_at)
  on public.special_teams to authenticated;
grant update (content, targets, active) on public.orders to authenticated;
grant update (issued_by, cadet_name, roster_doc_id, linked_user_id, company, rank, item, detail,
              notes, status, requested_by_uid, requested_by_email, auto_submitted, timestamp)
  on public.uniform_requests to authenticated;
grant update (status) on public.uniform_form_requests to authenticated;
grant update (company, cadet_id, cadet_name, gender, linked_user_id, class_b_shirt_size,
              class_b_pants_size, pt_shirt_size, class_b_shoe_size, company_shirt_size,
              has_class_a, class_a_jacket_size, updated_by_uid, updated_by_name, updated_at)
  on public.uniform_sizes to authenticated;
grant update (status, required_columns, submitted_columns, submitted_at, submitted_by_uid,
              submitted_by_name, pending_at, pending_note, acknowledged_at, acknowledged_by_uid,
              acknowledged_by_name, reopened_at, reopened_by_uid, reopened_by_name)
  on public.uniform_size_status to authenticated;
grant update (status, admin_notes, approved_by_name, approved_at, denial_reason,
              fulfilled_by_name, fulfilled_at)
  on public.supply_requests to authenticated;
grant update (company, cadet_id, cadet_name, linked_user_id, payment_type, amount, flags, notes,
              order_number, order_date, split_count, voided, voided_at, voided_by_uid, voided_by_name)
  on public.fundraiser_entries to authenticated;
grant update (name, area, serial_number, is_active, updated_at) on public.s2_items to authenticated;
grant update (assigned_to_uid, assigned_to_name, status, item_snapshots, notes, photo_url,
              photo_storage_path, photo_delete_at, submitted_at, approved_at, approved_by_name,
              rejected_at, rejected_by_name)
  on public.s2_inspections to authenticated;
grant update (type, title, description, start_date, due_date, published, pdf_url, pdf_name,
              completions, tasks, task_completions, subtask_completions)
  on public.s5_shop to authenticated;
grant update (name, serial_number, is_active, sort_order, updated_at) on public.s6_carts to authenticated;
grant update (cart_name, name, is_active, sort_order) on public.s6_tasks to authenticated;
grant update (status, items, completed_by_uid, completed_by_name, completed_by_email,
              submitted_at, photo_url, photo_storage_path, reviewed_at, reviewed_by_name)
  on public.s6_checklists to authenticated;
grant update (name, event_type, date, notes, quarter) on public.participation_events to authenticated;
grant update (status, reviewed_by, reviewed_at) on public.service_hours to authenticated;

-- ── Policies ────────────────────────────────────────────────────────────────

-- special_teams: public read; admins (80+) create/delete; admins or the
-- team's own commanders update.
create policy special_teams_public_read on public.special_teams for select to anon using (
  exists (select 1 from public.schools s where s.id = school_id and s.status = 'active')
);
create policy special_teams_member_read on public.special_teams for select to authenticated using (
  school_id = app.my_school_id() or app.oversight_can_read(school_id)
);
create policy special_teams_create on public.special_teams for insert to authenticated
  with check (app.in_school(school_id, 80));
create policy special_teams_update on public.special_teams for update to authenticated
  using (app.in_school(school_id, 80) or (app.in_school(school_id) and auth.uid() = any(commander_uids)))
  with check (app.my_school_id() = school_id);
create policy special_teams_delete on public.special_teams for delete to authenticated
  using (app.in_school(school_id, 80));

-- special_team_results: members read; command (45+) add and delete.
create policy special_team_results_read on public.special_team_results for select to authenticated using (
  app.in_school(school_id) or app.oversight_can_read(school_id)
);
create policy special_team_results_create on public.special_team_results for insert to authenticated
  with check (app.in_school(school_id, 45)
              and exists (select 1 from public.special_teams t where t.id = team_id and t.school_id = special_team_results.school_id));
create policy special_team_results_delete on public.special_team_results for delete to authenticated
  using (app.in_school(school_id, 45));

-- orders: members read; staff (70+) issue in their own role's name; change or
-- delete only an order whose issuer is at or below your level.
create policy orders_read on public.orders for select to authenticated using (
  app.in_school(school_id) or app.oversight_can_read(school_id)
);
create policy orders_create on public.orders for insert to authenticated
  with check (app.in_school(school_id, 70) and issuer_role = app.my_role());
create policy orders_update on public.orders for update to authenticated
  using (app.in_school(school_id) and app.my_level() >= app.role_level(issuer_role))
  with check (app.in_school(school_id));
create policy orders_delete on public.orders for delete to authenticated
  using (app.in_school(school_id) and app.my_level() >= app.role_level(issuer_role));

-- uniform_requests (UniformRequests.jsx roles):
--   approvers  S4, battalion XO/BC/CSM, sergeant major
--   requesters approvers + company S4 assistants; staff (70+) for auto-submitted ribbons
create function app.can_approve_uniform() returns boolean
language sql stable as $$
  select app.has_role('s4_logistics', 'battalion_xo', 'battalion_commander', 'battalion_csm', 'sergeant_major')
$$;

create policy uniform_requests_read on public.uniform_requests for select to authenticated using (
  (app.in_school(school_id) and (
     app.can_approve_uniform()
     or app.my_level() >= 70            -- staff observers and admins
     or ((app.has_role('company_s4_assistant') or app.my_level() between 45 and 55)
         and company = app.my_company())
     or cadet_name = app.my_full_name()
     or requested_by_uid = auth.uid()))
  or app.oversight_can_read(school_id)
);
create policy uniform_requests_create on public.uniform_requests for insert to authenticated
  with check (app.in_school(school_id) and (
    app.can_approve_uniform() or app.has_role('company_s4_assistant') or app.my_level() >= 70));
create policy uniform_requests_update on public.uniform_requests for update to authenticated
  using (app.in_school(school_id) and (
    app.can_approve_uniform()
    or (app.my_level() >= 70 and auto_submitted)
    or (requested_by_uid = auth.uid() and status = 'Approved')))
  with check (app.in_school(school_id));
create policy uniform_requests_delete on public.uniform_requests for delete to authenticated
  using (app.in_school(school_id) and app.can_approve_uniform());

-- The requester may only flip their own request from Approved to Issued.
create function app.uniform_requests_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or app.is_platform_admin() or app.can_approve_uniform()
     or (app.my_level() >= 70 and old.auto_submitted) then
    return new;
  end if;
  if old.status = 'Approved' and new.status = 'Issued'
     and app.changed_columns(to_jsonb(old), to_jsonb(new)) <@ array['status'] then
    return new;
  end if;
  raise exception 'you can only mark your own approved request as received';
end $$;
create trigger uniform_requests_guard before update on public.uniform_requests
  for each row execute function app.uniform_requests_guard();

-- uniform_form_requests: staff (70+) and company S4 assistants read; staff
-- update the status. Rows are created by the server only.
create policy uniform_form_requests_read on public.uniform_form_requests for select to authenticated using (
  (app.in_school(school_id) and (app.my_level() >= 70 or app.has_role('company_s4_assistant')))
  or app.oversight_can_read(school_id)
);
create policy uniform_form_requests_update on public.uniform_form_requests for update to authenticated
  using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));

-- uniform_sizes: members read (sizes are not sensitive); staff (70+) write any
-- company; company command (45+) and company S4/S1 assistants their own.
create function app.can_input_company(sid uuid, co text) returns boolean
language sql stable as $$
  select app.in_school(sid) and (
    app.my_level() >= 70
    or ((app.my_level() >= 45 or app.has_role('company_s4_assistant', 'company_s1_assistant'))
        and co = app.my_company()))
$$;

create policy uniform_sizes_read on public.uniform_sizes for select to authenticated using (
  app.in_school(school_id) or app.oversight_can_read(school_id)
);
create policy uniform_sizes_create on public.uniform_sizes for insert to authenticated
  with check (app.can_input_company(school_id, company));
create policy uniform_sizes_update on public.uniform_sizes for update to authenticated
  using (app.can_input_company(school_id, company))
  with check (app.can_input_company(school_id, company));
create policy uniform_sizes_delete on public.uniform_sizes for delete to authenticated
  using (app.in_school(school_id, 70));

-- uniform_size_status: same gate as input, by company (plus battalion S4).
create policy uniform_size_status_read on public.uniform_size_status for select to authenticated using (
  app.can_input_company(school_id, company)
  or (app.in_school(school_id) and app.has_role('s4_logistics'))
  or app.oversight_can_read(school_id)
);
create policy uniform_size_status_write on public.uniform_size_status for all to authenticated
  using (app.can_input_company(school_id, company)
         or (app.in_school(school_id) and app.has_role('s4_logistics')))
  with check (app.can_input_company(school_id, company)
         or (app.in_school(school_id) and app.has_role('s4_logistics')));

-- supply_requests: command (45+) submit their own; admins (80+) see and manage all.
create policy supply_requests_read on public.supply_requests for select to authenticated using (
  (app.in_school(school_id) and (app.my_level() >= 80 or requested_by_uid = auth.uid()))
  or app.oversight_can_read(school_id)
);
create policy supply_requests_create on public.supply_requests for insert to authenticated
  with check (app.in_school(school_id, 45) and requested_by_uid = auth.uid() and status = 'Pending');
create policy supply_requests_update on public.supply_requests for update to authenticated
  using (app.in_school(school_id, 80)) with check (app.in_school(school_id, 80));
create policy supply_requests_delete on public.supply_requests for delete to authenticated
  using (app.in_school(school_id, 80));

-- fundraiser_entries: staff (70+) all; company command (45+) own company;
-- any cadet reads their own entries. Only staff delete (pages void instead).
create policy fundraiser_entries_read on public.fundraiser_entries for select to authenticated using (
  (app.in_school(school_id) and (
     app.my_level() >= 70
     or (app.my_level() >= 45 and company = app.my_company())
     or linked_user_id = auth.uid()))
  or app.oversight_can_read(school_id)
);
create policy fundraiser_entries_create on public.fundraiser_entries for insert to authenticated
  with check (app.in_school(school_id) and (
    app.my_level() >= 70 or (app.my_level() >= 45 and company = app.my_company())));
create policy fundraiser_entries_update on public.fundraiser_entries for update to authenticated
  using (app.in_school(school_id) and (
    app.my_level() >= 70 or (app.my_level() >= 45 and company = app.my_company())))
  with check (app.in_school(school_id) and (
    app.my_level() >= 70 or (app.my_level() >= 45 and company = app.my_company())));
create policy fundraiser_entries_delete on public.fundraiser_entries for delete to authenticated
  using (app.in_school(school_id, 70));

-- E-store order numbers must be unique across the school, including entries
-- in companies the caller can't read. Returns only true/false.
create function public.fundraiser_order_number_taken(p_order_number text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app.my_level(), 0) >= 45 and exists (
    select 1 from public.fundraiser_entries
    where school_id = app.my_school_id() and order_number = p_order_number and not voided)
$$;
revoke all on function public.fundraiser_order_number_taken(text) from public, anon;
grant execute on function public.fundraiser_order_number_taken(text) to authenticated;

-- s2_items: members read; S2 or 85+ write.
create policy s2_items_read on public.s2_items for select to authenticated using (
  app.in_school(school_id) or app.oversight_can_read(school_id)
);
create policy s2_items_write on public.s2_items for all to authenticated
  using (app.in_school(school_id) and (app.has_role('s2_intelligence') or app.my_level() >= 85))
  with check (app.in_school(school_id) and (app.has_role('s2_intelligence') or app.my_level() >= 85));

-- s2_inspections: S2 or 85+ manage; the assigned assistant reads and submits theirs.
create policy s2_inspections_read on public.s2_inspections for select to authenticated using (
  (app.in_school(school_id) and (app.has_role('s2_intelligence') or app.my_level() >= 85
                                 or assigned_to_uid = auth.uid()))
  or app.oversight_can_read(school_id)
);
create policy s2_inspections_create on public.s2_inspections for insert to authenticated
  with check (app.in_school(school_id) and (app.has_role('s2_intelligence') or app.my_level() >= 85));
create policy s2_inspections_update on public.s2_inspections for update to authenticated
  using (app.in_school(school_id) and (app.has_role('s2_intelligence') or app.my_level() >= 85
                                       or assigned_to_uid = auth.uid()))
  with check (app.in_school(school_id));
create policy s2_inspections_delete on public.s2_inspections for delete to authenticated
  using (app.in_school(school_id) and (app.has_role('s2_intelligence') or app.my_level() >= 85));

-- The assigned assistant may submit (checklist, notes, photo), not approve or reassign.
create function app.s2_inspections_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or app.is_platform_admin()
     or app.has_role('s2_intelligence') or app.my_level() >= 85 then
    return new;
  end if;
  if not app.changed_columns(to_jsonb(old), to_jsonb(new)) <@ array[
       'status', 'item_snapshots', 'notes', 'photo_url', 'photo_storage_path',
       'photo_delete_at', 'submitted_at']
     or new.status not in ('pending', 'submitted') then
    raise exception 'assistants can only submit their inspection';
  end if;
  return new;
end $$;
create trigger s2_inspections_guard before update on public.s2_inspections
  for each row execute function app.s2_inspections_guard();

-- s5_shop: S5 or 80+ manage; staff (70+) read; company S5 assistants read
-- published items and may only change completion entries.
create policy s5_shop_read on public.s5_shop for select to authenticated using (
  (app.in_school(school_id) and (
     app.my_level() >= 70 or app.has_role('s5_public_affairs')
     or (app.has_role('company_s5_assistant') and published)))
  or app.oversight_can_read(school_id)
);
create policy s5_shop_create on public.s5_shop for insert to authenticated
  with check (app.in_school(school_id) and (app.has_role('s5_public_affairs') or app.my_level() >= 80));
create policy s5_shop_update on public.s5_shop for update to authenticated
  using (app.in_school(school_id) and (
    app.has_role('s5_public_affairs') or app.my_level() >= 80
    or (app.has_role('company_s5_assistant') and published)))
  with check (app.in_school(school_id));
create policy s5_shop_delete on public.s5_shop for delete to authenticated
  using (app.in_school(school_id) and (app.has_role('s5_public_affairs') or app.my_level() >= 80));

create function app.s5_shop_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or app.is_platform_admin()
     or app.has_role('s5_public_affairs') or app.my_level() >= 80 then
    return new;
  end if;
  if not app.changed_columns(to_jsonb(old), to_jsonb(new))
         <@ array['completions', 'task_completions', 'subtask_completions'] then
    raise exception 'assistants can only update completions';
  end if;
  return new;
end $$;
create trigger s5_shop_guard before update on public.s5_shop
  for each row execute function app.s5_shop_guard();

-- Sets completions[key] (or task_completions[key][subkey]) without replacing
-- other cadets' entries; replaces Firestore's `completions.<id>` field paths.
-- Runs as the caller, so the policies and guard above still apply.
create function public.s5_shop_set_completion(
  p_id uuid, p_field text, p_key text, p_subkey text, p_value jsonb
) returns void
language plpgsql security invoker set search_path = public as $$
declare
  v jsonb;
begin
  if p_field not in ('completions', 'task_completions', 'subtask_completions') then
    raise exception 'unknown completion field %', p_field;
  end if;
  v := case when p_subkey is null then p_value else jsonb_build_object(p_subkey, p_value) end;
  if p_field = 'completions' then
    update public.s5_shop set completions = completions || jsonb_build_object(p_key, v) where id = p_id;
  elsif p_field = 'task_completions' then
    update public.s5_shop
      set task_completions = task_completions || jsonb_build_object(p_key, coalesce(task_completions -> p_key, '{}') || v)
      where id = p_id;
  else
    update public.s5_shop
      set subtask_completions = subtask_completions || jsonb_build_object(p_key, coalesce(subtask_completions -> p_key, '{}') || v)
      where id = p_id;
  end if;
  if not found then raise exception 'item not found or not allowed'; end if;
end $$;
revoke all on function public.s5_shop_set_completion(uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.s5_shop_set_completion(uuid, text, text, text, jsonb) to authenticated;

-- s6_carts / s6_tasks: members read; S6 or 85+ write.
create policy s6_carts_read on public.s6_carts for select to authenticated using (
  app.in_school(school_id) or app.oversight_can_read(school_id)
);
create policy s6_carts_write on public.s6_carts for all to authenticated
  using (app.in_school(school_id) and (app.has_role('s6_technology') or app.my_level() >= 85))
  with check (app.in_school(school_id) and (app.has_role('s6_technology') or app.my_level() >= 85));

create policy s6_tasks_read on public.s6_tasks for select to authenticated using (
  app.in_school(school_id) or app.oversight_can_read(school_id)
);
create policy s6_tasks_write on public.s6_tasks for all to authenticated
  using (app.in_school(school_id) and (app.has_role('s6_technology') or app.my_level() >= 85))
  with check (app.in_school(school_id) and (app.has_role('s6_technology') or app.my_level() >= 85)
              and exists (select 1 from public.s6_carts c where c.id = cart_id and c.school_id = s6_tasks.school_id));

-- s6_checklists: S6, S5 (review), company S6 assistants and 85+ read;
-- assistants create and complete unclaimed or their own checklists.
create policy s6_checklists_read on public.s6_checklists for select to authenticated using (
  (app.in_school(school_id) and (
     app.has_role('s6_technology', 's5_public_affairs', 'company_s6_assistant') or app.my_level() >= 85))
  or app.oversight_can_read(school_id)
);
create policy s6_checklists_create on public.s6_checklists for insert to authenticated
  with check (app.in_school(school_id) and (
    app.has_role('s6_technology', 'company_s6_assistant') or app.my_level() >= 85));
create policy s6_checklists_update on public.s6_checklists for update to authenticated
  using (app.in_school(school_id) and (
    app.has_role('s6_technology', 's5_public_affairs') or app.my_level() >= 85
    or (app.has_role('company_s6_assistant')
        and (completed_by_uid is null or completed_by_uid = auth.uid()))))
  with check (app.in_school(school_id) and (
    app.has_role('s6_technology', 's5_public_affairs') or app.my_level() >= 85
    or (app.has_role('company_s6_assistant')
        and (completed_by_uid is null or completed_by_uid = auth.uid()))));
create policy s6_checklists_delete on public.s6_checklists for delete to authenticated
  using (app.in_school(school_id) and (app.has_role('s6_technology') or app.my_level() >= 85));

-- participation: command (45+) read; staff (70+) write; entries never change.
create policy participation_events_read on public.participation_events for select to authenticated using (
  app.in_school(school_id, 45) or app.oversight_can_read(school_id)
);
create policy participation_events_write on public.participation_events for all to authenticated
  using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));

create policy participation_entries_read on public.participation_entries for select to authenticated using (
  app.in_school(school_id, 45) or app.oversight_can_read(school_id)
);
create policy participation_entries_create on public.participation_entries for insert to authenticated
  with check (app.in_school(school_id, 70)
              and exists (select 1 from public.participation_events e
                          where e.id = event_id and e.school_id = participation_entries.school_id));
create policy participation_entries_delete on public.participation_entries for delete to authenticated
  using (app.in_school(school_id, 70));

-- service_hours: command (45+) submit their own; staff (70+) see and review
-- all; everyone sees their own.
create policy service_hours_read on public.service_hours for select to authenticated using (
  (app.in_school(school_id) and (app.my_level() >= 70 or linked_user_id = auth.uid()))
  or app.oversight_can_read(school_id)
);
create policy service_hours_create on public.service_hours for insert to authenticated
  with check (app.in_school(school_id, 45) and status = 'pending'
              and (app.my_level() >= 70 or linked_user_id = auth.uid()));
create policy service_hours_update on public.service_hours for update to authenticated
  using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));
create policy service_hours_delete on public.service_hours for delete to authenticated
  using (app.in_school(school_id, 70));

-- ── Realtime (pages watch these live) ───────────────────────────────────────

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.special_teams, public.special_team_results, public.orders, public.uniform_requests,
      public.uniform_form_requests, public.uniform_sizes, public.uniform_size_status,
      public.supply_requests, public.fundraiser_entries, public.s2_items, public.s2_inspections,
      public.s5_shop, public.s6_carts, public.s6_tasks, public.s6_checklists,
      public.participation_events, public.participation_entries, public.service_hours;
  end if;
end $$;
