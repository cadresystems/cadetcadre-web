-- "Request your school" without a password.
--
-- Before: the request form made the instructor create an account (password
-- and all) before anyone had looked at the request. Now the request is a
-- short, one-question-at-a-time form that saves each answer as it goes, and
-- no account exists until a CadetCadre admin approves it:
--
--   1. The visitor answers a question -> the Worker (/api/school-request,
--      service role) saves it here as a 'draft' lead. Even someone who stops
--      halfway leaves what they typed, so CadetCadre can follow up.
--   2. They press Send request -> 'submitted'.
--   3. A platform admin approves it at /admin/platform and picks the school's
--      address. The Worker creates the login (no password), then
--      public.approve_school_lead() creates the active school with that
--      person as its senior instructor, and the Worker emails them a link
--      to set their password ('approved'). Or the admin declines it.
--
-- The visitor's browser holds a random token for its lead; only its SHA-256
-- is stored, and the Worker checks it before every change. Only the Worker
-- writes rows; platform admins read them (and decline through the RPC below).
--
-- The older path (supabase.auth.signUp with a school_request in the user
-- metadata) still works in the database, so requests already made that way
-- can be reviewed as before, but the site no longer uses it.

create table public.school_leads (
  id             uuid primary key default gen_random_uuid(),
  token_hash     text not null,
  status         text not null default 'draft'
                 check (status in ('draft', 'submitted', 'approved', 'declined')),
  last_step      text check (length(last_step) <= 40),
  branch         text check (branch in ('army', 'air_force', 'navy', 'marine_corps')),
  school_name    text check (length(school_name) <= 120),
  city           text check (length(city) <= 80),
  state          text check (length(state) <= 40),
  district_name  text check (length(district_name) <= 120),
  cadet_range    text check (cadet_range in ('under_50', '50_100', '100_200', '200_plus')),
  first_name     text check (length(first_name) <= 60),
  last_name      text check (length(last_name) <= 60),
  title          text check (length(title) <= 80),
  email          text check (length(email) <= 254),
  phone          text check (length(phone) <= 40),
  message        text check (length(message) <= 2000),
  agreed_at      timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  submitted_at   timestamptz,
  -- Filled in by the review.
  school_id      uuid references public.schools (id) on delete set null,
  user_id        uuid references auth.users (id) on delete set null,
  reviewed_at    timestamptz,
  reviewed_by    uuid references auth.users (id) on delete set null,
  decision_note  text check (length(decision_note) <= 2000),
  -- The set-up-your-account link: SHA-256 of its token, and when it was sent.
  invite_hash    text,
  invited_at     timestamptz,
  accepted_at    timestamptz
);
create index on public.school_leads (status, updated_at desc);
create index on public.school_leads (lower(email));

alter table public.school_leads enable row level security;
grant select on public.school_leads to authenticated;
create policy school_leads_read on public.school_leads for select to authenticated
  using (app.is_platform_admin());
-- Never hand the token hashes to the browser, even an admin's.
revoke select on public.school_leads from authenticated;
grant select (id, status, last_step, branch, school_name, city, state, district_name, cadet_range,
              first_name, last_name, title, email, phone, message, agreed_at, created_at, updated_at,
              submitted_at, school_id, user_id, reviewed_at, reviewed_by, decision_note, invited_at,
              accepted_at)
  on public.school_leads to authenticated;

-- Two-step rule on every public table (20261206030000_require_two_step.sql).
create policy require_two_step_select on public.school_leads as restrictive for select to authenticated using (app.two_step_ok());
create policy require_two_step_insert on public.school_leads as restrictive for insert to authenticated with check (app.two_step_ok());
create policy require_two_step_update on public.school_leads as restrictive for update to authenticated using (app.two_step_ok()) with check (app.two_step_ok());
create policy require_two_step_delete on public.school_leads as restrictive for delete to authenticated using (app.two_step_ok());

grant all on public.school_leads to service_role;

-- ── Approve (Worker only) ───────────────────────────────────────────────────
-- p_user is the login the Worker just made (or an existing one with no school
-- yet). Creates the school as active, makes p_user its approved senior
-- instructor, and records the review. Returns the new school's id.
create function public.approve_school_lead(p_lead uuid, p_slug text, p_user uuid, p_reviewer uuid,
                                           p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  l    public.school_leads;
  sid  uuid;
  v_slug text := lower(trim(coalesce(p_slug, '')));
  mail text;
begin
  if not exists (select 1 from public.platform_admins where user_id = p_reviewer) then
    raise exception 'only CadetCadre admins can approve school requests' using errcode = '42501';
  end if;
  select * into l from public.school_leads where id = p_lead for update;
  if not found then
    raise exception 'request not found' using errcode = 'P0002';
  end if;
  if l.status <> 'submitted' then
    raise exception 'that request is not waiting for review' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(l.school_name, ''))) < 3 or l.branch is null
     or trim(coalesce(l.first_name, '')) = '' or trim(coalesce(l.last_name, '')) = '' then
    raise exception 'the request is missing the school name, program or name' using errcode = 'P0001';
  end if;
  if not public.school_slug_available(v_slug) then
    raise exception 'that school address is not available' using errcode = 'P0001';
  end if;
  select email into mail from auth.users where id = p_user;
  if mail is null or lower(mail) <> lower(l.email) then
    raise exception 'the login does not match the request''s email' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.profiles where user_id = p_user) then
    raise exception 'that email already has a CadetCadre account at a school' using errcode = 'P0001';
  end if;

  insert into public.schools (slug, name, branch, city, state, status)
  values (v_slug, trim(l.school_name), l.branch, nullif(trim(l.city), ''), nullif(trim(l.state), ''), 'active')
  returning id into sid;

  insert into public.profiles (user_id, school_id, email, first_name, last_name, phone, position,
                               role, approved, extra)
  values (p_user, sid, lower(l.email), l.first_name, l.last_name, nullif(l.phone, ''), nullif(l.title, ''),
          'senior_army_instructor', true, jsonb_build_object('accountType', 'instructor'));

  -- Same history row the older flow kept, so "Reviewed" shows both.
  insert into public.school_requests (school_id, requested_by, contact_name, contact_email, contact_phone,
                                      contact_title, district_name, message, created_at,
                                      reviewed_at, reviewed_by, decision_note)
  values (sid, p_user, left(trim(l.first_name) || ' ' || trim(l.last_name), 120), lower(l.email),
          nullif(l.phone, ''), nullif(l.title, ''), nullif(l.district_name, ''), nullif(l.message, ''),
          coalesce(l.submitted_at, l.created_at), now(), p_reviewer, left(p_note, 2000));

  update public.school_leads
     set status = 'approved', school_id = sid, user_id = p_user, reviewed_at = now(),
         reviewed_by = p_reviewer, decision_note = left(p_note, 2000), updated_at = now()
   where id = p_lead;
  return sid;
end $$;
revoke all on function public.approve_school_lead(uuid, text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.approve_school_lead(uuid, text, uuid, uuid, text) to service_role;

-- The login with this email, if there is one (the Worker uses it at approval).
create function public.school_lead_user(p_email text) returns uuid
language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(trim(coalesce(p_email, ''))) limit 1
$$;
revoke all on function public.school_lead_user(text) from public, anon, authenticated;
grant execute on function public.school_lead_user(text) to service_role;

-- ── Decline (platform admins, from the browser) ─────────────────────────────
create function public.decline_school_lead(p_lead uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.is_platform_admin() then
    raise exception 'only CadetCadre admins can review school requests' using errcode = '42501';
  end if;
  update public.school_leads
     set status = 'declined', reviewed_at = now(), reviewed_by = auth.uid(),
         decision_note = left(p_note, 2000), updated_at = now()
   where id = p_lead and status in ('draft', 'submitted');
  if not found then
    raise exception 'no open request with that id' using errcode = 'P0001';
  end if;
end $$;
revoke all on function public.decline_school_lead(uuid, text) from public, anon;
grant execute on function public.decline_school_lead(uuid, text) to authenticated;
