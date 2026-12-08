-- Self-service account deletion requests.
--
-- A signed-in person asks for their account to be deleted from My Profile.
-- Nothing is deleted automatically: CadetCadre admins (or the school's
-- admins who may remove members) process the request, delete the account
-- from the Users page, and the request is marked completed. Deleting the
-- profile marks its open request completed by itself (trigger below).
--
-- The row outlives the account as a minimal record that the request was
-- made and honored: user_id becomes null, the email stays.

create table public.deletion_requests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references public.profiles (user_id) on delete set null,
  school_id     uuid references public.schools (id) on delete set null,
  email         text check (length(email) <= 254),
  reason        text check (length(reason) <= 1000),
  requested_at  timestamptz not null default now(),
  completed_at  timestamptz,
  completed_by  uuid references auth.users (id) on delete set null
);
-- One open request per account.
create unique index deletion_requests_one_open on public.deletion_requests (user_id)
  where completed_at is null;
create index on public.deletion_requests (requested_at desc);

alter table public.deletion_requests enable row level security;
grant select on public.deletion_requests to authenticated;
-- Two-step rule on every public table (20261206030000_require_two_step.sql).
create policy require_two_step_select on public.deletion_requests as restrictive for select to authenticated using (app.two_step_ok());
create policy require_two_step_insert on public.deletion_requests as restrictive for insert to authenticated with check (app.two_step_ok());
create policy require_two_step_update on public.deletion_requests as restrictive for update to authenticated using (app.two_step_ok()) with check (app.two_step_ok());
create policy require_two_step_delete on public.deletion_requests as restrictive for delete to authenticated using (app.two_step_ok());
-- No direct writes: the functions below do them.
create policy deletion_requests_read on public.deletion_requests for select to authenticated using (
  user_id = auth.uid() or app.is_platform_admin() or app.can(school_id, 'remove_members'));

-- Ask for my account to be deleted. Returns the open request (an existing
-- one if there is one already).
create function public.request_account_deletion(p_reason text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  p  public.profiles;
  rid uuid;
begin
  select * into p from public.profiles where user_id = auth.uid();
  if not found then
    raise exception 'sign in to request account deletion' using errcode = '42501';
  end if;
  select id into rid from public.deletion_requests where user_id = p.user_id and completed_at is null;
  if found then return rid; end if;
  insert into public.deletion_requests (user_id, school_id, email, reason)
  values (p.user_id, p.school_id, p.email, nullif(left(trim(p_reason), 1000), ''))
  returning id into rid;
  return rid;
end $$;
revoke all on function public.request_account_deletion(text) from public, anon;
grant execute on function public.request_account_deletion(text) to authenticated;

-- Changed my mind: withdraw my open request.
create function public.cancel_account_deletion() returns void
language sql security definer set search_path = public as $$
  delete from public.deletion_requests where user_id = auth.uid() and completed_at is null
$$;
revoke all on function public.cancel_account_deletion() from public, anon;
grant execute on function public.cancel_account_deletion() to authenticated;

-- An admin marks a request done (after deleting the account, or when the
-- person's data was removed another way).
create function public.complete_deletion_request(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  select school_id into sid from public.deletion_requests where id = p_id and completed_at is null;
  if not found then
    raise exception 'no open deletion request with that id' using errcode = 'P0001';
  end if;
  if not (app.is_platform_admin() or app.can(sid, 'remove_members')) then
    raise exception 'you don''t have permission to process deletion requests' using errcode = '42501';
  end if;
  update public.deletion_requests set completed_at = now(), completed_by = auth.uid() where id = p_id;
end $$;
revoke all on function public.complete_deletion_request(uuid) from public, anon;
grant execute on function public.complete_deletion_request(uuid) to authenticated;

-- Deleting the account completes its open request. BEFORE DELETE runs ahead
-- of the foreign key's "set null", so the row can still be found by user_id.
create function app.complete_deletion_on_profile_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.deletion_requests
     set completed_at = now(), completed_by = auth.uid()
   where user_id = old.user_id and completed_at is null;
  return old;
end $$;
revoke execute on function app.complete_deletion_on_profile_delete() from public;
create trigger profiles_deletion_request_done before delete on public.profiles
  for each row execute function app.complete_deletion_on_profile_delete();
