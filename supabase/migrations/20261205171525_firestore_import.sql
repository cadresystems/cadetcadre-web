-- Firestore import: loads a PBHS-style Firestore export into one school.
--
-- Nothing here is reachable from the app or the API. The `importer` schema is
-- private to the database owner (postgres), so an import runs from psql or the
-- Supabase SQL editor. See docs/PBHS_IMPORT.md for the full walk-through.
--
--   1. scripts/firestore-import/build-sql.mjs turns an export JSON into SQL that
--      calls importer.stage(...) for every document (staging only).
--   2. select importer.run('<school uuid>') maps the staged documents onto the
--      school's tables: collection names and fields follow the toSnake rule in
--      docs/SUPABASE_PORTING.md.
--
-- Safe to re-run. Every Firestore document gets a fixed uuid derived from the
-- school and the document path, so a second run updates the same rows instead
-- of adding copies. Keyed tables (leadership, special_teams, ...) match on
-- (school_id, key) instead, so a row the school already made is updated.
--
-- Accounts: Firebase Auth users can't be moved (no password hashes we can use).
-- Every field that held a Firebase uid is left empty and remembered in
-- importer.user_refs. When the same person signs up again with the same email
-- and an admin approves them, importer.claim() fills those fields with their
-- new account, so their roster entry, awards, hours and so on come back.

create schema if not exists importer;
revoke all on schema importer from public;

-- ── Staging ────────────────────────────────────────────────────────────────

-- One row per Firestore document, as exported. `collection` is the path
-- without document ids: `specialTeams/results` for specialTeams/x/results/y.
create table importer.docs (
  school_id   uuid not null references public.schools (id) on delete cascade,
  path        text not null,
  collection  text not null,
  doc_id      text not null,
  parent_path text,
  data        jsonb not null default '{}',
  new_id      uuid,
  staged_at   timestamptz not null default now(),
  primary key (school_id, path)
);
create index on importer.docs (school_id, collection);

-- Firestore document id -> uuid, rebuilt by every run (ids used by two
-- documents are left out). Inside text and json only auto-ids (`auto`: 20
-- letters and digits) are swapped, so words like "alpha" are never touched.
create table importer.ids (
  school_id uuid not null,
  doc_id    text not null,
  new_id    uuid not null,
  auto      boolean not null,
  primary key (school_id, doc_id)
);

-- PBHS accounts (Firestore `users` docs + Firebase Auth emails).
create table importer.users (
  school_id    uuid not null references public.schools (id) on delete cascade,
  firebase_uid text not null,
  email        text,
  full_name    text,
  data         jsonb not null default '{}',
  claimed_by   uuid references auth.users (id) on delete set null,
  claimed_at   timestamptz,
  primary key (school_id, firebase_uid)
);
create index on importer.users (school_id, lower(email));

-- Every uuid column that held a Firebase uid, so claim() can fill it later.
create table importer.user_refs (
  school_id    uuid not null references public.schools (id) on delete cascade,
  table_name   text not null,
  row_id       uuid not null,
  column_name  text not null,
  firebase_uid text not null,
  primary key (school_id, table_name, row_id, column_name, firebase_uid)
);
create index on importer.user_refs (school_id, firebase_uid);

create table importer.log (
  id         bigserial primary key,
  run_id     uuid,
  school_id  uuid,
  at         timestamptz not null default now(),
  level      text not null,          -- info | warn | error
  collection text,
  path       text,
  message    text not null
);

-- How collections map to tables. Anything not listed maps to the table named
-- toSnake(collection) when one exists, and is skipped (and logged) otherwise.
-- mode: rows (one row per doc), kv ((school_id, key, value) tables), users
-- (staged for re-linking), skip. Lower `pass` runs first, so parents exist
-- before the rows that point at them.
create table importer.collections (
  collection   text primary key,
  table_name   text,
  mode         text not null default 'rows' check (mode in ('rows', 'kv', 'users', 'skip')),
  parent_column text,
  pass         int not null default 5,
  note         text
);
insert into importer.collections (collection, table_name, mode, parent_column, pass, note) values
  ('users',                 null,                   'users', null, 0, 'accounts: re-linked by importer.claim()'),
  ('settings',              'school_settings',      'kv',    null, 1, null),
  ('pageContent',           'page_content',         'kv',    null, 1, null),
  ('roster',                'roster',               'rows',  null, 1, null),
  ('formEvents',            'form_events',          'rows',  null, 2, null),
  ('promotionBoards',       'promotion_boards',     'rows',  null, 2, null),
  ('specialTeams',          'special_teams',        'rows',  null, 2, null),
  ('s6Carts',               's6_carts',             'rows',  null, 2, null),
  ('participationEvents',   'participation_events', 'rows',  null, 2, null),
  ('specialTeams/results',  'special_team_results', 'rows',  'team_id', 6, null),
  ('conversations',         null,                   'skip',  null, 9, 'private messages between PBHS accounts; not carried over'),
  ('conversations/messages', null,                  'skip',  null, 9, 'private messages between PBHS accounts; not carried over'),
  ('cadet_challenge',       null,                   'skip',  null, 9, 'retired collection (replaced by cadetChallengeRecords)');

-- Firestore field -> column where toSnake isn't enough (collection null = any).
create table importer.field_renames (
  collection text,
  field      text not null,
  column_name text not null
);
create unique index on importer.field_renames (coalesce(collection, ''), field);
insert into importer.field_renames (collection, field, column_name) values
  (null, 'linkedUid',        'linked_user_id'),
  (null, 'archivedByUid',    'archived_by_user_id'),
  (null, 'participantUids',  'participant_user_ids'),
  (null, 'senderUid',        'sender_user_id'),
  ('formSubmissions', 'rosterDocId', 'roster_id');

-- ── Helpers ────────────────────────────────────────────────────────────────

-- Same rule as toSnake in src/lib/db.js: fullName -> full_name.
create function importer.snake(k text) returns text language sql immutable as $$
  select lower(regexp_replace(k, '([A-Z])', '_\1', 'g'))
$$;

create function importer.doc_uuid(sid uuid, path text) returns uuid language sql immutable as $$
  select md5(sid::text || '/' || path)::uuid
$$;

create function importer.is_uuid(s text) returns boolean language sql immutable as $$
  select s ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;

-- An exact Firestore auto-id becomes its new uuid; anything else is unchanged.
create function importer.remap_text(sid uuid, s text) returns text language sql stable as $$
  select coalesce((select i.new_id::text from importer.ids i where i.school_id = sid and i.doc_id = s and i.auto), s)
$$;

-- Keys can embed ids (`${cycle}_${rosterId}`): swap every whole auto-id inside.
create function importer.remap_key(sid uuid, s text) returns text language plpgsql stable as $$
declare m text; out text := s;
begin
  for m in select (regexp_matches(s, '(?<![A-Za-z0-9])[A-Za-z0-9]{20}(?![A-Za-z0-9])', 'g'))[1] loop
    out := replace(out, m, importer.remap_text(sid, m));
  end loop;
  return out;
end $$;

-- Remaps ids anywhere in a json value: object keys and string values.
create function importer.remap_json(sid uuid, j jsonb) returns jsonb language plpgsql stable as $$
declare out jsonb;
begin
  case jsonb_typeof(j)
    when 'object' then
      select coalesce(jsonb_object_agg(importer.remap_text(sid, e.key), importer.remap_json(sid, e.value)), '{}')
        into out from jsonb_each(j) e;
      return out;
    when 'array' then
      select coalesce(jsonb_agg(importer.remap_json(sid, e.value) order by e.ord), '[]')
        into out from jsonb_array_elements(j) with ordinality e(value, ord);
      return out;
    when 'string' then
      return to_jsonb(importer.remap_text(sid, j #>> '{}'));
    else
      return j;
  end case;
end $$;

create function importer.note(p_run uuid, p_school uuid, p_level text, p_collection text, p_path text, p_msg text)
returns void language sql as $$
  insert into importer.log (run_id, school_id, level, collection, path, message)
  values (p_run, p_school, p_level, p_collection, p_path, p_msg)
$$;

-- Converts one Firestore value to json that jsonb_populate_record accepts for
-- a column of type `typ`. Returns null (and sets `bad`) when it can't.
create function importer.coerce(v jsonb, typ text, tz text, out val jsonb, out bad boolean)
language plpgsql stable as $$
declare
  s  text := v #>> '{}';
  jt text := jsonb_typeof(v);
  ts timestamptz;
begin
  bad := false;
  if v is null or jt = 'null' then val := null; return; end if;

  if typ = 'text' or typ = 'varchar' then
    val := case when jt in ('object', 'array') then to_jsonb(v::text) else to_jsonb(s) end;

  elsif typ in ('int2', 'int4', 'int8', 'numeric', 'float4', 'float8') then
    if jt = 'string' and btrim(s) = '' then val := null; return; end if;
    if jt in ('number', 'string') and btrim(s) ~ '^[-+]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][-+]?[0-9]+)?$' then
      val := case when typ in ('int2', 'int4', 'int8') then to_jsonb(round(btrim(s)::numeric)) else to_jsonb(btrim(s)::numeric) end;
    else
      val := null; bad := true;
    end if;

  elsif typ = 'bool' then
    if jt = 'boolean' then val := v;
    elsif lower(s) in ('true', 'yes', '1') then val := 'true';
    elsif lower(s) in ('false', 'no', '0', '') then val := 'false';
    else val := null; bad := true;
    end if;

  elsif typ = 'timestamptz' or typ = 'timestamp' then
    if jt = 'number' then
      val := to_jsonb(to_timestamp(case when s::numeric > 100000000000 then s::numeric / 1000 else s::numeric end));
    elsif jt = 'string' and btrim(s) = '' then val := null;
    else
      begin
        val := to_jsonb(s::timestamptz);
      exception when others then val := null; bad := true;
      end;
    end if;

  elsif typ = 'date' then
    if jt = 'string' and btrim(s) = '' then val := null;
    elsif jt = 'string' and s ~ '^\d{4}-\d{2}-\d{2}$' then val := v;
    else
      begin
        if jt = 'number' then
          ts := to_timestamp(case when s::numeric > 100000000000 then s::numeric / 1000 else s::numeric end);
        else
          ts := s::timestamptz;
        end if;
        -- A Firestore Timestamp used as a date: take the day in the school's time zone.
        val := to_jsonb((ts at time zone tz)::date);
      exception when others then val := null; bad := true;
      end;
    end if;

  elsif typ = 'jsonb' or typ = 'json' then
    val := v;

  elsif typ = '_text' then
    if jt = 'array' then
      select coalesce(jsonb_agg(case when jsonb_typeof(e) = 'string' then e else to_jsonb(e::text) end), '[]')
        into val from jsonb_array_elements(v) e where jsonb_typeof(e) <> 'null';
    elsif jt = 'string' then
      val := case when btrim(s) = '' then '[]'::jsonb else jsonb_build_array(s) end;
    else
      val := null; bad := true;
    end if;

  else
    -- Anything else (time, interval, ...): let Postgres try the text form.
    val := case when jt in ('object', 'array') then to_jsonb(v::text) else to_jsonb(s) end;
  end if;
end $$;

-- ── Staging entry points (called by the generated SQL) ────────────────────────

-- docs: [{"path": "roster/abc", "data": {...}}, ...]
create function importer.stage(p_school uuid, p_docs jsonb) returns int
language plpgsql as $$
declare n int;
begin
  if not exists (select 1 from public.schools where id = p_school) then
    raise exception 'school % not found', p_school;
  end if;
  insert into importer.docs as d (school_id, path, collection, doc_id, parent_path, data)
  select p_school, x.path,
         -- collection names sit at the even segments (0, 2, ...).
         (select string_agg(seg, '/' order by ord) from unnest(string_to_array(x.path, '/')) with ordinality u(seg, ord) where ord % 2 = 1),
         split_part(x.path, '/', array_length(string_to_array(x.path, '/'), 1)),
         nullif(array_to_string((string_to_array(x.path, '/'))[1:array_length(string_to_array(x.path, '/'), 1) - 2], '/'), ''),
         coalesce(x.data, '{}')
  from jsonb_to_recordset(p_docs) as x(path text, data jsonb)
  where x.path ~ '^[^/]+/[^/]+(/[^/]+/[^/]+)*$'
  on conflict (school_id, path) do update set data = excluded.data, staged_at = now();
  get diagnostics n = row_count;
  return n;
end $$;

-- auth: [{"uid": "...", "email": "...", "displayName": "..."}] from Firebase Auth.
create function importer.stage_auth_users(p_school uuid, p_users jsonb) returns int
language plpgsql as $$
declare n int;
begin
  insert into importer.users as u (school_id, firebase_uid, email, full_name)
  select p_school, x.uid, nullif(lower(btrim(x.email)), ''), nullif(btrim(x."displayName"), '')
  from jsonb_to_recordset(p_users) as x(uid text, email text, "displayName" text)
  where coalesce(x.uid, '') <> ''
  on conflict (school_id, firebase_uid) do update
    set email = coalesce(excluded.email, u.email), full_name = coalesce(u.full_name, excluded.full_name);
  get diagnostics n = row_count;
  return n;
end $$;

-- ── Re-linking accounts ────────────────────────────────────────────────────

-- Gives an approved CadetCadre account the PBHS records of the PBHS account
-- with the same email at the same school. Returns how many fields it filled.
-- Runs on approval (trigger below) and at the end of every importer.run().
create function importer.claim(p_user uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  prof   record;
  imp    record;
  ref    record;
  mail   text;
  typ    text;
  n      int := 0;
  k      int;
  claims text := current_setting('request.jwt.claims', true);
begin
  select p.school_id, p.approved into prof from public.profiles p where p.user_id = p_user;
  if not found or prof.approved is not true then return 0; end if;
  select lower(btrim(u.email)) into mail from auth.users u where u.id = p_user;
  if coalesce(mail, '') = '' then return 0; end if;

  -- Write as the system, not as the admin who pressed Approve, so the field
  -- guards (roster_guard, ...) don't block a link the admin couldn't set by hand.
  perform set_config('request.jwt.claims', '{}', true);

  for imp in
    select * from importer.users u
    where u.school_id = prof.school_id and lower(u.email) = mail
      and (u.claimed_by is null or u.claimed_by = p_user)
  loop
    for ref in select * from importer.user_refs r
               where r.school_id = prof.school_id and r.firebase_uid = imp.firebase_uid loop
      select c.udt_name into typ from information_schema.columns c
       where c.table_schema = 'public' and c.table_name = ref.table_name and c.column_name = ref.column_name;
      begin
        if typ = '_uuid' then
          execute format('update public.%I set %I = array_append(coalesce(%2$I, ''{}''), $1)
                          where id = $2 and school_id = $3 and not ($1 = any (coalesce(%2$I, ''{}'')))',
                         ref.table_name, ref.column_name)
            using p_user, ref.row_id, prof.school_id;
        else
          execute format('update public.%I set %I = $1 where id = $2 and school_id = $3 and %2$I is null',
                         ref.table_name, ref.column_name)
            using p_user, ref.row_id, prof.school_id;
        end if;
        get diagnostics k = row_count;
        n := n + k;
      exception when others then
        perform importer.note(null, prof.school_id, 'warn', ref.table_name, ref.row_id::text,
                              format('could not link %s for %s: %s', ref.column_name, mail, sqlerrm));
      end;
    end loop;
    update importer.users set claimed_by = p_user, claimed_at = coalesce(claimed_at, now())
     where school_id = imp.school_id and firebase_uid = imp.firebase_uid;
  end loop;

  perform set_config('request.jwt.claims', coalesce(nullif(claims, ''), '{}'), true);
  return n;
end $$;
revoke all on function importer.claim(uuid) from public;

create function importer.on_profile_approved() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.approved and (tg_op = 'INSERT' or old.approved is distinct from true) then
    begin
      perform importer.claim(new.user_id);
    exception when others then
      -- Never block an approval because of the import.
      raise warning 'importer.claim(%) failed: %', new.user_id, sqlerrm;
    end;
  end if;
  return null;
end $$;

create trigger claim_imported_records
  after insert or update of approved on public.profiles
  for each row execute function importer.on_profile_approved();

-- ── The import ─────────────────────────────────────────────────────────────

-- Maps every staged document of a school onto its tables.
--   p_mode 'refresh' (default): imported rows are overwritten with the export.
--   p_mode 'insert_missing': rows that already exist are left alone.
--   p_tz: time zone used when a Firestore Timestamp lands in a date column.
-- Returns a summary; details (skipped fields, bad values, failed rows) are in
-- importer.log under the returned run_id.
create function importer.run(p_school uuid, p_mode text default 'refresh', p_tz text default 'America/New_York')
returns jsonb language plpgsql as $$
declare
  v_run    uuid := gen_random_uuid();
  org_id   uuid;
  coll     record;
  d        record;
  col      record;
  tbl      text;
  cols     jsonb;             -- column name -> udt name for the current table
  has_key  boolean;
  rec      jsonb;
  src      jsonb;
  c        record;
  cname    text;
  typ      text;
  v        jsonb;
  s        text;
  co       record;
  arr      jsonb;
  el       jsonb;
  refs     jsonb;
  keyval   text;
  existing uuid;
  collist  text;
  sql      text;
  ok_n     int;
  bad_n    int;
  summary  jsonb := '{}';
  unknown  jsonb;
  warns    jsonb;
begin
  if p_mode not in ('refresh', 'insert_missing') then
    raise exception 'mode must be refresh or insert_missing';
  end if;
  org_id := app.jrotc_org_id(p_school);
  if org_id is null then
    raise exception 'school % not found or has no JROTC program', p_school;
  end if;
  perform importer.note(v_run, p_school, 'info', null, null, format('run started (mode %s)', p_mode));

  -- The insert trigger would wipe review stamps from imported hours.
  alter table public.service_hours disable trigger service_hours_fill;

  -- 1. Fixed ids for every document, and the auto-id lookup table.
  update importer.docs set new_id = importer.doc_uuid(school_id, path) where school_id = p_school;
  delete from importer.ids where school_id = p_school;
  insert into importer.ids (school_id, doc_id, new_id, auto)
  select p_school, doc_id, min(new_id::text)::uuid, doc_id ~ '^[A-Za-z0-9]{20}$' from importer.docs
   where school_id = p_school and collection <> 'users'
   group by doc_id having count(*) = 1;

  -- 2. Accounts.
  insert into importer.users as u (school_id, firebase_uid, email, full_name, data)
  select p_school, d2.doc_id, nullif(lower(btrim(d2.data ->> 'email')), ''),
         nullif(btrim(d2.data ->> 'fullName'), ''), d2.data
    from importer.docs d2 where d2.school_id = p_school and d2.collection = 'users'
  on conflict (school_id, firebase_uid) do update
    set email = coalesce(excluded.email, u.email), full_name = coalesce(excluded.full_name, u.full_name),
        data = excluded.data;

  -- 3. Collections, parents first.
  for coll in
    select x.collection, coalesce(m.mode, case when t.table_name is null then 'skip' else 'rows' end) as mode,
           coalesce(m.table_name, t.table_name) as table_name, m.parent_column, coalesce(m.pass, 5) as pass,
           m.note, count(*) as docs
      from importer.docs x
      left join importer.collections m on m.collection = x.collection
      left join information_schema.tables t
        on m.collection is null and t.table_schema = 'public'
       and t.table_name = importer.snake(split_part(x.collection, '/', array_length(string_to_array(x.collection, '/'), 1)))
     where x.school_id = p_school
     group by 1, 2, 3, 4, 5, 6
     order by 5, 1
  loop
    if coll.mode = 'users' then
      summary := summary || jsonb_build_object(coll.collection, jsonb_build_object('accounts', coll.docs));
      continue;
    end if;
    if coll.mode = 'skip' then
      perform importer.note(v_run, p_school, 'info', coll.collection, null,
        format('skipped %s documents: %s', coll.docs, coalesce(coll.note, 'no matching table')));
      summary := summary || jsonb_build_object(coll.collection, jsonb_build_object('skipped', coll.docs));
      continue;
    end if;

    tbl := coll.table_name;
    select jsonb_object_agg(column_name, udt_name) into cols
      from information_schema.columns where table_schema = 'public' and table_name = tbl;
    has_key := cols ? 'key';
    ok_n := 0; bad_n := 0; unknown := '{}';

    for d in select * from importer.docs where school_id = p_school and collection = coll.collection order by path loop
      warns := '[]';
      begin
        if coll.mode = 'kv' then
          sql := format('insert into public.%I as t (school_id, key, value) values ($1, $2, $3)
                         on conflict (school_id, key) do %s', tbl,
                        case when p_mode = 'refresh' then 'update set value = excluded.value' else 'nothing' end);
          execute sql using p_school, d.doc_id, importer.remap_json(p_school, d.data);
          ok_n := ok_n + 1;
          continue;
        end if;

        -- Rename fields to columns.
        src := '{}';
        for c in select e.key, e.value from jsonb_each(d.data) e loop
          cname := coalesce(
            (select r.column_name from importer.field_renames r
              where r.field = c.key and (r.collection = coll.collection or r.collection is null)
              order by r.collection nulls last limit 1),
            importer.snake(c.key));
          if cname in ('id', 'school_id', 'organization_id', 'key') or not cols ? cname then
            unknown := jsonb_set(unknown, array[c.key], to_jsonb(coalesce((unknown ->> c.key)::int, 0) + 1));
            continue;
          end if;
          src := src || jsonb_build_object(cname, c.value);
        end loop;

        -- Convert each value to its column type.
        rec := jsonb_build_object('id', d.new_id, 'school_id', p_school);
        if cols ? 'organization_id' then rec := rec || jsonb_build_object('organization_id', org_id); end if;
        refs := '[]';
        for c in select e.key, e.value from jsonb_each(src) e loop
          typ := cols ->> c.key;
          v := c.value;
          if typ in ('uuid', '_uuid') then
            arr := case when jsonb_typeof(v) = 'array' then v when jsonb_typeof(v) = 'null' then '[]' else jsonb_build_array(v) end;
            v := '[]';
            for el in select e2 from jsonb_array_elements(arr) e2 loop
              s := btrim(el #>> '{}');
              if coalesce(s, '') = '' then continue; end if;
              if importer.is_uuid(s) then
                v := v || to_jsonb(s);
              elsif exists (select 1 from importer.ids i where i.school_id = p_school and i.doc_id = s) then
                v := v || to_jsonb((select i.new_id from importer.ids i where i.school_id = p_school and i.doc_id = s));
              elsif exists (select 1 from importer.users u where u.school_id = p_school and u.firebase_uid = s) then
                refs := refs || jsonb_build_object('column', c.key, 'uid', s);
              else
                warns := warns || to_jsonb(format('%s: "%s" points at nothing that was exported; left empty', c.key, s));
              end if;
            end loop;
            if typ = 'uuid' then
              rec := rec || jsonb_build_object(c.key, v -> 0);
            elsif jsonb_array_length(v) > 0 or jsonb_typeof(c.value) = 'array' then
              rec := rec || jsonb_build_object(c.key, v);
            end if;
            continue;
          end if;

          select * into co from importer.coerce(v, typ, p_tz);
          if co.bad then
            warns := warns || to_jsonb(format('%s: %s is not a valid %s; left empty', c.key, left(v::text, 80), typ));
          end if;
          if co.val is null then continue; end if;
          if typ = 'text' then co.val := to_jsonb(importer.remap_text(p_school, co.val #>> '{}'));
          elsif typ = 'jsonb' then co.val := importer.remap_json(p_school, co.val);
          end if;
          rec := rec || jsonb_build_object(c.key, co.val);
        end loop;

        if coll.parent_column is not null then
          rec := rec || jsonb_build_object(coll.parent_column,
            (select p.new_id from importer.docs p where p.school_id = p_school and p.path = d.parent_path));
        end if;

        if has_key then
          keyval := importer.remap_key(p_school, d.doc_id);
          rec := rec || jsonb_build_object('key', keyval);
          execute format('select id from public.%I where school_id = $1 and key = $2', tbl)
            into existing using p_school, keyval;
          if existing is not null and existing <> d.new_id then
            update importer.docs set new_id = existing where school_id = p_school and path = d.path;
            update importer.ids set new_id = existing where school_id = p_school and doc_id = d.doc_id;
            rec := rec || jsonb_build_object('id', existing);
            d.new_id := existing;
          end if;
        end if;

        select string_agg(quote_ident(k), ', ') into collist from jsonb_object_keys(rec) k;
        sql := format('insert into public.%I as t (%s) select %s from jsonb_populate_record(null::public.%I, $1) on conflict (id) do ',
                      tbl, collist, collist, tbl);
        if p_mode = 'refresh' then
          select sql || 'update set ' || string_agg(format('%I = excluded.%I', k, k), ', ')
            into sql from jsonb_object_keys(rec) k where k not in ('id', 'school_id');
        else
          sql := sql || 'nothing';
        end if;
        execute sql using rec;

        delete from importer.user_refs where school_id = p_school and table_name = tbl and row_id = d.new_id;
        insert into importer.user_refs (school_id, table_name, row_id, column_name, firebase_uid)
        select p_school, tbl, d.new_id, r ->> 'column', r ->> 'uid' from jsonb_array_elements(refs) r
        on conflict do nothing;
        ok_n := ok_n + 1;
      exception when others then
        bad_n := bad_n + 1;
        perform importer.note(v_run, p_school, 'error', coll.collection, d.path, sqlerrm);
      end;
      perform importer.note(v_run, p_school, 'warn', coll.collection, d.path, w #>> '{}')
         from jsonb_array_elements(warns) w;
    end loop;

    if unknown <> '{}' then
      perform importer.note(v_run, p_school, 'info', coll.collection, null,
        format('fields with no column in %s (not imported): %s', tbl, unknown::text));
    end if;
    summary := summary || jsonb_build_object(coll.collection,
      jsonb_build_object('table', tbl, 'imported', ok_n, 'failed', bad_n));
  end loop;

  alter table public.service_hours enable trigger service_hours_fill;

  -- 4. Counts that triggers keep in step.
  update public.form_events e
     set total_cadets = (select count(*) from public.form_submissions s where s.event_id = e.id)
   where e.school_id = p_school
     and e.id in (select new_id from importer.docs where school_id = p_school and collection = 'formEvents');

  -- 5. Re-link everyone who already has an approved account here.
  perform importer.claim(p.user_id) from public.profiles p where p.school_id = p_school and p.approved;

  summary := jsonb_build_object(
    'run_id', v_run,
    'collections', summary,
    'warnings', (select count(*) from importer.log l where l.run_id = v_run and l.level = 'warn'),
    'errors', (select count(*) from importer.log l where l.run_id = v_run and l.level = 'error'),
    'accounts', (select count(*) from importer.users where school_id = p_school),
    'accounts_linked', (select count(*) from importer.users where school_id = p_school and claimed_by is not null));
  perform importer.note(v_run, p_school, 'info', null, null, 'run finished: ' || summary::text);
  return summary;
end $$;

-- Who from PBHS hasn't signed up yet: hand this list to the instructors.
create view importer.unclaimed_accounts as
select school_id, email, full_name, data ->> 'role' as role, data ->> 'company' as company
  from importer.users where claimed_by is null;

-- Removes everything an import staged or remembered for a school. Imported
-- rows in the school's tables stay.
create function importer.clear_staging(p_school uuid) returns void language sql as $$
  delete from importer.docs where school_id = p_school;
  delete from importer.ids where school_id = p_school;
$$;

revoke all on all tables in schema importer from public, anon, authenticated;
revoke all on all functions in schema importer from public, anon, authenticated;
