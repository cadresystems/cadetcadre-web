-- School requests (public "Request your school" form).
--
-- Any school can ask to join. The instructor who asks creates their account
-- with supabase.auth.signUp() and user metadata:
--   { school_request: { name, slug, short_name, branch, city, state,
--                       district_name, cadet_count, message },
--     profile: { full_name, phone, title } }
-- The sign-up trigger creates the school as 'pending' with that instructor as
-- its approved senior instructor, and records the request. Nothing in a
-- pending school works until a Cadet Cadre platform admin approves it with
-- review_school_request(), because app.my_level() is 0 outside active schools.

alter table public.schools drop constraint schools_status_check;
alter table public.schools add constraint schools_status_check
  check (status in ('pending', 'active', 'suspended', 'declined'));
alter table public.schools add column city text, add column state text;

create table public.school_requests (
  school_id     uuid primary key references public.schools (id) on delete cascade,
  requested_by  uuid references auth.users (id) on delete set null,
  contact_name  text not null,
  contact_email text not null,
  contact_phone text,
  contact_title text,
  district_name text,
  cadet_count   int,
  message       text,
  created_at    timestamptz not null default now(),
  reviewed_at   timestamptz,
  reviewed_by   uuid references auth.users (id) on delete set null,
  decision_note text
);

alter table public.school_requests enable row level security;
grant select on public.school_requests to authenticated;
create policy school_requests_read on public.school_requests for select to authenticated using (
  requested_by = auth.uid() or app.is_platform_admin()
);
-- No client writes: rows come from the sign-up trigger and review_school_request().

-- Platform admins see every school, any status (schools_member_read already
-- allows it); they also need to see who asked.

-- ── School addresses ────────────────────────────────────────────────────────
-- Keep in sync with RESERVED_SLUGS in src/lib/site.js.
create function app.slug_is_reserved(p text) returns boolean
language sql immutable as $$
  select p = any (array[
    'www', 'app', 'api', 'admin', 'login', 'signup', 'auth', 'mail', 'email', 'smtp',
    'help', 'support', 'status', 'docs', 'blog', 'news', 'about', 'pricing', 'contact',
    'district', 'districts', 'school', 'schools', 'demo', 'test', 'dev', 'staging',
    'cdn', 'static', 'assets', 'files', 'portal', 'dashboard', 'cadetcadre', 'cadre'])
$$;

-- True when <slug>.cadetcadre.com is free to request (any status holds a slug).
create function public.school_slug_available(p_slug text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_slug ~ '^[a-z0-9][a-z0-9-]{1,62}$', false)
     and p_slug !~ '--' and p_slug !~ '-$'
     and not app.slug_is_reserved(p_slug)
     and not exists (select 1 from public.schools where slug = p_slug)
$$;
grant execute on function public.school_slug_available(text) to anon, authenticated;

-- ── Members of a school that is not active have no access ──────────────────
create or replace function app.my_level() returns int
language sql stable security definer set search_path = public as $$
  select case when p.approved and not p.suspended and s.status = 'active'
              then app.role_level(p.role) else 0 end
  from public.profiles p
  join public.schools s on s.id = p.school_id
  where p.user_id = auth.uid()
$$;

create or replace function app.my_role() returns text
language sql stable security definer set search_path = public as $$
  select case when p.approved and not p.suspended and s.status = 'active' then p.role end
  from public.profiles p
  join public.schools s on s.id = p.school_id
  where p.user_id = auth.uid()
$$;

-- ── Sign-up: join with a code, or request a new school ──────────────────────
create or replace function app.signup_verify() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r    jsonb;
  sid  uuid;
  v_slug text;
  nm   text;
  br   text;
begin
  -- Never trust these from the client; only this trigger sets them.
  meta := meta - 'school_id' - 'verified_school_id' - 'school_founder';

  if meta ? 'school_slug' then
    if not public.check_signup_code(meta ->> 'school_slug', coalesce(meta ->> 'signup_code', '')) then
      raise exception 'invalid school or access code' using errcode = 'P0001';
    end if;
    select id into sid from public.schools where slug = meta ->> 'school_slug';
    meta := jsonb_set(meta, '{verified_school_id}', to_jsonb(sid));

  elsif meta ? 'school_request' then
    r    := meta -> 'school_request';
    v_slug := lower(trim(coalesce(r ->> 'slug', '')));
    nm   := trim(coalesce(r ->> 'name', ''));
    br   := coalesce(nullif(r ->> 'branch', ''), 'army');
    if length(nm) < 3 or length(nm) > 120 then
      raise exception 'school name is required' using errcode = 'P0001';
    end if;
    if br not in ('army', 'air_force', 'navy', 'marine_corps') then
      raise exception 'unknown branch' using errcode = 'P0001';
    end if;
    if not public.school_slug_available(v_slug) then
      raise exception 'that school address is not available' using errcode = 'P0001';
    end if;
    if length(trim(coalesce(meta #>> '{profile,full_name}', ''))) < 2 then
      raise exception 'your name is required' using errcode = 'P0001';
    end if;

    insert into public.schools (slug, name, short_name, branch, city, state, status)
    values (v_slug, nm, left(nullif(trim(r ->> 'short_name'), ''), 40), br,
            left(nullif(trim(r ->> 'city'), ''), 80), left(nullif(trim(r ->> 'state'), ''), 40), 'pending')
    returning id into sid;
    meta := jsonb_set(meta, '{verified_school_id}', to_jsonb(sid));
    meta := jsonb_set(meta, '{school_founder}', 'true'::jsonb);
  end if;

  new.raw_user_meta_data := meta - 'signup_code';
  return new;
end $$;

create or replace function app.signup_create_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  p    jsonb := coalesce(meta -> 'profile', '{}'::jsonb);
  r    jsonb := coalesce(meta -> 'school_request', '{}'::jsonb);
  sid  uuid;
begin
  if not (meta ? 'verified_school_id') then
    return new;  -- created by an admin or the server; profile is made separately
  end if;
  sid := (meta ->> 'verified_school_id')::uuid;

  if coalesce((meta ->> 'school_founder')::boolean, false) then
    -- The instructor who requested the school runs it once it is approved.
    insert into public.profiles (user_id, school_id, email, full_name, phone, position, role, approved, extra)
    values (new.id, sid, new.email, upper(left(trim(p ->> 'full_name'), 120)), left(p ->> 'phone', 40),
            left(p ->> 'title', 80), 'senior_army_instructor', true,
            jsonb_build_object('accountType', 'instructor'));

    insert into public.school_requests (school_id, requested_by, contact_name, contact_email, contact_phone,
                                        contact_title, district_name, cadet_count, message)
    values (sid, new.id, left(trim(p ->> 'full_name'), 120), new.email, left(p ->> 'phone', 40),
            left(p ->> 'title', 80), left(nullif(trim(r ->> 'district_name'), ''), 120),
            case when (r ->> 'cadet_count') ~ '^\d{1,5}$' then (r ->> 'cadet_count')::int end,
            left(nullif(trim(r ->> 'message'), ''), 2000));
    return new;
  end if;

  insert into public.profiles (
    user_id, school_id, email, full_name, phone, rank, position, let_level,
    company, platoon, squad, secondary_company, role, approved, extra)
  values (
    new.id, sid, new.email,
    upper(left(coalesce(p ->> 'full_name', ''), 120)),
    left(p ->> 'phone', 40), left(p ->> 'rank', 40), left(p ->> 'position', 80),
    left(p ->> 'let_level', 20), left(p ->> 'company', 40), left(p ->> 'platoon', 40),
    left(p ->> 'squad', 40), left(p ->> 'secondary_company', 40),
    'cadet', false,
    case when p ->> 'account_type' = 'instructor'
         then jsonb_build_object('accountType', 'instructor') else '{}'::jsonb end);
  return new;
end $$;

-- ── Review (platform admins) ────────────────────────────────────────────────
create function public.review_school_request(p_school uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not app.is_platform_admin() then
    raise exception 'only Cadet Cadre admins can review school requests' using errcode = '42501';
  end if;
  update public.schools
     set status = case when p_approve then 'active' else 'declined' end
   where id = p_school and status = 'pending';
  if not found then
    raise exception 'no pending request for that school' using errcode = 'P0001';
  end if;
  update public.school_requests
     set reviewed_at = now(), reviewed_by = auth.uid(), decision_note = left(p_note, 2000)
   where school_id = p_school;
end $$;
revoke execute on function public.review_school_request(uuid, boolean, text) from public, anon;
grant execute on function public.review_school_request(uuid, boolean, text) to authenticated;

-- Lets the site know whether the signed-in user is a platform admin.
create function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select app.is_platform_admin()
$$;
grant execute on function public.is_platform_admin() to authenticated;
