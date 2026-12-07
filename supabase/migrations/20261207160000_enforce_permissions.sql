-- Role permissions decide what people can do (part 2 of the school setup work).
--
-- 20261207040000_school_setup.sql stored 28 permission checkboxes per role
-- (organization_roles) but every rule still used role levels. Now the rules
-- that let someone CHANGE something check the permission instead:
--
--   app.can(school, perm)          the caller's JROTC role has perm (or Administrator)
--   app.can_in(school, perm, co)   same, and the caller is battalion level (70+)
--                                  or co is the caller's own company
--
-- So a role's checkboxes say what it may do, and its place in the chain of
-- command says where: company-level roles (below 70) act within their own
-- company on records that belong to a company; battalion staff and up act
-- school-wide. Reads stay as they were, except data with its own "view"
-- permission (attendance, activity log). Staff-shop workflows that no
-- permission covers (S2 inspections, S5 shop, S6 carts and checklists, form
-- tracker, cadet challenge, tasks, AFI prep, feedback) keep their role rules.
-- Clubs: events, service hours, members and settings follow the club's roles.
--
-- Roles start with app.default_role_permissions (unchanged; approved
-- 2026-12-07). Instructors keep Administrator and can't lose it
-- (app.role_locked), so a school can't lock itself out.
-- Full map: docs/SCHOOL_SETUP.md "What each permission opens".

-- ── Permissions of a user ───────────────────────────────────────────────────

-- Any user's permissions in an organization (no two-step rule). For the
-- Worker (service role) and the functions below.
create function app.permissions_of(p_user uuid, p_org uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((
    select r.permissions
    from public.memberships m
    join public.organizations o on o.id = m.organization_id
    join public.schools s on s.id = o.school_id
    join public.profiles p on p.user_id = m.user_id and p.school_id = o.school_id
    join public.organization_roles r on r.organization_id = m.organization_id and r.role = m.role
    where m.organization_id = p_org and m.user_id = p_user
      and m.status = 'active' and o.status = 'active' and s.status = 'active'
      and not p.suspended and r.enabled
      and (o.template <> 'jrotc' or p.approved)
  ), array[]::text[])
$$;

create function public.permissions_of(p_user uuid, p_org uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select app.permissions_of(p_user, p_org)
$$;
revoke execute on function public.permissions_of(uuid, uuid) from public, anon, authenticated;
grant execute on function public.permissions_of(uuid, uuid) to service_role;

-- The caller's permissions. Like app.my_level(), JROTC staff-level roles
-- (70+) get their powers only in a session that passed two-step (aal2).
create or replace function public.my_permissions(p_org uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select case
    when app.is_platform_admin() then array['administrator']
    when auth.uid() is null or p_org is null then array[]::text[]
    when not app.session_aal2() and app.my_org_level(p_org) >= 70
         and exists (select 1 from public.organizations where id = p_org and template = 'jrotc')
      then array[]::text[]
    else app.permissions_of(auth.uid(), p_org)
  end
$$;

-- ── Checks used by the rules ────────────────────────────────────────────────

-- The caller belongs to school sid and their JROTC role has perm.
create function app.can(sid uuid, perm text) returns boolean
language sql stable as $$
  select sid is not null and sid = app.my_school_id() and app.my_role() is not null
     and app.has_perm(app.jrotc_org_id(sid), perm)
$$;

-- Battalion staff and up (70+) act school-wide; others in their own company.
create function app.battalion_scope() returns boolean
language sql stable as $$
  select coalesce(app.my_level(), 0) >= 70
$$;

create function app.can_in(sid uuid, perm text, co text) returns boolean
language sql stable as $$
  select app.can(sid, perm) and (
    app.battalion_scope()
    or (co is not null and lower(co) = lower(coalesce(app.my_company(), ''))))
$$;

grant execute on function app.can(uuid, text), app.battalion_scope(), app.can_in(uuid, text, text),
  app.permissions_of(uuid, uuid) to authenticated;

-- ── Helpers that many rules share ───────────────────────────────────────────

-- Account managers: anyone who may approve, change roles, edit or remove members.
create or replace function app.is_user_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select app.can(app.my_school_id(), 'approve_members') or app.can(app.my_school_id(), 'assign_roles')
      or app.can(app.my_school_id(), 'edit_members') or app.can(app.my_school_id(), 'remove_members')
$$;

create or replace function app.is_publisher(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.can(sid, 'publish_newsletters')
$$;

create or replace function app.is_board_manager(sid uuid) returns boolean
language sql stable as $$
  select app.can_in(sid, 'run_boards', null)
$$;

create or replace function app.can_approve_uniform() returns boolean
language sql stable as $$
  select app.can_in(app.my_school_id(), 'manage_supply', null)
$$;

create or replace function app.can_input_company(sid uuid, co text) returns boolean
language sql stable as $$
  select app.can_in(sid, 'manage_supply', co)
$$;

-- School site: Edit the school website, or picked by an instructor as an editor.
create or replace function app.can_edit_site(sid uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select app.can(sid, 'edit_website')
      or (app.in_school(sid) and exists (
            select 1 from public.school_sites s where s.school_id = sid and auth.uid() = any (s.editors)));
$$;

-- Clubs and JROTC: calendar and service-hour reviewers follow the role's
-- permissions (settings.events.manage_level / service_hours.approve_level
-- are no longer used).
create or replace function app.events_manager(oid uuid) returns boolean
language sql stable as $$
  select app.has_perm(oid, 'manage_events')
$$;

create function app.attendance_taker(oid uuid) returns boolean
language sql stable as $$
  select app.has_perm(oid, 'take_attendance') or app.has_perm(oid, 'manage_events')
$$;
grant execute on function app.attendance_taker(uuid) to authenticated;

create function app.hours_reviewer(oid uuid) returns boolean
language sql stable as $$
  select app.has_perm(oid, 'manage_service_hours')
$$;
grant execute on function app.hours_reviewer(uuid) to authenticated;

-- Which permission changes a school setting (school_settings.key).
create function app.setting_perm(k text) returns text
language sql immutable as $$
  select case
    when k = 'companies' then 'manage_clubs'
    when k in ('signupCode', 'roleOverrides') then 'approve_members'
    when k = 'documentCategories' then 'manage_documents'
    when k = 'pageVisibility' then 'edit_website'
    when k in ('fundraiser', 'fundraiserGoal') then 'manage_fundraisers'
    when k in ('honorCompany', 'orgDayConfig', 'blueGoldCalendar') or k like 'orgDay\_%' then 'manage_events'
    when k = 'loginNotification' then 'post_announcements'
    else 'manage_settings' end
$$;

-- ── Guards (triggers) ───────────────────────────────────────────────────────

-- Profiles: approving needs Approve new members, changing a role needs
-- Assign roles (below your own level), suspending needs Remove members,
-- other record fields need Edit member records.
create or replace function app.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  changed text[] := array(
    select n.key from jsonb_each(to_jsonb(new)) n
    join jsonb_each(to_jsonb(old)) o using (key)
    where n.value is distinct from o.value and n.key <> 'updated_at');
  portrait_cols constant text[] := array['portrait', 'portrait_assigned_by_staff', 'portrait_pending', 'portrait_pending_at'];
  locked_self   constant text[] := array['role', 'company', 'platoon', 'squad', 'rank', 'position',
                                         'let_level', 'email', 'suspended', 'approved'];
  sid uuid := old.school_id;
  rest text[];
begin
  if auth.uid() is null or app.is_platform_admin() then
    new.updated_at := now();
    return new;  -- server-side (service role) or platform admin
  end if;

  if old.user_id = auth.uid() then
    if changed && locked_self then
      raise exception 'cannot change % on your own profile', array(select unnest(changed) intersect select unnest(locked_self));
    end if;
  elsif app.is_user_manager() and app.in_school(sid) then
    if 'role' = any(changed) then
      if not app.can(sid, 'assign_roles') then
        raise exception 'you don''t have permission to assign roles' using errcode = '42501';
      end if;
      if app.role_level(new.role) >= app.my_level() then
        raise exception 'cannot set a role at or above your own level';
      end if;
    end if;
    if 'approved' = any(changed) then
      if not app.can(sid, 'approve_members') then
        raise exception 'you don''t have permission to approve members' using errcode = '42501';
      end if;
      if new.approved and not old.approved and old.linked_user_id = auth.uid() then
        raise exception 'cannot approve an account linked to yourself';
      end if;
    end if;
    if 'suspended' = any(changed) and not app.can(sid, 'remove_members') then
      raise exception 'you don''t have permission to suspend members' using errcode = '42501';
    end if;
    rest := array(select unnest(changed) except select unnest(array['role', 'approved', 'suspended'] || portrait_cols));
    if cardinality(rest) > 0 and not app.can(sid, 'edit_members') then
      raise exception 'you don''t have permission to edit member records' using errcode = '42501';
    end if;
  elsif app.in_school(sid, 70) then
    if not changed <@ portrait_cols then
      raise exception 'staff may only change portrait fields';
    end if;
  else
    raise exception 'not allowed';
  end if;

  new.updated_at := now();
  return new;
end $$;

create or replace function app.attendance_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or app.is_platform_admin() or app.can_in(old.school_id, 'take_attendance', null) then
    return new;
  end if;
  if new.title is distinct from old.title or new.type is distinct from old.type
     or new.date is distinct from old.date or new.notes is distinct from old.notes then
    raise exception 'command may only change attendance records';
  end if;
  return new;
end $$;

create or replace function app.promotion_scores_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or app.is_platform_admin() or app.is_board_manager(old.school_id) then
    return new;
  end if;
  if not app.awards_changed_cols(to_jsonb(old), to_jsonb(new)) <@ array[
      'scores', 'extra_credit', 'total_score', 'total_possible', 'updated_at', 'updated_by_name',
      'testing_complete', 'testing_completed_at', 'testing_completed_by'] then
    raise exception 'company command may only change scores';
  end if;
  return new;
end $$;

create or replace function app.scholarship_board_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  me text := auth.uid()::text;
begin
  if auth.uid() is null or app.is_platform_admin() or app.can(old.school_id, 'run_boards') then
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

create or replace function app.uniform_requests_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or app.is_platform_admin() or app.can_approve_uniform() then
    return new;
  end if;
  if old.status = 'Approved' and new.status = 'Issued'
     and app.changed_columns(to_jsonb(old), to_jsonb(new)) <@ array['status'] then
    return new;
  end if;
  raise exception 'you can only mark your own approved request as received';
end $$;

-- ── Functions with their own checks ─────────────────────────────────────────

create or replace function public.roster_assign_cadet_numbers() returns int
language plpgsql security definer set search_path = public as $$
declare
  sid uuid := app.my_school_id();
  r record;
  n int := 0;
begin
  if not app.can_in(sid, 'edit_members', null) then
    raise exception 'you don''t have permission to edit member records' using errcode = '42501';
  end if;
  for r in select id from public.roster where school_id = sid and cadet_number is null order by created_at, id for update loop
    update public.roster set cadet_number = app.next_cadet_number(sid) where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Club sign-up code: Approve new members (or the school's club admins).
create or replace function public.org_has_signup_code(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.org_signup_codes where organization_id = p_org)
     and (app.has_perm(p_org, 'approve_members') or app.can_admin_org(p_org) or app.is_platform_admin())
$$;

do $$
declare
  src text;
begin
  -- set_org_signup_code: swap the level check for the permission, keep the rest.
  select pg_get_functiondef('public.set_org_signup_code(uuid, text)'::regprocedure) into src;
  src := replace(src, 'app.in_org(p_org, 80) or app.can_admin_org(o.id)',
                      'app.has_perm(p_org, ''approve_members'') or app.can_admin_org(o.id)');
  if position('approve_members' in src) = 0 then
    raise exception 'set_org_signup_code: check not found';
  end if;
  execute src;

  -- org_hours_summary: reviewers are people with Log and approve service hours.
  select pg_get_functiondef('public.org_hours_summary(uuid)'::regprocedure) into src;
  src := replace(src, 'app.in_org(p_org, app.hours_level(p_org, ''approve_level''))', 'app.hours_reviewer(p_org)');
  if position('hours_reviewer' in src) = 0 then
    raise exception 'org_hours_summary: check not found';
  end if;
  execute src;
end $$;

-- ── Row-level security ──────────────────────────────────────────────────────
-- Each rule below replaces one that used role levels. Reads keep their old
-- rule unless noted.

-- Activity log
drop policy admin_log_read on public.admin_log;
create policy admin_log_read on public.admin_log for select to authenticated using (
  app.can(school_id, 'view_activity_log') or app.district_can_read(school_id) or app.is_platform_admin());

-- Achievement wall (awards)
drop policy achievement_wall_write on public.achievement_wall;
create policy achievement_wall_write on public.achievement_wall for all to authenticated
  using (app.can(school_id, 'manage_awards')) with check (app.can(school_id, 'manage_awards'));

-- Announcements: school-wide ones need battalion level; company ones your company.
drop policy announcements_create on public.announcements;
create policy announcements_create on public.announcements for insert to authenticated with check (
  app.can_in(school_id, 'post_announcements', null)
  and issuer_uid = auth.uid() and issuer_level <= app.my_level());
drop policy announcements_delete on public.announcements;
create policy announcements_delete on public.announcements for delete to authenticated using (
  app.can(school_id, 'post_announcements') and app.my_level() >= issuer_level);

drop policy company_announcements_create on public.company_announcements;
create policy company_announcements_create on public.company_announcements for insert to authenticated with check (
  issuer_uid = auth.uid() and issuer_level <= app.my_level()
  and app.can_in(school_id, 'post_announcements', company));
drop policy company_announcements_delete on public.company_announcements;
create policy company_announcements_delete on public.company_announcements for delete to authenticated using (
  app.can_in(school_id, 'post_announcements', company)
  or (app.in_school(school_id) and issuer_uid = auth.uid()));

-- Battalion orders
drop policy orders_create on public.orders;
create policy orders_create on public.orders for insert to authenticated with check (
  app.can_in(school_id, 'post_announcements', null) and issuer_role = app.my_role());

-- Awards: Manage awards and ribbons. Anyone with it awards; changing or
-- removing awards and the catalog needs battalion level.
do $$
declare
  t text;
begin
  foreach t in array array['arc', 'cord', 'medal', 'ribbon'] loop
    execute format('drop policy %1$s_awards_create on public.%1$s_awards', t);
    execute format('create policy %1$s_awards_create on public.%1$s_awards for insert to authenticated
      with check (app.can(school_id, ''manage_awards''))', t);
    execute format('drop policy %1$s_awards_update on public.%1$s_awards', t);
    execute format('create policy %1$s_awards_update on public.%1$s_awards for update to authenticated
      using (app.can_in(school_id, ''manage_awards'', null)) with check (app.can_in(school_id, ''manage_awards'', null))', t);
    execute format('drop policy %1$s_awards_delete on public.%1$s_awards', t);
    execute format('create policy %1$s_awards_delete on public.%1$s_awards for delete to authenticated
      using (app.can_in(school_id, ''manage_awards'', null))', t);

    execute format('drop policy %1$s_types_create on public.%1$s_types', t);
    execute format('create policy %1$s_types_create on public.%1$s_types for insert to authenticated
      with check (app.can_in(school_id, ''manage_awards'', null))', t);
    execute format('drop policy %1$s_types_update on public.%1$s_types', t);
    execute format('create policy %1$s_types_update on public.%1$s_types for update to authenticated
      using (app.can_in(school_id, ''manage_awards'', null)) with check (app.can_in(school_id, ''manage_awards'', null))', t);
    execute format('drop policy %1$s_types_delete on public.%1$s_types', t);
    execute format('create policy %1$s_types_delete on public.%1$s_types for delete to authenticated
      using (app.can_in(school_id, ''manage_awards'', null))', t);
  end loop;
end $$;

-- Award reads: command (45+) as before, plus anyone who manages awards.
do $$
declare
  t text;
begin
  foreach t in array array['arc', 'cord', 'medal'] loop
    execute format('drop policy %1$s_awards_read on public.%1$s_awards', t);
    execute format('create policy %1$s_awards_read on public.%1$s_awards for select to authenticated using (
      app.in_school(school_id, 45) or app.can(school_id, ''manage_awards'')
      or (app.in_school(school_id) and app.is_my_roster(roster_doc_id))
      or app.district_can_read(school_id) or app.is_platform_admin())', t);
  end loop;
end $$;

drop policy ribbon_recs_update on public.ribbon_recommendations;
create policy ribbon_recs_update on public.ribbon_recommendations for update to authenticated
  using (app.can_in(school_id, 'manage_awards', null)) with check (app.can_in(school_id, 'manage_awards', null));
drop policy ribbon_recs_delete on public.ribbon_recommendations;
create policy ribbon_recs_delete on public.ribbon_recommendations for delete to authenticated
  using (app.can_in(school_id, 'manage_awards', null));
drop policy ribbon_recs_read on public.ribbon_recommendations;
create policy ribbon_recs_read on public.ribbon_recommendations for select to authenticated using (
  app.in_school(school_id, 45) or app.can(school_id, 'manage_awards')
  or app.district_can_read(school_id) or app.is_platform_admin());

-- Attendance: Take attendance (creating and removing sessions school-wide
-- needs battalion level); reading needs View attendance reports.
drop policy attendance_create on public.attendance;
create policy attendance_create on public.attendance for insert to authenticated
  with check (app.can_in(school_id, 'take_attendance', null));
drop policy attendance_delete on public.attendance;
create policy attendance_delete on public.attendance for delete to authenticated
  using (app.can_in(school_id, 'take_attendance', null));
drop policy attendance_update on public.attendance;
create policy attendance_update on public.attendance for update to authenticated
  using (app.can(school_id, 'take_attendance')) with check (app.can(school_id, 'take_attendance'));
drop policy attendance_read on public.attendance;
create policy attendance_read on public.attendance for select to authenticated using (
  app.can(school_id, 'view_attendance') or app.can(school_id, 'take_attendance')
  or app.district_can_read(school_id) or app.is_platform_admin());

drop policy participation_entries_create on public.participation_entries;
create policy participation_entries_create on public.participation_entries for insert to authenticated with check (
  app.can_in(school_id, 'take_attendance', null)
  and exists (select 1 from public.participation_events e
              where e.id = participation_entries.event_id and e.school_id = participation_entries.school_id));
drop policy participation_entries_delete on public.participation_entries;
create policy participation_entries_delete on public.participation_entries for delete to authenticated
  using (app.can_in(school_id, 'take_attendance', null));
drop policy participation_entries_read on public.participation_entries;
create policy participation_entries_read on public.participation_entries for select to authenticated using (
  app.can(school_id, 'view_attendance') or app.can(school_id, 'take_attendance') or app.oversight_can_read(school_id));
drop policy participation_events_read on public.participation_events;
create policy participation_events_read on public.participation_events for select to authenticated using (
  app.can(school_id, 'view_attendance') or app.can(school_id, 'take_attendance')
  or app.can(school_id, 'manage_events') or app.oversight_can_read(school_id));
drop policy participation_events_write on public.participation_events;
create policy participation_events_write on public.participation_events for all to authenticated
  using (app.can(school_id, 'manage_events')) with check (app.can(school_id, 'manage_events'));

drop policy camps_write on public.camps;
create policy camps_write on public.camps for all to authenticated
  using (app.can_in(school_id, 'take_attendance', null)) with check (app.can_in(school_id, 'take_attendance', null));

-- Events and calendars: Create and edit events
drop policy events_create on public.events;
create policy events_create on public.events for insert to authenticated with check (
  app.can(school_id, 'manage_events') and created_by_uid = auth.uid());
drop policy events_update on public.events;
create policy events_update on public.events for update to authenticated
  using (app.can(school_id, 'manage_events') or (app.in_school(school_id) and created_by_uid = auth.uid()))
  with check (app.in_school(school_id));
drop policy events_delete on public.events;
create policy events_delete on public.events for delete to authenticated
  using (app.can(school_id, 'manage_events') or (app.in_school(school_id) and created_by_uid = auth.uid()));

drop policy leadership_calendar_create on public.leadership_calendar;
create policy leadership_calendar_create on public.leadership_calendar for insert to authenticated with check (
  app.can(school_id, 'manage_events') and created_by_uid = auth.uid());
drop policy leadership_calendar_update on public.leadership_calendar;
create policy leadership_calendar_update on public.leadership_calendar for update to authenticated
  using (app.can(school_id, 'manage_events')) with check (app.can(school_id, 'manage_events'));
drop policy leadership_calendar_delete on public.leadership_calendar;
create policy leadership_calendar_delete on public.leadership_calendar for delete to authenticated
  using (app.can(school_id, 'manage_events'));

drop policy honor_company_write on public.honor_company_entries;
create policy honor_company_write on public.honor_company_entries for all to authenticated
  using (app.can(school_id, 'manage_events')) with check (app.can(school_id, 'manage_events'));

-- Fundraisers and orders
drop policy fallen_heroes_write on public.fallen_heroes;
create policy fallen_heroes_write on public.fallen_heroes for all to authenticated
  using (app.can(school_id, 'manage_fundraisers')) with check (app.can(school_id, 'manage_fundraisers'));
drop policy fundraiser_entries_create on public.fundraiser_entries;
create policy fundraiser_entries_create on public.fundraiser_entries for insert to authenticated
  with check (app.can_in(school_id, 'manage_fundraisers', company));
drop policy fundraiser_entries_update on public.fundraiser_entries;
create policy fundraiser_entries_update on public.fundraiser_entries for update to authenticated
  using (app.can_in(school_id, 'manage_fundraisers', company))
  with check (app.can_in(school_id, 'manage_fundraisers', company));
drop policy fundraiser_entries_delete on public.fundraiser_entries;
create policy fundraiser_entries_delete on public.fundraiser_entries for delete to authenticated
  using (app.can_in(school_id, 'manage_fundraisers', null));
drop policy fundraiser_entries_read on public.fundraiser_entries;
create policy fundraiser_entries_read on public.fundraiser_entries for select to authenticated using (
  (app.in_school(school_id) and (
     app.my_level() >= 70 or (app.my_level() >= 45 and company = app.my_company())
     or app.can_in(school_id, 'manage_fundraisers', company) or linked_user_id = auth.uid()))
  or app.oversight_can_read(school_id));

-- Website: Edit the school website
drop policy page_content_write on public.page_content;
create policy page_content_write on public.page_content for all to authenticated
  using (app.can(school_id, 'edit_website')) with check (app.can(school_id, 'edit_website'));
drop policy instructors_write on public.instructors;
create policy instructors_write on public.instructors for all to authenticated
  using (app.can(school_id, 'edit_website')) with check (app.can(school_id, 'edit_website'));
drop policy leadership_write on public.leadership;
create policy leadership_write on public.leadership for all to authenticated
  using (app.can(school_id, 'edit_website')) with check (app.can(school_id, 'edit_website'));

-- Documents: Manage shared documents (newsletters keep app.is_publisher,
-- now Publish newsletters)
drop policy documents_write on public.documents;
create policy documents_write on public.documents for all to authenticated
  using (app.can(school_id, 'manage_documents')) with check (app.can(school_id, 'manage_documents'));

-- Meeting and after-action logs: Write meeting and after-action logs
drop policy meeting_logs_create on public.meeting_logs;
create policy meeting_logs_create on public.meeting_logs for insert to authenticated with check (
  created_by = auth.uid() and app.can_in(school_id, 'write_logs', log_company));
drop policy aar_logs_create on public.aar_logs;
create policy aar_logs_create on public.aar_logs for insert to authenticated with check (
  created_by = auth.uid() and app.can_in(school_id, 'write_logs', company));

-- Profiles (accounts)
drop policy profiles_manager_create on public.profiles;
create policy profiles_manager_create on public.profiles for insert to authenticated with check (
  app.can(school_id, 'approve_members') and app.role_level(role) < app.my_level());
drop policy profiles_delete on public.profiles;
create policy profiles_delete on public.profiles for delete to authenticated using (
  app.can(school_id, 'remove_members') and app.is_jrotc_profile(extra));

-- Promotion boards: Run promotion and scholarship boards. Company command
-- with the permission sets their own company's status (guard).
drop policy promotion_boards_update on public.promotion_boards;
create policy promotion_boards_update on public.promotion_boards for update to authenticated
  using (app.can(school_id, 'run_boards')) with check (app.can(school_id, 'run_boards'));
drop policy promotion_scores_update on public.promotion_scores;
create policy promotion_scores_update on public.promotion_scores for update to authenticated
  using (app.can_in(school_id, 'run_boards', company)) with check (app.can_in(school_id, 'run_boards', company));

drop policy scholarship_board_create on public.scholarship_board;
create policy scholarship_board_create on public.scholarship_board for insert to authenticated
  with check (app.can(school_id, 'run_boards'));
drop policy scholarship_board_delete on public.scholarship_board;
create policy scholarship_board_delete on public.scholarship_board for delete to authenticated
  using (app.can(school_id, 'run_boards'));

-- Roster and history: Edit member records
drop policy roster_create on public.roster;
create policy roster_create on public.roster for insert to authenticated with check (
  app.can(school_id, 'edit_members') and (
    app.battalion_scope()
    or (company = app.my_company() and not app.is_battalion_position(position))));
drop policy roster_update on public.roster;
create policy roster_update on public.roster for update to authenticated
  using (app.can_in(school_id, 'edit_members', company))
  with check (app.in_school(school_id));
drop policy roster_delete on public.roster;
create policy roster_delete on public.roster for delete to authenticated
  using (app.can_in(school_id, 'edit_members', null));

drop policy roster_changelog_read on public.roster_changelog;
create policy roster_changelog_read on public.roster_changelog for select to authenticated using (
  app.can(school_id, 'view_activity_log') or app.can_in(school_id, 'edit_members', null)
  or app.district_can_read(school_id) or app.is_platform_admin());

drop policy roster_pending_read on public.roster_pending_actions;
create policy roster_pending_read on public.roster_pending_actions for select to authenticated using (
  app.can_in(school_id, 'edit_members', null) or app.district_can_read(school_id) or app.is_platform_admin());
drop policy roster_pending_update on public.roster_pending_actions;
create policy roster_pending_update on public.roster_pending_actions for update to authenticated
  using (app.can_in(school_id, 'edit_members', null)) with check (app.can_in(school_id, 'edit_members', null));
drop policy roster_pending_delete on public.roster_pending_actions;
create policy roster_pending_delete on public.roster_pending_actions for delete to authenticated
  using (app.can_in(school_id, 'edit_members', null));

drop policy history_write on public.cadet_yearly_history;
create policy history_write on public.cadet_yearly_history for all to authenticated
  using (app.can_in(school_id, 'edit_members', null)) with check (app.can_in(school_id, 'edit_members', null));

-- Settings: each key's permission (app.setting_perm)
drop policy settings_write on public.school_settings;
create policy settings_write on public.school_settings for all to authenticated
  using (app.can(school_id, app.setting_perm(key))) with check (app.can(school_id, app.setting_perm(key)));

-- Teams: Manage teams (team commanders keep editing their own team)
drop policy special_teams_create on public.special_teams;
create policy special_teams_create on public.special_teams for insert to authenticated
  with check (app.can(school_id, 'manage_teams'));
drop policy special_teams_delete on public.special_teams;
create policy special_teams_delete on public.special_teams for delete to authenticated
  using (app.can(school_id, 'manage_teams'));
drop policy special_teams_update on public.special_teams;
create policy special_teams_update on public.special_teams for update to authenticated
  using (app.can(school_id, 'manage_teams') or (app.in_school(school_id) and auth.uid() = any (commander_uids)))
  with check (app.my_school_id() = school_id);
drop policy special_team_results_create on public.special_team_results;
create policy special_team_results_create on public.special_team_results for insert to authenticated with check (
  app.can(school_id, 'manage_teams')
  and exists (select 1 from public.special_teams t
              where t.id = special_team_results.team_id and t.school_id = special_team_results.school_id));
drop policy special_team_results_delete on public.special_team_results;
create policy special_team_results_delete on public.special_team_results for delete to authenticated
  using (app.can(school_id, 'manage_teams'));

-- Supply and uniforms: Manage uniforms and supply requests (approving needs
-- battalion level; company S4 assistants work within their company)
drop policy supply_requests_read on public.supply_requests;
create policy supply_requests_read on public.supply_requests for select to authenticated using (
  (app.in_school(school_id) and (app.can_in(school_id, 'manage_supply', null) or requested_by_uid = auth.uid()))
  or app.oversight_can_read(school_id));
drop policy supply_requests_update on public.supply_requests;
create policy supply_requests_update on public.supply_requests for update to authenticated
  using (app.can_in(school_id, 'manage_supply', null)) with check (app.can_in(school_id, 'manage_supply', null));
drop policy supply_requests_delete on public.supply_requests;
create policy supply_requests_delete on public.supply_requests for delete to authenticated
  using (app.can_in(school_id, 'manage_supply', null));

drop policy uniform_form_requests_read on public.uniform_form_requests;
create policy uniform_form_requests_read on public.uniform_form_requests for select to authenticated using (
  app.can(school_id, 'manage_supply') or app.oversight_can_read(school_id));
drop policy uniform_form_requests_update on public.uniform_form_requests;
create policy uniform_form_requests_update on public.uniform_form_requests for update to authenticated
  using (app.can_in(school_id, 'manage_supply', null)) with check (app.can_in(school_id, 'manage_supply', null));

drop policy uniform_requests_create on public.uniform_requests;
create policy uniform_requests_create on public.uniform_requests for insert to authenticated
  with check (app.can_in(school_id, 'manage_supply', company));
drop policy uniform_requests_read on public.uniform_requests;
create policy uniform_requests_read on public.uniform_requests for select to authenticated using (
  (app.in_school(school_id) and (
     app.can_in(school_id, 'manage_supply', company)
     or app.my_level() >= 70
     or (app.my_level() between 45 and 55 and company = app.my_company())
     or cadet_name = app.my_full_name() or requested_by_uid = auth.uid()))
  or app.oversight_can_read(school_id));
drop policy uniform_requests_update on public.uniform_requests;
create policy uniform_requests_update on public.uniform_requests for update to authenticated
  using (app.in_school(school_id) and (
    app.can_approve_uniform() or (requested_by_uid = auth.uid() and status = 'Approved')))
  with check (app.in_school(school_id));

drop policy uniform_sizes_delete on public.uniform_sizes;
create policy uniform_sizes_delete on public.uniform_sizes for delete to authenticated
  using (app.can_in(school_id, 'manage_supply', null));

drop policy uniform_size_status_read on public.uniform_size_status;
create policy uniform_size_status_read on public.uniform_size_status for select to authenticated using (
  app.can_input_company(school_id, company) or app.oversight_can_read(school_id));
drop policy uniform_size_status_write on public.uniform_size_status;
create policy uniform_size_status_write on public.uniform_size_status for all to authenticated
  using (app.can_input_company(school_id, company)) with check (app.can_input_company(school_id, company));

-- ── Clubs and the JROTC organization ────────────────────────────────────────

-- Settings: Manage settings
drop policy organizations_update on public.organizations;
create policy organizations_update on public.organizations for update to authenticated
  using (app.has_perm(id, 'manage_settings') or app.can_admin_org(id) or app.is_platform_admin())
  with check (app.has_perm(id, 'manage_settings') or app.can_admin_org(id) or app.is_platform_admin());

-- Members: Approve new members (JROTC memberships still follow profiles)
drop policy memberships_create on public.memberships;
create policy memberships_create on public.memberships for insert to authenticated with check (
  (user_id = auth.uid() and app.org_school_id(organization_id) = app.my_school_id())
  or app.has_perm(organization_id, 'approve_members') or app.can_admin_org(organization_id) or app.is_platform_admin());
drop policy memberships_update on public.memberships;
create policy memberships_update on public.memberships for update to authenticated
  using (user_id = auth.uid() or app.has_perm(organization_id, 'approve_members')
         or app.has_perm(organization_id, 'assign_roles')
         or app.can_admin_org(organization_id) or app.is_platform_admin())
  with check (user_id = auth.uid() or app.has_perm(organization_id, 'approve_members')
              or app.has_perm(organization_id, 'assign_roles')
              or app.can_admin_org(organization_id) or app.is_platform_admin());
drop policy memberships_delete on public.memberships;
create policy memberships_delete on public.memberships for delete to authenticated using (
  user_id = auth.uid() or app.has_perm(organization_id, 'remove_members')
  or app.can_admin_org(organization_id) or app.is_platform_admin());
drop policy memberships_read on public.memberships;
create policy memberships_read on public.memberships for select to authenticated using (
  user_id = auth.uid()
  or app.has_perm(organization_id, 'approve_members') or app.has_perm(organization_id, 'view_roster')
  or (app.in_org(organization_id) and status = 'active')
  or app.org_oversight(organization_id));

-- Club calendar attendance: Take attendance (or Create and edit events)
drop policy org_attendance_read on public.org_attendance;
create policy org_attendance_read on public.org_attendance for select to authenticated using (
  (user_id = auth.uid() and app.org_school_id(organization_id) = app.my_school_id())
  or app.attendance_taker(organization_id) or app.org_oversight(organization_id));
drop policy org_attendance_create on public.org_attendance;
create policy org_attendance_create on public.org_attendance for insert to authenticated with check (
  app.attendance_taker((select e.organization_id from public.org_events e where e.id = org_attendance.event_id)));
drop policy org_attendance_update on public.org_attendance;
create policy org_attendance_update on public.org_attendance for update to authenticated
  using (app.attendance_taker(organization_id)) with check (app.attendance_taker(organization_id));
drop policy org_attendance_delete on public.org_attendance;
create policy org_attendance_delete on public.org_attendance for delete to authenticated
  using (app.attendance_taker(organization_id));

-- Service hours: Log and approve service hours
drop policy service_hours_read on public.service_hours;
create policy service_hours_read on public.service_hours for select to authenticated using (
  (linked_user_id = auth.uid() and school_id = app.my_school_id())
  or app.hours_reviewer(organization_id)
  or app.org_oversight(organization_id));
drop policy service_hours_create on public.service_hours;
create policy service_hours_create on public.service_hours for insert to authenticated with check (
  status = 'pending'
  and app.in_org(coalesce(organization_id, app.jrotc_org_id(school_id)),
                 app.hours_level(coalesce(organization_id, app.jrotc_org_id(school_id)), 'submit_level'))
  and (linked_user_id = auth.uid() or app.hours_reviewer(coalesce(organization_id, app.jrotc_org_id(school_id)))));
drop policy service_hours_update on public.service_hours;
create policy service_hours_update on public.service_hours for update to authenticated
  using (app.hours_reviewer(organization_id)) with check (app.hours_reviewer(organization_id));
drop policy service_hours_delete on public.service_hours;
create policy service_hours_delete on public.service_hours for delete to authenticated using (
  app.hours_reviewer(organization_id)
  or (linked_user_id = auth.uid() and status = 'pending' and school_id = app.my_school_id()));

-- ── The app reads each organization's permissions with the list ─────────────

drop function public.my_organizations();
create function public.my_organizations()
returns table (
  id uuid, school_id uuid, template text, name text, short_name text, slug text,
  role text, role_label text, level int, membership_status text, title text,
  terminology jsonb, modules text[], settings jsonb, permissions text[])
language sql stable security definer set search_path = public as $$
  select o.id, o.school_id, o.template, o.name, o.short_name, o.slug,
         m.role, orr.label, app.my_org_level(o.id), m.status, m.title,
         t.terminology || o.terminology, coalesce(o.modules, t.modules), o.settings,
         public.my_permissions(o.id)
  from public.memberships m
  join public.organizations o on o.id = m.organization_id
  join public.org_templates t on t.template = o.template
  left join public.organization_roles orr on orr.organization_id = o.id and orr.role = m.role
  where m.user_id = auth.uid() and o.status = 'active'
  order by t.sort, o.name
$$;
revoke execute on function public.my_organizations() from public, anon;
grant execute on function public.my_organizations() to authenticated;
