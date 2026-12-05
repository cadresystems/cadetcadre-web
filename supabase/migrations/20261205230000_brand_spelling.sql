-- Brand spelling: user-facing errors say "CadetCadre" (one word), not
-- "Cadet Cadre". Same functions as before, only the message text changes.

create or replace function public.review_school_request(p_school uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not app.is_platform_admin() then
    raise exception 'only CadetCadre admins can review school requests' using errcode = '42501';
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

create or replace function public.create_network(p_kind text, p_name text, p_branch text default null, p_parent uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  if not app.is_platform_admin() then
    raise exception 'only CadetCadre admins can create networks' using errcode = '42501';
  end if;
  insert into public.networks (kind, name, branch, parent_id)
  values (p_kind, trim(p_name), case when p_kind = 'jrotc_command' then coalesce(p_branch, 'army') end, p_parent)
  returning id into nid;
  return nid;
end $$;

create or replace function public.network_add_member(p_network uuid, p_email text, p_role text default 'network_viewer',
                                          p_title text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not app.network_admin(p_network) then
    raise exception 'only network admins can add people' using errcode = '42501';
  end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if uid is null then
    raise exception 'no CadetCadre account uses that email yet; ask CadetCadre support to invite them' using errcode = 'P0001';
  end if;
  insert into public.network_members (network_id, user_id, role, title, added_by)
  values (p_network, uid, p_role, nullif(trim(coalesce(p_title, '')), ''), auth.uid())
  on conflict (network_id, user_id) do update set role = excluded.role, title = excluded.title;
end $$;

create or replace function public.add_school_admin(p_school uuid, p_email text, p_title text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid  uuid;
  home uuid;
  meta jsonb;
begin
  if not (app.is_school_admin(p_school) or app.is_platform_admin()) then
    raise exception 'only school admins and CadetCadre admins can add school admins' using errcode = '42501';
  end if;
  if not exists (select 1 from public.schools where id = p_school) then
    raise exception 'school not found' using errcode = 'P0002';
  end if;

  select id, raw_user_meta_data into uid, meta
  from auth.users where lower(email) = lower(trim(coalesce(p_email, ''))) limit 1;
  if uid is null then
    raise exception 'no CadetCadre account uses that email yet; ask CadetCadre support to invite them' using errcode = 'P0001';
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

create or replace function public.remove_school_admin(p_school uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (app.is_school_admin(p_school) or app.is_platform_admin()) then
    raise exception 'only school admins and CadetCadre admins can remove school admins' using errcode = '42501';
  end if;
  if not app.is_platform_admin()
     and (select count(*) from public.school_admins where school_id = p_school) <= 1 then
    raise exception 'add another school admin first; a school needs at least one' using errcode = 'P0001';
  end if;
  delete from public.school_admins where school_id = p_school and user_id = p_user;
end $$;

