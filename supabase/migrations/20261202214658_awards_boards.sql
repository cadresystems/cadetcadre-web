-- Awards & boards: ribbons, arcs, medals and cords (types and awards), ribbon
-- recommendations, promotion boards and scores, the achievement wall, the
-- scholarship board, Cadet Challenge cycles and records, AFI prep sessions
-- and Honor Company entries.
--
-- Ported from the matching match blocks in firestore.rules (PBHS). Field-level
-- rules (diff().affectedKeys()) are BEFORE UPDATE triggers. Every table also
-- gives read access to the school's district and to platform admins.
--
-- The PBHS cadet_challenge collection has no table: no page or API reads or
-- writes it (Cadet Challenge uses cadet_challenge_cycles and _records).

-- ── Helpers ─────────────────────────────────────────────────────────────────

-- Columns whose value differs between two versions of a row.
create function app.awards_changed_cols(o jsonb, n jsonb) returns text[]
language sql immutable as $$
  select coalesce(array_agg(nk.key), '{}')
  from jsonb_each(n) nk join jsonb_each(o) ok using (key)
  where nk.value is distinct from ok.value
$$;

-- True when the caller's account is linked to the given roster entry.
create function app.is_my_roster(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select rid is not null and exists (
    select 1 from public.roster r where r.id = rid and r.linked_user_id = auth.uid())
$$;

-- S-1 adjutant, or battalion XO / CSM and above (85+): runs promotion boards.
create function app.is_board_manager(sid uuid) returns boolean
language sql stable as $$
  select app.in_school(sid, 85) or (app.in_school(sid) and app.my_role() = 's1_adjutant')
$$;

-- ── Award catalogs: ribbon_types, arc_types, medal_types, cord_types ───────

create table public.ribbon_types (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null default app.my_school_id()
                  references public.schools (id) on delete cascade,
  created_at      timestamptz not null default now(),
  name            text not null,
  code            text not null default '',
  description     text not null default '',
  category        text not null default '',
  precedence      int,
  created_by_uid  uuid,
  created_by_name text not null default ''
);
create table public.arc_types   (like public.ribbon_types including all);
create table public.medal_types (like public.ribbon_types including all);
create table public.cord_types  (like public.ribbon_types including all);

-- ── Awards: ribbon_awards, arc_awards, medal_awards, cord_awards ───────────
-- The ribbon registry writes ribbon_type_id/ribbon_name/ribbon_code; the
-- combined awards registry writes item_type_id/item_name/item_code/item_type
-- (for ribbons too), so both sets exist.

create table public.ribbon_awards (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null default app.my_school_id()
                  references public.schools (id) on delete cascade,
  created_at      timestamptz not null default now(),
  roster_doc_id   uuid references public.roster (id) on delete cascade,
  ribbon_type_id  uuid,
  ribbon_name     text,
  ribbon_code     text,
  ribbon          text,
  item_type_id    uuid,
  item_name       text,
  item_code       text,
  item_type       text,
  cadet_name      text,
  company         text,
  cycle_number    int,
  awarded_date    text,
  awarded_at      timestamptz,
  citation        text,
  recommended_by  text,
  awarded_by_uid  uuid,
  awarded_by_name text not null default '',
  status          text not null default 'pending',
  issued_by       text,
  issued_by_uid   uuid,
  issued_at       timestamptz
);
create table public.arc_awards   (like public.ribbon_awards including all);
create table public.medal_awards (like public.ribbon_awards including all);
create table public.cord_awards  (like public.ribbon_awards including all);
-- LIKE copies columns, defaults and indexes but not foreign keys.
alter table public.arc_awards   add foreign key (school_id) references public.schools (id) on delete cascade,
                                add foreign key (roster_doc_id) references public.roster (id) on delete cascade;
alter table public.medal_awards add foreign key (school_id) references public.schools (id) on delete cascade,
                                add foreign key (roster_doc_id) references public.roster (id) on delete cascade;
alter table public.cord_awards  add foreign key (school_id) references public.schools (id) on delete cascade,
                                add foreign key (roster_doc_id) references public.roster (id) on delete cascade;
alter table public.arc_types    add foreign key (school_id) references public.schools (id) on delete cascade;
alter table public.medal_types  add foreign key (school_id) references public.schools (id) on delete cascade;
alter table public.cord_types   add foreign key (school_id) references public.schools (id) on delete cascade;

create table public.ribbon_recommendations (
  id                    uuid primary key default gen_random_uuid(),
  school_id             uuid not null default app.my_school_id()
                        references public.schools (id) on delete cascade,
  created_at            timestamptz not null default now(),
  roster_doc_id         uuid references public.roster (id) on delete set null,
  cadet_display_name    text not null,
  cadet_company         text not null default '',
  ribbon_type_id        uuid,
  ribbon_name           text,
  ribbon_code           text,
  reason                text not null,
  recommender_name      text not null,
  recommender_email     text,
  recommender_relation  text,
  submitted_by_uid      uuid,
  source                text,            -- 'public_form' when sent through the API
  status                text not null default 'pending',
  reviewed_by_uid       uuid,
  reviewed_by_name      text,
  reviewed_at           timestamptz,
  converted_to_award_id uuid
);

-- ── Promotion boards ────────────────────────────────────────────────────────

create table public.promotion_boards (
  id                    uuid primary key default gen_random_uuid(),
  school_id             uuid not null default app.my_school_id()
                        references public.schools (id) on delete cascade,
  created_at            timestamptz not null default now(),
  title                 text not null default '',
  board_date            timestamptz,
  status                text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  categories            jsonb not null default '[]'::jsonb,
  max_extra_credit      numeric,
  total_possible        numeric,
  eligibility_reqs      jsonb,
  position_requirements jsonb,
  company_status        jsonb not null default '{}'::jsonb,  -- { [company]: { submitted, submittedAt, ... } }
  total_cadets          int,
  created_by            uuid,
  created_by_name       text not null default '',
  opened_at             timestamptz,
  opened_by_name        text
);

create table public.promotion_scores (
  id                   uuid primary key default gen_random_uuid(),
  school_id            uuid not null default app.my_school_id()
                       references public.schools (id) on delete cascade,
  created_at           timestamptz not null default now(),
  board_id             uuid not null references public.promotion_boards (id) on delete cascade,
  roster_doc_id        uuid,
  linked_user_id       uuid,
  cadet_name           text not null default '',
  rank                 text,
  position             text,
  company              text,
  let_level            text,
  scores               jsonb not null default '{}'::jsonb,   -- { [categoryId]: 100|90|80|0|'na'|null }
  extra_credit         numeric not null default 0,
  total_score          numeric not null default 0,
  total_possible       numeric,
  notes                text not null default '',
  updated_at           timestamptz,
  updated_by_name      text not null default '',
  testing_complete     boolean not null default false,
  testing_completed_at timestamptz,
  testing_completed_by text
);

-- ── Achievement wall, scholarship board, AFI prep ───────────────────────────

create table public.achievement_wall (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.my_school_id()
              references public.schools (id) on delete cascade,
  created_at  timestamptz not null default now(),
  cadet_name  text not null,
  type        text,
  title       text not null,
  description text not null default '',
  date        text,
  visible     boolean not null default true,
  created_by  uuid
);

create table public.scholarship_board (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null default app.my_school_id()
                references public.schools (id) on delete cascade,
  created_at    timestamptz not null default now(),
  title         text not null,
  category      text,
  description   text not null default '',
  url           text not null default '',
  amount        text not null default '',
  deadline      text,
  eligibility   text not null default '',
  created_by    uuid,
  bookmarked_by text[] not null default '{}',
  active        boolean not null default true
);

create table public.afi_sessions (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null default app.my_school_id()
             references public.schools (id) on delete cascade,
  created_at timestamptz not null default now(),
  title      text not null,
  date       text,
  inspector  text not null default '',
  notes      text not null default '',
  created_by uuid,
  ratings    jsonb not null default '{}'::jsonb,
  finalized  boolean not null default false
);

-- ── Cadet Challenge ─────────────────────────────────────────────────────────
-- key = the old document id: cycles '{company}_{cycle}', records
-- '{company}_{cycle}_{rosterId}' (one record per cadet per cycle).

create table public.cadet_challenge_cycles (
  id               uuid primary key default gen_random_uuid(),
  school_id        uuid not null default app.my_school_id()
                   references public.schools (id) on delete cascade,
  created_at       timestamptz not null default now(),
  key              text not null,
  company          text,
  cycle_number     int,
  status           text not null default 'closed',
  submitted_by     text, submitted_by_uid  uuid, submitted_at  timestamptz,
  opened_by        text, opened_by_uid     uuid, opened_at     timestamptz,
  unlocked_by      text, unlocked_by_uid   uuid, unlocked_at   timestamptz,
  locked_by        text, locked_by_uid     uuid, locked_at     timestamptz,
  sent_back_by     text, sent_back_by_uid  uuid, sent_back_at  timestamptz,
  sent_back_note   text,
  unique (school_id, key)
);

create table public.cadet_challenge_records (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null default app.my_school_id()
                    references public.schools (id) on delete cascade,
  created_at        timestamptz not null default now(),
  key               text not null,
  company           text,
  secondary_company text,
  cycle_number      int,
  cadet_id          text,   -- roster id, or 'manual' for a name typed by hand
  cadet_name        text not null default '',
  linked_user_id    uuid,
  push_ups          numeric,
  sit_ups           numeric,
  shuttle_run       numeric,
  one_mile          text,   -- 'MM:SS'
  sit_n_reach       numeric,
  medical_exempt    boolean not null default false,
  exempt_events     text[] not null default '{}',
  entered_by_uid    uuid,
  entered_by_name   text not null default '',
  updated_at        timestamptz not null default now(),
  unique (school_id, key)
);

-- ── Honor Company ───────────────────────────────────────────────────────────

create table public.honor_company_entries (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null default app.my_school_id()
                 references public.schools (id) on delete cascade,
  created_at     timestamptz not null default now(),
  quarter        text,
  category       text,
  company        text,
  points         numeric not null default 0,
  is_deduction   boolean not null default false,
  notes          text not null default '',
  logged_by      uuid,
  logged_by_name text not null default '',
  logged_at      timestamptz not null default now(),
  status         text
);

-- ── Indexes ─────────────────────────────────────────────────────────────────

create index on public.ribbon_types (school_id);
create index on public.arc_types (school_id);
create index on public.medal_types (school_id);
create index on public.cord_types (school_id);
create index on public.ribbon_awards (school_id, roster_doc_id);
create index on public.arc_awards (school_id, roster_doc_id);
create index on public.medal_awards (school_id, roster_doc_id);
create index on public.cord_awards (school_id, roster_doc_id);
create index on public.ribbon_recommendations (school_id, roster_doc_id);
create index on public.promotion_boards (school_id);
create index on public.promotion_scores (board_id);
create index on public.promotion_scores (school_id, roster_doc_id);
create index on public.promotion_scores (linked_user_id);
create index on public.achievement_wall (school_id);
create index on public.scholarship_board (school_id);
create index on public.afi_sessions (school_id);
create index on public.cadet_challenge_records (school_id, cycle_number);
create index on public.cadet_challenge_records (school_id, cadet_id);
create index on public.honor_company_entries (school_id);

-- ── Grants ──────────────────────────────────────────────────────────────────
-- UPDATE is granted per column, never school_id, id, key or created_at.

do $$
declare t text;
begin
  foreach t in array array[
    'ribbon_types', 'arc_types', 'medal_types', 'cord_types',
    'ribbon_awards', 'arc_awards', 'medal_awards', 'cord_awards',
    'ribbon_recommendations', 'promotion_boards', 'promotion_scores',
    'achievement_wall', 'scholarship_board', 'afi_sessions',
    'cadet_challenge_cycles', 'cadet_challenge_records', 'honor_company_entries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, delete on public.%I to authenticated', t);
  end loop;
end $$;

grant select on public.ribbon_types to anon;

grant update (name, code, description, category, precedence)
  on public.ribbon_types, public.arc_types, public.medal_types, public.cord_types to authenticated;
grant update (roster_doc_id, ribbon_type_id, ribbon_name, ribbon_code, ribbon, item_type_id, item_name,
              item_code, item_type, cadet_name, company, cycle_number, awarded_date, awarded_at, citation,
              recommended_by, awarded_by_uid, awarded_by_name, status, issued_by, issued_by_uid, issued_at)
  on public.ribbon_awards, public.arc_awards, public.medal_awards, public.cord_awards to authenticated;
grant update (roster_doc_id, cadet_display_name, cadet_company, ribbon_type_id, ribbon_name, ribbon_code,
              reason, status, reviewed_by_uid, reviewed_by_name, reviewed_at, converted_to_award_id)
  on public.ribbon_recommendations to authenticated;
grant update (title, board_date, status, categories, max_extra_credit, total_possible, eligibility_reqs,
              position_requirements, company_status, total_cadets, opened_at, opened_by_name)
  on public.promotion_boards to authenticated;
grant update (roster_doc_id, linked_user_id, cadet_name, rank, position, company, let_level, scores,
              extra_credit, total_score, total_possible, notes, updated_at, updated_by_name,
              testing_complete, testing_completed_at, testing_completed_by)
  on public.promotion_scores to authenticated;
grant update (cadet_name, type, title, description, date, visible) on public.achievement_wall to authenticated;
grant update (title, category, description, url, amount, deadline, eligibility, bookmarked_by, active)
  on public.scholarship_board to authenticated;
grant update (title, date, inspector, notes, ratings, finalized) on public.afi_sessions to authenticated;
grant update (company, cycle_number, status,
              submitted_by, submitted_by_uid, submitted_at, opened_by, opened_by_uid, opened_at,
              unlocked_by, unlocked_by_uid, unlocked_at, locked_by, locked_by_uid, locked_at,
              sent_back_by, sent_back_by_uid, sent_back_at, sent_back_note)
  on public.cadet_challenge_cycles to authenticated;
grant update (company, secondary_company, cycle_number, cadet_id, cadet_name, linked_user_id,
              push_ups, sit_ups, shuttle_run, one_mile, sit_n_reach, medical_exempt, exempt_events,
              entered_by_uid, entered_by_name, updated_at)
  on public.cadet_challenge_records to authenticated;
grant update (quarter, category, company, points, is_deduction, notes, status)
  on public.honor_company_entries to authenticated;

-- ── Policies: catalogs ──────────────────────────────────────────────────────
-- ribbonTypes: public read; arc/medal/cord types: any signed-in member.
-- Create/update staff (70+), delete admins (80+).

-- Public read is for signed-out visitors only, so signed-in pages never see
-- another school's catalog. Public pages filter by school_id themselves.
create policy ribbon_types_public_read on public.ribbon_types for select to anon using (
  exists (select 1 from public.schools s where s.id = school_id and s.status = 'active')
);

do $$
declare t text;
begin
  foreach t in array array['ribbon_types', 'arc_types', 'medal_types', 'cord_types'] loop
    execute format($f$
      create policy %1$s_read on public.%1$I for select to authenticated using (
        app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin());
      create policy %1$s_create on public.%1$I for insert to authenticated
        with check (app.in_school(school_id, 70));
      create policy %1$s_update on public.%1$I for update to authenticated
        using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));
      create policy %1$s_delete on public.%1$I for delete to authenticated
        using (app.in_school(school_id, 80));
    $f$, t);
  end loop;
end $$;

-- ── Policies: awards ────────────────────────────────────────────────────────
-- ribbonAwards: read any member; arc/medal/cord: command (45+) or the cadet
-- the award belongs to. Create command (45+), update/delete staff (70+).

create policy ribbon_awards_read on public.ribbon_awards for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);

do $$
declare t text;
begin
  foreach t in array array['arc_awards', 'medal_awards', 'cord_awards'] loop
    execute format($f$
      create policy %1$s_read on public.%1$I for select to authenticated using (
        app.in_school(school_id, 45)
        or (app.in_school(school_id) and app.is_my_roster(roster_doc_id))
        or app.district_can_read(school_id) or app.is_platform_admin());
    $f$, t);
  end loop;
  foreach t in array array['ribbon_awards', 'arc_awards', 'medal_awards', 'cord_awards'] loop
    execute format($f$
      create policy %1$s_create on public.%1$I for insert to authenticated
        with check (app.in_school(school_id, 45));
      create policy %1$s_update on public.%1$I for update to authenticated
        using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));
      create policy %1$s_delete on public.%1$I for delete to authenticated
        using (app.in_school(school_id, 70));
    $f$, t);
  end loop;
end $$;

-- ribbonRecommendations: command (45+) read; any approved member submits in
-- their own name with a real reason; staff (70+) review and delete. Signed-out
-- visitors submit through the API (service role), not directly.
create policy ribbon_recs_read on public.ribbon_recommendations for select to authenticated using (
  app.in_school(school_id, 45) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy ribbon_recs_create on public.ribbon_recommendations for insert to authenticated with check (
  app.in_school(school_id)
  and submitted_by_uid = auth.uid()
  and status = 'pending' and reviewed_by_uid is null and converted_to_award_id is null
  and char_length(cadet_display_name) >= 2
  and char_length(recommender_name) >= 2
  and char_length(reason) >= 10
);
create policy ribbon_recs_update on public.ribbon_recommendations for update to authenticated
  using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));
create policy ribbon_recs_delete on public.ribbon_recommendations for delete to authenticated
  using (app.in_school(school_id, 70));

-- ── Policies: promotion boards ──────────────────────────────────────────────

create policy promotion_boards_read on public.promotion_boards for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy promotion_boards_create on public.promotion_boards for insert to authenticated
  with check (app.is_board_manager(school_id));
-- Company command (45+) may also update, but only its own entry in
-- company_status (see the trigger below).
create policy promotion_boards_update on public.promotion_boards for update to authenticated
  using (app.is_board_manager(school_id) or app.in_school(school_id, 45))
  with check (app.is_board_manager(school_id) or app.in_school(school_id, 45));
create policy promotion_boards_delete on public.promotion_boards for delete to authenticated
  using (app.is_board_manager(school_id));

create function app.promotion_boards_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  co text := app.my_company();
begin
  if auth.uid() is null or app.is_platform_admin() or app.is_board_manager(old.school_id) then
    return new;
  end if;
  if app.awards_changed_cols(to_jsonb(old), to_jsonb(new)) <> array['company_status'] then
    raise exception 'company command may only change company_status';
  end if;
  -- Only the caller's own company entry may change.
  if (new.company_status - coalesce(co, '')) is distinct from (old.company_status - coalesce(co, '')) then
    raise exception 'can only change your own company''s status';
  end if;
  return new;
end $$;
create trigger promotion_boards_guard before update on public.promotion_boards
  for each row execute function app.promotion_boards_guard();

-- Merges `patch` into company_status[company] in one statement (replaces the
-- Firestore dotted-path update companyStatus.<company>.<field>). Runs as the
-- caller, so the policies and trigger above apply.
create function public.promotion_board_patch_company(board_id uuid, company text, patch jsonb)
returns void language sql security invoker set search_path = public as $$
  update public.promotion_boards b
     set company_status = jsonb_set(b.company_status, array[company],
                                    coalesce(b.company_status -> company, '{}'::jsonb) || patch, true)
   where b.id = board_id
$$;
revoke execute on function public.promotion_board_patch_company(uuid, text, jsonb) from public;
grant execute on function public.promotion_board_patch_company(uuid, text, jsonb) to authenticated;

-- promotionScores: read any member; created and deleted by the board manager;
-- staff (70+) update any score, company command (45+) its own company's
-- scoring columns only.
create policy promotion_scores_read on public.promotion_scores for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy promotion_scores_create on public.promotion_scores for insert to authenticated
  with check (app.is_board_manager(school_id));
create policy promotion_scores_update on public.promotion_scores for update to authenticated
  using (app.in_school(school_id, 70) or (app.in_school(school_id, 45) and company = app.my_company()))
  with check (app.in_school(school_id, 70) or (app.in_school(school_id, 45) and company = app.my_company()));
create policy promotion_scores_delete on public.promotion_scores for delete to authenticated
  using (app.is_board_manager(school_id));

-- PBHS allowed only scores/extraCredit here, which also blocked the totals the
-- page writes with them; the score-sheet columns are allowed together.
create function app.promotion_scores_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or app.is_platform_admin() or app.in_school(old.school_id, 70) then
    return new;
  end if;
  if not app.awards_changed_cols(to_jsonb(old), to_jsonb(new)) <@ array[
       'scores', 'extra_credit', 'total_score', 'total_possible', 'updated_at', 'updated_by_name',
       'testing_complete', 'testing_completed_at', 'testing_completed_by'] then
    raise exception 'company command may only change scores';
  end if;
  return new;
end $$;
create trigger promotion_scores_guard before update on public.promotion_scores
  for each row execute function app.promotion_scores_guard();

-- ── Policies: achievement wall, scholarship board, AFI prep ─────────────────

create policy achievement_wall_read on public.achievement_wall for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy achievement_wall_write on public.achievement_wall for all to authenticated
  using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));

create policy scholarship_board_read on public.scholarship_board for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy scholarship_board_create on public.scholarship_board for insert to authenticated
  with check (app.in_school(school_id, 70));
create policy scholarship_board_update on public.scholarship_board for update to authenticated
  using (app.in_school(school_id)) with check (app.in_school(school_id));
create policy scholarship_board_delete on public.scholarship_board for delete to authenticated
  using (app.in_school(school_id, 70));

-- Below staff, only bookmarked_by may change, and only by adding or removing
-- the caller's own id (PBHS let a cadet rewrite the whole list).
create function app.scholarship_board_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  me text := auth.uid()::text;
begin
  if auth.uid() is null or app.is_platform_admin() or app.in_school(old.school_id, 70) then
    return new;
  end if;
  if not app.awards_changed_cols(to_jsonb(old), to_jsonb(new)) <@ array['bookmarked_by'] then
    raise exception 'only staff can edit opportunities';
  end if;
  if array(select unnest(new.bookmarked_by) except select unnest(old.bookmarked_by)) <@ array[me]
     and array(select unnest(old.bookmarked_by) except select unnest(new.bookmarked_by)) <@ array[me] then
    return new;
  end if;
  raise exception 'can only add or remove your own bookmark';
end $$;
create trigger scholarship_board_guard before update on public.scholarship_board
  for each row execute function app.scholarship_board_guard();

-- Adds (on = true) or removes the caller's bookmark in one statement.
create function public.scholarship_toggle_bookmark(opp_id uuid, "on" boolean)
returns void language sql security invoker set search_path = public as $$
  update public.scholarship_board s
     set bookmarked_by = case
       when "on" then array_append(array_remove(s.bookmarked_by, auth.uid()::text), auth.uid()::text)
       else array_remove(s.bookmarked_by, auth.uid()::text) end
   where s.id = opp_id
$$;
revoke execute on function public.scholarship_toggle_bookmark(uuid, boolean) from public;
grant execute on function public.scholarship_toggle_bookmark(uuid, boolean) to authenticated;

create policy afi_sessions_read on public.afi_sessions for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy afi_sessions_create on public.afi_sessions for insert to authenticated
  with check (app.in_school(school_id, 70));
create policy afi_sessions_update on public.afi_sessions for update to authenticated
  using (app.in_school(school_id, 45)) with check (app.in_school(school_id, 45));
create policy afi_sessions_delete on public.afi_sessions for delete to authenticated
  using (app.in_school(school_id, 70));

create function app.afi_sessions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or app.is_platform_admin() or app.in_school(old.school_id, 70) then
    return new;
  end if;
  if not app.awards_changed_cols(to_jsonb(old), to_jsonb(new)) <@ array['ratings'] then
    raise exception 'command tier may only change ratings';
  end if;
  return new;
end $$;
create trigger afi_sessions_guard before update on public.afi_sessions
  for each row execute function app.afi_sessions_guard();

-- ── Policies: Cadet Challenge ───────────────────────────────────────────────

-- Cycles: read assistants (35+); staff (70+) everything; assistants and
-- company command open/submit their own company's cycle.
create policy cc_cycles_read on public.cadet_challenge_cycles for select to authenticated using (
  app.in_school(school_id, 35) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy cc_cycles_create on public.cadet_challenge_cycles for insert to authenticated with check (
  app.in_school(school_id, 70) or (app.in_school(school_id, 35) and company = app.my_company())
);
create policy cc_cycles_update on public.cadet_challenge_cycles for update to authenticated
  using (app.in_school(school_id, 70) or (app.in_school(school_id, 35) and company = app.my_company()))
  with check (app.in_school(school_id, 70) or (app.in_school(school_id, 35) and company = app.my_company()));
create policy cc_cycles_delete on public.cadet_challenge_cycles for delete to authenticated
  using (app.in_school(school_id, 70));

-- Records: read any member; staff (70+) everything; assistants and company
-- command (35+) write records of their own company, or of battalion members
-- whose secondary company is theirs, and may only change the scores.
create policy cc_records_read on public.cadet_challenge_records for select to authenticated using (
  app.in_school(school_id) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy cc_records_create on public.cadet_challenge_records for insert to authenticated with check (
  app.in_school(school_id, 70)
  or (app.in_school(school_id, 35) and (company = app.my_company() or secondary_company = app.my_company()))
);
create policy cc_records_update on public.cadet_challenge_records for update to authenticated
  using (app.in_school(school_id, 70)
         or (app.in_school(school_id, 35) and (company = app.my_company() or secondary_company = app.my_company())))
  with check (app.in_school(school_id));
create policy cc_records_delete on public.cadet_challenge_records for delete to authenticated
  using (app.in_school(school_id, 70) or (app.in_school(school_id, 35) and company = app.my_company()));

create function app.cc_records_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null or app.is_platform_admin() or app.in_school(old.school_id, 70) then
    return new;
  end if;
  if not app.awards_changed_cols(to_jsonb(old), to_jsonb(new)) <@ array[
       'push_ups', 'sit_ups', 'shuttle_run', 'one_mile', 'sit_n_reach', 'medical_exempt',
       'exempt_events', 'entered_by_uid', 'entered_by_name', 'cadet_name', 'updated_at'] then
    raise exception 'company users may only change scores and exemptions';
  end if;
  return new;
end $$;
create trigger cc_records_guard before update on public.cadet_challenge_records
  for each row execute function app.cc_records_guard();

-- ── Policies: Honor Company (staff 70+ only) ────────────────────────────────

create policy honor_company_read on public.honor_company_entries for select to authenticated using (
  app.in_school(school_id, 70) or app.district_can_read(school_id) or app.is_platform_admin()
);
create policy honor_company_write on public.honor_company_entries for all to authenticated
  using (app.in_school(school_id, 70)) with check (app.in_school(school_id, 70));

-- ── Realtime ────────────────────────────────────────────────────────────────

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.ribbon_types, public.arc_types, public.medal_types, public.cord_types,
      public.ribbon_awards, public.arc_awards, public.medal_awards, public.cord_awards,
      public.ribbon_recommendations, public.promotion_boards, public.promotion_scores,
      public.achievement_wall, public.scholarship_board, public.afi_sessions,
      public.cadet_challenge_cycles, public.cadet_challenge_records, public.honor_company_entries;
  end if;
end $$;
