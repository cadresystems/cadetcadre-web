-- School admin setup: platform admins name the first school admin for a
-- school, and school admins name (or remove) the others. School admins run
-- the school's clubs; they never see JROTC records (see
-- 20261204183813_jrotc_chain_of_command.sql and docs/ORGANIZATIONS.md).
--
-- A school admin needs a profile at the school, because the app and
-- app.my_school_id() read it. Someone with no profile yet (an activities
-- director invited in Supabase Auth) gets a club-only staff profile; someone
-- whose profile is at another school can't be added.

alter table public.school_admins
  add column title    text check (char_length(title) <= 80),
  add column added_by uuid references auth.users (id) on delete set null;

create function public.school_admin_list(p_school uuid)
returns table (user_id uuid, email text, full_name text, title text, added_at timestamptz, is_me boolean)
language sql stable security definer set search_path = public as $$
  select sa.user_id, u.email,
         coalesce(nullif(p.full_name, ''), u.raw_user_meta_data #>> '{profile,full_name}', ''),
         sa.title, sa.created_at, sa.user_id = auth.uid()
  from public.school_admins sa
  join auth.users u on u.id = sa.user_id
  left join public.profiles p on p.user_id = sa.user_id
  where sa.school_id = p_school
    and (app.is_school_admin(p_school) or app.is_platform_admin())
  order by sa.created_at, u.email
$$;
revoke execute on function public.school_admin_list(uuid) from public, anon;
grant execute on function public.school_admin_list(uuid) to authenticated;

create function public.add_school_admin(p_school uuid, p_email text, p_title text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid  uuid;
  home uuid;
  meta jsonb;
begin
  if not (app.is_school_admin(p_school) or app.is_platform_admin()) then
    raise exception 'only school admins and Cadet Cadre admins can add school admins' using errcode = '42501';
  end if;
  if not exists (select 1 from public.schools where id = p_school) then
    raise exception 'school not found' using errcode = 'P0002';
  end if;

  select id, raw_user_meta_data into uid, meta
  from auth.users where lower(email) = lower(trim(coalesce(p_email, ''))) limit 1;
  if uid is null then
    raise exception 'no Cadet Cadre account uses that email yet; ask Cadet Cadre support to invite them' using errcode = 'P0001';
  end if;

  select school_id into home from public.profiles where user_id = uid;
  if home is not null and home <> p_school then
    raise exception 'that account belongs to another school' using errcode = 'P0001';
  end if;
  if home is null then
    insert into public.profiles (user_id, school_id, email, full_name, role, approved, extra)
    values (uid, p_school, lower(trim(p_email)),
            upper(left(coalesce(meta #>> '{profile,full_name}', meta ->> 'full_name', ''), 120)),
            'cadet', false, jsonb_build_object('jrotc', false, 'accountType', 'school_admin'));
  end if;

  insert into public.school_admins (school_id, user_id, title, added_by)
  values (p_school, uid, nullif(left(trim(coalesce(p_title, '')), 80), ''), auth.uid())
  on conflict (school_id, user_id) do update
    set title = coalesce(excluded.title, public.school_admins.title);
  return uid;
end $$;
revoke execute on function public.add_school_admin(uuid, text, text) from public, anon;
grant execute on function public.add_school_admin(uuid, text, text) to authenticated;

-- Removing a school admin keeps their account and any club memberships.
-- A school always keeps one admin unless a Cadet Cadre admin removes it.
create function public.remove_school_admin(p_school uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (app.is_school_admin(p_school) or app.is_platform_admin()) then
    raise exception 'only school admins and Cadet Cadre admins can remove school admins' using errcode = '42501';
  end if;
  if not app.is_platform_admin()
     and (select count(*) from public.school_admins where school_id = p_school) <= 1 then
    raise exception 'add another school admin first; a school needs at least one' using errcode = 'P0001';
  end if;
  delete from public.school_admins where school_id = p_school and user_id = p_user;
end $$;
revoke execute on function public.remove_school_admin(uuid, uuid) from public, anon;
grant execute on function public.remove_school_admin(uuid, uuid) to authenticated;

-- The platform console lists every school with its admin count.
create function public.school_admin_overview()
returns table (school_id uuid, name text, slug text, status text, admins bigint)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.slug, s.status, count(sa.user_id)
  from public.schools s left join public.school_admins sa on sa.school_id = s.id
  where app.is_platform_admin()
  group by s.id
  order by s.name
$$;
revoke execute on function public.school_admin_overview() from public, anon;
grant execute on function public.school_admin_overview() to authenticated;
