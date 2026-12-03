-- First and last name as separate fields on accounts (profiles) and the
-- roster. full_name stays as the roster display ("LASTNAME, FIRSTNAME") so
-- every existing screen, sort and check keeps working; a trigger keeps the
-- three in step whichever side a page writes:
--   * first_name or last_name changed -> full_name is rebuilt from them
--   * only full_name changed (older pages) -> it is split into first/last

alter table public.profiles add column first_name text not null default '',
                            add column last_name  text not null default '';
alter table public.roster   add column first_name text not null default '',
                            add column last_name  text not null default '';

-- "DOE, JANE" -> (JANE, DOE); "JANE DOE" (no comma) -> (JANE, DOE).
create function app.split_full_name(n text, out first_name text, out last_name text)
language sql immutable as $$
  select case when position(',' in t) > 0 then trim(substr(t, position(',' in t) + 1))
              when position(' ' in t) > 0 then trim(regexp_replace(t, '\s+\S+$', ''))
              else '' end,
         case when position(',' in t) > 0 then trim(left(t, position(',' in t) - 1))
              else trim(regexp_replace(t, '^.*\s', '')) end
  from (select regexp_replace(trim(coalesce(n, '')), '\s+', ' ', 'g') as t) s
$$;

create function app.join_full_name(first_name text, last_name text) returns text
language sql immutable as $$
  select upper(left(case
    when trim(coalesce(last_name, '')) = '' then trim(coalesce(first_name, ''))
    when trim(coalesce(first_name, '')) = '' then trim(last_name)
    else trim(last_name) || ', ' || trim(first_name) end, 120))
$$;

create function app.names_sync() returns trigger language plpgsql as $$
declare s record;
begin
  new.first_name := upper(left(trim(coalesce(new.first_name, '')), 60));
  new.last_name  := upper(left(trim(coalesce(new.last_name, '')), 60));
  if (tg_op = 'INSERT' and (new.first_name <> '' or new.last_name <> ''))
     or (tg_op = 'UPDATE' and (new.first_name is distinct from old.first_name
                               or new.last_name is distinct from old.last_name)) then
    new.full_name := app.join_full_name(new.first_name, new.last_name);
  elsif tg_op = 'INSERT' or new.full_name is distinct from old.full_name then
    s := app.split_full_name(new.full_name);
    new.first_name := upper(left(s.first_name, 60));
    new.last_name  := upper(left(s.last_name, 60));
  end if;
  return new;
end $$;

-- Named to run before the *_guard triggers (same timing fires alphabetically),
-- so the guards see the final full_name.
create trigger names_sync before insert or update on public.profiles
  for each row execute function app.names_sync();
create trigger names_sync before insert or update on public.roster
  for each row execute function app.names_sync();

update public.profiles p set first_name = upper(s.first_name), last_name = upper(s.last_name)
  from (select user_id, (app.split_full_name(full_name)).* from public.profiles) s where s.user_id = p.user_id;
update public.roster r set first_name = upper(s.first_name), last_name = upper(s.last_name)
  from (select id, (app.split_full_name(full_name)).* from public.roster) s where s.id = r.id;

grant update (first_name, last_name) on public.profiles to authenticated;
grant update (first_name, last_name) on public.roster to authenticated;

-- Sign-up needs no change: the forms send full_name as "LAST, FIRST" built
-- from separate first and last name boxes, and names_sync splits it on insert.
