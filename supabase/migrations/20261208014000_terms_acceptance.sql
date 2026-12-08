-- Record when each account agreed to the Terms of Service + Privacy Policy.
--
-- The portal already kept { tosAccepted, tosAcceptedAt, tosVersion } in
-- profiles.extra (src/lib/terms.js), but extra is free-form JSON that the
-- browser writes, with the browser's own clock. For a record we can show a
-- school or a regulator, the database now keeps its own copy:
--
--   profiles.tos_accepted_at / tos_version  the latest agreement, stamped with
--                                           the database clock
--   public.terms_acceptances                every agreement, one row each
--
-- The browser never writes these columns (they are not in the profiles UPDATE
-- grant, and the trigger below overwrites them on insert). They are set by
-- the trigger when a signed-in person records an agreement on their OWN
-- profile: tosAccepted = true with a new tosVersion or tosAcceptedAt. A
-- manager editing someone else's profile never counts as that person agreeing.

alter table public.profiles
  add column tos_accepted_at timestamptz,
  add column tos_version     text check (length(tos_version) <= 20);

create table public.terms_acceptances (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  version     text not null check (length(version) <= 20),
  accepted_at timestamptz not null default now()
);
create index on public.terms_acceptances (user_id, accepted_at desc);

alter table public.terms_acceptances enable row level security;
grant select on public.terms_acceptances to authenticated;
-- Two-step rule on every public table (20261206030000_require_two_step.sql).
create policy require_two_step_select on public.terms_acceptances as restrictive for select to authenticated using (app.two_step_ok());
create policy require_two_step_insert on public.terms_acceptances as restrictive for insert to authenticated with check (app.two_step_ok());
create policy require_two_step_update on public.terms_acceptances as restrictive for update to authenticated using (app.two_step_ok()) with check (app.two_step_ok());
create policy require_two_step_delete on public.terms_acceptances as restrictive for delete to authenticated using (app.two_step_ok());
create policy terms_acceptances_read on public.terms_acceptances for select to authenticated
  using (user_id = auth.uid() or app.is_platform_admin());

create function app.stamp_terms_acceptance() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v        text := left(new.extra ->> 'tosVersion', 20);
  accepted boolean := coalesce(new.extra ->> 'tosAccepted', '') = 'true' and v is not null;
  agreed   boolean;
begin
  if auth.uid() is null then
    return new;  -- server-side (service role, migrations): written as given
  end if;

  if tg_op = 'INSERT' then
    agreed := accepted and new.user_id = auth.uid();
    new.tos_accepted_at := null;
    new.tos_version := null;
  else
    agreed := accepted and new.user_id = auth.uid() and (
         coalesce(old.extra ->> 'tosAccepted', '') <> 'true'
      or v is distinct from old.extra ->> 'tosVersion'
      or new.extra ->> 'tosAcceptedAt' is distinct from old.extra ->> 'tosAcceptedAt');
    new.tos_accepted_at := old.tos_accepted_at;
    new.tos_version := old.tos_version;
  end if;

  if agreed then
    new.tos_accepted_at := now();
    new.tos_version := v;
    insert into public.terms_acceptances (user_id, version) values (new.user_id, v);
  end if;
  return new;
end $$;
revoke execute on function app.stamp_terms_acceptance() from public;

-- Named to run after profiles_guard (triggers fire in name order), so the
-- guard's "what changed" check never sees these columns.
create trigger profiles_terms_stamp before insert or update on public.profiles
  for each row execute function app.stamp_terms_acceptance();

-- Accounts that agreed before this migration: copy what extra recorded.
update public.profiles
   set tos_accepted_at = (extra ->> 'tosAcceptedAt')::timestamptz,
       tos_version     = left(extra ->> 'tosVersion', 20)
 where extra ->> 'tosAccepted' = 'true'
   and extra ->> 'tosAcceptedAt' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$';
