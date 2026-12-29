-- Security audit, December 2026. Four gaps closed, and the grants under the
-- row-level security tightened. See docs/SECURITY.md.
--
-- 1. Team leaders' email addresses were readable by anyone: they sit inside
--    special_teams.leadership, which visitors could select.
-- 2. Events marked private were only hidden by the page, not the database.
-- 3. School and club sign-up codes could be guessed without limit.
-- 4. A profile's email now follows the login email, so people can change
--    their own address through Supabase's "confirm from both inboxes" flow
--    instead of the Worker marking an unproven address as confirmed.

-- ── 1. Team leaders' contact details ────────────────────────────────────────

create function app.public_leaders(leaders jsonb) returns jsonb
language sql immutable as $$
  select case when jsonb_typeof(leaders) = 'array' then
    coalesce((select jsonb_agg(case when jsonb_typeof(l.v) = 'object' then l.v - 'email' - 'phone' else l.v end order by l.n)
                from jsonb_array_elements(leaders) with ordinality as l(v, n)), '[]'::jsonb)
    else '[]'::jsonb end
$$;
grant execute on function app.public_leaders(jsonb) to anon, authenticated, service_role;

alter table public.special_teams
  add column leadership_public jsonb generated always as (app.public_leaders(leadership)) stored;

revoke select on public.special_teams from anon;
revoke select (leadership) on public.special_teams from anon;
grant select (id, school_id, key, name, status, status_color, color, season_text, icon_name,
              description, practice, location, requirements, disciplines, highlights,
              leadership_public, photo, commander_uids)
  on public.special_teams to anon;

-- ── 2. Private events ───────────────────────────────────────────────────────
-- Restrictive, so it narrows whatever the other read policies allow. Same
-- audience as leadership_calendar in the app: command tier (45+), whoever
-- made it, and the people who oversee the school.

create policy events_private on public.events as restrictive for select to public using (
  not is_private
  or app.in_school(school_id, 45)
  or created_by_uid = auth.uid()
  or app.district_can_read(school_id)
  or app.is_platform_admin()
);

-- The meeting-log spreadsheet's address is for the Worker, not visitors.
create policy settings_internal on public.school_settings as restrictive for select to public using (
  key <> 'meetingLogsSheet' or app.in_school(school_id) or app.is_platform_admin()
);

-- ── 3. Sign-up code guessing ────────────────────────────────────────────────
-- Wrong codes are counted per network address and school. Only wrong ones, and
-- with room to spare, because a whole class signs up from one address. The
-- page treats an error as "not checked" and sign-up still verifies the code,
-- so someone with the right code is never locked out.

create function app.client_ip() returns text
language sql stable as $$
  select nullif(trim(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1))), '')
  from (select nullif(current_setting('request.headers', true), '')::jsonb as h) x
$$;

-- True when this address may still try. p_wrong counts one more wrong try.
create function app.code_tries_left(p_kind text, p_slug text, p_wrong boolean) returns boolean
language plpgsql security definer set search_path = public, app as $$
declare
  ip text := app.client_ip();
  k  text;
  n  int;
begin
  if ip is null then return true; end if; -- not a web request (sign-up trigger)
  k := 'code:' || p_kind || ':' || left(coalesce(p_slug, ''), 80) || ':' || ip;
  if p_wrong then
    perform public.api_rate_limit_hit(k, 900);
    return true;
  end if;
  select count into n from app.api_rate_limits where key = k and reset_at > now();
  return coalesce(n, 0) < 30;
end $$;
revoke execute on function app.code_tries_left(text, text, boolean) from public, anon, authenticated;

create or replace function public.check_signup_code(p_slug text, p_code text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare ok boolean;
begin
  if not app.code_tries_left('unit', p_slug, false) then
    raise exception 'too many wrong codes; try again in 15 minutes' using errcode = 'P0001';
  end if;
  select exists (
    select 1
    from public.schools s
    join public.school_settings ss on ss.school_id = s.id and ss.key = 'signupCode'
    where s.slug = p_slug and s.status = 'active'
      and ss.value ->> 'hash' = encode(sha256(convert_to(trim(p_code), 'UTF8')), 'hex')
  ) into ok;
  if not ok then perform app.code_tries_left('unit', p_slug, true); end if;
  return ok;
end $$;

create or replace function public.check_club_code(p_slug text, p_code text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare nm text;
begin
  if not app.code_tries_left('club', p_slug, false) then
    raise exception 'too many wrong codes; try again in 15 minutes' using errcode = 'P0001';
  end if;
  select name into nm from public.organizations where id = app.match_club_code(p_slug, p_code);
  if nm is null then perform app.code_tries_left('club', p_slug, true); end if;
  return nm;
end $$;

-- ── 4. Login email -> profile email ─────────────────────────────────────────

create function app.sync_profile_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = lower(new.email) where user_id = new.id and email is distinct from lower(new.email);
  return new;
end $$;
create trigger sync_profile_email after update of email on auth.users
  for each row when (new.email is distinct from old.email and new.email is not null)
  execute function app.sync_profile_email();

-- For the Worker: may this session act with only a password? No when the
-- account needs two-step, and also no when it chose to turn it on. Before,
-- only the first counted, so a stolen password was enough to remove someone's
-- optional two-step through /api/admin-update-account.
create or replace function public.two_step_required_of(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.two_step_required_of(p_user)
      or exists (select 1 from auth.mfa_factors f where f.user_id = p_user and f.status::text = 'verified')
$$;

-- ── 5. Grants under the row-level security ──────────────────────────────────
-- Earlier migrations grant exactly what the app needs, which is all a table
-- gets on a Supabase project made after 2026-05-30. Older projects (and
-- `supabase start` on older CLIs) hand anon and authenticated every privilege
-- on each new table first, which quietly turns "may update these columns" into
-- "may update any column". Take the extras away so both kinds end up the same.
-- No effect where they were never given.

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- Visitors only ever read; nobody signed in needs these three either.
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- A privilege no policy backs up only ever returns nothing: drop it, so the
-- request is refused outright.
do $$
declare r record;
begin
  for r in
    select c.relname, g.role, v.cmd
      from pg_class c, (values ('anon'), ('authenticated')) g(role), (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) v(cmd)
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
       and has_table_privilege(g.role, c.oid, v.cmd)
       and not exists (select 1 from pg_policies p
                        where p.schemaname = 'public' and p.tablename = c.relname and p.permissive = 'PERMISSIVE'
                          and p.cmd in (v.cmd, 'ALL') and p.roles && array[g.role, 'public']::name[])
  loop
    execute format('revoke %s on public.%I from %I', r.cmd, r.relname, r.role);
  end loop;
end $$;

-- Visitors see published site content, not drafts.
revoke select on public.school_sites from anon;
grant select (school_id, published, published_at) on public.school_sites to anon;

-- The columns signed-in people may change, table by table (unchanged).
revoke update on
  public.aar_logs, public.achievement_wall, public.afi_sessions, public.arc_awards,
  public.arc_types, public.attendance, public.cadet_challenge_cycles,
  public.cadet_challenge_records, public.cadet_yearly_history, public.camps,
  public.contact_messages, public.conversations, public.cord_awards, public.cord_types,
  public.district_docs, public.documents, public.events, public.fallen_heroes, public.feedback,
  public.form_events, public.form_submissions, public.fundraiser_entries,
  public.honor_company_entries, public.leadership_calendar, public.leadership_tasks,
  public.medal_awards, public.medal_types, public.meeting_logs, public.memberships,
  public.messages, public.newsletters, public.orders, public.org_announcements,
  public.org_attendance, public.org_events, public.organizations, public.page_content,
  public.participation_events, public.plc_attendance, public.plc_groups, public.plc_meetings,
  public.profiles, public.promotion_boards, public.promotion_scores, public.ribbon_awards,
  public.ribbon_recommendations, public.ribbon_types, public.roster,
  public.roster_pending_actions, public.s2_inspections, public.s2_items, public.s5_shop,
  public.s6_carts, public.s6_checklists, public.s6_tasks, public.scholarship_board,
  public.school_settings, public.school_sites, public.schools, public.service_hours,
  public.special_teams, public.supply_requests, public.tasks, public.uniform_form_requests,
  public.uniform_requests, public.uniform_size_status, public.uniform_sizes
  from authenticated;
grant update (updated_at, event_name, event_date, company, attendee_count, facilitators, good_items,
  improve_items, updated_by_name) on public.aar_logs to authenticated;
grant update (cadet_name, type, title, description, date, visible) on public.achievement_wall to
  authenticated;
grant update (title, date, inspector, notes, ratings, finalized) on public.afi_sessions to
  authenticated;
grant update (roster_doc_id, ribbon_type_id, ribbon_name, ribbon_code, ribbon, item_type_id,
  item_name, item_code, item_type, cadet_name, company, cycle_number, awarded_date, awarded_at,
  citation, recommended_by, awarded_by_uid, awarded_by_name, status, issued_by, issued_by_uid,
  issued_at) on public.arc_awards to authenticated;
grant update (name, code, description, category, precedence) on public.arc_types to authenticated;
grant update (title, type, date, notes, records) on public.attendance to authenticated;
grant update (company, cycle_number, status, submitted_by, submitted_by_uid, submitted_at,
  opened_by, opened_by_uid, opened_at, unlocked_by, unlocked_by_uid, unlocked_at, locked_by,
  locked_by_uid, locked_at, sent_back_by, sent_back_by_uid, sent_back_at, sent_back_note) on
  public.cadet_challenge_cycles to authenticated;
grant update (company, secondary_company, cycle_number, cadet_id, cadet_name, linked_user_id,
  push_ups, sit_ups, shuttle_run, one_mile, sit_n_reach, medical_exempt, exempt_events,
  entered_by_uid, entered_by_name, updated_at) on public.cadet_challenge_records to authenticated;
grant update (cadet_name, company, rank, position, let_level, awards, camp_notes, scores,
  school_year, archived) on public.cadet_yearly_history to authenticated;
grant update (updated_at, name, date, location, notes, attendee_count, attendee_notes) on
  public.camps to authenticated;
grant update (handled_at, handled_by) on public.contact_messages to authenticated;
grant update (last_message, last_message_at, last_sender_user_id, unread_counts, details) on
  public.conversations to authenticated;
grant update (roster_doc_id, ribbon_type_id, ribbon_name, ribbon_code, ribbon, item_type_id,
  item_name, item_code, item_type, cadet_name, company, cycle_number, awarded_date, awarded_at,
  citation, recommended_by, awarded_by_uid, awarded_by_name, status, issued_by, issued_by_uid,
  issued_at) on public.cord_awards to authenticated;
grant update (name, code, description, category, precedence) on public.cord_types to authenticated;
grant update (kind, number, title, visibility, current_version_id) on public.district_docs to
  authenticated;
grant update (title, description, category, sort_order) on public.documents to authenticated;
grant update (updated_at, title, date, end_date, type, location, time, description, is_private) on
  public.events to authenticated;
grant update (name, rank, branch, details) on public.fallen_heroes to authenticated;
grant update (status, resolved_at, resolved_by_name) on public.feedback to authenticated;
grant update (title, due_date, scope, company, archived) on public.form_events to authenticated;
grant update (linked_user_id, cadet_name, rank, company, secondary_company, let_level, status,
  turned_in_at, turned_in_by, turned_in_by_name, notes, file_url, file_storage_path) on
  public.form_submissions to authenticated;
grant update (company, cadet_id, cadet_name, linked_user_id, payment_type, amount, flags, notes,
  order_number, order_date, split_count, voided, voided_at, voided_by_uid, voided_by_name) on
  public.fundraiser_entries to authenticated;
grant update (quarter, category, company, points, is_deduction, notes, status) on
  public.honor_company_entries to authenticated;
grant update (updated_at, title, date, end_date, type, location, time, description, scope, company)
  on public.leadership_calendar to authenticated;
grant update (title, due_date, description, priority, completed, completed_at, is_assigned,
  assigned_scope, assigned_company, assigned_companies, assigned_positions, completed_by_company) on
  public.leadership_tasks to authenticated;
grant update (roster_doc_id, ribbon_type_id, ribbon_name, ribbon_code, ribbon, item_type_id,
  item_name, item_code, item_type, cadet_name, company, cycle_number, awarded_date, awarded_at,
  citation, recommended_by, awarded_by_uid, awarded_by_name, status, issued_by, issued_by_uid,
  issued_at) on public.medal_awards to authenticated;
grant update (name, code, description, category, precedence) on public.medal_types to authenticated;
grant update (updated_at, meeting_number, meeting_date, meeting_name, attendance, agenda_items,
  note_items, access_groups, company_access, log_company, attachment_url, attachment_name,
  attachment_storage_path, updated_by_name) on public.meeting_logs to authenticated;
grant update (role, title, status) on public.memberships to authenticated;
grant update (text, image_url, deleted, edited_at, details) on public.messages to authenticated;
grant update (updated_at, published_at, title, issue, date, summary, body, file_url, file_name,
  status) on public.newsletters to authenticated;
grant update (content, targets, active) on public.orders to authenticated;
grant update (title, body, pinned) on public.org_announcements to authenticated;
grant update (status, note) on public.org_attendance to authenticated;
grant update (title, kind, starts_at, ends_at, all_day, location, description, take_attendance,
  cancelled) on public.org_events to authenticated;
grant update (name, short_name, slug, description, status, join_policy, terminology, modules,
  settings) on public.organizations to authenticated;
grant update (value, updated_at) on public.page_content to authenticated;
grant update (name, event_type, date, notes, quarter) on public.participation_events to
  authenticated;
grant update (meeting_id, user_id, status) on public.plc_attendance to authenticated;
grant update (name, description, leader_id) on public.plc_groups to authenticated;
grant update (met_on, topic, notes) on public.plc_meetings to authenticated;
grant update (full_name, email, phone, role, approved, suspended, company, secondary_company,
  platoon, squad, rank, position, let_level, linked_user_id, portrait, portrait_assigned_by_staff,
  portrait_pending, portrait_pending_at, bio, extra, updated_at, first_name, last_name) on
  public.profiles to authenticated;
grant update (title, board_date, status, categories, max_extra_credit, total_possible,
  eligibility_reqs, position_requirements, company_status, total_cadets, opened_at, opened_by_name)
  on public.promotion_boards to authenticated;
grant update (roster_doc_id, linked_user_id, cadet_name, rank, position, company, let_level, scores,
  extra_credit, total_score, total_possible, notes, updated_at, updated_by_name, testing_complete,
  testing_completed_at, testing_completed_by) on public.promotion_scores to authenticated;
grant update (roster_doc_id, ribbon_type_id, ribbon_name, ribbon_code, ribbon, item_type_id,
  item_name, item_code, item_type, cadet_name, company, cycle_number, awarded_date, awarded_at,
  citation, recommended_by, awarded_by_uid, awarded_by_name, status, issued_by, issued_by_uid,
  issued_at) on public.ribbon_awards to authenticated;
grant update (roster_doc_id, cadet_display_name, cadet_company, ribbon_type_id, ribbon_name,
  ribbon_code, reason, status, reviewed_by_uid, reviewed_by_name, reviewed_at,
  converted_to_award_id) on public.ribbon_recommendations to authenticated;
grant update (name, code, description, category, precedence) on public.ribbon_types to
  authenticated;
grant update (full_name, company, secondary_company, platoon, squad, rank, position, let_level,
  gender, notes, linked_user_id, sync_master, updated_at, secondary_position, first_name, last_name,
  photo_release) on public.roster to authenticated;
grant update (status, reviewed_by, reviewed_by_name, reviewed_at) on public.roster_pending_actions
  to authenticated;
grant update (assigned_to_uid, assigned_to_name, status, item_snapshots, notes, photo_url,
  photo_storage_path, photo_delete_at, submitted_at, approved_at, approved_by_name, rejected_at,
  rejected_by_name) on public.s2_inspections to authenticated;
grant update (name, area, serial_number, is_active, updated_at) on public.s2_items to authenticated;
grant update (type, title, description, start_date, due_date, published, pdf_url, pdf_name,
  completions, tasks, task_completions, subtask_completions) on public.s5_shop to authenticated;
grant update (name, serial_number, is_active, sort_order, updated_at) on public.s6_carts to
  authenticated;
grant update (status, items, completed_by_uid, completed_by_name, completed_by_email, submitted_at,
  photo_url, photo_storage_path, reviewed_at, reviewed_by_name) on public.s6_checklists to
  authenticated;
grant update (cart_name, name, is_active, sort_order) on public.s6_tasks to authenticated;
grant update (title, category, description, url, amount, deadline, eligibility, bookmarked_by,
  active) on public.scholarship_board to authenticated;
grant update (value, updated_at) on public.school_settings to authenticated;
grant update (draft, updated_at, updated_by) on public.school_sites to authenticated;
grant update (name, short_name, branding) on public.schools to authenticated;
grant update (status, reviewed_by, reviewed_at, review_note) on public.service_hours to
  authenticated;
grant update (name, status, status_color, color, season_text, icon_name, description, practice,
  location, requirements, disciplines, highlights, leadership, photo, commander_emails,
  commander_uids, member_emails, internal_notes, last_updated_by, updated_at) on
  public.special_teams to authenticated;
grant update (status, admin_notes, approved_by_name, approved_at, denial_reason, fulfilled_by_name,
  fulfilled_at) on public.supply_requests to authenticated;
grant update (task_content, assigned_to_position, status) on public.tasks to authenticated;
grant update (status) on public.uniform_form_requests to authenticated;
grant update (issued_by, cadet_name, roster_doc_id, linked_user_id, company, rank, item, detail,
  notes, status, requested_by_uid, requested_by_email, auto_submitted, timestamp) on
  public.uniform_requests to authenticated;
grant update (status, required_columns, submitted_columns, submitted_at, submitted_by_uid,
  submitted_by_name, pending_at, pending_note, acknowledged_at, acknowledged_by_uid,
  acknowledged_by_name, reopened_at, reopened_by_uid, reopened_by_name) on
  public.uniform_size_status to authenticated;
grant update (company, cadet_id, cadet_name, gender, linked_user_id, class_b_shirt_size,
  class_b_pants_size, pt_shirt_size, class_b_shoe_size, company_shirt_size, has_class_a,
  class_a_jacket_size, updated_by_uid, updated_by_name, updated_at) on public.uniform_sizes to
  authenticated;

-- Functions only signed-in people use. Each one already checks its caller;
-- this keeps signed-out visitors from reaching them at all.
revoke execute on function
  public.complete_signup(jsonb), public.my_networks(), public.network_has_join_code(uuid),
  public.network_people(uuid), public.network_requests(uuid), public.org_has_signup_code(uuid),
  public.org_hours_summary(uuid), public.org_members(uuid), public.org_network_audit(uuid),
  public.org_networks(uuid), public.roster_assign_cadet_numbers(),
  public.promotion_board_patch_company(uuid, text, jsonb),
  public.scholarship_toggle_bookmark(uuid, boolean)
  from public, anon;
grant execute on function
  public.complete_signup(jsonb), public.my_networks(), public.network_has_join_code(uuid),
  public.network_people(uuid), public.network_requests(uuid), public.org_has_signup_code(uuid),
  public.org_hours_summary(uuid), public.org_members(uuid), public.org_network_audit(uuid),
  public.org_networks(uuid), public.roster_assign_cadet_numbers(),
  public.promotion_board_patch_company(uuid, text, jsonb),
  public.scholarship_toggle_bookmark(uuid, boolean)
  to authenticated;

notify pgrst, 'reload schema';
