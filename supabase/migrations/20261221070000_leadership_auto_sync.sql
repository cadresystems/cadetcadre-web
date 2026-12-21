-- Leadership fills itself from the roster (decision 2026-12-21).
--
-- Before: the public Leadership page read a hand-kept copy (public.leadership)
-- that only changed when someone saved a roster entry or pressed "Sync from
-- Roster", and instructors were typed in by hand. Now the database keeps both
-- tables up to date on its own:
--
--   * public.leadership is rebuilt for a school whenever its roster changes
--     (position, name, rank, company, photo release...) or a linked cadet's
--     profile photo changes. One row per leadership slot, from roster.position
--     or roster.secondary_position.
--   * public.instructors is rebuilt from the school's instructor accounts
--     (senior_army_instructor = SAI, army_instructor = AI), approved and not
--     suspended, with their profile photo. Instructors without an account are
--     typed into the site editor's Leadership block instead (site JSON).
--   * Nobody writes either table from the app any more.
--
-- Photo release (the yearly photo release form): the S1, or anyone who can
-- edit member records, marks each roster entry
--     cleared      photo, name and position on the public site
--     no_names     photo and position, no name
--     not_cleared  name and position, no photo (initials)
-- and an entry nobody has marked yet counts as not_cleared.
--
-- public.leadership keeps the full name and photo for the portal (members of
-- the school only). The public site reads public.public_leadership(school),
-- which applies the photo release. Visitors can no longer read the table.

-- ── Photo release on the roster ─────────────────────────────────────────────
alter table public.roster
  add column photo_release    text check (photo_release in ('cleared', 'no_names', 'not_cleared')),
  add column photo_release_at timestamptz,
  add column photo_release_by uuid;

grant update (photo_release) on public.roster to authenticated;

-- Stamps who marked it and when (so a new school year shows who is out of date).
create function app.roster_photo_release_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.photo_release is not null then
      new.photo_release_at := now();
      new.photo_release_by := auth.uid();
    else
      new.photo_release_at := null;
      new.photo_release_by := null;
    end if;
  elsif new.photo_release is distinct from old.photo_release then
    -- A cadet can't mark their own release (the form is signed by a parent).
    if old.linked_user_id = auth.uid() and auth.uid() is not null
       and not app.is_platform_admin() and not app.is_self_edit_exempt() then
      raise exception 'cannot change the photo release on your own roster entry' using errcode = '42501';
    end if;
    new.photo_release_at := case when new.photo_release is null then null else now() end;
    new.photo_release_by := case when new.photo_release is null then null else auth.uid() end;
  else
    new.photo_release_at := old.photo_release_at;
    new.photo_release_by := old.photo_release_by;
  end if;
  return new;
end $$;

create trigger roster_photo_release before insert or update on public.roster
  for each row execute function app.roster_photo_release_stamp();

-- ── Leadership slots ────────────────────────────────────────────────────────
-- Same keys as the old LEADERSHIP_SYNC_CONFIG in AdminRoster.jsx, so the
-- portal's chain-of-command lookups (CadetPortal) keep working. slot names the
-- position for the site editor's "positions to show" list.
alter table public.leadership
  add column slot          text,
  add column photo_release text;

create table app.leadership_slots (
  position  text primary key,   -- roster.position value
  slot      text not null,      -- position id used by the site
  key_base  text not null,      -- leadership.key, or its prefix
  role      text not null,      -- title shown on the site
  scope     text not null check (scope in ('battalion', 'company', 'platoon', 'squad')),
  sort      int  not null
);

insert into app.leadership_slots (position, slot, key_base, role, scope, sort) values
  ('Battalion Commander',        'battalion_commander', 'battalion_commander', 'Battalion Commander',    'battalion', 1),
  ('Battalion XO',               'battalion_xo',        'battalion_xo',        'Executive Officer',      'battalion', 2),
  ('Battalion Deputy Commander', 'battalion_dco',       'battalion_dco',       'Deputy Commander',       'battalion', 3),
  ('Battalion CSM',              'battalion_csm',       'battalion_csm',       'Command Sergeant Major', 'battalion', 4),
  ('Sergeant Major',             'sergeant_major',      'sergeant_major',      'Sergeant Major',         'battalion', 5),
  ('Battalion Staff (S-1)',      'staff_s1',            'staff_s1',            'S-1',                    'battalion', 11),
  ('Battalion Staff (S-2)',      'staff_s2',            'staff_s2',            'S-2',                    'battalion', 12),
  ('Battalion Staff (S-3)',      'staff_s3',            'staff_s3',            'S-3',                    'battalion', 13),
  ('Battalion Staff (S-4)',      'staff_s4',            'staff_s4',            'S-4',                    'battalion', 14),
  ('Battalion Staff (S-5)',      'staff_s5',            'staff_s5',            'S-5',                    'battalion', 15),
  ('Battalion Staff (S-6)',      'staff_s6',            'staff_s6',            'S-6',                    'battalion', 16),
  ('Battalion Staff (S-7)',      'staff_s7',            'staff_s7',            'S-7',                    'battalion', 17),
  ('Company Commander',          'company_commander',   'commander_',          'Commander',              'company',   21),
  ('Company XO',                 'company_xo',          'xo_',                 'Executive Officer',      'company',   22),
  ('First Sergeant',             'first_sergeant',      '1sg_',                'First Sergeant',         'company',   23),
  ('Master Sergeant',            'master_sergeant',     'msgt_',               'Master Sergeant',        'company',   24),
  ('Platoon Leader',             'platoon_leader',      'pl_',                 'Platoon Leader',         'platoon',   31),
  ('Squad Leader',               'squad_leader',        'sl_',                 'Squad Leader',           'squad',     32);

-- Matches _slug() in the app: lower case, anything but a-z0-9 becomes "_".
create function app.key_slug(s text) returns text
language sql immutable as $$
  select regexp_replace(lower(coalesce(s, '')), '[^a-z0-9]', '_', 'g')
$$;

-- ── Rebuild one school's leadership ─────────────────────────────────────────
create function app.refresh_leadership(sid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if sid is null then return; end if;
  delete from public.leadership where school_id = sid;
  insert into public.leadership
    (school_id, key, slot, name, rank, role, company, platoon, squad, portrait,
     photo_release, roster_sync, synced_at, updated_at)
  select distinct on (x.key)
         sid, x.key, x.slot, x.full_name, nullif(x.rank, ''), x.role, x.company_label,
         x.platoon, x.squad, x.portrait, coalesce(x.photo_release, 'not_cleared'),
         true, now(), now()
    from (
      select case m.scope
               when 'battalion' then m.key_base
               when 'company'   then m.key_base || app.key_slug(r.company)
               when 'platoon'   then m.key_base || app.key_slug(r.company) || '_' || app.key_slug(r.platoon)
               else                  m.key_base || app.key_slug(r.company) || '_' || app.key_slug(r.platoon) || '_' || app.key_slug(r.squad)
             end as key,
             m.slot, m.role, r.full_name, r.rank,
             case when m.scope = 'battalion' then '' else coalesce(r.company, '') || ' Company' end as company_label,
             case when m.scope in ('platoon', 'squad') then coalesce(r.platoon, '') else '' end as platoon,
             case when m.scope = 'squad' then coalesce(r.squad, '') else '' end as squad,
             nullif(p.portrait, '') as portrait,
             r.photo_release,
             pos.primary_pos, r.updated_at
        from public.roster r
        cross join lateral (values (r.position, true), (r.secondary_position, false)) as pos(position, primary_pos)
        join app.leadership_slots m on m.position = pos.position
        left join public.profiles p on p.user_id = r.linked_user_id
       where r.school_id = sid
         and (m.scope = 'battalion' or coalesce(r.company, '') <> '')
    ) x
   order by x.key, x.primary_pos desc, x.updated_at desc;
end $$;

-- ── Rebuild one school's instructors ────────────────────────────────────────
create function app.refresh_instructors(sid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if sid is null then return; end if;
  delete from public.instructors where school_id = sid;
  insert into public.instructors (school_id, key, type, name, portrait)
  select sid, 'acct_' || p.user_id::text,
         case p.role when 'senior_army_instructor' then 'SAI' else 'AI' end,
         p.full_name, nullif(p.portrait, '')
    from public.profiles p
   where p.school_id = sid
     and p.role in ('senior_army_instructor', 'army_instructor')
     and p.approved and not p.suspended
     and coalesce(p.full_name, '') <> ''
   order by case p.role when 'senior_army_instructor' then 0 else 1 end, p.full_name;
end $$;

-- ── Triggers ────────────────────────────────────────────────────────────────
-- Roster: once per statement, for each school it touched (bulk imports stay cheap).
create function app.roster_leadership_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if tg_op in ('INSERT', 'UPDATE') then
    for sid in select distinct school_id from new_rows loop perform app.refresh_leadership(sid); end loop;
  end if;
  if tg_op = 'UPDATE' then
    -- An entry moved to another school: rebuild the one it left too.
    for sid in select distinct o.school_id from old_rows o
               where o.school_id not in (select school_id from new_rows) loop
      perform app.refresh_leadership(sid);
    end loop;
  end if;
  return null;
end $$;

-- DELETE has no new_rows, so it gets its own function.
create function app.roster_leadership_sync_del() returns trigger
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  for sid in select distinct school_id from old_rows loop perform app.refresh_leadership(sid); end loop;
  return null;
end $$;

create trigger roster_leadership_ins after insert on public.roster
  referencing new table as new_rows for each statement execute function app.roster_leadership_sync();
create trigger roster_leadership_upd after update on public.roster
  referencing old table as old_rows new table as new_rows for each statement execute function app.roster_leadership_sync();
create trigger roster_leadership_del after delete on public.roster
  referencing old table as old_rows for each statement execute function app.roster_leadership_sync_del();

-- Profiles: a new photo shows on the site; instructor accounts come and go.
create function app.profiles_leadership_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    perform app.refresh_instructors(old.school_id);
    perform app.refresh_leadership(old.school_id);
    return null;
  end if;
  if tg_op = 'INSERT'
     or new.role is distinct from old.role or new.approved is distinct from old.approved
     or new.suspended is distinct from old.suspended or new.full_name is distinct from old.full_name
     or new.portrait is distinct from old.portrait or new.school_id is distinct from old.school_id then
    if tg_op = 'INSERT' or new.role in ('senior_army_instructor', 'army_instructor')
       or old.role in ('senior_army_instructor', 'army_instructor') then
      perform app.refresh_instructors(new.school_id);
      if tg_op = 'UPDATE' and old.school_id is distinct from new.school_id then
        perform app.refresh_instructors(old.school_id);
      end if;
    end if;
    if tg_op = 'UPDATE' and new.portrait is distinct from old.portrait
       and exists (select 1 from public.roster r where r.linked_user_id = new.user_id) then
      perform app.refresh_leadership(new.school_id);
    end if;
  end if;
  return null;
end $$;

create trigger profiles_leadership_sync after insert or update or delete on public.profiles
  for each row execute function app.profiles_leadership_sync();

-- ── Who can read and write ──────────────────────────────────────────────────
-- Only the database writes these tables now.
drop policy leadership_write on public.leadership;
drop policy instructors_write on public.instructors;
revoke insert, update, delete on public.leadership, public.instructors from authenticated;

-- Visitors read leadership only through public_leadership() below.
drop policy leadership_public_read on public.leadership;
revoke select on public.leadership from anon;

-- The public site's leadership: the photo release decides what shows.
create function public.public_leadership(p_school uuid)
returns table (key text, slot text, role text, rank text, company text, platoon text, squad text,
               name text, portrait text, name_withheld boolean)
language sql stable security definer set search_path = public as $$
  select l.key, l.slot, l.role, l.rank, l.company, l.platoon, l.squad,
         case when l.photo_release = 'no_names' then null else l.name end,
         case when l.photo_release in ('cleared', 'no_names') then l.portrait end,
         l.photo_release = 'no_names'
    from public.leadership l
    join public.schools s on s.id = l.school_id and s.status = 'active'
   where l.school_id = p_school
   order by l.key
$$;
revoke execute on function public.public_leadership(uuid) from public;
grant execute on function public.public_leadership(uuid) to anon, authenticated;

-- The PBHS importer (importer schema) no longer copies the old hand-kept lists.
-- (Only where the importer is installed.)
do $$
begin
  if to_regclass('importer.collections') is not null then
    insert into importer.collections (collection, table_name, mode, pass, note) values
      ('leadership',  null, 'skip', 9, 'fills itself from the roster (20261221070000_leadership_auto_sync.sql)'),
      ('instructors', null, 'skip', 9, 'fills itself from instructor accounts (20261221070000_leadership_auto_sync.sql)')
    on conflict (collection) do update set table_name = null, mode = 'skip', note = excluded.note;
  end if;
end $$;

-- ── Fill everything now ─────────────────────────────────────────────────────
-- Old hand-typed instructor rows are replaced by instructor accounts.
do $$
declare sid uuid;
begin
  for sid in select id from public.schools loop
    perform app.refresh_leadership(sid);
    perform app.refresh_instructors(sid);
  end loop;
end $$;
