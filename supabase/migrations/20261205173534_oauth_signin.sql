-- Google and Microsoft sign-in (Supabase OAuth).
--
-- Accounts are matched by email: Supabase links a Google/Microsoft identity to
-- the existing user with the same verified email, so that person keeps their
-- profile. Someone new who signs in with Google or Microsoft gets an auth user
-- but no profile (the provider sends no school code). The sign-up page then
-- asks for their school, code and details and calls public.complete_signup(),
-- which runs the same checks as email sign-up and creates the same unapproved
-- profile (or club request). Staff still approve every account.
--
-- The two sign-up triggers keep their behaviour; their bodies move into
-- app.signup_verify_meta() and app.signup_profile_from_meta() so the RPC can
-- share them.

create function app.signup_verify_meta(p_meta jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(p_meta, '{}'::jsonb);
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

  return meta - 'signup_code';
end $$;
revoke all on function app.signup_verify_meta(jsonb) from public;

create function app.signup_profile_from_meta(p_user uuid, p_email text, p_meta jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(p_meta, '{}'::jsonb);
  p    jsonb := coalesce(meta -> 'profile', '{}'::jsonb);
  r    jsonb := coalesce(meta -> 'school_request', '{}'::jsonb);
  sid  uuid;
begin
  if not (meta ? 'verified_school_id') then
    return;  -- created by an admin or the server; profile is made separately
  end if;
  sid := (meta ->> 'verified_school_id')::uuid;

  if meta ? 'verified_org_id' then
    -- Club-only account: no JROTC membership, a request (or seat) in the club.
    insert into public.profiles (user_id, school_id, email, full_name, phone, role, approved, extra)
    values (p_user, sid, p_email, upper(left(trim(p ->> 'full_name'), 120)), left(p ->> 'phone', 40),
            'cadet', false, jsonb_build_object('jrotc', false, 'accountType', 'club'));
    insert into public.memberships (organization_id, user_id, role, status)
    select o.id, p_user, t.base_role, case when o.join_policy = 'open' then 'active' else 'pending' end
    from public.organizations o join public.org_templates t on t.template = o.template
    where o.id = (meta ->> 'verified_org_id')::uuid;
    return;
  end if;

  if coalesce((meta ->> 'school_founder')::boolean, false) then
    -- The instructor who requested the school runs it once it is approved.
    insert into public.profiles (user_id, school_id, email, full_name, phone, position, role, approved, extra)
    values (p_user, sid, p_email, upper(left(trim(p ->> 'full_name'), 120)), left(p ->> 'phone', 40),
            left(p ->> 'title', 80), 'senior_army_instructor', true,
            jsonb_build_object('accountType', 'instructor'));

    insert into public.school_requests (school_id, requested_by, contact_name, contact_email, contact_phone,
                                        contact_title, district_name, cadet_count, message)
    values (sid, p_user, left(trim(p ->> 'full_name'), 120), p_email, left(p ->> 'phone', 40),
            left(p ->> 'title', 80), left(nullif(trim(r ->> 'district_name'), ''), 120),
            case when (r ->> 'cadet_count') ~ '^\d{1,5}$' then (r ->> 'cadet_count')::int end,
            left(nullif(trim(r ->> 'message'), ''), 2000));
    return;
  end if;

  insert into public.profiles (
    user_id, school_id, email, full_name, phone, rank, position, let_level,
    company, platoon, squad, secondary_company, role, approved, extra)
  values (
    p_user, sid, p_email,
    upper(left(coalesce(p ->> 'full_name', ''), 120)),
    left(p ->> 'phone', 40), left(p ->> 'rank', 40), left(p ->> 'position', 80),
    left(p ->> 'let_level', 20), left(p ->> 'company', 40), left(p ->> 'platoon', 40),
    left(p ->> 'squad', 40), left(p ->> 'secondary_company', 40),
    'cadet', false,
    case when p ->> 'account_type' = 'instructor'
         then jsonb_build_object('accountType', 'instructor') else '{}'::jsonb end);
  return;
end $$;
revoke all on function app.signup_profile_from_meta(uuid, text, jsonb) from public;

create or replace function app.signup_verify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.raw_user_meta_data := app.signup_verify_meta(new.raw_user_meta_data);
  return new;
end $$;

create or replace function app.signup_create_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform app.signup_profile_from_meta(new.id, new.email, new.raw_user_meta_data);
  return new;
end $$;

-- Finishes sign-up for a signed-in account that has no profile yet (someone
-- who signed in with Google or Microsoft for the first time).
--   p_meta: the same shape email sign-up sends as user metadata:
--     { school_slug, signup_code, profile: {...} }   (cadet / instructor)
--     { club_signup: { school_slug, code }, profile: {...} }   (club member)
-- Requesting a new school still goes through the Request your school form.
create function public.complete_signup(p_meta jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid  uuid := auth.uid();
  mail text;
  meta jsonb := coalesce(p_meta, '{}'::jsonb) - 'school_request';
begin
  if uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where user_id = uid) then
    raise exception 'this account is already set up' using errcode = 'P0001';
  end if;
  if not (meta ? 'school_slug' or meta ? 'club_signup') then
    raise exception 'choose your school and enter its code' using errcode = 'P0001';
  end if;
  select email into mail from auth.users where id = uid;
  if coalesce(mail, '') = '' then
    raise exception 'your account has no email address' using errcode = 'P0001';
  end if;

  meta := app.signup_verify_meta(meta);
  perform app.signup_profile_from_meta(uid, mail, meta);
  if not exists (select 1 from public.profiles where user_id = uid) then
    raise exception 'could not create your account' using errcode = 'P0001';
  end if;
end $$;
revoke all on function public.complete_signup(jsonb) from public;
grant execute on function public.complete_signup(jsonb) to authenticated;
