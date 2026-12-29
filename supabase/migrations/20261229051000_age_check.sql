-- Self sign-up is for people 13 and older (COPPA).
--
-- The sign-up page asks for a birth date first, works out the age in the
-- browser and never sends or stores the date. It sends only
-- "age_13_plus": true, and without that the database refuses the sign-up, so
-- an old or altered page can't skip the question by leaving it out.
-- Accounts a school or CadetCadre creates for someone don't go through this.
--
-- Run this after the matching site version is live: the older sign-up page
-- doesn't send the answer and would be refused.

create function app.check_signup_age(p_meta jsonb) returns void
language plpgsql immutable as $$
begin
  if (p_meta ? 'school_slug' or p_meta ? 'club_signup')
     and (p_meta -> 'age_13_plus') is distinct from 'true'::jsonb then
    raise exception 'confirm your age to sign up' using errcode = 'P0001';
  end if;
end $$;
revoke all on function app.check_signup_age(jsonb) from public;

create or replace function app.signup_verify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform app.check_signup_age(new.raw_user_meta_data);
  new.raw_user_meta_data := app.signup_verify_meta(new.raw_user_meta_data);
  return new;
end $$;

-- Same as 20261205173534_oauth_signin.sql, plus the age check.
create or replace function public.complete_signup(p_meta jsonb) returns void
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
  perform app.check_signup_age(meta);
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

-- Someone who signed in with Google or Microsoft and then said they are under
-- 13: delete the login that sign-in just made. Only ever the caller's own, and
-- only while it isn't set up as anything.
create function public.decline_underage_signup() returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then return; end if;
  if exists (select 1 from public.profiles where user_id = uid)
     or exists (select 1 from public.platform_admins where user_id = uid)
     or exists (select 1 from public.school_admins where user_id = uid)
     or exists (select 1 from public.district_members where user_id = uid)
     or exists (select 1 from public.network_members where user_id = uid) then
    raise exception 'this account is already set up' using errcode = 'P0001';
  end if;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.decline_underage_signup() from public, anon;
grant execute on function public.decline_underage_signup() to authenticated;
