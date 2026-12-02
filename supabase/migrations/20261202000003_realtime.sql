-- Live updates for the signed-in user's own profile (approval, role changes,
-- suspension). Realtime still applies row-level security per subscriber.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;
