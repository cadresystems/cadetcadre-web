-- Contact page messages. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active');
select t.user('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');

-- The Worker writes with the service role (superuser here).
insert into public.contact_messages (name, email, topic, message) values ('Pat', 'pat@example.com', 'pricing', 'How much?');
select t.fails($$insert into public.contact_messages (name, email, topic, message) values ('Pat', 'pat@example.com', 'spam', 'x')$$,
  'Unknown topic is refused');

set role anon;
select t.fails($$insert into public.contact_messages (name, email, message) values ('A', 'a@example.com', 'hi')$$,
  'Visitors cannot write messages directly');
select t.fails($$select * from public.contact_messages$$, 'Visitors cannot read messages');
reset role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000c1');
select t.ok((select count(*) from public.contact_messages) = 0, 'A school instructor cannot read messages');
select t.ok(t.rows($$update public.contact_messages set handled_at = now()$$) = 0, 'A school instructor cannot mark messages handled');
select t.as('00000000-0000-0000-0000-0000000000aa');
select t.ok((select count(*) from public.contact_messages) = 1, 'Platform admin reads messages');
select t.ok(t.rows($$update public.contact_messages set handled_at = now(), handled_by = auth.uid()$$) = 1, 'Platform admin marks a message handled');
select t.fails($$update public.contact_messages set message = 'edited'$$, 'Nobody edits the message itself');
reset role;
