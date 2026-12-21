-- Roster & personnel tables. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

-- ── Seed (as superuser) ─────────────────────────────────────────────────────
insert into public.districts (id, name) values ('d1000000-0000-0000-0000-000000000000', 'District One');
insert into public.schools (id, slug, name, district_id, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'd1000000-0000-0000-0000-000000000000', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', null, 'active'),
  ('e0000000-0000-0000-0000-000000000000', 'school-e', 'School E', null, 'pending');

-- School A
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 's1_adjutant');
select t.user('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 'company_commander', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-000000000000', 'company_s1_assistant', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a5', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a6', 'a0000000-0000-0000-0000-000000000000', 'company_xo', 'Bravo');
select t.user('00000000-0000-0000-0000-0000000000a7', 'a0000000-0000-0000-0000-000000000000', 's5_public_affairs');
select t.user('00000000-0000-0000-0000-0000000000a8', 'a0000000-0000-0000-0000-000000000000', 'squad_leader', 'Alpha', false);
-- School B
-- Ticked for these tests (not in the starting permissions).
select t.grant('a0000000-0000-0000-0000-000000000000', 's1_adjutant', 'take_attendance', 'view_activity_log');
select t.user('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-0000000000b2', 'b0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
-- District viewer
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000d1');
-- A JROTC district account (DAI); plain district admins can't read JROTC data.
insert into public.district_members (user_id, district_id, role) values
  ('00000000-0000-0000-0000-0000000000d1', 'd1000000-0000-0000-0000-000000000000', 'jrotc_district');

insert into public.roster (id, school_id, full_name, company, rank, position, linked_user_id) values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'ALPHA ONE', 'Alpha', 'C/PVT', null, null),
  ('a1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'ALPHA CO', 'Alpha', 'C/CPT', 'Company Commander', '00000000-0000-0000-0000-0000000000a3'),
  ('a1000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000000', 'BRAVO ONE', 'Bravo', 'C/PVT', null, null),
  ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000000', 'B ALPHA', 'Alpha', 'C/PVT', null, null),
  -- Battalion commanders: leadership fills itself from these (and instructors from the SAI accounts).
  ('a1000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000000', 'A BC', null, 'C/LTC', 'Battalion Commander', null),
  ('b1000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000000', 'B BC', null, 'C/LTC', 'Battalion Commander', null),
  ('e1000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000000', 'E BC', null, 'C/LTC', 'Battalion Commander', null);
insert into public.admin_log (school_id, type, description, user_id) values
  ('b0000000-0000-0000-0000-000000000000', 'manual', 'B log', '00000000-0000-0000-0000-0000000000b1');
insert into public.cadet_yearly_history (school_id, roster_id, cadet_name, company, school_year) values
  ('a0000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000001', 'ALPHA ONE', 'Alpha', '2025-2026'),
  ('a0000000-0000-0000-0000-000000000000', 'a1000000-0000-0000-0000-000000000003', 'BRAVO ONE', 'Bravo', '2025-2026');

-- ── Cadet numbers ───────────────────────────────────────────────────────────
select t.ok((select array_agg(cadet_number order by cadet_number) from public.roster
             where school_id = 'a0000000-0000-0000-0000-000000000000') = '{1,2,3,4}',
            'Cadet numbers count up per school');
select t.ok((select cadet_number from public.roster where id = 'b1000000-0000-0000-0000-000000000001') = 1,
            'Each school has its own cadet numbers');

set role authenticated;

-- ── Staff (S1 adjutant, level 70) ───────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok((select count(*) from public.roster) = 4, 'S1 sees only own school roster');
insert into public.roster (full_name, company, cadet_number) values ('NEW CADET', 'Bravo', 999);
select t.ok((select cadet_number from public.roster where full_name = 'NEW CADET') = 5,
            'Client cannot pick a cadet number; next one is assigned');
select t.fails($$update public.roster set cadet_number = 50 where full_name = 'NEW CADET'$$,
               'Client cannot change a cadet number');
delete from public.roster where full_name = 'NEW CADET';
insert into public.roster (full_name, company) values ('AFTER DELETE', 'Bravo');
select t.ok((select cadet_number from public.roster where full_name = 'AFTER DELETE') = 6,
            'Cadet numbers are never reused');
select t.ok(t.rows($$update public.roster set secondary_position = 'Drill Team', sync_master = 'roster'
                     where id = 'a1000000-0000-0000-0000-000000000001'$$) = 1,
            'Staff edits secondary position and sync master');
select t.fails($$update public.roster set sync_master = 'nope'$$, 'sync_master only takes roster or portal');
select t.fails($$update public.roster set school_id = 'b0000000-0000-0000-0000-000000000000'$$,
               'Cannot move a roster entry to another school');
select t.ok(public.roster_assign_cadet_numbers() = 0, 'Backfill has nothing to number');

-- changelog and pending actions
insert into public.roster_changelog (roster_id, cadet_name, changes)
values ('a1000000-0000-0000-0000-000000000001', 'ALPHA ONE', '{"rank":{"from":"C/PVT","to":"C/PFC"}}');
select t.ok((select changed_by from public.roster_changelog limit 1) = '00000000-0000-0000-0000-0000000000a2',
            'Changelog records who changed it');
select t.fails($$insert into public.roster_changelog (cadet_name, changed_by)
                 values ('X', '00000000-0000-0000-0000-0000000000a1')$$, 'Cannot write changelog as someone else');
select t.fails($$update public.roster_changelog set cadet_name = 'X'$$, 'Changelog cannot be edited');
select t.fails($$delete from public.roster_changelog$$, 'Changelog cannot be deleted');

-- form tracker
insert into public.form_events (id, title, due_date, scope) values
  ('f0000000-0000-0000-0000-000000000001', 'Permission slip', now() + interval '7 days', 'battalion');
insert into public.form_submissions (event_id, roster_id, cadet_name, company) values
  ('f0000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'ALPHA ONE', 'Alpha'),
  ('f0000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002', 'ALPHA CO', 'Alpha'),
  ('f0000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000003', 'BRAVO ONE', 'Bravo');
select t.ok((select total_cadets from public.form_events where id = 'f0000000-0000-0000-0000-000000000001') = 3,
            'total_cadets follows submissions');
select t.fails($$insert into public.form_submissions (event_id, roster_id, cadet_name, company)
                 values ('f0000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'DUP', 'Alpha')$$,
               'One submission per cadet per event');
select t.fails($$update public.form_events set total_cadets = 99$$, 'Client cannot set total_cadets');

-- attendance
insert into public.attendance (id, title, type, date) values
  ('c0000000-0000-0000-0000-000000000001', 'Drill practice', 'Practice', '2026-12-01');

-- admin log
insert into public.admin_log (type, action, description) values ('manual', 'note', 'A log');
select t.ok((select count(*) from public.admin_log) = 1, 'Staff sees only own school log');
select t.fails($$insert into public.admin_log (description, user_id) values ('fake', '00000000-0000-0000-0000-0000000000a1')$$,
               'Cannot write a log entry as someone else');
select t.fails($$update public.admin_log set description = 'x'$$, 'Log cannot be edited');

-- leadership and instructors fill themselves (roster, instructor accounts); nobody writes them
select t.fails($$insert into public.instructors (key, type, name) values ('ai', 'AI', 'X')$$,
               'S1 cannot write instructors');
select t.fails($$update public.leadership set rank = 'C/LTC' where key = 'battalion_commander'$$,
               'S1 cannot write leadership');

-- history needs Edit member records at battalion level
insert into public.cadet_yearly_history (cadet_name, school_year) values ('X', '2025-2026');
select t.ok(t.rows($$delete from public.cadet_yearly_history where cadet_name = 'X'$$) = 1,
            'S1 (Edit member records) writes yearly history');
select t.ok((select count(*) from public.cadet_yearly_history) = 2, 'S1 (Edit member records) reads all history');

-- ── SAI (admin, 100) ────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok((select count(*) from public.cadet_yearly_history) = 2, 'Admin reads all own school history');
insert into public.cadet_yearly_history (roster_id, cadet_name, company, school_year)
values ('a1000000-0000-0000-0000-000000000002', 'ALPHA CO', 'Alpha', '2024-2025');
select t.ok(t.rows($$update public.cadet_yearly_history set awards = 'Honor' where school_year = '2024-2025'$$) = 1,
            'Admin edits history');
select t.fails($$insert into public.instructors (key, type, name) values ('ai', 'AI', 'A AI')$$,
               'Admin cannot type instructors in (they come from accounts)');
select t.ok((select count(*) from public.instructors where school_id = 'a0000000-0000-0000-0000-000000000000') = 1, 'Instructor account listed');

-- ── Company commander, Alpha (55) ───────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a3');
select t.ok((select count(*) from public.cadet_yearly_history) = 2, 'Commander reads own company history only');
select t.ok((select count(*) from public.form_submissions) = 2, 'Commander sees own company submissions only');
select t.ok(t.rows($$update public.form_submissions set status = 'turned_in', turned_in_at = now()
                     where cadet_name = 'ALPHA ONE'$$) = 1, 'Commander marks own company submission');
select t.ok(t.rows($$update public.form_submissions set notes = 'x' where cadet_name = 'BRAVO ONE'$$) = 0,
            'Commander cannot touch another company''s submission');
select t.ok(t.rows($$delete from public.form_submissions$$) = 0, 'Commander cannot delete submissions');
select t.ok(t.rows($$update public.roster set rank = 'C/PFC' where id = 'a1000000-0000-0000-0000-000000000001'$$) = 0,
            'Commander without Edit member records cannot edit cadets');
select t.grant('a0000000-0000-0000-0000-000000000000', 'company_commander', 'edit_members');
select t.ok(t.rows($$update public.roster set rank = 'C/PFC' where id = 'a1000000-0000-0000-0000-000000000001'$$) = 1,
            'Commander with Edit member records edits own company cadet');
select t.fails($$update public.roster set rank = 'C/MAJ' where id = 'a1000000-0000-0000-0000-000000000002'$$,
               'Commander cannot change rank on own roster entry');
select t.ok(t.rows($$delete from public.roster where id = 'a1000000-0000-0000-0000-000000000001'$$) = 0,
            'Commander cannot delete roster entries');
insert into public.roster_pending_actions (roster_id, cadet_name, cadet_company)
values ('a1000000-0000-0000-0000-000000000001', 'ALPHA ONE', 'Alpha');
select t.ok((select count(*) from public.roster_pending_actions) = 0, 'Commander cannot read the review queue');
select t.fails($$insert into public.roster_pending_actions (cadet_name, status) values ('X', 'approved')$$,
               'Requests must start as pending');
select t.fails($$update public.leadership set quote = 'Lead on' where key = 'battalion_commander'$$,
               'Commander cannot write leadership');
insert into public.form_events (title, scope, company) values ('Alpha slip', 'company', 'Alpha');
select t.ok((select count(*) from public.attendance) = 1, 'Command reads attendance');
select t.ok(t.rows($$update public.attendance set records = '{"a1000000-0000-0000-0000-000000000001":"present"}'$$) = 1,
            'Command marks attendance records');
select t.fails($$update public.attendance set title = 'Renamed'$$, 'Command cannot rename an attendance session');
select t.fails($$insert into public.attendance (title) values ('x')$$, 'Command cannot create attendance sessions');
select t.ok((select count(*) from public.admin_log) = 0, 'Commander cannot read the activity log');
insert into public.admin_log (type, description) values ('roster', 'Commander action');

-- ── Company XO, Bravo (50) ──────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a6');
select t.fails($$insert into public.leadership (key, name) values ('xo_bravo', 'X')$$,
               'Company XO (50) cannot write leadership');
select t.ok((select count(*) from public.form_submissions) = 1, 'Bravo XO sees Bravo submissions only');

-- ── Company S1 assistant, Alpha (35) ────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a4');
select t.ok((select count(*) from public.form_events) = 2, 'Assistant (35) reads form events');
select t.fails($$insert into public.form_events (title) values ('x')$$, 'Assistant cannot create form events');
select t.ok(t.rows($$update public.form_events set archived = true where title = 'Alpha slip'$$) = 1,
            'Assistant can update form events');
insert into public.form_submissions (event_id, roster_id, cadet_name, company)
select id, 'a1000000-0000-0000-0000-000000000001', 'ALPHA ONE', 'Alpha' from public.form_events where title = 'Alpha slip';
select t.fails($$insert into public.form_submissions (event_id, roster_id, cadet_name, company)
                 values ('f0000000-0000-0000-0000-000000000001', null, 'X', 'Bravo')$$,
               'Assistant cannot add submissions for another company');
select t.ok((select count(*) from public.attendance) = 1, 'Assistant (View attendance reports) reads attendance');
insert into public.roster_changelog (cadet_name, changes) values ('ALPHA ONE', '{}');
select t.ok((select count(*) from public.roster_changelog) = 0, 'Assistant writes but cannot read changelog');

-- ── Cadet (1) ───────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.ok((select count(*) from public.form_events) = 0, 'Cadet cannot read form events');
select t.ok((select count(*) from public.form_submissions) = 0, 'Cadet cannot read submissions');
select t.ok((select count(*) from public.cadet_yearly_history) = 0, 'Cadet cannot read history');
select t.fails($$insert into public.admin_log (description) values ('x')$$, 'Cadet cannot write the log');
select t.fails($$insert into public.roster_changelog (cadet_name) values ('x')$$, 'Cadet cannot write the changelog');
select t.fails($$insert into public.leadership (key, name) values ('x', 'x')$$, 'Cadet cannot write leadership');
select t.ok((select count(*) from public.leadership) = 2, 'Cadet reads own school leadership (BC + Alpha CO)');
select t.ok((select count(*) from public.fallen_heroes) = 0, 'Cadet reads fallen heroes (none yet)');
select t.fails($$insert into public.fallen_heroes (name) values ('x')$$, 'Cadet cannot add fallen heroes');

-- Direct messages
insert into public.conversations (id, participant_user_ids) values
  ('cc000000-0000-0000-0000-000000000001', array['00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000a3']::uuid[]);
insert into public.messages (conversation_id, text) values ('cc000000-0000-0000-0000-000000000001', 'Hello sir');
select t.fails($$insert into public.conversations (participant_user_ids)
                 values (array['00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000b2']::uuid[])$$,
               'Cannot start a conversation with another school''s account');
select t.fails($$insert into public.conversations (participant_user_ids)
                 values (array['00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3']::uuid[])$$,
               'Creator must be a participant');
select t.fails($$update public.conversations set participant_user_ids = array['00000000-0000-0000-0000-0000000000a5']::uuid[]$$,
               'Participants cannot be changed');
select t.fails($$insert into public.messages (conversation_id, text, sender_user_id)
                 values ('cc000000-0000-0000-0000-000000000001', 'x', '00000000-0000-0000-0000-0000000000a3')$$,
               'Cannot send as someone else');
select t.fails($$delete from public.messages$$, 'Messages cannot be deleted');

select t.as('00000000-0000-0000-0000-0000000000a3');
select t.ok((select count(*) from public.messages) = 1, 'Other participant reads the message');
select t.ok(t.rows($$update public.messages set deleted = true$$) = 0, 'Only the sender edits a message');
select t.ok(t.rows($$update public.conversations set last_message = 'Hi'$$) = 1, 'Participant updates last message');

select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok((select count(*) from public.conversations) = 0, 'Non-participant (even admin) cannot read a conversation');
select t.fails($$insert into public.messages (conversation_id, text) values ('cc000000-0000-0000-0000-000000000001', 'x')$$,
               'Non-participant cannot post');

-- ── Unapproved account ──────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a8');
select t.ok((select count(*) from public.roster) = 0, 'Unapproved account reads no roster');
select t.fails($$insert into public.conversations (participant_user_ids)
                 values (array['00000000-0000-0000-0000-0000000000a8', '00000000-0000-0000-0000-0000000000a5']::uuid[])$$,
               'Unapproved account cannot start a conversation');

-- ── School B admin: isolation ───────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok((select count(*) from public.form_events) = 0, 'B admin sees no School A form events');
select t.ok((select count(*) from public.form_submissions) = 0, 'B admin sees no School A submissions');
select t.ok((select count(*) from public.cadet_yearly_history) = 0, 'B admin sees no School A history');
select t.ok((select count(*) from public.admin_log) = 1, 'B admin sees only School B log');
select t.ok((select count(*) from public.roster_changelog) = 0, 'B admin sees no School A changelog');
select t.ok((select count(*) from public.roster_pending_actions) = 0, 'B admin sees no School A requests');
select t.ok((select count(*) from public.attendance) = 0, 'B admin sees no School A attendance');
select t.fails($$update public.leadership set name = 'hacked' where school_id = 'a0000000-0000-0000-0000-000000000000'$$,
               'B admin cannot edit School A leadership');
select t.fails($$delete from public.instructors where school_id = 'a0000000-0000-0000-0000-000000000000'$$,
               'B admin cannot delete School A instructors');
select t.fails($$insert into public.form_submissions (event_id, cadet_name, company)
                 values ('f0000000-0000-0000-0000-000000000001', 'X', 'Alpha')$$,
               'B admin cannot attach a submission to a School A event');
select t.fails($$insert into public.leadership (school_id, key, name)
                 values ('a0000000-0000-0000-0000-000000000000', 'x', 'x')$$,
               'B admin cannot write School A leadership');
select t.ok(public.roster_assign_cadet_numbers() = 0, 'B admin backfill only touches School B');

-- ── District viewer ─────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000d1');
select t.ok((select count(*) from public.form_events) = 2, 'District reads its schools'' form events');
select t.ok((select count(*) from public.admin_log where school_id = 'a0000000-0000-0000-0000-000000000000') = 2,
            'District reads its schools'' activity log');
select t.ok((select count(*) from public.admin_log where school_id = 'b0000000-0000-0000-0000-000000000000') = 0,
            'District cannot read a school outside the district');
select t.ok(t.rows($$update public.attendance set notes = 'x'$$) = 0, 'District is read-only');
select t.fails($$select public.roster_assign_cadet_numbers()$$, 'District cannot number cadets');
reset role;

-- ── Public ──────────────────────────────────────────────────────────────────
set role anon;
select t.ok((select count(*) from public.public_leadership('a0000000-0000-0000-0000-000000000000')) = 2, 'Public sees leadership of an active school');
select t.ok((select count(*) from public.public_leadership('e0000000-0000-0000-0000-000000000000')) = 0, 'Pending school leadership hidden');
select t.fails($$select count(*) from public.leadership$$, 'Public reads leadership only through public_leadership()');
select t.ok((select count(*) from public.instructors) = 2, 'Public sees instructors');
select t.fails($$select count(*) from public.roster_changelog$$, 'Public cannot read the changelog');
select t.fails($$select count(*) from public.admin_log$$, 'Public cannot read the log');
select t.fails($$select count(*) from public.form_events$$, 'Public cannot read form events');
select t.fails($$insert into public.leadership (school_id, key) values ('a0000000-0000-0000-0000-000000000000', 'x')$$,
               'Public cannot write leadership');
reset role;

-- ── Cascades ────────────────────────────────────────────────────────────────
delete from public.roster where id = 'a1000000-0000-0000-0000-000000000003';
select t.ok((select total_cadets from public.form_events where id = 'f0000000-0000-0000-0000-000000000001') = 2,
            'Deleting a cadet removes their submissions and updates the count');
select t.ok((select roster_id from public.cadet_yearly_history where cadet_name = 'BRAVO ONE') is null,
            'History is kept when a cadet is deleted');
