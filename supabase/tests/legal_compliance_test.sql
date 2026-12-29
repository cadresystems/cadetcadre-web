-- Terms acceptance record, contact opt-in, account deletion requests.
-- Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'cadet');
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 'cadet');
select t.user('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');
update public.profiles set email = 'cadet1@example.com' where user_id = '00000000-0000-0000-0000-0000000000a1';

-- ── Terms acceptance ────────────────────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.fails($$update public.profiles set tos_accepted_at = now() where user_id = auth.uid()$$,
  'Nobody writes tos_accepted_at directly');
update public.profiles
   set extra = extra || '{"tosAccepted": true, "tosVersion": "2.0", "tosAcceptedAt": "1999-01-01T00:00:00Z"}'
 where user_id = auth.uid();
select t.ok((select tos_accepted_at > now() - interval '1 minute' and tos_version = '2.0'
               from public.profiles where user_id = auth.uid()),
  'Agreeing stamps the database time, not the browser''s');
select t.ok((select count(*) from public.terms_acceptances) = 1, 'Agreeing adds a history row the person can see');
update public.profiles set bio = 'hello' where user_id = auth.uid();
select t.ok((select count(*) from public.terms_acceptances) = 1, 'Other profile edits record no new agreement');
update public.profiles
   set extra = extra || '{"tosVersion": "3.0", "tosAcceptedAt": "2026-12-09T00:00:00Z"}'
 where user_id = auth.uid();
select t.ok((select tos_version from public.profiles where user_id = auth.uid()) = '3.0'
            and (select count(*) from public.terms_acceptances) = 2, 'A new version is recorded again');

select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok((select count(*) from public.terms_acceptances) = 0, 'Others'' agreements are private');

select t.as('00000000-0000-0000-0000-0000000000c1');
update public.profiles set extra = extra || '{"tosAccepted": true, "tosVersion": "2.0"}'
 where user_id = '00000000-0000-0000-0000-0000000000a2';
select t.ok((select tos_accepted_at is null from public.profiles where user_id = '00000000-0000-0000-0000-0000000000a2'),
  'A manager setting the flag on someone else is not that person agreeing');
reset role;

-- ── Contact opt-in ──────────────────────────────────────────────────────────
insert into public.contact_messages (name, email, topic, message, updates_opt_in, updates_product)
values ('Pat', 'pat@example.com', 'clubcadre', 'Sign me up', true, 'clubcadre');
select t.fails($$insert into public.contact_messages (name, email, message, updates_opt_in) values ('Pat', 'p@example.com', 'hello', true)$$,
  'An opt-in names the product');
select t.ok((select count(*) from public.contact_messages where not updates_opt_in) = 0
            and (select column_default from information_schema.columns
                  where table_name = 'contact_messages' and column_name = 'updates_opt_in') = 'false',
  'Opt-in is off unless asked for');

-- ── Deletion requests ───────────────────────────────────────────────────────
set role anon;
select t.fails($$select public.request_account_deletion()$$, 'Visitors cannot request deletions');
reset role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.fails($$insert into public.deletion_requests (user_id) values (auth.uid())$$, 'No direct inserts');
select public.request_account_deletion('Leaving the program');
select public.request_account_deletion('again');
select t.ok((select count(*) from public.deletion_requests where completed_at is null) = 1, 'One open request per account');
select t.ok((select email from public.deletion_requests) = 'cadet1@example.com', 'The request keeps the email');
select t.fails($$select public.complete_deletion_request((select id from public.deletion_requests))$$,
  'A cadet cannot mark their own request done');
select public.cancel_account_deletion();
select t.ok((select count(*) from public.deletion_requests) = 0, 'The person can withdraw an open request');
select public.request_account_deletion(null);

select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok((select count(*) from public.deletion_requests) = 0, 'Other cadets cannot see the request');
select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok((select count(*) from public.deletion_requests) = 0, 'Another school cannot see the request');
select t.fails($$select public.complete_deletion_request('00000000-0000-0000-0000-000000000000')$$, 'Unknown request');
reset role;

-- The school's own instructor can see and process it (remove_members).
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000c1');
select t.ok((select count(*) from public.deletion_requests) = 1, 'The school''s instructor sees the request');
reset role;

select t.as('00000000-0000-0000-0000-0000000000aa');
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select t.ok((select count(*) from public.deletion_requests) = 1, 'Platform admins see requests');
reset role;

-- Deleting the account completes the request and keeps only that it happened.
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a1';
select t.ok((select completed_at is not null and user_id is null and email is null and reason is null
               from public.deletion_requests), 'Deleting the account completes the request');
select t.ok((select count(*) from public.terms_acceptances where user_id = '00000000-0000-0000-0000-0000000000a1') = 0,
  'The terms history goes with the account');

-- Marking done by hand.
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a2');
select public.request_account_deletion(null);
select t.as('00000000-0000-0000-0000-0000000000c1');
select public.complete_deletion_request((select id from public.deletion_requests where completed_at is null));
select t.ok((select count(*) from public.deletion_requests where completed_at is null) = 0, 'The instructor marks it done');
reset role;
