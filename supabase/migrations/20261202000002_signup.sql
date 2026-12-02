-- Cadet self sign-up with a school's access code.
--
-- The client calls supabase.auth.signUp() with user metadata:
--   { school_slug, signup_code, profile: { full_name, phone, rank, position,
--     let_level, company, platoon, squad, secondary_company, account_type } }
-- A BEFORE INSERT trigger on auth.users checks the code against the school's
-- signupCode setting (SHA-256 hex, same as PBHS), strips the code so it is
-- never stored, and records the verified school. An AFTER INSERT trigger then
-- creates the unapproved cadet profile. Works with email confirmation on,
-- because no client session is needed.

-- Lets the sign-up page check a code before creating the account.
create function public.check_signup_code(p_slug text, p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.schools s
    join public.school_settings ss on ss.school_id = s.id and ss.key = 'signupCode'
    where s.slug = p_slug and s.status = 'active'
      and ss.value ->> 'hash' = encode(sha256(convert_to(trim(p_code), 'UTF8')), 'hex')
  )
$$;
grant execute on function public.check_signup_code(text, text) to anon, authenticated;

create function app.signup_verify() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  sid  uuid;
begin
  -- Never trust a school_id supplied by the client; only this trigger sets it.
  meta := meta - 'school_id' - 'verified_school_id';

  if meta ? 'school_slug' then
    if not public.check_signup_code(meta ->> 'school_slug', coalesce(meta ->> 'signup_code', '')) then
      raise exception 'invalid school or access code' using errcode = 'P0001';
    end if;
    select id into sid from public.schools where slug = meta ->> 'school_slug';
    meta := jsonb_set(meta, '{verified_school_id}', to_jsonb(sid));
  end if;

  new.raw_user_meta_data := meta - 'signup_code';
  return new;
end $$;

create function app.signup_create_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  p    jsonb := coalesce(meta -> 'profile', '{}'::jsonb);
begin
  if not (meta ? 'verified_school_id') then
    return new;  -- created by an admin or the server; profile is made separately
  end if;

  insert into public.profiles (
    user_id, school_id, email, full_name, phone, rank, position, let_level,
    company, platoon, squad, secondary_company, role, approved, extra)
  values (
    new.id, (meta ->> 'verified_school_id')::uuid, new.email,
    upper(left(coalesce(p ->> 'full_name', ''), 120)),
    left(p ->> 'phone', 40), left(p ->> 'rank', 40), left(p ->> 'position', 80),
    left(p ->> 'let_level', 20), left(p ->> 'company', 40), left(p ->> 'platoon', 40),
    left(p ->> 'squad', 40), left(p ->> 'secondary_company', 40),
    'cadet', false,
    case when p ->> 'account_type' = 'instructor'
         then jsonb_build_object('accountType', 'instructor') else '{}'::jsonb end);
  return new;
end $$;

create trigger signup_verify before insert on auth.users
  for each row execute function app.signup_verify();
create trigger signup_create_profile after insert on auth.users
  for each row execute function app.signup_create_profile();
