-- Roster & personnel group: roster changes, roster changelog and pending
-- deletions, yearly history, public leadership and instructors, attendance,
-- the activity log, S1 form tracker, fallen heroes, and direct messages.
--
-- Ported from the matching match blocks in firestore.rules (PBHS). Field locks
-- that Firestore wrote with diff().affectedKeys() are BEFORE UPDATE triggers.

-- ── roster (table from the tenancy migration) ───────────────────────────────

alter table public.roster alter column school_id set default app.my_school_id();
alter table public.roster alter column created_by set default auth.uid();
alter table public.roster add column secondary_position text;
alter table public.roster add column cadet_number int;
-- The PBHS app stores 'roster' or 'portal' (which side is the master copy).
alter table public.roster alter column sync_master drop default;
alter table public.roster alter column sync_master drop not null;
alter table public.roster alter column sync_master type text
  using case when sync_master then 'portal' else null end;
alter table public.roster add constraint roster_sync_master_check
  check (sync_master in ('roster', 'portal'));
create unique index roster_cadet_number_key on public.roster (school_id, cadet_number);
create index on public.roster (school_id, secondary_company);
create index on public.roster (linked_user_id);

grant update (secondary_position) on public.roster to authenticated;

-- Cadet numbers: permanent, per school, never reused (was settings/cadetCounter).
create table public.roster_counters (
  school_id   uuid primary key references public.schools (id) on delete cascade,
  last_number int not null default 0
);
alter table public.roster_counters enable row level security;  -- no client access

create function app.next_cadet_number(sid uuid) returns int
language sql security definer set search_path = public as $$
  insert into public.roster_counters as c (school_id, last_number) values (sid, 1)
  on conflict (school_id) do update set last_number = c.last_number + 1
  returning last_number
$$;

create function app.roster_number() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.cadet_number is null or auth.uid() is not null then
    new.cadet_number := app.next_cadet_number(new.school_id);
  else
    -- Server-side import with explicit numbers: keep the counter ahead of them.
    insert into public.roster_counters as c (school_id, last_number) values (new.school_id, new.cadet_number)
    on conflict (school_id) do update set last_number = greatest(c.last_number, excluded.last_number);
  end if;
  return new;
end $$;

create trigger roster_number before insert on public.roster
  for each row execute function app.roster_number();

-- cadet_number can't be changed from the client (no column grant). Staff can
-- number any cadets that have none, oldest first.
create function public.roster_assign_cadet_numbers() returns int
language plpgsql security definer set search_path = public as $$
declare
  sid uuid := app.my_school_id();
  r   record;
  n   int := 0;
begin
  if not app.in_school(sid, 70) then
    raise exception 'staff only' using errcode = '42501';
  end if;
  for r in select id from public.roster
           where school_id = sid and cadet_number is null
           order by created_at, id for update loop
    update public.roster set cadet_number = app.next_cadet_number(sid) where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.roster_assign_cadet_numbers() from public;
grant execute on function public.roster_assign_cadet_numbers() to authenticated;

-- ── roster_changelog (was /rosterChangelog) ─────────────────────────────────
-- Append-only before/after snapshots. Writers 35+, readers staff 70+.

create table public.roster_changelog (
  id                   uuid primary key default gen_random_uuid(),
  school_id            uuid not null default app.my_school_id()
                       references public.schools (id) on delete cascade,
  created_at           timestamptz not null default now(),
  roster_id            uuid references public.roster (id) on delete set null,
  cadet_name           text,
  changes              jsonb not null default '{}'::jsonb,
  changed_by           uuid default auth.uid(),
  changed_by_name      text,
  changed_by_role      text,
  flagged_for_approval boolean not null default false,
  flag_reason          text,
  "timestamp"          timestamptz not null default now()
);
create index on public.roster_changelog (school_id, "timestamp" desc);
create index on public.roster_changelog (roster_id);

alter table public.roster_changelog enable row level security;
grant select, insert on public.roster_changelog to authenticated;

create policy roster_changelog_read on public.roster_changelog for select to authenticated using (
  app.in_school(school_id, 70) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy roster_changelog_create on public.roster_changelog for insert to authenticated with check (
  app.in_school(school_id, 35) and changed_by = auth.uid()
);

-- ── roster_pending_actions (was /rosterPendingActions) ──────────────────────
-- Deletion requests from company command (45+) and assistants (35); staff
-- (70+) review them.

create table public.roster_pending_actions (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null default app.my_school_id()
                    references public.schools (id) on delete cascade,
  created_at        timestamptz not null default now(),
  type              text not null default 'delete',
  roster_id         uuid references public.roster (id) on delete set null,
  cadet_name        text,
  cadet_company     text,
  cadet_rank        text,
  cadet_position    text,
  requested_by      uuid default auth.uid(),
  requested_by_name text,
  requested_by_role text,
  status            text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by       uuid,
  reviewed_by_name  text,
  reviewed_at       timestamptz
);
create index on public.roster_pending_actions (school_id, status, created_at);

alter table public.roster_pending_actions enable row level security;
grant select, insert, delete on public.roster_pending_actions to authenticated;
grant update (status, reviewed_by, reviewed_by_name, reviewed_at) on public.roster_pending_actions to authenticated;

create policy roster_pending_read on public.roster_pending_actions for select to authenticated using (
  app.in_school(school_id, 70) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy roster_pending_create on public.roster_pending_actions for insert to authenticated with check (
  app.in_school(school_id, 35) and requested_by = auth.uid() and status = 'pending'
);
create policy roster_pending_update on public.roster_pending_actions for update to authenticated
  using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));
create policy roster_pending_delete on public.roster_pending_actions for delete to authenticated using (
  app.in_school(school_id, 70)
);

-- ── cadet_yearly_history (was /cadetYearlyHistory) ──────────────────────────
-- Year-end snapshots. Admin (80+) writes; company command (45+) reads own company.

create table public.cadet_yearly_history (
  id                  uuid primary key default gen_random_uuid(),
  school_id           uuid not null default app.my_school_id()
                      references public.schools (id) on delete cascade,
  created_at          timestamptz not null default now(),
  roster_id           uuid references public.roster (id) on delete set null,
  cadet_name          text not null default '',
  company             text,
  rank                text,
  position            text,
  let_level           text,
  awards              text,
  camp_notes          text,
  scores              jsonb,
  school_year         text not null,
  archived            boolean not null default true,
  archived_at         timestamptz not null default now(),
  archived_by_name    text,
  archived_by_user_id uuid
);
create index on public.cadet_yearly_history (school_id, school_year);
create index on public.cadet_yearly_history (roster_id);

alter table public.cadet_yearly_history enable row level security;
grant select, insert, delete on public.cadet_yearly_history to authenticated;
grant update (cadet_name, company, rank, position, let_level, awards, camp_notes, scores,
              school_year, archived) on public.cadet_yearly_history to authenticated;

create policy history_read on public.cadet_yearly_history for select to authenticated using (
  app.in_school(school_id, 80)
  or (app.in_school(school_id, 45) and company = app.my_company())
  or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy history_write on public.cadet_yearly_history for all to authenticated
  using (app.in_school(school_id, 80)) with check (app.in_school(school_id, 80));

-- ── leadership (was /leadership) ────────────────────────────────────────────
-- Public chain-of-command display. key is the old document id
-- (battalion_commander, commander_alpha, pl_alpha_1st_platoon, ...).
-- Commanders (55+) write, so the roster save can keep it in sync.

create table public.leadership (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.my_school_id()
              references public.schools (id) on delete cascade,
  created_at  timestamptz not null default now(),
  key         text not null,
  name        text,
  rank        text,
  role        text,
  company     text,
  platoon     text,
  squad       text,
  portrait    text,
  quote       text,
  roster_sync boolean not null default false,
  sync_master text,
  synced_at   timestamptz,
  updated_at  timestamptz not null default now(),
  unique (school_id, key)
);

alter table public.leadership enable row level security;
grant select on public.leadership to anon;
grant select, insert, delete on public.leadership to authenticated;
grant update (name, rank, role, company, platoon, squad, portrait, quote, roster_sync,
              sync_master, synced_at, updated_at) on public.leadership to authenticated;

create policy leadership_public_read on public.leadership for select using (
  exists (select 1 from public.schools s where s.id = school_id and s.status = 'active')
);
create policy leadership_member_read on public.leadership for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy leadership_write on public.leadership for all to authenticated
  using (app.in_school(school_id, 55)) with check (app.in_school(school_id, 55));

-- ── instructors (was /instructors) ──────────────────────────────────────────
-- key is the old document id ('sai', 'ai'). Public read; S5, S6 or admins write.

create table public.instructors (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null default app.my_school_id()
             references public.schools (id) on delete cascade,
  created_at timestamptz not null default now(),
  key        text not null,
  type       text,
  name       text,
  portrait   text,
  unique (school_id, key)
);

alter table public.instructors enable row level security;
grant select on public.instructors to anon;
grant select, insert, delete on public.instructors to authenticated;
grant update (type, name, portrait) on public.instructors to authenticated;

create policy instructors_public_read on public.instructors for select using (
  exists (select 1 from public.schools s where s.id = school_id and s.status = 'active')
);
create policy instructors_member_read on public.instructors for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy instructors_write on public.instructors for all to authenticated
  using (app.in_school(school_id, 80)
         or (app.in_school(school_id) and app.my_role() in ('s5_public_affairs', 's6_technology')))
  with check (app.in_school(school_id, 80)
         or (app.in_school(school_id) and app.my_role() in ('s5_public_affairs', 's6_technology')));

-- ── attendance (was /attendance) ────────────────────────────────────────────
-- Read: command (45+). Create/delete: staff (70+). Update: staff any field,
-- command only `records` (roster id -> status).

create table public.attendance (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null default app.my_school_id()
             references public.schools (id) on delete cascade,
  created_at timestamptz not null default now(),
  title      text not null default '',
  type       text,
  date       date,
  notes      text,
  created_by uuid default auth.uid(),
  records    jsonb not null default '{}'::jsonb
);
create index on public.attendance (school_id, created_at desc);

alter table public.attendance enable row level security;
grant select, insert, delete on public.attendance to authenticated;
grant update (title, type, date, notes, records) on public.attendance to authenticated;

create policy attendance_read on public.attendance for select to authenticated using (
  app.in_school(school_id, 45) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy attendance_create on public.attendance for insert to authenticated with check (
  app.in_school(school_id, 70)
);
create policy attendance_update on public.attendance for update to authenticated
  using (app.in_school(school_id, 45)) with check (app.in_school(school_id, 45));
create policy attendance_delete on public.attendance for delete to authenticated using (
  app.in_school(school_id, 70)
);

create function app.attendance_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or app.is_platform_admin() or app.in_school(old.school_id, 70) then
    return new;
  end if;
  if new.title is distinct from old.title or new.type is distinct from old.type
     or new.date is distinct from old.date or new.notes is distinct from old.notes then
    raise exception 'command may only change attendance records';
  end if;
  return new;
end $$;

create trigger attendance_guard before update on public.attendance
  for each row execute function app.attendance_guard();

-- ── admin_log (was /adminLog) ───────────────────────────────────────────────
-- Activity feed. Staff (70+) read; 35+ write entries as themselves. Immutable.

create table public.admin_log (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null default app.my_school_id()
                 references public.schools (id) on delete cascade,
  created_at     timestamptz not null default now(),
  type           text,
  action         text,
  description    text,
  user_id        uuid default auth.uid(),
  user_full_name text,
  user_role      text,
  target_id      text,
  target_name    text,
  category       text,
  notes          text,
  "timestamp"    timestamptz not null default now()
);
create index on public.admin_log (school_id, "timestamp" desc);

alter table public.admin_log enable row level security;
grant select, insert on public.admin_log to authenticated;

create policy admin_log_read on public.admin_log for select to authenticated using (
  app.in_school(school_id, 70) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy admin_log_create on public.admin_log for insert to authenticated with check (
  app.in_school(school_id, 35) and user_id = auth.uid()
);

-- ── form_events and form_submissions (was /formEvents, /formSubmissions) ────
-- S1 form tracker. One submission row per cadet per event.

create table public.form_events (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null default app.my_school_id()
                  references public.schools (id) on delete cascade,
  created_at      timestamptz not null default now(),
  title           text not null default '',
  due_date        timestamptz,
  scope           text not null default 'battalion' check (scope in ('battalion', 'company')),
  company         text,
  created_by      uuid default auth.uid(),
  created_by_name text,
  created_by_role text,
  total_cadets    int not null default 0,
  archived        boolean not null default false
);
create index on public.form_events (school_id, due_date);

alter table public.form_events enable row level security;
grant select, insert, delete on public.form_events to authenticated;
grant update (title, due_date, scope, company, archived) on public.form_events to authenticated;

create policy form_events_read on public.form_events for select to authenticated using (
  app.in_school(school_id, 35) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy form_events_create on public.form_events for insert to authenticated with check (
  app.in_school(school_id, 45)
);
create policy form_events_update on public.form_events for update to authenticated
  using (app.in_school(school_id, 45)
         or (app.in_school(school_id) and app.my_role() in ('company_s1_assistant', 'company_s3_assistant')))
  with check (app.in_school(school_id));
create policy form_events_delete on public.form_events for delete to authenticated using (
  app.in_school(school_id, 70)
);

create table public.form_submissions (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null default app.my_school_id()
                    references public.schools (id) on delete cascade,
  created_at        timestamptz not null default now(),
  event_id          uuid not null references public.form_events (id) on delete cascade,
  roster_id         uuid references public.roster (id) on delete cascade,
  linked_user_id    uuid,
  cadet_name        text not null default '',
  rank              text,
  company           text,
  secondary_company text,
  let_level         text,
  status            text not null default 'pending' check (status in ('pending', 'turned_in')),
  turned_in_at      timestamptz,
  turned_in_by      uuid,
  turned_in_by_name text,
  notes             text,
  file_url          text,
  file_storage_path text,
  unique (event_id, roster_id)
);
create index on public.form_submissions (school_id, event_id);
create index on public.form_submissions (roster_id);

alter table public.form_submissions enable row level security;
grant select, insert, delete on public.form_submissions to authenticated;
grant update (linked_user_id, cadet_name, rank, company, secondary_company, let_level, status,
              turned_in_at, turned_in_by, turned_in_by_name, notes, file_url, file_storage_path)
  on public.form_submissions to authenticated;

create policy form_submissions_read on public.form_submissions for select to authenticated using (
  app.in_school(school_id, 70)
  or (app.in_school(school_id, 35)
      and (company = app.my_company() or secondary_company = app.my_company()))
  or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy form_submissions_create on public.form_submissions for insert to authenticated with check (
  app.in_school(school_id, 45)
  or (app.in_school(school_id, 35) and company = app.my_company())
);
create policy form_submissions_update on public.form_submissions for update to authenticated
  using (app.in_school(school_id, 70)
         or (app.in_school(school_id, 35)
             and (company = app.my_company() or secondary_company = app.my_company())))
  with check (app.in_school(school_id));
create policy form_submissions_delete on public.form_submissions for delete to authenticated using (
  app.in_school(school_id, 70)
);

-- A submission must belong to an event in the same school.
create function app.form_submission_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.form_events e where e.id = new.event_id and e.school_id = new.school_id) then
    raise exception 'event not found in this school';
  end if;
  return new;
end $$;

create trigger form_submission_check before insert on public.form_submissions
  for each row execute function app.form_submission_check();

-- total_cadets follows the submission rows (was increment() from the client).
create function app.form_event_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.form_events set total_cadets = total_cadets + 1 where id = new.event_id;
  else
    update public.form_events set total_cadets = greatest(total_cadets - 1, 0) where id = old.event_id;
  end if;
  return null;
end $$;

create trigger form_event_count after insert or delete on public.form_submissions
  for each row execute function app.form_event_count();

-- ── fallen_heroes (was /fallenHeroes; used by the iOS app) ──────────────────

create table public.fallen_heroes (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null default app.my_school_id()
             references public.schools (id) on delete cascade,
  created_at timestamptz not null default now(),
  name       text not null default '',
  rank       text,
  branch     text,
  details    jsonb not null default '{}'::jsonb   -- other fields the app stores
);

alter table public.fallen_heroes enable row level security;
grant select, insert, delete on public.fallen_heroes to authenticated;
grant update (name, rank, branch, details) on public.fallen_heroes to authenticated;

create policy fallen_heroes_read on public.fallen_heroes for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy fallen_heroes_write on public.fallen_heroes for all to authenticated
  using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));

-- ── conversations and messages (was /conversations/{id}/messages) ───────────
-- Direct messages (iOS app). Only participants read or write. Nobody deletes.

create table public.conversations (
  id                   uuid primary key default gen_random_uuid(),
  school_id            uuid not null default app.my_school_id()
                       references public.schools (id) on delete cascade,
  created_at           timestamptz not null default now(),
  participant_user_ids uuid[] not null,
  last_message         text,
  last_message_at      timestamptz,
  last_sender_user_id  uuid,
  unread_counts        jsonb not null default '{}'::jsonb,
  details              jsonb not null default '{}'::jsonb
);
create index on public.conversations using gin (participant_user_ids);

alter table public.conversations enable row level security;
grant select, insert on public.conversations to authenticated;
grant update (last_message, last_message_at, last_sender_user_id, unread_counts, details)
  on public.conversations to authenticated;

create function app.in_conversation(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversations c
                 where c.id = cid and auth.uid() = any (c.participant_user_ids))
$$;

create policy conversations_read on public.conversations for select to authenticated using (
  auth.uid() = any (participant_user_ids)
);
-- True when every id is an account in the school.
create function app.all_in_school(uids uuid[], sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from unnest(uids) as u(uid)
    where not exists (select 1 from public.profiles p where p.user_id = u.uid and p.school_id = sid))
$$;

-- Every participant must be an account in the creator's school.
create policy conversations_create on public.conversations for insert to authenticated with check (
  app.in_school(school_id)
  and auth.uid() = any (participant_user_ids)
  and app.all_in_school(participant_user_ids, school_id)
);
create policy conversations_update on public.conversations for update to authenticated
  using (auth.uid() = any (participant_user_ids))
  with check (auth.uid() = any (participant_user_ids));

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null default app.my_school_id()
                  references public.schools (id) on delete cascade,
  created_at      timestamptz not null default now(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_user_id  uuid not null default auth.uid(),
  text            text,
  image_url       text,
  deleted         boolean not null default false,
  edited_at       timestamptz,
  details         jsonb not null default '{}'::jsonb
);
create index on public.messages (conversation_id, created_at);

alter table public.messages enable row level security;
grant select, insert on public.messages to authenticated;
grant update (text, image_url, deleted, edited_at, details) on public.messages to authenticated;

create policy messages_read on public.messages for select to authenticated using (
  app.in_conversation(conversation_id)
);
create policy messages_create on public.messages for insert to authenticated with check (
  app.in_conversation(conversation_id) and sender_user_id = auth.uid()
  and school_id = (select c.school_id from public.conversations c where c.id = conversation_id)
);
create policy messages_update on public.messages for update to authenticated
  using (app.in_conversation(conversation_id) and sender_user_id = auth.uid())
  with check (sender_user_id = auth.uid());

-- ── Realtime ────────────────────────────────────────────────────────────────

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.roster, public.roster_pending_actions, public.cadet_yearly_history,
      public.leadership, public.instructors, public.attendance, public.admin_log,
      public.form_events, public.form_submissions, public.conversations, public.messages;
  end if;
end $$;
