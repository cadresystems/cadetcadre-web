-- CadetCadre admins run a school's setup wizard for it (2026-12-21, Arthuro).
-- The wizard's functions take an optional school, used only by platform
-- admins (everyone else keeps working on their own school). When an admin
-- finishes, the school is set up, and its instructors land on the setup page
-- once to look it over ("Set up by CadetCadre"); they can edit any step.
--   setup_reviewed_at: when the school's own people finished or looked over
--   the setup. Null after an admin finished it for them.

alter table public.schools add column setup_reviewed_at timestamptz;
update public.schools set setup_reviewed_at = setup_completed_at where setup_completed_at is not null;

-- The school the wizard works on: a platform admin's pick, else the caller's own.
create function app.setup_school(p_school uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case when p_school is not null and app.is_platform_admin() then p_school else app.my_school_id() end
$$;

drop function public.school_setup_status();
create function public.school_setup_status(p_school uuid default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with x as (select app.setup_school(p_school) as sid,
                    (p_school is not null and app.is_platform_admin()) as as_admin)
  select jsonb_build_object(
    'school_id', s.id,
    'complete', s.setup_completed_at is not null,
    'completed_at', s.setup_completed_at,
    'reviewed', s.setup_reviewed_at is not null,
    'by_cadetcadre', s.setup_completed_at is not null and s.setup_reviewed_at is null,
    'can_setup', app.can_setup_school(s.id),
    'as_admin', x.as_admin,
    'jrotc_lead', app.in_school(s.id, 95) or (x.as_admin and app.jrotc_org_id(s.id) is not null),
    'school_admin', app.is_school_admin(s.id) or x.as_admin,
    'jrotc_org', app.jrotc_org_id(s.id))
  from x join public.schools s on s.id = x.sid
$$;
revoke execute on function public.school_setup_status(uuid) from public, anon;
grant execute on function public.school_setup_status(uuid) to authenticated;

drop function public.save_school_profile(text, text, jsonb, jsonb);
create function public.save_school_profile(
  p_name text, p_short_name text, p_about jsonb, p_branding jsonb, p_school uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  sid uuid := app.setup_school(p_school);
  a   jsonb := coalesce(p_about, '{}'::jsonb);
  b   jsonb := coalesce(p_branding, '{}'::jsonb);
begin
  if not app.can_setup_school(sid) then
    raise exception 'only the school''s instructors or school admins can do this' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 120 then
    raise exception 'the school name must be 2 to 120 characters';
  end if;
  if length(coalesce(p_short_name, '')) > 40 then
    raise exception 'the short name can be up to 40 characters';
  end if;
  if b ? 'accent' and not (b ->> 'accent') ~ '^#[0-9a-fA-F]{6}$' then
    raise exception 'the accent color must look like #1B6CA8';
  end if;
  if b ? 'logo' and length(b ->> 'logo') > 500 then
    raise exception 'logo link too long';
  end if;
  if length(a::text) > 5000 then
    raise exception 'school details are too long';
  end if;
  if a ? 'contact_email' and (a ->> 'contact_email') <> ''
     and not (a ->> 'contact_email') ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'that contact email doesn''t look right';
  end if;
  update public.schools
     set name = trim(p_name), short_name = nullif(trim(coalesce(p_short_name, '')), ''),
         about = a, branding = branding || b
   where id = sid;
end $$;
revoke execute on function public.save_school_profile(text, text, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.save_school_profile(text, text, jsonb, jsonb, uuid) to authenticated;

-- Last step. An admin finishing for a school leaves it to be looked over;
-- the school's own people finishing (or pressing "Looks good") marks it
-- reviewed.
drop function public.complete_school_setup();
create function public.complete_school_setup(p_school uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  sid      uuid := app.setup_school(p_school);
  as_admin boolean := p_school is not null and app.is_platform_admin();
begin
  if not app.can_setup_school(sid) then
    raise exception 'only the school''s instructors or school admins can do this' using errcode = '42501';
  end if;
  update public.schools
     set setup_completed_at = coalesce(setup_completed_at, now()),
         setup_reviewed_at = case when as_admin then setup_reviewed_at else coalesce(setup_reviewed_at, now()) end
   where id = sid;
end $$;
revoke execute on function public.complete_school_setup(uuid) from public, anon;
grant execute on function public.complete_school_setup(uuid) to authenticated;

-- Platform admins write the school's setup settings (companies, cadet
-- access code) while they run the wizard for it.
create policy settings_platform_write on public.school_settings for all to authenticated
  using (app.is_platform_admin()) with check (app.is_platform_admin());
