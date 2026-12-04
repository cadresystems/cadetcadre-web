-- Club-only sign-up.
--
-- Students who join a club (NHS, Key Club…) but not JROTC sign up with their
-- school and the club's own sign-up code, which club leaders (80+) or school
-- admins set on the Clubs page. supabase.auth.signUp() sends user metadata:
--   { club_signup: { school_slug, code }, profile: { full_name, phone } }
-- The sign-up triggers check the code, create a club-only profile
-- (extra.jrotc = false, so no JROTC membership and never in the JROTC
-- approval queue) and a join request in that club (active at once if the club
-- is open). JROTC staff no longer see club-only accounts in their user and
-- roster pages.

-- ── Club sign-up codes (hashed; nobody reads them back) ────────────────────

create table public.org_signup_codes (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  code_hash       text not null,
  updated_by      uuid references auth.users (id) on delete set null,
  updated_at      timestamptz not null default now()
);
alter table public.org_signup_codes enable row level security;
-- No grants: only the functions below touch it.

create function app.club_code_hash(p_code text) returns text
language sql immutable as $$
  select encode(sha256(convert_to(upper(trim(coalesce(p_code, ''))), 'UTF8')), 'hex')
$$;

-- The active club at an active school whose code matches, or null.
create function app.match_club_code(p_slug text, p_code text) returns uuid
language sql stable security definer set search_path = public as $$
  select o.id
  from public.schools s
  join public.organizations o on o.school_id = s.id and o.status = 'active' and o.template <> 'jrotc'
  join public.org_signup_codes c on c.organization_id = o.id
  where s.slug = p_slug and s.status = 'active'
    and length(trim(coalesce(p_code, ''))) >= 6
    and c.code_hash = app.club_code_hash(p_code)
  limit 1
$$;

-- For the sign-up page: the club's name when the code is right, else null.
create function public.check_club_code(p_slug text, p_code text) returns text
language sql stable security definer set search_path = public as $$
  select name from public.organizations where id = app.match_club_code(p_slug, p_code)
$$;
grant execute on function public.check_club_code(text, text) to anon, authenticated;

-- Leaders (80+) and school admins set or clear (empty code) their club's code.
create function public.set_org_signup_code(p_org uuid, p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare
  o public.organizations;
begin
  select * into o from public.organizations where id = p_org;
  if o.id is null or not (app.in_org(p_org, 80) or app.is_school_admin(o.school_id) or app.is_platform_admin()) then
    raise exception 'only club leaders can set the sign-up code' using errcode = '42501';
  end if;
  if o.template = 'jrotc' then
    raise exception 'JROTC uses the unit access code in settings' using errcode = 'P0001';
  end if;
  if trim(coalesce(p_code, '')) = '' then
    delete from public.org_signup_codes where organization_id = p_org;
    return;
  end if;
  if length(trim(p_code)) < 6 or length(trim(p_code)) > 40 then
    raise exception 'use a code of 6 to 40 characters' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.org_signup_codes c join public.organizations x on x.id = c.organization_id
             where x.school_id = o.school_id and x.id <> p_org and c.code_hash = app.club_code_hash(p_code)) then
    raise exception 'another club at your school uses that code' using errcode = 'P0001';
  end if;
  insert into public.org_signup_codes (organization_id, code_hash, updated_by)
  values (p_org, app.club_code_hash(p_code), auth.uid())
  on conflict (organization_id) do update
    set code_hash = excluded.code_hash, updated_by = excluded.updated_by, updated_at = now();
end $$;
revoke execute on function public.set_org_signup_code(uuid, text) from public, anon;
grant execute on function public.set_org_signup_code(uuid, text) to authenticated;

-- For the Clubs page: whether a code is set (never the code itself).
create function public.org_has_signup_code(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.org_signup_codes where organization_id = p_org)
     and (app.in_org(p_org, 80) or app.is_school_admin(app.org_school_id(p_org)) or app.is_platform_admin())
$$;
grant execute on function public.org_has_signup_code(uuid) to authenticated;

-- ── Sign-up triggers (same as before, plus club sign-up) ───────────────────

create or replace function app.signup_verify() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r    jsonb;
  sid  uuid;
  v_slug text;
  nm   text;
  br   text;
  oid  uuid;
begin
  -- Never trust these from the client; only this trigger sets them.
  meta := meta - 'school_id' - 'verified_school_id' - 'school_founder' - 'verified_org_id';

  if meta ? 'club_signup' then
    -- Club-only account: the school plus one club's sign-up code.
    oid := app.match_club_code(meta #>> '{club_signup,school_slug}', meta #>> '{club_signup,code}');
    if oid is null then
      raise exception 'invalid school or club code' using errcode = 'P0001';
    end if;
    if length(trim(coalesce(meta #>> '{profile,full_name}', ''))) < 2 then
      raise exception 'your name is required' using errcode = 'P0001';
    end if;
    meta := jsonb_set(meta, '{verified_school_id}', to_jsonb(app.org_school_id(oid)));
    meta := jsonb_set(meta, '{verified_org_id}', to_jsonb(oid));
    meta := jsonb_set(meta, '{club_signup}', (meta -> 'club_signup') - 'code');

  elsif meta ? 'school_slug' then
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

  if meta ? 'verified_org_id' then
    -- Club-only account: no JROTC membership, a request (or seat) in the club.
    insert into public.profiles (user_id, school_id, email, full_name, phone, role, approved, extra)
    values (new.id, sid, new.email, upper(left(trim(p ->> 'full_name'), 120)), left(p ->> 'phone', 40),
            'cadet', false, jsonb_build_object('jrotc', false, 'accountType', 'club'));
    insert into public.memberships (organization_id, user_id, role, status)
    select o.id, new.id, t.base_role, case when o.join_policy = 'open' then 'active' else 'pending' end
    from public.organizations o join public.org_templates t on t.template = o.template
    where o.id = (meta ->> 'verified_org_id')::uuid;
    return new;
  end if;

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


-- ── JROTC staff don't see club-only accounts ───────────────────────────────

create function app.is_jrotc_profile(extra jsonb) returns boolean
language sql immutable as $$
  select coalesce(extra ->> 'jrotc', 'true') <> 'false'
$$;

drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (
  user_id = auth.uid()
  or (app.in_school(school_id, 20) and app.is_jrotc_profile(extra))
  or app.district_can_read(school_id)
  or app.is_platform_admin()
);
drop policy profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (user_id = auth.uid()
         or (app.in_school(school_id) and app.is_jrotc_profile(extra)
             and (app.is_user_manager() or app.my_level() >= 70)))
  with check (app.my_school_id() = school_id);
drop policy profiles_delete on public.profiles;
create policy profiles_delete on public.profiles for delete to authenticated using (
  app.is_user_manager() and app.in_school(school_id) and app.is_jrotc_profile(extra)
);
