-- Approving a deletion request erases the person (20261229040000_erase_person.sql).
-- Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');
\set sa '''a0000000-0000-0000-0000-000000000000'''
\set u1 '''00000000-0000-0000-0000-0000000000a1'''
\set u2 '''00000000-0000-0000-0000-0000000000a2'''
\set u3 '''00000000-0000-0000-0000-0000000000a3'''
\set sai '''00000000-0000-0000-0000-0000000000c1'''
\set r1 '''10000000-0000-0000-0000-0000000000a1'''
\set r2 '''10000000-0000-0000-0000-0000000000a2'''
\set r3 '''10000000-0000-0000-0000-0000000000a3'''
select t.user(:u1, :sa, 'cadet'); select t.user(:u2, :sa, 'cadet'); select t.user(:u3, :sa, 'cadet');
select t.user(:sai, :sa, 'senior_army_instructor');
update auth.users set email = 'jane@example.com' where id = :u1;
update auth.users set email = 'kim.poe@example.com' where id = :u2;
update auth.users set email = 'ann@example.com' where id = :u3;
update public.profiles set full_name = 'DOE, JANE', email = 'jane@example.com', phone = '(561) 222-3333',
  portrait = 'https://cadetcadre.com/files/a0000000-0000-0000-0000-000000000000/media/photos/1_jane.webp' where user_id = :u1;
update public.profiles set full_name = 'POE, KIM', email = 'kim.poe@example.com',
  portrait = 'https://cadetcadre.com/files/a0000000-0000-0000-0000-000000000000/media/photos/2_group.webp' where user_id = :u2;
update public.profiles set full_name = 'SMITH, ANN', email = 'ann@example.com' where user_id = :u3;
insert into public.roster (id, school_id, full_name, position, linked_user_id) values
  (:r1, :sa, 'DOE, JANE', 'Battalion Commander', :u1), (:r2, :sa, 'POE, KIM', 'Battalion XO', :u2),
  (:r3, :sa, 'SMITH, ANN', 'Squad Member', :u3);
-- Two more people, one of them another POE, KIM-like name that must not match.
insert into public.roster (school_id, full_name) values (:sa, 'POE, KIMBERLY'), (:sa, 'SMITH, ANN');

-- Data about everyone.
insert into public.service_hours (school_id, submitted_by, linked_user_id, cadet_name, activity_name, total_hours)
  select :sa, p.user_id, p.user_id, p.full_name, 'Food drive', 2 from public.profiles p where role = 'cadet';
insert into public.uniform_sizes (school_id, key, company, cadet_id, cadet_name, linked_user_id)
  select :sa, id::text, 'Alpha', id, full_name, linked_user_id from public.roster where linked_user_id is not null;
insert into public.attendance (school_id, title, records) values (:sa, 'Drill',
  '{"10000000-0000-0000-0000-0000000000a1":"present","10000000-0000-0000-0000-0000000000a2":"present"}');
insert into public.fundraiser_entries (school_id, company, cadet_id, cadet_name, linked_user_id, amount) values (:sa, 'Alpha', :r2, 'POE, KIM', :u2, 20);
insert into public.admin_log (school_id, type, action, description, user_id, user_full_name, target_id, target_name) values
  (:sa, 'account', 'edit', 'Edited account for DOE, JANE', :sai, 'Boss', :u1, 'DOE, JANE'),
  (:sa, 'roster', 'edit', 'Something', :u2, 'POE, KIM', null, null);
insert into public.orders (school_id, issuer_role, content, issuer, issued_by_uid) values
  (:sa, 'battalion_xo', 'Ask Kim Poe or kim.poe@example.com. POE, KIMBERLY helps.', 'C/LTC POE, KIM', :u2);
insert into public.conversations (id, school_id, participant_user_ids, last_message, last_sender_user_id)
  values ('20000000-0000-0000-0000-000000000001', :sa, array[:u1, :u2]::uuid[], 'secret', :u1);
insert into public.messages (school_id, conversation_id, sender_user_id, text) values
  (:sa, '20000000-0000-0000-0000-000000000001', :u1, 'secret'), (:sa, '20000000-0000-0000-0000-000000000001', :u2, 'mine');
insert into public.contact_messages (name, email, message) values ('Jane', 'JANE@example.com', 'hi'), ('Mary', 'mary-jane@example.com', 'hi');
insert into public.special_teams (school_id, key, name, leadership, commander_uids, commander_emails, member_emails) values
  (:sa, 'raiders', 'Raiders', '[{"name":"DOE, JANE","email":"jane@example.com"},{"name":"POE, KIM","uid":"00000000-0000-0000-0000-0000000000a2"}]',
   array[:u1, :u2]::uuid[], '{jane@example.com,kim.poe@example.com}', '{jane@example.com}');
insert into public.page_content (school_id, key, value) values
  (:sa, 'home', '{"photo":"/files/a0000000-0000-0000-0000-000000000000/media/photos/2_group.webp"}');
insert into public.organizations (id, school_id, template, name, slug)
  select '30000000-0000-0000-0000-000000000001', :sa, template, 'Key Club', 'key-club' from public.org_templates where template <> 'jrotc' limit 1;
select set_config('request.jwt.claims', json_build_object('sub', :u2)::text, false);
insert into public.org_announcements (organization_id, school_id, title) values ('30000000-0000-0000-0000-000000000001', :sa, 'Hello');
insert into public.org_events (organization_id, school_id, title, starts_at) values ('30000000-0000-0000-0000-000000000001', :sa, 'Car wash with Kim Poe', now());
select set_config('request.jwt.claims', '', false);
select t.ok((select author_name from public.org_announcements) = 'POE, KIM', 'Setup: announcement has its author');

-- Nobody signed in can call it.
set role authenticated;
select t.as(:sai);
select t.fails($$select public.erase_person('00000000-0000-0000-0000-0000000000a1')$$, 'Signed-in people cannot erase directly');
select t.fails($$select public.erased_still_present('{}', '{}')$$, 'Nor ask who was erased');
select t.as(:u1);
select public.request_account_deletion('please');
reset role;
select set_config('request.jwt.claims', '', false);

-- ── Account only ──
set role service_role;
create temp table res as select public.erase_person(:u1, false, :sai) r;
reset role;
select t.ok((select r ->> 'found' = 'true' and r -> 'files' = '["a0000000-0000-0000-0000-000000000000/media/photos/1_jane.webp"]'::jsonb from res),
  'The photo is handed over for deletion');
select t.ok(not exists (select 1 from auth.users where id = :u1) and not exists (select 1 from public.profiles where user_id = :u1),
  'Login and profile are gone');
select t.ok((select scope = 'account' and completed_by = :sai and email is null and reason is null and user_id is null from public.deletion_requests),
  'The request is done and keeps no personal data');
select t.ok(not exists (select 1 from public.uniform_sizes where cadet_id = :r1), 'Uniform sizes are gone');
select t.ok((select linked_user_id is null and full_name = 'DOE, JANE' from public.roster where id = :r1), 'The school keeps its roster entry, unlinked');
select t.ok((select count(*) from public.service_hours where cadet_name = 'DOE, JANE' and linked_user_id is null) = 1, 'and service hours, unlinked');
select t.ok((select text is null and deleted from public.messages where sender_user_id = :u1), 'Their messages are blank');
select t.ok((select text from public.messages where sender_user_id = :u2) = 'mine', 'Other people''s messages stay');
select t.ok((select participant_user_ids = array[:u2]::uuid[] and last_message is null from public.conversations), 'They left the conversation');
select t.ok((select array_agg(name) from public.contact_messages) = '{Mary}', 'Contact messages from that exact address only');
select t.ok((select jsonb_array_length(leadership) = 1 and commander_emails = '{kim.poe@example.com}' and member_emails = '{}' from public.special_teams),
  'Off the team lists');
select t.ok(not exists (select 1 from public.admin_log where description ilike '%jane%' or target_name ilike '%jane%'), 'The activity log has no name');

-- ── Everything ──
create temp table res2 as select public.erase_person(:u2, true, :sai) r;
select t.ok((select r ->> 'nameShared' = 'false' and r -> 'files' = '[]'::jsonb from res2), 'A photo the site still shows is kept');
select t.ok(not exists (select 1 from public.roster where id = :r2) and exists (select 1 from public.roster where full_name = 'POE, KIMBERLY'),
  'Only their roster entry is gone');
select t.ok((select records from public.attendance) = '{"10000000-0000-0000-0000-0000000000a1":"present"}', 'Out of attendance');
select t.ok((select amount = 20 and cadet_name = 'Deleted member' and linked_user_id is null from public.fundraiser_entries), 'Money records stay without the person');
select t.ok((select issuer = 'C/LTC Deleted member' and content = 'Ask Deleted member or [deleted]. POE, KIMBERLY helps.' from public.orders),
  'Name and email are gone from text; a longer name is left alone');
select t.ok((select author_name from public.org_announcements) = 'Deleted member', 'Author name on club announcements too');
select t.ok((select title = 'Car wash with Deleted member' and created_by is null from public.org_events), 'and club events');
select t.ok(not exists (select 1 from public.leadership where name = 'POE, KIM'), 'Off the public leadership page');
do $$
declare t text; n int;
begin
  for t in select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' loop
    execute format('select count(*) from public.%I x where x::text ~* ''kim\.poe@|POE, KIM([^B]|$)|Kim Poe''', t) into n;
    if n > 0 then raise exception 'FAIL: % still names the erased person', t; end if;
  end loop;
  raise notice 'ok: no table names the erased person';
end $$;

-- ── Someone with the same name ──
create temp table res3 as select public.erase_person(:u3, true, :sai) r;
select t.ok((select r ->> 'nameShared' = 'true' from res3), 'A shared name is reported');
select t.ok(not exists (select 1 from public.roster where id = :r3) and (select count(*) from public.roster where full_name = 'SMITH, ANN') = 1,
  'and the other person is untouched');

-- ── After a backup is restored ──
select t.ok((public.erase_person(:u1) ->> 'found') = 'false', 'Erasing again does nothing');
insert into auth.users (id, email) values (:u2, 'kim.poe@example.com');
insert into public.profiles (user_id, school_id, full_name, email) values (:u2, :sa, 'POE, KIM', 'kim.poe@example.com');
insert into public.roster (id, school_id, full_name) values (:r2, :sa, 'POE, KIM');
select t.ok(public.erased_still_present(array[:u1, :u2]::uuid[], array[:r2]::uuid[]) = array[:u2, :r2]::uuid[], 'Finds who came back');
select public.erase_person(:u2, true, null, array[:r2]::uuid[]);
select t.ok(public.erased_still_present(array[:u1, :u2]::uuid[], array[:r2]::uuid[]) = '{}', 'and erases them again');
