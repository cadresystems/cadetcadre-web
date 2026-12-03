-- Communication & calendar tables. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');

-- School A
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 's3_operations');
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 's5_public_affairs');
select t.user('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 'company_commander', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-000000000000', 'company_commander', 'Bravo');
select t.user('00000000-0000-0000-0000-0000000000a5', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a6', 'a0000000-0000-0000-0000-000000000000', 'battalion_commander');
select t.user('00000000-0000-0000-0000-0000000000a7', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-0000000000a8', 'a0000000-0000-0000-0000-000000000000', 'squad_member', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a9', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha', false);
update public.profiles set position = 'Platoon Sergeant' where user_id = '00000000-0000-0000-0000-0000000000a5';
-- School B
select t.user('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 's3_operations');

set role authenticated;

-- ── announcements ───────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a1');  -- A staff (70)
insert into public.announcements (content, issuer_uid, issuer_level)
  values ('Staff broadcast', '00000000-0000-0000-0000-0000000000a1', 70);
select t.ok((select school_id from public.announcements where content = 'Staff broadcast')
            = 'a0000000-0000-0000-0000-000000000000', 'Staff posts a broadcast; school_id defaults to own school');
select t.fails($$insert into public.announcements (content, issuer_uid, issuer_level)
                 values ('x', '00000000-0000-0000-0000-0000000000a1', 95)$$, 'Cannot claim a higher issuer level');
select t.fails($$insert into public.announcements (content, issuer_uid, issuer_level)
                 values ('x', '00000000-0000-0000-0000-0000000000a6', 70)$$, 'Cannot post as someone else');
select t.fails($$insert into public.announcements (school_id, content, issuer_uid, issuer_level)
                 values ('b0000000-0000-0000-0000-000000000000', 'x', '00000000-0000-0000-0000-0000000000a1', 70)$$,
               'Cannot post into another school');
select t.fails($$update public.announcements set content = 'edited'$$, 'Announcements cannot be edited');

select t.as('00000000-0000-0000-0000-0000000000a6');  -- BC (90)
insert into public.announcements (content, issuer_uid, issuer_level)
  values ('BC broadcast', '00000000-0000-0000-0000-0000000000a6', 90);

select t.as('00000000-0000-0000-0000-0000000000a5');  -- cadet
select t.fails($$insert into public.announcements (content, issuer_uid, issuer_level)
                 values ('x', '00000000-0000-0000-0000-0000000000a5', 1)$$, 'Cadet cannot broadcast');
select t.ok((select count(*) from public.announcements) = 2, 'Cadet reads announcements');

select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok(t.rows($$delete from public.announcements where content = 'BC broadcast'$$) = 0,
            'Staff cannot delete a superior''s broadcast');
select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok(t.rows($$delete from public.announcements$$) = 0, 'Other school cannot delete');
select t.as('00000000-0000-0000-0000-0000000000a6');
select t.ok(t.rows($$delete from public.announcements where content = 'Staff broadcast'$$) = 1,
            'BC deletes a staff broadcast');
reset role;

set role anon;
select t.ok((select count(*) from public.announcements) = 1, 'Public reads announcements');
select t.fails($$insert into public.announcements (content, issuer_level) values ('x', 0)$$, 'Public cannot post');
reset role;

-- ── company_announcements ───────────────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a3');  -- Alpha CC
insert into public.company_announcements (company, content, issuer_uid, issuer_level)
  values ('Alpha', 'Alpha post', '00000000-0000-0000-0000-0000000000a3', 55);
select t.fails($$insert into public.company_announcements (company, content, issuer_uid, issuer_level)
                 values ('Bravo', 'x', '00000000-0000-0000-0000-0000000000a3', 55)$$,
               'Company commander cannot post to another company');
select t.as('00000000-0000-0000-0000-0000000000a1');  -- staff
insert into public.company_announcements (company, content, issuer_uid, issuer_level)
  values ('Bravo', 'Staff to Bravo', '00000000-0000-0000-0000-0000000000a1', 70);
select t.as('00000000-0000-0000-0000-0000000000a5');  -- cadet
select t.fails($$insert into public.company_announcements (company, content, issuer_uid, issuer_level)
                 values ('Alpha', 'x', '00000000-0000-0000-0000-0000000000a5', 1)$$, 'Cadet cannot post to company');
select t.ok((select count(*) from public.company_announcements) = 2, 'Cadet reads company posts');
select t.ok(t.rows($$delete from public.company_announcements$$) = 0, 'Cadet cannot delete company posts');
select t.as('00000000-0000-0000-0000-0000000000a9');  -- unapproved
select t.ok((select count(*) from public.company_announcements) = 0, 'Unapproved account reads no company posts');
select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok((select count(*) from public.company_announcements) = 0, 'Other school reads no company posts');
select t.as('00000000-0000-0000-0000-0000000000a3');
select t.ok(t.rows($$delete from public.company_announcements where content = 'Alpha post'$$) = 1,
            'Author deletes own company post');
select t.ok(t.rows($$delete from public.company_announcements$$) = 0, 'Author cannot delete staff''s post');
reset role;

set role anon;
select t.fails($$select * from public.company_announcements$$, 'Public cannot read company posts');
reset role;

-- ── form_responses / poll_votes ─────────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a5');  -- cadet
insert into public.form_responses (announcement_id, answers)
  values ('11111111-1111-1111-1111-111111111111', '{"q1":"yes"}');
select t.ok((select key from public.form_responses)
            = '11111111-1111-1111-1111-111111111111_00000000-0000-0000-0000-0000000000a5',
            'Form response key is announcementId_userId');
select t.fails($$insert into public.form_responses (announcement_id, answers)
                 values ('11111111-1111-1111-1111-111111111111', '{}')$$, 'Only one response per form');
select t.fails($$insert into public.form_responses (announcement_id, user_id)
                 values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-0000000000a8')$$,
               'Cannot respond for someone else');
select t.fails($$update public.form_responses set answers = '{}'$$, 'Responses are immutable');
select t.fails($$delete from public.form_responses$$, 'Responses cannot be deleted');
insert into public.poll_votes (poll_id, option_ids, voter_name)
  values ('11111111-1111-1111-1111-111111111111', '{o1}', 'Cadet');
select t.fails($$insert into public.poll_votes (poll_id, option_ids)
                 values ('11111111-1111-1111-1111-111111111111', '{o2}')$$, 'Only one vote per poll');
select t.fails($$update public.poll_votes set option_ids = '{o2}'$$, 'Votes cannot be changed');

select t.as('00000000-0000-0000-0000-0000000000a8');  -- squad member
insert into public.form_responses (announcement_id, answers)
  values ('11111111-1111-1111-1111-111111111111', '{"q1":"no"}');
select t.ok((select count(*) from public.form_responses) = 1, 'Members see only their own form response');
select t.ok((select count(*) from public.poll_votes) = 1, 'Members see poll votes (results)');
select t.as('00000000-0000-0000-0000-0000000000a3');  -- CC (45+)
select t.ok((select count(*) from public.form_responses) = 2, 'Command reads all form responses');
select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok((select count(*) from public.form_responses) = 0 and (select count(*) from public.poll_votes) = 0,
            'Other school sees no responses or votes');

-- ── events / leadership_calendar ────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a1');  -- staff
insert into public.events (title, date, created_by_uid)
  values ('Drill meet', '2026-12-10', '00000000-0000-0000-0000-0000000000a1');
insert into public.leadership_calendar (title, date, scope, company, created_by_uid)
  values ('Alpha planning', '2026-12-11', 'company', 'Alpha', '00000000-0000-0000-0000-0000000000a1');
select t.fails($$update public.events set school_id = 'b0000000-0000-0000-0000-000000000000'$$,
               'Cannot move an event to another school');
select t.ok(t.rows($$update public.events set location = 'Gym'$$) = 1, 'Staff edits events');

select t.as('00000000-0000-0000-0000-0000000000a3');  -- CC
select t.fails($$insert into public.events (title, date, created_by_uid)
                 values ('x', '2026-12-12', '00000000-0000-0000-0000-0000000000a3')$$, 'Command cannot add public events');
select t.ok(t.rows($$update public.events set location = 'Field'$$) = 0, 'Command cannot edit staff''s event');
select t.ok((select count(*) from public.leadership_calendar) = 1, 'Command reads the leadership calendar');
select t.fails($$insert into public.leadership_calendar (title, date, created_by_uid)
                 values ('x', '2026-12-12', '00000000-0000-0000-0000-0000000000a3')$$,
               'Command cannot add leadership events');

select t.as('00000000-0000-0000-0000-0000000000a5');  -- cadet
select t.ok((select count(*) from public.events) = 1, 'Cadet reads public events');
select t.ok((select count(*) from public.leadership_calendar) = 0, 'Cadet cannot read the leadership calendar');

select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok(t.rows($$update public.events set title = 'hacked'$$) = 0, 'Other school cannot edit events');
select t.ok((select count(*) from public.leadership_calendar) = 0, 'Other school cannot read leadership calendar');
reset role;

set role anon;
select t.ok((select count(*) from public.events) = 1, 'Public reads events');
select t.fails($$select * from public.leadership_calendar$$, 'Public cannot read leadership calendar');
reset role;

-- ── leadership_tasks ────────────────────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a3');  -- Alpha CC
insert into public.leadership_tasks (title, is_assigned, created_by_uid)
  values ('Personal', false, '00000000-0000-0000-0000-0000000000a3');
select t.fails($$insert into public.leadership_tasks (title, is_assigned, created_by_uid)
                 values ('x', true, '00000000-0000-0000-0000-0000000000a3')$$, 'Command cannot create assigned tasks');
select t.ok(t.rows($$update public.leadership_tasks set completed = true where title = 'Personal'$$) = 1,
            'Creator completes own personal task');
select t.fails($$update public.leadership_tasks set is_assigned = true where title = 'Personal'$$,
               'Creator cannot turn a personal task into an assigned one');

select t.as('00000000-0000-0000-0000-0000000000a1');  -- staff
insert into public.leadership_tasks (title, is_assigned, assigned_companies, assigned_positions, created_by_uid)
  values ('Turn in rosters', true, '{Alpha}', '{}', '00000000-0000-0000-0000-0000000000a1');

select t.as('00000000-0000-0000-0000-0000000000a3');  -- Alpha CC
select public.set_leadership_task_company_done(
  (select id from public.leadership_tasks where title = 'Turn in rosters'), 'Alpha', true);
select t.ok((select completed_by_company->>'Alpha' from public.leadership_tasks where title = 'Turn in rosters') = 'true',
            'Assignee ticks their company');
select t.fails($$select public.set_leadership_task_company_done(
                 (select id from public.leadership_tasks where title = 'Turn in rosters'), 'Bravo', true)$$,
               'Assignee cannot tick another company');
select t.fails($$update public.leadership_tasks set title = 'x' where title = 'Turn in rosters'$$,
               'Assignee cannot edit an assigned task');

select t.as('00000000-0000-0000-0000-0000000000a4');  -- Bravo CC, not assigned
select t.fails($$select public.set_leadership_task_company_done(
                 (select id from public.leadership_tasks where title = 'Turn in rosters'), 'Bravo', true)$$,
               'Unassigned company cannot tick the task');
select t.ok(t.rows($$delete from public.leadership_tasks$$) = 0, 'Command cannot delete tasks');

select t.as('00000000-0000-0000-0000-0000000000a1');  -- staff
select public.set_leadership_task_company_done(
  (select id from public.leadership_tasks where title = 'Turn in rosters'), 'Bravo', true);
select t.ok((select completed_by_company from public.leadership_tasks where title = 'Turn in rosters')
            = '{"Alpha": true, "Bravo": true}', 'Staff ticks any company without losing others');

select t.as('00000000-0000-0000-0000-0000000000a5');  -- cadet
select t.ok((select count(*) from public.leadership_tasks) = 0, 'Cadet cannot read leadership tasks');

-- ── tasks ───────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a3');  -- CC
insert into public.tasks (task_content, assigned_to_position) values ('Count gear', 'Platoon Sergeant');
insert into public.tasks (task_content, assigned_to_position) values ('Other', 'Squad Leader');
select t.ok(t.rows($$delete from public.tasks$$) = 0, 'Command cannot delete tasks');
select t.as('00000000-0000-0000-0000-0000000000a5');  -- cadet, Platoon Sergeant position
select t.ok((select count(*) from public.tasks) = 1, 'Assigned position reads only its tasks');
select t.ok(t.rows($$update public.tasks set status = 'done'$$) = 1, 'Assigned position updates its task');
select t.fails($$insert into public.tasks (task_content) values ('x')$$, 'Cadet cannot create tasks');
select t.as('00000000-0000-0000-0000-0000000000a6');  -- BC (80+)
select t.ok(t.rows($$delete from public.tasks$$) = 2, 'Admin deletes tasks');

-- ── meeting_logs ────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a1');  -- staff
insert into public.meeting_logs (meeting_number, meeting_name, company_access)
  values (1, 'Staff only', false), (2, 'Shared', true);
select t.fails($$insert into public.meeting_logs (meeting_name, created_by)
                 values ('x', '00000000-0000-0000-0000-0000000000a6')$$, 'Cannot log a meeting as someone else');
select t.ok(t.rows($$update public.meeting_logs set attendance = 'all' where meeting_number = 1$$) = 1,
            'Creator edits own meeting log');
select t.ok(t.rows($$delete from public.meeting_logs$$) = 0, 'Staff creator cannot delete');
select t.as('00000000-0000-0000-0000-0000000000a3');  -- CC
select t.ok((select count(*) from public.meeting_logs) = 1, 'Command reads only shared meeting logs');
select t.fails($$insert into public.meeting_logs (meeting_name) values ('x')$$,
               'Command cannot create a battalion-wide meeting log');
select t.as('00000000-0000-0000-0000-0000000000a5');  -- cadet (level 1)
select t.ok((select count(*) from public.meeting_logs) = 0, 'Cadet below level 5 reads no meeting logs');
select t.as('00000000-0000-0000-0000-0000000000a8');  -- squad member (5)
select t.ok((select count(*) from public.meeting_logs) = 1, 'Squad member reads shared meeting logs');
select t.as('00000000-0000-0000-0000-0000000000a6');  -- BC
select t.ok(t.rows($$delete from public.meeting_logs where meeting_number = 2$$) = 1, 'BC deletes meeting logs');

-- Company command logs for their own company (2026-12-03).
select t.as('00000000-0000-0000-0000-0000000000a3');  -- Alpha CC
insert into public.meeting_logs (meeting_number, meeting_name, log_company, access_groups)
  values (10, 'Alpha company meeting', 'Alpha', '{whole_company}');
select t.fails($$insert into public.meeting_logs (meeting_name, log_company, access_groups)
                 values ('x', 'Bravo', '{whole_company}')$$, 'Command cannot log a meeting for another company');
select t.ok(t.rows($$update public.meeting_logs set attendance = 'all' where meeting_number = 10$$) = 1,
            'Company creator edits own meeting log');
select t.fails($$update public.meeting_logs set log_company = 'Bravo' where meeting_number = 10$$,
               'Company creator cannot move the log to another company');
select t.ok(t.rows($$delete from public.meeting_logs$$) = 0, 'Company creator cannot delete');
select t.as('00000000-0000-0000-0000-0000000000a8');  -- Alpha squad member
select t.ok(exists (select 1 from public.meeting_logs where meeting_number = 10),
            'Company member reads their company''s meeting log');
select t.as('00000000-0000-0000-0000-0000000000a4');  -- Bravo CC
select t.ok(not exists (select 1 from public.meeting_logs where meeting_number = 10),
            'Other company cannot read the company meeting log');

-- ── aar_logs ────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a3');  -- Alpha CC
insert into public.aar_logs (event_name, company) values ('Alpha FTX', 'ALPHA');
select t.fails($$insert into public.aar_logs (event_name, company) values ('x', 'Bravo')$$,
               'Command cannot file an AAR for another company');
select t.ok(t.rows($$update public.aar_logs set attendee_count = 30$$) = 1, 'Creator edits AAR content');
select t.fails($$update public.aar_logs set company = 'Bravo'$$, 'Creator cannot move an AAR to another company');
select t.as('00000000-0000-0000-0000-0000000000a4');  -- Bravo CC
select t.ok((select count(*) from public.aar_logs) = 0, 'Other company cannot read the AAR');
select t.as('00000000-0000-0000-0000-0000000000a8');  -- Alpha squad member (5)
select t.ok((select count(*) from public.aar_logs) = 0, 'Below level 20 cannot read AARs');
select t.as('00000000-0000-0000-0000-0000000000a6');  -- BC
select t.ok(t.rows($$update public.aar_logs set company = 'Alpha'$$) = 1, 'BC edits any AAR field');
select t.ok(t.rows($$delete from public.aar_logs$$) = 1, 'BC deletes AARs');

-- ── newsletters / documents ─────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a2');  -- S5
insert into public.newsletters (title, status) values ('Issue 1', 'published'), ('Draft', 'draft');
insert into public.documents (title, file_url) values ('Handbook', 'https://example.com/h.pdf');
select t.ok(t.rows($$update public.documents set sort_order = 0$$) = 1, 'S5 reorders documents');
select t.as('00000000-0000-0000-0000-0000000000a1');  -- S3 staff
select t.ok((select count(*) from public.newsletters) = 2, 'Staff see newsletter drafts');
select t.fails($$insert into public.documents (title) values ('x')$$, 'Non-publisher staff cannot add documents');
select t.ok(t.rows($$update public.newsletters set title = 'x'$$) = 0, 'Non-publisher staff cannot edit newsletters');
select t.as('00000000-0000-0000-0000-0000000000a5');  -- cadet
select t.ok((select count(*) from public.newsletters) = 1, 'Cadet sees published newsletters only');
select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok(t.rows($$delete from public.documents$$) = 0, 'Other school cannot delete documents');
reset role;

set role anon;
select t.ok((select count(*) from public.newsletters) = 1, 'Public sees published newsletters only');
select t.ok((select count(*) from public.documents) = 1, 'Public reads documents');
select t.fails($$insert into public.documents (title) values ('x')$$, 'Public cannot add documents');
reset role;

-- ── camps ───────────────────────────────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a1');  -- staff
insert into public.camps (name, date, attendee_count) values ('JCLC', '2026-06-15', 12);
select t.as('00000000-0000-0000-0000-0000000000a5');  -- cadet
select t.ok((select count(*) from public.camps) = 1, 'Members read camps');
select t.ok(t.rows($$update public.camps set attendee_count = 0$$) = 0, 'Cadet cannot edit camps');
select t.as('00000000-0000-0000-0000-0000000000a3');  -- CC
select t.fails($$insert into public.camps (name) values ('x')$$, 'Command cannot add camps');
select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok((select count(*) from public.camps) = 0, 'Other school cannot read camps');

-- ── feedback ────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a5');  -- cadet
insert into public.feedback (title, description) values ('Bug', 'Broken button');
select t.ok((select count(*) from public.feedback) = 0, 'Submitter cannot read the feedback list');
select t.fails($$insert into public.feedback (title, submitted_by)
                 values ('x', '00000000-0000-0000-0000-0000000000a6')$$, 'Cannot submit as someone else');
select t.as('00000000-0000-0000-0000-0000000000a2');  -- S5 reviewer
select t.ok((select count(*) from public.feedback) = 1, 'S5 reads feedback');
select t.ok(t.rows($$update public.feedback set status = 'Resolved', resolved_at = now()$$) = 1, 'S5 resolves feedback');
select t.fails($$update public.feedback set title = 'x'$$, 'Feedback text cannot be edited');
select t.ok(t.rows($$delete from public.feedback$$) = 0, 'S5 cannot delete feedback');
select t.as('00000000-0000-0000-0000-0000000000a1');  -- S3 staff, not a reviewer
select t.ok((select count(*) from public.feedback) = 0, 'Other staff cannot read feedback');
select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok((select count(*) from public.feedback) = 0, 'Other school cannot read feedback');
select t.as('00000000-0000-0000-0000-0000000000a7');  -- SAI
select t.ok(t.rows($$delete from public.feedback$$) = 1, 'Instructor deletes feedback');
reset role;
