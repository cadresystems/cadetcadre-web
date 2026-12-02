-- Files & server group: Web Push subscriptions and the API rate limiter.
--
-- Files themselves live in the Cloudflare R2 bucket cadetcadre-files under
-- <school_id>/<folder>/..., written and deleted only by the Worker (worker/),
-- so they need no table here.

-- ── Web Push subscriptions (replaces users.fcmTokens) ─────────────────────────
-- One row per browser that turned on notifications. The endpoint and keys are
-- private to the device's owner, so only the owner can read their own rows
-- (no district or platform read: nobody else needs them, and the Worker reads
-- them with the service key when it sends a push).

create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null default app.my_school_id()
             references public.schools (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint   text not null unique check (endpoint ~ '^https://'),
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (school_id);
create index on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;

create policy push_subscriptions_own_read on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid());
create policy push_subscriptions_own_delete on public.push_subscriptions for delete to authenticated
  using (user_id = auth.uid());

-- Saves this browser's subscription for the caller. A browser keeps the same
-- endpoint when a different person signs in on it, so any earlier owner's row
-- for the endpoint is replaced; otherwise they would get the new user's pushes.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare sid uuid := app.my_school_id();
begin
  if auth.uid() is null or sid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'invalid push subscription' using errcode = '22023';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (school_id, user_id, endpoint, p256dh, auth, user_agent)
  values (sid, auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300));
end $$;
revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- ── API rate limiter (replaces Redis) ─────────────────────────────────────────
-- Fixed-window counters for the Worker. The table is in the app schema, which
-- the API does not expose, and only the service role can call the function.

create table app.api_rate_limits (
  key      text primary key,
  count    int not null,
  reset_at timestamptz not null
);
revoke all on app.api_rate_limits from public, anon, authenticated;

-- Counts one hit on `p_key` and returns the count in the current window and the
-- seconds left in it.
create function public.api_rate_limit_hit(p_key text, p_window_seconds int)
returns table (hits int, ttl int)
language plpgsql security definer set search_path = public, app as $$
begin
  -- Clear old windows now and then so the table stays small.
  if random() < 0.01 then
    delete from app.api_rate_limits where reset_at < now();
  end if;

  return query
  insert into app.api_rate_limits as r (key, count, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update
    set count    = case when r.reset_at <= now() then 1 else r.count + 1 end,
        reset_at = case when r.reset_at <= now() then excluded.reset_at else r.reset_at end
  returning r.count, greatest(0, ceil(extract(epoch from (r.reset_at - now())))::int);
end $$;
revoke execute on function public.api_rate_limit_hit(text, int) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.api_rate_limit_hit(text, int) to service_role;
  end if;
end $$;
