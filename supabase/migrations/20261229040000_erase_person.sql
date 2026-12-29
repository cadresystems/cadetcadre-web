-- Approving an account deletion request really erases the person.
--
-- public.erase_person() runs in one transaction, called only by the Worker
-- (worker/lib/erase.js), which checks who is asking and then deletes the
-- person's files from R2. Two scopes:
--
--   account (p_records = false)  the login (password, two-step, sessions),
--     profile, contact details, photo, uniform sizes, private files, messages
--     they sent, poll and form answers. The school's own records (roster,
--     attendance, awards, service hours) stay with the school, unlinked.
--   everything (p_records = true)  also their roster entry and every record
--     about them, and their name is replaced with "Deleted member" wherever
--     else it appears in the school's data.
--
-- Student records belong to the school (FERPA), so "everything" is for when
-- the school has agreed. See docs/ACCOUNT_DELETION.md.

-- How each request ended: 'account', 'everything', or null (marked done by hand).
alter table public.deletion_requests add column scope text check (scope in ('account', 'everything'));

-- A finished request keeps only that it happened, not who asked.
create or replace function app.complete_deletion_on_profile_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.deletion_requests
     set completed_at = coalesce(completed_at, now()),
         completed_by = coalesce(completed_by, auth.uid()),
         email = null, reason = null
   where user_id = old.user_id;
  return old;
end $$;
-- Requests already finished whose account is gone.
update public.deletion_requests set email = null, reason = null
 where completed_at is not null and user_id is null;

-- Announcements keep their author, except while a person is being erased.
create or replace function app.org_announcements_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tmpl text;
begin
  if tg_op = 'INSERT' then
    select template, school_id into tmpl, new.school_id
    from public.organizations where id = new.organization_id;
    if tmpl is null then
      raise exception 'organization not found';
    end if;
    if tmpl = 'jrotc' then
      raise exception 'JROTC uses the unit announcements page' using errcode = 'P0001';
    end if;
    new.created_by := auth.uid();
    new.author_name := (select full_name from public.profiles where user_id = auth.uid());
    new.created_at := now();
  else
    -- An announcement never moves to another club, and keeps its author.
    new.organization_id := old.organization_id;
    new.school_id := old.school_id;
    -- Null is the foreign key letting go of a deleted account; putting the old
    -- id back would leave a broken link.
    if new.created_by is not null then new.created_by := old.created_by; end if;
    if coalesce(current_setting('app.erasing', true), '') <> 'on' then
      new.author_name := old.author_name;
    end if;
    new.created_at := old.created_at;
  end if;
  new.pinned := coalesce(new.pinned, false);
  new.body := coalesce(new.body, '');
  new.updated_at := now();
  return new;
end $$;

-- Same broken link on club events.
create or replace function app.org_events_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  tmpl text;
begin
  if tg_op = 'INSERT' then
    select template, school_id into tmpl, new.school_id
    from public.organizations where id = new.organization_id;
    if tmpl is null then
      raise exception 'organization not found';
    end if;
    if tmpl = 'jrotc' then
      raise exception 'JROTC uses the unit calendar and attendance pages' using errcode = 'P0001';
    end if;
    new.created_by := auth.uid();
    new.created_at := now();
  else
    -- An event never moves to another club or school.
    new.organization_id := old.organization_id;
    new.school_id := old.school_id;
    if new.created_by is not null then new.created_by := old.created_by; end if;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- ── Helpers ────────────────────────────────────────────────────────────────

create function app.regex_escape(p text) returns text
language sql immutable as $$
  select regexp_replace(p, '([.^$*+?(){}|\[\]\\-])', '\\\1', 'g')
$$;

-- Replaces a pattern in every text and jsonb column of the public tables that
-- have a school_id, for one school. New tables are covered by themselves.
create function app.erase_sweep(p_school uuid, p_pattern text, p_with text, p_skip text[]) returns void
language plpgsql security definer set search_path = public as $$
declare
  t record;
begin
  for t in
    select c.table_name,
           string_agg(case c.udt_name
             when 'jsonb' then format('%1$I = regexp_replace(%1$I::text, $1, $2, ''gi'')::jsonb', c.column_name)
             else format('%1$I = regexp_replace(%1$I, $1, $2, ''gi'')', c.column_name) end, ', ') as sets,
           string_agg(format('%I::text ~* $1', c.column_name), ' or ') as hits
      from information_schema.columns c
      join information_schema.tables b on b.table_schema = c.table_schema and b.table_name = c.table_name
     where c.table_schema = 'public' and b.table_type = 'BASE TABLE'
       and c.udt_name in ('text', 'jsonb') and c.is_generated = 'NEVER'
       and c.column_name not in ('key', 'slug')
       and not c.table_name = any(p_skip)
       and exists (select 1 from information_schema.columns s
                    where s.table_schema = 'public' and s.table_name = c.table_name and s.column_name = 'school_id')
     group by c.table_name
  loop
    execute format('update public.%I set %s where school_id = $3 and (%s)', t.table_name, t.sets, t.hits)
      using p_pattern, p_with, p_school;
  end loop;
end $$;

-- Is this file address still used anywhere in the school's data?
create function app.file_in_use(p_school uuid, p_key text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  t    text;
  used boolean;
begin
  for t in
    select b.table_name from information_schema.tables b
     where b.table_schema = 'public' and b.table_type = 'BASE TABLE'
       and exists (select 1 from information_schema.columns s
                    where s.table_schema = 'public' and s.table_name = b.table_name and s.column_name = 'school_id')
  loop
    execute format('select exists (select 1 from public.%I x where school_id = $1 and position($2 in x::text) > 0)', t)
      into used using p_school, p_key;
    if used then return true; end if;
  end loop;
  return false;
end $$;

-- ── Erase one person ───────────────────────────────────────────────────────
-- p_roster: roster ids to erase too. Only needed when repeating an erasure
-- after a backup was restored; normally they are found by the account link.
-- Returns { found, schoolId, rosterIds, files, nameShared }: `files` are
-- addresses nothing uses any more, for the Worker to delete. nameShared means
-- someone else at the school has the same name, so the name was left in free
-- text and in "entered by" fields.
create function public.erase_person(p_user uuid, p_records boolean default false,
                                    p_by uuid default null, p_roster uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me       public.profiles;
  mail     text;
  sid      uuid;
  rids     uuid[];
  names    text[];
  pat      text;
  shared   boolean := false;
  urls     text[] := '{}';
  paths    text[] := '{}';
  u        text;
  t        text;
  leads    uuid[];
  fuid     text;
  fsid     uuid;
begin
  if p_user is null then
    raise exception 'no account given' using errcode = 'P0001';
  end if;
  select * into me from public.profiles where user_id = p_user;
  select lower(email) into mail from auth.users where id = p_user;
  mail := nullif(coalesce(mail, lower(me.email)), '');
  select coalesce(array_agg(id), '{}') into rids
    from public.roster
   where linked_user_id = p_user or (p_records and id = any(p_roster));
  sid := coalesce(me.school_id, (select school_id from public.roster where id = any(rids) limit 1));
  if mail is null and me.user_id is null and rids = '{}' then
    return jsonb_build_object('found', false);
  end if;

  perform set_config('app.erasing', 'on', true);

  -- Names to look for: "LAST, FIRST" as stored, and "FIRST LAST".
  select array_agg(distinct n) into names from (
    select trim(me.full_name) n
    union select trim(concat_ws(' ', me.first_name, me.last_name))
    union select trim(full_name) from public.roster where id = any(rids)
    union select trim(concat_ws(' ', first_name, last_name)) from public.roster where id = any(rids)
  ) x where length(n) >= 5 and n ~ '[[:alnum:]][ ,]+[[:alnum:]]';
  if names is not null then
    -- Longest first, so "DOE, JANE ANN" goes before "DOE, JANE".
    select '(?<![[:alnum:]])(' || string_agg(app.regex_escape(n), '|' order by length(n) desc) || ')(?![[:alnum:]])'
      into pat from unnest(names) n;
    shared := exists (select 1 from public.profiles where school_id = sid and user_id <> p_user and full_name ~* pat)
           or exists (select 1 from public.roster where school_id = sid and not id = any(rids) and full_name ~* pat);
  end if;

  -- ── Files that may go ──
  urls := array_remove(array[me.portrait, me.portrait_pending], null)
       || coalesce((select array_agg(image_url) from public.messages where sender_user_id = p_user and image_url is not null), '{}');
  if p_records then
    paths := coalesce((select array_agg(file_storage_path) from public.form_submissions
                        where (roster_id = any(rids) or linked_user_id = p_user) and file_storage_path is not null), '{}');
  end if;

  -- ── Things about them that live outside their own rows ──
  update public.deletion_requests
     set completed_at = coalesce(completed_at, now()), completed_by = coalesce(completed_by, p_by),
         scope = case when p_records then 'everything' else 'account' end
   where user_id = p_user;

  delete from public.uniform_sizes where linked_user_id = p_user or cadet_id = any(rids);
  delete from public.uniform_form_requests where linked_user_id = p_user or roster_id = any(rids);

  update public.messages set text = null, image_url = null, details = '{}'::jsonb, deleted = true
   where sender_user_id = p_user;
  update public.conversations c
     set participant_user_ids = array_remove(participant_user_ids, p_user),
         unread_counts = unread_counts - p_user::text,
         details = case when pat is null then details else regexp_replace(details::text, pat, 'Deleted member', 'gi')::jsonb end,
         last_message = case when last_sender_user_id = p_user then null else last_message end,
         last_sender_user_id = nullif(last_sender_user_id, p_user)
   where p_user = any(participant_user_ids) or last_sender_user_id = p_user;

  update public.special_teams s
     set leadership = coalesce((select jsonb_agg(l) from jsonb_array_elements(s.leadership) l
                                 where l ->> 'uid' is distinct from p_user::text
                                   and (mail is null or lower(coalesce(l ->> 'email', '')) <> mail)), '[]'::jsonb),
         commander_uids = array_remove(commander_uids, p_user),
         commander_emails = array(select e from unnest(commander_emails) e where mail is null or lower(e) <> mail),
         member_emails = array(select e from unnest(member_emails) e where mail is null or lower(e) <> mail)
   where school_id = sid and jsonb_typeof(s.leadership) = 'array';
  update public.scholarship_board set bookmarked_by = array_remove(bookmarked_by, p_user::text)
   where p_user::text = any(bookmarked_by);
  update public.school_sites set editors = array_remove(editors, p_user) where p_user = any(editors);

  -- The activity log keeps what happened, not who.
  update public.admin_log set user_full_name = 'Deleted account' where user_id = p_user;
  update public.admin_log
     set target_name = 'Deleted account',
         description = case when pat is null then description else regexp_replace(description, pat, 'Deleted account', 'gi') end,
         notes = case when pat is null then notes else regexp_replace(notes, pat, 'Deleted account', 'gi') end
   where target_id = p_user::text;

  -- School requests, contact form messages (their own address only).
  select array_agg(id) into leads from public.school_leads
   where user_id = p_user or (mail is not null and lower(email) = mail);
  delete from public.school_lead_messages where lead_id = any(leads);
  update public.school_leads
     set first_name = 'Deleted', last_name = 'account', title = null, email = null, phone = null, message = null,
         invite_hash = null, setup_hash = null
   where id = any(leads);
  update public.school_requests
     set contact_name = 'Deleted account', contact_email = '', contact_phone = null, contact_title = null, message = null
   where requested_by = p_user or (mail is not null and lower(contact_email) = mail);
  delete from public.contact_messages where mail is not null and lower(email) = mail;

  -- ── The school's records ──
  if p_records then
    delete from public.service_hours where linked_user_id = p_user or submitted_by = p_user;
    delete from public.cadet_challenge_records where linked_user_id = p_user or cadet_id = any(rids::text[]);
    delete from public.promotion_scores where linked_user_id = p_user or roster_doc_id = any(rids);
    delete from public.participation_entries where cadet_id = any(rids);
    delete from public.uniform_requests where linked_user_id = p_user or roster_doc_id = any(rids);
    delete from public.form_submissions where linked_user_id = p_user or roster_id = any(rids);
    delete from public.cadet_yearly_history where roster_id = any(rids);
    delete from public.ribbon_recommendations where roster_doc_id = any(rids);
    delete from public.roster_changelog where roster_id = any(rids);
    delete from public.roster_pending_actions where roster_id = any(rids);
    delete from public.feedback where submitted_by = p_user;
    -- Money records stay for the books, without the person.
    update public.fundraiser_entries set cadet_name = 'Deleted member', cadet_id = '', notes = null
     where linked_user_id = p_user or cadet_id = any(rids::text[]);
    foreach u in array rids::text[] loop
      update public.attendance set records = records - u where school_id = sid and records ? u;
      update public.s5_shop
         set completions = completions - u,
             task_completions = coalesce((select jsonb_object_agg(e.key, case jsonb_typeof(e.value) when 'object' then e.value - u else e.value end)
                                            from jsonb_each(task_completions) e), '{}'::jsonb),
             subtask_completions = coalesce((select jsonb_object_agg(e.key, case jsonb_typeof(e.value) when 'object' then e.value - u else e.value end)
                                            from jsonb_each(subtask_completions) e), '{}'::jsonb)
       where school_id = sid
         and (completions::text || task_completions::text || subtask_completions::text) like '%' || u || '%';
    end loop;
    -- Takes awards with it; the public leadership page refills itself.
    delete from public.roster where id = any(rids);
  end if;

  -- What is left keeps no link to the login.
  for t in
    select c.table_name from information_schema.columns c
      join information_schema.tables b on b.table_schema = c.table_schema and b.table_name = c.table_name
     where c.table_schema = 'public' and b.table_type = 'BASE TABLE'
       and c.column_name = 'linked_user_id' and c.is_nullable = 'YES'
  loop
    execute format('update public.%I set linked_user_id = null where linked_user_id = $1', t) using p_user;
  end loop;

  -- ── Old PBHS import staging, where it is installed ──
  if to_regclass('importer.users') is not null then
    for fuid, fsid in execute
      'select firebase_uid, school_id from importer.users where claimed_by = $1 or ($2 is not null and lower(email) = $2)'
      using p_user, mail
    loop
      execute 'delete from importer.docs where school_id = $1 and doc_id = $2' using fsid, fuid;
      execute 'delete from importer.user_refs where school_id = $1 and firebase_uid = $2' using fsid, fuid;
      execute 'delete from importer.users where school_id = $1 and firebase_uid = $2' using fsid, fuid;
    end loop;
    if p_records and pat is not null and not shared then
      execute 'delete from importer.docs where school_id = $1 and data::text ~* $2' using sid, pat;
    end if;
  end if;

  -- ── The account itself. Profile, memberships, private files' rows, poll
  --    and form answers, devices and terms history go with it. ──
  delete from auth.users where id = p_user;
  if to_regclass('auth.audit_log_entries') is not null then
    begin
      execute 'delete from auth.audit_log_entries where payload ->> ''actor_id'' = $1' using p_user::text;
    exception when others then
      raise warning 'auth audit log not cleaned: %', sqlerrm;
    end;
  end if;

  -- ── Leftovers in text: their email everywhere, their name when the school's
  --    records go too. ──
  if sid is not null and mail is not null then
    perform app.erase_sweep(sid,
      '(?<![[:alnum:]._%+-])' || app.regex_escape(mail) || '(?![[:alnum:]-])', '[deleted]',
      case when p_records then array['profiles']
           else array['profiles', 'schools', 'school_settings', 'page_content', 'school_sites'] end);
  end if;
  if p_records and sid is not null and pat is not null and not shared then
    perform app.erase_sweep(sid, pat, 'Deleted member', array['profiles', 'fallen_heroes']);
  end if;

  perform set_config('app.erasing', 'off', true);

  -- Keep a file something else still shows (a photo reused on the site).
  urls := array(
    select distinct f from (
      select substring(x from '/files/([^?#]+)') f from unnest(urls) x
      union select sid::text || '/' || regexp_replace(x, '^/+', '') from unnest(paths) x
    ) y where f like sid::text || '/%' and not app.file_in_use(sid, f));

  return jsonb_build_object('found', true, 'schoolId', sid, 'rosterIds', to_jsonb(rids),
                            'files', to_jsonb(urls), 'nameShared', shared);
end $$;

-- After a backup is restored: which erased accounts (or roster entries) came back?
create function public.erased_still_present(p_users uuid[], p_roster uuid[]) returns uuid[]
language sql stable security definer set search_path = public as $$
  select array(select id from auth.users where id = any(p_users)
               union select id from public.roster where id = any(p_roster))
$$;

revoke all on function app.regex_escape(text) from public;
revoke all on function app.erase_sweep(uuid, text, text, text[]) from public;
revoke all on function app.file_in_use(uuid, text) from public;
revoke all on function public.erase_person(uuid, boolean, uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.erased_still_present(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.erase_person(uuid, boolean, uuid, uuid[]) to service_role;
grant execute on function public.erased_still_present(uuid[], uuid[]) to service_role;
