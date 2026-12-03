-- Meeting logs: company command (45+) may create logs for their own company,
-- as AdminMeetingLogs.jsx already offers (Arthuro, 2026-12-03). PBHS's
-- firestore.rules allowed staff (70+) only.
--
-- Company-created logs carry log_company and the company access groups
-- (whole_company, plt_ldr_sgt, company_staff, company_top_3), so readers in
-- that company need to see them. The page still applies the exact
-- per-group filter (isLogAccessible); RLS keeps other companies out.

drop policy meeting_logs_read   on public.meeting_logs;
drop policy meeting_logs_create on public.meeting_logs;
drop policy meeting_logs_update on public.meeting_logs;

create policy meeting_logs_read on public.meeting_logs for select to authenticated using (
  app.in_school(school_id, 70)
  or (app.in_school(school_id) and created_by = auth.uid())
  or (app.in_school(school_id, 5) and company_access)
  or (app.in_school(school_id, 5) and log_company is not null and log_company = app.my_company()
      and access_groups && array['whole_company', 'plt_ldr_sgt', 'company_staff', 'company_top_3'])
  or app.district_can_read(school_id) or app.is_platform_admin()
);

-- Staff log for the battalion; company command only for their own company.
create policy meeting_logs_create on public.meeting_logs for insert to authenticated with check (
  created_by = auth.uid() and (
    app.in_school(school_id, 70)
    or (app.in_school(school_id, 45) and log_company is not null and log_company = app.my_company())
  )
);

create policy meeting_logs_update on public.meeting_logs for update to authenticated
  using (
    app.in_school(school_id, 85)
    or (app.in_school(school_id) and app.my_role() in ('s1_adjutant', 'battalion_xo'))
    or (app.in_school(school_id, 45) and created_by = auth.uid())
  )
  with check (app.in_school(school_id));

-- Creators below staff can't move a log to another company or clear its company.
create function app.meeting_logs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or app.is_platform_admin() or app.in_school(old.school_id, 70) then
    return new;
  end if;
  if new.log_company is distinct from old.log_company then
    raise exception 'cannot change the company of a meeting log';
  end if;
  return new;
end $$;

create trigger meeting_logs_guard before update on public.meeting_logs
  for each row execute function app.meeting_logs_guard();
