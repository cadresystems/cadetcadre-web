-- One sweep over EVERY table, so a new table can't be forgotten: put one
-- School B record in each, then check that nobody from School A, no signed-out
-- visitor and no password-only session can read, change or delete it. Tables
-- meant to be public are listed by name below. Run with supabase/tests/run.sh.

\set ON_ERROR_STOP 1
insert into public.districts (id, name) values
  ('d1000000-0000-0000-0000-000000000000', 'District One'),
  ('d2000000-0000-0000-0000-000000000000', 'District Two');
insert into public.schools (id, slug, name, district_id, status) values
  ('a1000000-0000-0000-0000-000000000000', 'sweep-a', 'School A', 'd1000000-0000-0000-0000-000000000000', 'active'),
  ('b1000000-0000-0000-0000-000000000000', 'sweep-b', 'School B', 'd2000000-0000-0000-0000-000000000000', 'active');
select t.user('a1000000-0000-0000-0000-0000000000a1', 'a1000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('a1000000-0000-0000-0000-0000000000a2', 'a1000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
select t.user('b1000000-0000-0000-0000-0000000000b1', 'b1000000-0000-0000-0000-000000000000', 'senior_army_instructor');

-- ── Fill every empty table with a School B row ──────────────────────────────
-- The data doesn't need to make sense, only to belong to School B, so this
-- throwaway database drops its checks and foreign keys, and skips triggers.
create table t.swept (tbl text primary key, seeded boolean, note text);
do $$
declare
  c record; col record; cols text; vals text; v text;
  borg uuid := (select id from public.organizations where school_id = 'b1000000-0000-0000-0000-000000000000' and template = 'jrotc');
begin
  for c in select conrelid::regclass as rel, conname from pg_constraint
            where connamespace = 'public'::regnamespace and contype in ('c', 'f') loop
    execute format('alter table %s drop constraint %I', c.rel, c.conname);
  end loop;
  perform set_config('session_replication_role', 'replica', true);
  for c in select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' loop
    cols := ''; vals := '';
    for col in select a.attname, a.atttypid::regtype::text as typ, a.attnotnull, a.atthasdef
                 from pg_attribute a where a.attrelid = ('public.' || quote_ident(c.relname))::regclass
                  and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.attidentity = '' loop
      v := case
        when col.attname = 'school_id' then quote_literal('b1000000-0000-0000-0000-000000000000')
        when col.attname = 'organization_id' then quote_literal(borg)
        when col.attname = 'district_id' then quote_literal('d2000000-0000-0000-0000-000000000000')
        when col.typ = 'uuid' and col.attname ~ '(user_id|_by|_uid|leader_id)$' then quote_literal('b1000000-0000-0000-0000-0000000000b1')
        when col.atthasdef or not col.attnotnull then null
        when col.typ = 'uuid' then quote_literal('b1000000-0000-0000-0000-00000000beef')
        when col.typ in ('jsonb', 'json') then quote_literal('{}')
        when col.typ like '%[]' then quote_literal('{}')
        when col.typ = 'boolean' then 'true'
        when col.typ = 'date' then 'current_date'
        when col.typ like 'time%' then 'now()'
        when col.typ in ('integer', 'bigint', 'smallint', 'numeric', 'real', 'double precision') then '1'
        else quote_literal('sweep') end;
      if v is not null then
        cols := cols || ', ' || quote_ident(col.attname);
        vals := vals || ', ' || v || '::' || col.typ;
      end if;
    end loop;
    begin
      if cols = '' then
        execute format('insert into public.%I default values', c.relname);
      else
        execute format('insert into public.%I (%s) values (%s)', c.relname, substr(cols, 3), substr(vals, 3));
      end if;
      insert into t.swept values (c.relname, true, null);
    exception when unique_violation then
      insert into t.swept values (c.relname, true, 'already had a School B row');
    when others then
      insert into t.swept values (c.relname, false, sqlerrm);
    end;
  end loop;
end $$;
grant select on t.swept to anon, authenticated;

select t.ok(not exists (select 1 from t.swept where not seeded),
  'every table holds a School B row' || coalesce((select ': not ' || string_agg(tbl || ' (' || note || ')', ', ') from t.swept where not seeded), ''));

-- What an outsider can see of School B in a table: rows not theirs. Tables
-- without a school_id count every row that isn't School A's own.
create function t.reach(p_verb text) returns table (tbl text) language plpgsql as $$
declare r record; n int; f text;
begin
  for r in select s.tbl as name,
                  exists (select 1 from information_schema.columns c where c.table_schema = 'public'
                           and c.table_name = s.tbl and c.column_name = 'school_id') as by_school
             from t.swept s order by 1 loop
    f := case when r.by_school then $q$ where school_id = 'b1000000-0000-0000-0000-000000000000'$q$
              when r.name in ('schools') then $q$ where id = 'b1000000-0000-0000-0000-000000000000'$q$
              when r.name in ('districts') then $q$ where id = 'd2000000-0000-0000-0000-000000000000'$q$
              when r.name = 'district_members' then $q$ where district_id = 'd2000000-0000-0000-0000-000000000000'$q$
              else '' end;
    begin
      if p_verb = 'read' then
        execute format('select count(*) from public.%I%s', r.name, f) into n;
      else
        execute format('delete from public.%I%s', r.name, f);
        get diagnostics n = row_count;
        if n > 0 then raise exception 'deleted' using errcode = 'P0099'; end if; -- undo it
      end if;
    exception when insufficient_privilege then n := 0;
              when sqlstate 'P0099' then n := 1;
    end;
    if n > 0 then tbl := r.name; return next; end if;
  end loop;
end $$;
grant execute on function t.reach(text) to anon, authenticated;

-- Published on every school's public site, or lists that describe the product
-- itself. Adding a table here means anyone on the internet may read it.
create function t.sweep(who text, verb text, public_ok text[]) returns void language plpgsql as $$
declare bad text;
begin
  select string_agg(tbl, ', ') into bad from t.reach(verb) where tbl <> all (public_ok);
  perform t.ok(bad is null, who || ' cannot ' || verb || ' School B''s records in any of ' || (select count(*) from t.swept)
    || ' tables' || coalesce(' EXCEPT ' || bad, ''));
end $$;
grant execute on function t.sweep(text, text, text[]) to anon, authenticated;

\set public_tables '''{announcements,battalion_positions,documents,events,instructors,newsletters,org_roles,org_templates,page_content,ribbon_types,roles,school_settings,schools,special_teams}'''

set role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', false);
select t.sweep('a signed-out visitor', 'read', :public_tables);
select t.sweep('a signed-out visitor', 'delete', '{}');
set role authenticated;
select t.as('a1000000-0000-0000-0000-0000000000a1');
select t.sweep('School A''s instructor', 'read', :public_tables);
select t.sweep('School A''s instructor', 'delete', '{}');
select t.as('a1000000-0000-0000-0000-0000000000a2');
select t.sweep('a School A cadet', 'read', :public_tables);
select t.sweep('a School A cadet', 'delete', '{}');
select t.as_aal1('a1000000-0000-0000-0000-0000000000a1');
select t.sweep('an instructor with only a password', 'read', '{}');
reset role;

-- ── Every table is locked down ──────────────────────────────────────────────
select t.ok(not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity),
  'row-level security is on for every table');
select t.ok(not exists (
    select 1 from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r'
      and (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname
            and p.permissive = 'RESTRICTIVE' and p.policyname like 'require_two_step_%') < 4),
  'every table has the two-step rule for read, insert, update and delete');
select t.ok(not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind in ('v', 'm')),
  'no views, which would skip row-level security');
select t.ok(not exists (
    select 1 from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and privilege_type <> 'SELECT'),
  'signed-out visitors hold no write privilege on any table');
select t.ok(not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'app', 'importer') and p.prosecdef
       and coalesce(array_to_string(p.proconfig, ','), '') not like '%search_path%'),
  'every security-definer function pins its search_path');
