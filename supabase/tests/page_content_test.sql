-- Page content and settings helpers. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active'),
  ('e0000000-0000-0000-0000-000000000000', 'school-e', 'School E', 'pending');
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 's5_public_affairs');
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 'battalion_commander');
select t.user('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 's6_technology');
insert into public.page_content (school_id, key, value) values
  ('b0000000-0000-0000-0000-000000000000', 'home', '{"title":"B"}'),
  ('e0000000-0000-0000-0000-000000000000', 'home', '{"title":"E"}');

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a1');
insert into public.page_content (key, value) values ('home', '{"title":"A"}');
select t.ok((select school_id from public.page_content where key = 'home' and value->>'title' = 'A')
            = 'a0000000-0000-0000-0000-000000000000', 'S5 creates page content; school_id defaults to own school');
select t.ok(t.rows($$update public.page_content set value = '{"title":"A2"}' where key = 'home'$$) = 1,
            'S5 updates only own school''s page');
select t.fails($$insert into public.page_content (school_id, key, value)
                 values ('b0000000-0000-0000-0000-000000000000', 'x', '{}')$$, 'S5 cannot write another school''s page');
select t.fails($$update public.page_content set school_id = 'b0000000-0000-0000-0000-000000000000'$$,
               'Cannot move page content to another school');

select t.as('00000000-0000-0000-0000-0000000000a2');
select t.fails($$insert into public.page_content (key, value) values ('about', '{}')$$, 'Cadet cannot write page content');
select t.ok(t.rows($$update public.page_content set value = '{}'$$) = 0, 'Cadet updates nothing');

select t.as('00000000-0000-0000-0000-0000000000a3');
select t.ok(t.rows($$update public.page_content set value = '{"title":"BC"}' where key = 'home'$$) = 1,
            'Battalion commander (level 80+) can edit page content');
reset role;

set role anon;
select t.ok((select count(*) from public.page_content) = 2, 'Public sees pages of active schools only');
select t.ok(not exists (select 1 from public.page_content where value->>'title' = 'E'), 'Pending school page hidden');
select t.fails($$insert into public.page_content (school_id, key, value)
                 values ('a0000000-0000-0000-0000-000000000000', 'x', '{}')$$, 'Public cannot write');
reset role;
